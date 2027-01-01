"""Prise des tractions, séries de back-off et renfo (récupération par muscle, brique 1)."""

import datetime as dt
import os
import sqlite3
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlmodel import Session, select

from app.models import RenfoSeance, Serie
from app.services import vie_courante
from tests.conftest import (
    CURL,
    DEVELOPPE_COUCHE,
    DIPS,
    SOULEVE_DE_TERRE,
    SOUS_POSTGRESQL,
    TRACTION,
)

TRAVAIL: dict[str, Any] = {"exercice_id": TRACTION, "reps": 5, "lest_kg": 20, "rpe": 8}
BACKOFF: dict[str, Any] = {
    "exercice_id": TRACTION,
    "reps": 10,
    "lest_kg": 0,
    "rpe": 6,
    "type_serie": "backoff",
}


def seance(series: list[dict[str, Any]], date: str = "2026-11-16", **extra: Any) -> dict[str, Any]:
    return {"date": date, "series": series, **extra}


def peser(client: TestClient, kg: float = 75) -> None:
    assert (
        client.post("/api/vie-courante/pesees", json={"date": "2026-11-16", "poids_kg": kg}).status_code
        == 201
    )


# --- Prise ----------------------------------------------------------------------------------------


CLUSTER: dict[str, Any] = {"exercice_id": TRACTION, "reps": 3, "lest_kg": 30, "rpe": 9, "methode": "cluster"}


def test_un_cluster_garde_la_prise_de_chaque_repetition(connecte: TestClient) -> None:
    mele = {**CLUSTER, "prises": ["pronation", "pronation", "supination"]}
    uniforme = {**CLUSTER, "prises": ["neutre"] * 3}

    creee = connecte.post("/api/streetlifting/seances", json=seance([mele, uniforme])).json()
    [relue] = connecte.get("/api/streetlifting/seances").json()

    assert [(s["prise"], s["prises"]) for s in creee["series"]] == [
        (None, ["pronation", "pronation", "supination"]),
        ("neutre", None),  # une seule prise : écrite comme avant
    ]
    assert relue["series"] == creee["series"]


def test_corriger_les_prises_d_un_cluster_deja_note_ne_change_rien_d_autre(connecte: TestClient) -> None:
    avant = seance([{**CLUSTER, "prise": "pronation", "echec": True}])
    cree = connecte.post("/api/streetlifting/seances", json=avant).json()
    apres = seance([{**CLUSTER, "echec": True, "prises": ["pronation", "pronation", "supination"]}])

    corrige = connecte.put(f"/api/streetlifting/seances/{cree['id']}", json=apres).json()

    assert corrige["series"][0]["prises"] == ["pronation", "pronation", "supination"]
    assert {c: v for c, v in corrige["series"][0].items() if c not in ("id", "prise", "prises")} == {
        c: v for c, v in cree["series"][0].items() if c not in ("id", "prise", "prises")
    }

    def dose(lue: dict[str, Any], muscle: str) -> float:
        return float(next(m["series_equivalentes"] for m in lue["impact"] if m["code"] == muscle))

    # Une répétition en supination charge un peu plus les fléchisseurs du coude.
    assert dose(corrige, "flechisseurs_coude") > dose(cree, "flechisseurs_coude")


@pytest.mark.parametrize(
    "serie",
    [
        {**CLUSTER, "prises": ["pronation", "supination"]},  # deux prises pour trois répétitions
        {**CLUSTER, "methode": None, "prises": ["pronation", "pronation", "supination"]},
        {**CLUSTER, "exercice_id": DIPS, "prises": ["pronation", "pronation", "supination"]},
        {**CLUSTER, "prises": ["pronation", "pronation", "marteau"]},
    ],
)
def test_des_prises_incoherentes_sont_refusees(connecte: TestClient, serie: dict[str, Any]) -> None:
    assert connecte.post("/api/streetlifting/seances", json=seance([serie])).status_code == 422


def test_la_prise_est_choisie_serie_par_serie(connecte: TestClient) -> None:
    series = [
        {**TRAVAIL, "prise": "supination"},
        {**TRAVAIL, "prise": "pronation"},
        {**TRAVAIL, "prise": "neutre"},
        TRAVAIL,
    ]

    relue = connecte.post("/api/streetlifting/seances", json=seance(series)).json()

    assert [s["prise"] for s in relue["series"]] == ["supination", "pronation", "neutre", None]


def test_une_prise_inconnue_est_refusee(connecte: TestClient) -> None:
    reponse = connecte.post("/api/streetlifting/seances", json=seance([{**TRAVAIL, "prise": "marteau"}]))
    assert reponse.status_code == 422


def test_la_prise_n_a_de_sens_que_pour_les_tractions(connecte: TestClient) -> None:
    dips = {"exercice_id": DIPS, "reps": 8, "lest_kg": 30, "rpe": 7, "prise": "neutre"}
    reponse = connecte.post("/api/streetlifting/seances", json=seance([dips]))
    assert reponse.status_code == 422
    assert "prise" in reponse.json()["detail"]


# --- Back-off -------------------------------------------------------------------------------------


def test_un_backoff_n_entre_jamais_dans_le_1rm(connecte: TestClient) -> None:
    peser(connecte)
    sans = connecte.post("/api/streetlifting/seances", json=seance([TRAVAIL])).json()

    # Back-off très « généreux » : 15 reps à RPE 10 au poids du corps ne doit rien changer au record.
    genereux = {**BACKOFF, "reps": 12, "lest_kg": 60, "rpe": 6}
    avec = connecte.post(
        "/api/streetlifting/seances", json=seance([TRAVAIL, genereux], date="2026-11-17")
    ).json()

    assert sans["records"][0]["e1rm_total_kg"] == avec["records"][0]["e1rm_total_kg"]
    assert avec["series"][1]["type_serie"] == "backoff"


def test_une_seance_de_back_off_seul_n_a_aucun_record(connecte: TestClient) -> None:
    peser(connecte)
    relue = connecte.post("/api/streetlifting/seances", json=seance([BACKOFF])).json()
    assert relue["records"] == []
    assert connecte.get(f"/api/streetlifting/evolution/{TRACTION}").json() == []


def test_le_backoff_n_entre_pas_dans_les_courbes_d_evolution(connecte: TestClient) -> None:
    peser(connecte)
    connecte.post("/api/streetlifting/seances", json=seance([TRAVAIL, BACKOFF, TRAVAIL]))

    (point,) = connecte.get(f"/api/streetlifting/evolution/{TRACTION}").json()

    assert point["series"] == 2
    assert point["reps"] == 10
    assert point["rpe_moyen"] == 8


def test_le_backoff_se_place_n_importe_ou_dans_la_seance(connecte: TestClient) -> None:
    dips = {"exercice_id": DIPS, "reps": 6, "lest_kg": 30, "rpe": 7.5}
    series = [TRAVAIL, dips, BACKOFF, TRAVAIL]

    relue = connecte.post("/api/streetlifting/seances", json=seance(series)).json()

    assert [(s["ordre"], s["type_serie"]) for s in relue["series"]] == [
        (0, "travail"),
        (1, "travail"),
        (2, "backoff"),
        (3, "travail"),
    ]


def test_le_backoff_n_alimente_pas_l_auto_regulation(connecte: TestClient, session: Session) -> None:
    from app.models import Utilisateur
    from app.services import streetlifting as service

    peser(connecte)
    connecte.post("/api/streetlifting/seances", json=seance([TRAVAIL, {**BACKOFF, "lest_kg": 50}]))
    utilisateur = session.exec(select(Utilisateur)).one()

    (performance,) = service.performances(session, utilisateur, TRACTION)

    assert [(s.reps, s.lest_kg) for s in performance.series] == [(5, 20)]


def _hier() -> str:
    """La veille, à Paris (pas date.today() : la CI tourne en UTC) : la séance de 18 h est déjà passée."""
    return (vie_courante.aujourdhui() - dt.timedelta(days=1)).isoformat()


def _restant(client: TestClient, muscle: str) -> float:
    muscles = client.get("/api/vie-courante/etat").json()["recuperation"]["muscles"]
    return next(float(m["restant_h"]) for m in muscles if m["code"] == muscle)


def test_le_backoff_compte_dans_la_fatigue(connecte: TestClient) -> None:
    travail = [{"exercice_id": TRACTION, "reps": 8, "lest_kg": 20, "rpe": 9}] * 6
    connecte.post("/api/streetlifting/seances", json=seance(travail, date=_hier()))
    sans = _restant(connecte, "dorsaux")

    connecte.post("/api/streetlifting/seances", json=seance([{**BACKOFF, "rpe": 8}] * 4, date=_hier()))

    assert _restant(connecte, "dorsaux") > sans


def test_le_renfo_compte_dans_la_fatigue(connecte: TestClient) -> None:
    corps = {"date": _hier(), "renfo": [{"exercice_id": CURL, "series": 6}]}
    assert connecte.post("/api/streetlifting/seances", json=corps).status_code == 201

    recup = connecte.get("/api/vie-courante/etat").json()["recuperation"]

    assert _restant(connecte, "flechisseurs_coude") > 24
    assert recup["restant_h"] == 0  # un petit muscle ne fait pas bouger la jauge…
    assert any("biceps" in r for r in recup["raisons"])  # … mais il est signalé


# --- Renfo ----------------------------------------------------------------------------------------


def test_une_seance_de_renfo_seul_est_acceptee(connecte: TestClient) -> None:
    corps = {"date": "2026-11-16", "renfo": [{"exercice_id": CURL, "series": 3}]}

    relue = connecte.post("/api/streetlifting/seances", json=corps).json()

    assert relue["series"] == []
    assert [(r["exercice_id"], r["series"]) for r in relue["renfo"]] == [(CURL, 3)]
    assert relue["records"] == []


def test_une_seance_vide_est_refusee(connecte: TestClient) -> None:
    assert connecte.post("/api/streetlifting/seances", json={"date": "2026-11-16"}).status_code == 422


def test_le_renfo_se_combine_au_travail_principal(connecte: TestClient) -> None:
    corps = seance([TRAVAIL], renfo=[{"exercice_id": CURL, "series": 3}])
    relue = connecte.post("/api/streetlifting/seances", json=corps).json()
    assert len(relue["series"]) == 1
    assert len(relue["renfo"]) == 1


@pytest.mark.parametrize("series", [0, 21])
def test_le_nombre_de_series_de_renfo_est_borne(connecte: TestClient, series: int) -> None:
    corps = {"date": "2026-11-16", "renfo": [{"exercice_id": CURL, "series": series}]}
    assert connecte.post("/api/streetlifting/seances", json=corps).status_code == 422


def test_le_renfo_doit_viser_un_exercice_de_renfo(connecte: TestClient) -> None:
    corps = {"date": "2026-11-16", "renfo": [{"exercice_id": TRACTION, "series": 3}]}
    assert connecte.post("/api/streetlifting/seances", json=corps).status_code == 422


def test_un_exercice_de_renfo_ne_se_saisit_pas_serie_par_serie(connecte: TestClient) -> None:
    serie = {"exercice_id": CURL, "reps": 10, "lest_kg": 15, "rpe": 9}
    assert connecte.post("/api/streetlifting/seances", json=seance([serie])).status_code == 422


def test_modifier_remplace_le_renfo_et_supprimer_le_garde_de_cote(
    connecte: TestClient, moteur: Engine
) -> None:
    corps = {"date": "2026-11-16", "renfo": [{"exercice_id": CURL, "series": 3}]}
    identifiant = connecte.post("/api/streetlifting/seances", json=corps).json()["id"]

    nouveau = {"date": "2026-11-16", "renfo": [{"exercice_id": CURL + 1, "series": 4}]}
    relue = connecte.put(f"/api/streetlifting/seances/{identifiant}", json=nouveau).json()
    assert [(r["exercice_id"], r["series"]) for r in relue["renfo"]] == [(CURL + 1, 4)]
    with Session(moteur) as session:
        assert len(session.exec(select(RenfoSeance)).all()) == 1

    assert connecte.delete(f"/api/streetlifting/seances/{identifiant}").status_code == 204
    assert connecte.get("/api/streetlifting/seances").json() == []
    with Session(moteur) as session:
        assert len(session.exec(select(RenfoSeance)).all()) == 1  # de quoi la rétablir entière


# --- Impact par muscle ----------------------------------------------------------------------------


def test_la_seance_dit_ce_qu_elle_a_coute_a_chaque_muscle(connecte: TestClient) -> None:
    corps = seance([TRAVAIL, BACKOFF], renfo=[{"exercice_id": CURL, "series": 3}])

    impact = connecte.post("/api/streetlifting/seances", json=corps).json()["impact"]

    assert impact == sorted(impact, key=lambda i: -i["series_equivalentes"])
    assert impact[0]["code"] == "flechisseurs_coude"  # tractions et trois séries de curl
    assert {"dorsaux", "scapulaires"} <= {i["code"] for i in impact}
    assert "quadriceps" not in {i["code"] for i in impact}


def test_le_backoff_compte_dans_l_impact(connecte: TestClient) -> None:
    def dorsaux(series: list[dict[str, Any]]) -> float:
        impact = connecte.post("/api/streetlifting/seances", json=seance(series)).json()["impact"]
        return next(float(i["series_equivalentes"]) for i in impact if i["code"] == "dorsaux")

    assert dorsaux([TRAVAIL, BACKOFF]) > dorsaux([TRAVAIL])


# --- Exercices à charge externe -------------------------------------------------------------------


def test_les_exercices_a_charge_externe_sont_signales(connecte: TestClient) -> None:
    exercices = {e["slug"]: e for e in connecte.get("/api/streetlifting/exercices").json()}
    assert exercices["developpe-couche"]["charge_externe"] is True
    assert exercices["souleve-de-terre"]["charge_externe"] is True
    assert exercices["traction"]["charge_externe"] is False
    assert exercices["dips"]["categorie"] == "principal"


def test_les_series_de_developpe_et_de_souleve_sont_acceptees(connecte: TestClient) -> None:
    series: list[dict[str, Any]] = [
        {"exercice_id": DEVELOPPE_COUCHE, "reps": 5, "lest_kg": 100, "rpe": 8},
        {"exercice_id": SOULEVE_DE_TERRE, "reps": 3, "lest_kg": 160, "rpe": 8.5},
    ]
    assert connecte.post("/api/streetlifting/seances", json=seance(series)).status_code == 201


# --- Séances déjà enregistrées --------------------------------------------------------------------


def test_une_serie_ancienne_se_lit_avec_les_valeurs_par_defaut(connecte: TestClient, moteur: Engine) -> None:
    identifiant = connecte.post("/api/streetlifting/seances", json=seance([TRAVAIL])).json()["id"]
    with Session(moteur) as session:
        serie = session.exec(select(Serie)).one()
        assert (serie.prise, serie.type_serie) == (None, "travail")

    relue = connecte.get(f"/api/streetlifting/seances/{identifiant}").json()
    assert relue["series"][0]["prise"] is None
    assert relue["series"][0]["type_serie"] == "travail"
    assert relue["renfo"] == []


@pytest.mark.skipif(SOUS_POSTGRESQL, reason="Migration rejouée sur un fichier SQLite jetable")
def test_la_migration_garde_les_series_existantes(tmp_path: Path) -> None:
    base = tmp_path / "ancienne.db"
    env = {**os.environ, "OH_HISSE_URL_BASE_DE_DONNEES": f"sqlite:///{base}"}
    dossier = Path(__file__).parent.parent

    def alembic(*args: str) -> None:
        subprocess.run([sys.executable, "-m", "alembic", *args], cwd=dossier, env=env, check=True)  # noqa: S603

    alembic("upgrade", "99036bc319be")  # état précédent : trois exercices, ni prise ni back-off
    connexion = sqlite3.connect(base)
    connexion.executescript(
        """
        INSERT INTO utilisateur (id, email, nom_affiche, cree_le, est_demo)
            VALUES (1, 'a@b.fr', 'A', '2026-11-01', 0);
        INSERT INTO seance (id, utilisateur_id, date) VALUES (1, 1, '2026-11-16');
        INSERT INTO serie (seance_id, exercice_id, ordre, reps, lest_kg, rpe, echec)
            VALUES (1, 1, 0, 5, 20.0, 8.0, 0);
        """
    )
    connexion.commit()
    connexion.close()

    alembic("upgrade", "head")

    connexion = sqlite3.connect(base)
    assert connexion.execute("SELECT prise, type_serie, reps, lest_kg FROM serie").fetchall() == [
        (None, "travail", 5, 20.0)
    ]
    assert connexion.execute(
        "SELECT categorie, charge_externe FROM exercice WHERE slug = 'traction'"
    ).fetchone() == (
        "principal",
        0,
    )
    assert connexion.execute("SELECT count(*) FROM exercice WHERE utilisateur_id IS NULL").fetchone() == (18,)
    assert connexion.execute("SELECT nom FROM exercice WHERE slug = 'traction'").fetchone() == (
        "Traction lestée",
    )
    assert connexion.execute("SELECT module FROM serie").fetchone() == (None,)
    connexion.close()
