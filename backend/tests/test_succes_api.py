"""La vitrine : calculée quand les données changent, pas à chaque affichage."""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlmodel import Session, select

from app.models import SuccesObtenu, SuiviSucces
from app.services import succes as service
from tests.conftest import TRACTION, creer_compte


def vitrine(client: TestClient) -> dict[str, Any]:
    reponse = client.get("/api/succes")
    assert reponse.status_code == 200
    resultat: dict[str, Any] = reponse.json()
    return resultat


def obtenus(client: TestClient) -> set[str]:
    return {s["id"] for s in vitrine(client)["succes"] if s["obtenu_le"]}


def noter_seance(client: TestClient, lest: float = 20, jour: str = "2026-11-02") -> int:
    reponse = client.post(
        "/api/streetlifting/seances",
        json={"date": jour, "series": [{"exercice_id": TRACTION, "reps": 1, "lest_kg": lest}]},
    )
    assert reponse.status_code == 201
    identifiant: int = reponse.json()["id"]
    return identifiant


def test_une_seance_debloque_a_la_consultation_suivante(connecte: TestClient) -> None:
    assert "sl_premiere" not in obtenus(connecte)

    noter_seance(connecte, lest=25)

    assert {"sl_premiere", "sl_premier_lest", "sl_traction_25"} <= obtenus(connecte)


def test_sans_changement_rien_n_est_recalcule(connecte: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    noter_seance(connecte)
    vitrine(connecte)
    appels: list[int] = []
    vraie = service.histoire

    def espion(*args: Any) -> Any:
        appels.append(1)
        return vraie(*args)

    monkeypatch.setattr(service, "histoire", espion)

    vitrine(connecte)
    vitrine(connecte)
    assert appels == []

    noter_seance(connecte, jour="2026-11-04")
    vitrine(connecte)
    assert appels == [1]


def test_modifier_ou_supprimer_declenche_aussi_le_calcul(connecte: TestClient, moteur: Engine) -> None:
    identifiant = noter_seance(connecte, lest=5)
    vitrine(connecte)

    corps = {"date": "2026-11-02", "series": [{"exercice_id": TRACTION, "reps": 1, "lest_kg": 40}]}
    assert connecte.put(f"/api/streetlifting/seances/{identifiant}", json=corps).status_code == 200
    assert "sl_traction_40" in obtenus(connecte)

    assert connecte.delete(f"/api/streetlifting/seances/{identifiant}").status_code == 204
    with Session(moteur) as session:
        assert session.exec(select(SuiviSucces)).one().a_recalculer
    assert "sl_traction_40" in obtenus(connecte)  # un succès obtenu n'est jamais retiré


def test_les_succes_masques_et_secrets_ne_disent_rien(connecte: TestClient) -> None:
    lus = vitrine(connecte)["succes"]

    assert not any("tempête" in s["nom"].lower() for s in lus)
    masques = [s for s in lus if s["affichage"] == "masque"]
    assert masques
    assert all(s["nom"] == "???" and s["description"] == "" and s["valeur"] is None for s in masques)
    assert all(s["id"].startswith("masque-") for s in masques)


def test_la_progression_d_un_succes_visible(connecte: TestClient) -> None:
    noter_seance(connecte, lest=38)

    soixante = next(s for s in vitrine(connecte)["succes"] if s["id"] == "sl_traction_60")

    assert (soixante["valeur"], soixante["seuil"]) == (38, 60)


def test_un_nouveau_succes_est_annonce_une_fois(connecte: TestClient) -> None:
    noter_seance(connecte)
    nouveaux = [s["id"] for s in vitrine(connecte)["succes"] if s["nouveau"]]
    assert "sl_premiere" in nouveaux

    assert connecte.post("/api/succes/vus", json={"ids": nouveaux}).status_code == 204

    assert not any(s["nouveau"] for s in vitrine(connecte)["succes"])


def test_chacun_ses_succes(connecte: TestClient, moteur: Engine) -> None:
    noter_seance(connecte)
    vitrine(connecte)
    creer_compte(moteur, "pote@oh-hisse.fr")
    connecte.cookies.clear()
    corps = {"email": "pote@oh-hisse.fr", "mot_de_passe": "une-phrase-de-passe-solide"}
    assert connecte.post("/api/auth/connexion", json=corps).status_code == 200

    assert "sl_premiere" not in obtenus(connecte)
    connecte.post("/api/succes/vus", json={"ids": ["sl_premiere"]})
    with Session(moteur) as session:
        assert not any(
            s.vu
            for s in session.exec(select(SuccesObtenu).where(SuccesObtenu.succes_id == "sl_premiere")).all()
        )


def test_la_demo_a_deja_des_succes(client: TestClient) -> None:
    assert client.post("/api/auth/demo").status_code == 201

    gagnes = obtenus(client)

    assert {"sl_premiere", "ma_premiere"} <= gagnes
    assert "tr_pionnier" not in gagnes


def test_la_vitrine_donne_le_niveau_et_les_rangs(connecte: TestClient) -> None:
    depart = vitrine(connecte)["niveau"]

    pesee = connecte.post("/api/vie-courante/pesees", json={"date": "2026-11-02", "poids_kg": 80})
    assert pesee.status_code == 201
    noter_seance(connecte, lest=25)
    lue = vitrine(connecte)

    assert lue["niveau"]["experience"] > depart["experience"]
    traction = lue["rangs"][0]
    assert (traction["nom"], traction["rang"], traction["prochain"]) == (
        "Traction lestée",
        "Confirmé",
        "Avancé",
    )
    assert traction["manque_kg"] == 15


def test_les_reperes_femmes_se_reglent_dans_le_compte(connecte: TestClient) -> None:
    assert connecte.get("/api/auth/moi").json()["reperes_femmes"] is False

    assert connecte.put("/api/compte/preferences", json={"reperes_femmes": True}).status_code == 204

    assert connecte.get("/api/auth/moi").json()["reperes_femmes"] is True
