"""Prise, maintien, pause, repos, demi-tractions, menton, renfo et échauffement, de bout en bout."""

import datetime as dt
import json
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.moteurs.fatigue import RenfoDose, SerieDosee, doses_renfo, poids_serie, regles_muscles
from app.moteurs.import_bloc import ExerciceConnu, Resultat, normaliser, trouver_exercice
from app.moteurs.rappels import Exercice as RappelExercice
from app.moteurs.rappels import FaitsSeance, texte_seance
from app.moteurs.rpe import Serie, complete, e1rm_seance, expliquer_seance
from app.moteurs.seances import Ligne, format_series, resumer
from app.services import vie_courante
from tests.conftest import DIPS, EXERCICES_DE_BASE, TRACTION

JOUR = vie_courante.aujourdhui()
CONNUS = [ExerciceConnu(*e) for e in EXERCICES_DE_BASE]
EXEMPLES = Path(__file__).parents[2] / "docs" / "exemples"


def dans(jours: int) -> str:
    return (JOUR + dt.timedelta(days=jours)).isoformat()


def lire(*exercices: dict[str, Any], **seance: Any) -> Resultat:
    brut = {
        "nom": "B",
        "type": "force",
        "cycles": 1,
        "seances": [{"nom": "A", "exercices": list(exercices), **seance}],
    }
    return normaliser(brut, CONNUS, JOUR)


def ligne(**champs: Any) -> tuple[dict[str, Any], list[str]]:
    resultat = lire({"exercice": "traction", "series": 3, "reps": 5, **champs})
    assert resultat.bloc is not None
    return resultat.bloc["seances"][0]["exercices"][0], resultat.avertissements


def seance(client: TestClient, *series: dict[str, Any], jour: int = 0, **extra: Any) -> dict[str, Any]:
    lignes = [{"exercice_id": TRACTION, "module": "force", **s} for s in series]
    reponse = client.post("/api/streetlifting/seances", json={"date": dans(jour), "series": lignes, **extra})
    assert reponse.status_code == 201, reponse.text
    faite: dict[str, Any] = reponse.json()
    return faite


def bloc(client: TestClient, *exercices: dict[str, Any], **extra: Any) -> dict[str, Any]:
    corps = {
        "nom": "Calage",
        "type": "force",
        "cycles": 1,
        "debut": dans(0),
        "seances": [{"nom": "A", "date": dans(0), "exercices": list(exercices), **extra}],
    }
    reponse = client.post("/api/streetlifting/blocs", json=corps)
    assert reponse.status_code == 201, reponse.text
    return dict(client.get("/api/streetlifting/seance-du-jour").json())


@pytest.fixture
def pese(connecte: TestClient) -> TestClient:
    for jour in (-20, 0):
        connecte.post("/api/vie-courante/pesees", json={"date": dans(jour), "poids_kg": 77})
    return connecte


# --- Import ----------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("ecrit", "compris"),
    [
        ("Supination", "supination"),
        ("prise neutre", "neutre"),
        ("pronation", "pronation"),
        ("chin-up", "supination"),
    ],
)
def test_la_prise_se_lit(ecrit: str, compris: str) -> None:
    lue, avertissements = ligne(prise=ecrit)
    assert (lue["prise"], avertissements) == (compris, [])


@pytest.mark.parametrize(
    ("nom", "prise"),
    [("traction supination", "supination"), ("Tractions prise neutre", "neutre"), ("chin-up", "supination")],
)
def test_la_prise_ecrite_dans_le_nom_est_gardee(nom: str, prise: str) -> None:
    lue, _ = ligne(exercice=nom)
    assert (lue["exercice"], lue["prise"]) == ("traction", prise)


def test_une_prise_inconnue_ou_sur_un_autre_exercice_se_dit() -> None:
    lue, avertissements = ligne(prise="mixte")
    assert "prise" not in lue and "mixte" in avertissements[0]
    lue, avertissements = ligne(exercice="dips", prise="neutre")
    assert "prise" not in lue and "tractions" in avertissements[0]


@pytest.mark.parametrize(
    "champs",
    [
        {"methode": "isometrie", "duree_s": 20, "reps": 1},
        {"methode": "isométrie", "duree": "20 s", "reps": None},
        {"duree_s": 20, "reps": None},
        {"reps": "20 s"},
        {"series": "3x20s", "reps": None},
    ],
)
def test_un_maintien_se_lit_de_plusieurs_facons(champs: dict[str, Any]) -> None:
    lue, avertissements = ligne(**champs)
    assert (lue["methode"], lue["duree_s"], lue["reps"], lue["series"]) == ("maintien", 20, 1, 3)
    assert avertissements == []


def test_un_maintien_sans_duree_et_une_duree_sans_maintien_se_disent() -> None:
    lue, avertissements = ligne(methode="isometrie", reps=1)
    assert lue["methode"] == "maintien" and "sans durée" in avertissements[0]
    lue, avertissements = ligne(methode="cluster", duree_s=20)
    assert "duree_s" not in lue and "durée ignorée" in avertissements[0]


@pytest.mark.parametrize(
    ("ecrit", "secondes"),
    [
        (180, 180),
        ("90 s", 90),
        ("3 min", 180),
        ("2 min 30", 150),
        ("2'30", 150),
        ("2-3 min", 120),
        ("1,5 min", 90),
        ("2–3 min", 120),
        ("2:30", 150),
    ],
)
def test_pause_et_repos_en_secondes(ecrit: object, secondes: int) -> None:
    lue, avertissements = ligne(pause_s=2, repos_s=ecrit)
    assert (lue["methode"], lue["pause_s"], lue["repos_s"], avertissements) == ("pause", 2, secondes, [])


def test_une_pause_sur_un_cluster_reste_un_cluster() -> None:
    assert ligne(methode="cluster", pause_s=20)[0]["methode"] == "cluster"


@pytest.mark.parametrize("nom", ["partielle_haute", "demi-tractions hautes", "partials"])
def test_les_demi_tractions_hautes(nom: str) -> None:
    assert ligne(methode=nom)[0]["methode"] == "partielle_haute"


@pytest.mark.parametrize(
    ("nom", "slug"),
    [
        ("Curl marteau", "curl-marteau"),
        ("hammer curls", "curl-marteau"),
        ("curl prise marteau", "curl-marteau"),
        ("curl", "curl"),
        ("Rowing élastique", "rowing-elastique"),
        ("band row", "rowing-elastique"),
        ("scap pull-ups", "scap-pulls"),
        ("tractions scapulaires", "scap-pulls"),
    ],
)
def test_les_exercices_de_renfo_et_leurs_synonymes(nom: str, slug: str) -> None:
    trouve = trouver_exercice(nom, CONNUS)
    assert trouve is not None and trouve.slug == slug


def test_l_echauffement_peut_etre_une_liste_a_part() -> None:
    resultat = lire(
        {"exercice": "traction", "series": 3, "reps": 5},
        echauffement=[{"exercice": "scap pulls", "series": 2, "reps": 8}, "Traction 2x3"],
    )
    assert resultat.bloc is not None
    (lue,) = resultat.bloc["seances"]
    assert [e.get("echauffement", False) for e in lue["exercices"]] == [True, False]
    assert lue["renfo"] == [{"exercice": "scap-pulls", "series": 2, "reps": 8, "echauffement": True}]


def test_un_ancien_programme_se_lit_comme_avant() -> None:
    resultat = normaliser(
        json.loads((EXEMPLES / "bloc-force.json").read_text(encoding="utf-8")), CONNUS, JOUR
    )
    assert resultat.bloc is not None and resultat.erreurs == []
    nouveaux = {"prise", "duree_s", "pause_s", "repos_s"}
    assert all(not nouveaux & e.keys() for s in resultat.bloc["seances"] for e in s["exercices"])


def test_l_exemple_s_importe_et_se_reexporte_a_l_identique(connecte: TestClient) -> None:
    texte = (EXEMPLES / "seances-techniques.json").read_text(encoding="utf-8")
    lu = connecte.post("/api/streetlifting/blocs/import/apercu", json={"texte": texte}).json()
    assert (lu["avertissements"], lu["erreurs"]) == ([], [])
    fait = connecte.post("/api/streetlifting/blocs/import", json={"texte": texte})
    assert fait.status_code in (200, 201), fait.text

    exporte = connecte.get("/api/streetlifting/blocs/pour-ia").json()["contenu"]
    (maison, _) = json.loads(exporte)["blocs"][0]["seances"]
    assert maison["exercices"][1] | {"rpe_cible": None} == {
        "prise": "pronation",
        "duree_s": 20,
        "repos_s": 240,
        "exercice": "traction",
        "series": 1,
        "reps": 1,
        "charge_kg": 15.0,
        "methode": "maintien",
        "rpe_cible": None,
    }
    encore = connecte.post("/api/streetlifting/blocs/import/apercu", json={"texte": exporte}).json()
    assert encore["blocs"][0]["action"] == "ignorer"


# --- Calculs ---------------------------------------------------------------------------------------------


def test_le_menton_decide_si_la_serie_mesure_un_max() -> None:
    def maxi(menton: str | None) -> float | None:
        return e1rm_seance([Serie(1, 30, 10, menton=menton)], 77)

    assert maxi("oui") == maxi("limite") == maxi(None) == 107
    assert maxi("non") is None
    franche = expliquer_seance([Serie(1, 30, 10, menton="oui")], 77)
    limite = expliquer_seance([Serie(1, 30, 10, menton="limite")], 77)
    assert franche is not None and limite is not None
    assert (franche.mesure, limite.mesure) == (True, False)


def test_ce_qui_compte_comme_une_repetition_entiere() -> None:
    assert complete(Serie(1, 30, 9, methode="pause"))
    for methode in ("negative", "maintien", "partielle_haute"):
        assert not complete(Serie(3, 30, 9, methode=methode))
    assert not complete(Serie(3, 30, 9, menton="non"))


def test_le_titre_dit_les_secondes() -> None:
    def tenu(duree: int | None, series: int = 1) -> Ligne:
        return Ligne("traction", "Traction", 0, series=series, charge=15, methode="maintien", duree_s=duree)

    assert format_series([tenu(20, 2)]) == "2×20\u00a0s maintien"
    assert format_series([tenu(17), tenu(12)]) == "2×12–17\u00a0s maintien"
    assert format_series([tenu(None)]) == "1× maintien"
    volume = Ligne("traction", "Traction", 8, series=3, charge=10)
    assert resumer([tenu(20), volume]).type_seance == "volume"


def test_un_maintien_fatigue_selon_sa_duree_et_le_renfo_a_sa_repartition() -> None:
    def tenu(duree: int) -> float:
        return poids_serie(SerieDosee("traction", 0, 8, lest_kg=15, duree_s=duree))

    assert 0 < tenu(8) <= tenu(20) <= tenu(40)
    for slug in ("curl-marteau", "rowing-elastique", "scap-pulls"):
        assert sum(regles_muscles()["parts"][slug].values()) == 100
        assert doses_renfo(RenfoDose(slug, 3))


# --- Séances faites --------------------------------------------------------------------------------------


def test_un_maintien_ne_fait_ni_max_ni_volume_et_se_compare_par_prise(pese: TestClient) -> None:
    faite = seance(
        pese,
        {
            "reps": 1,
            "lest_kg": 15,
            "methode": "maintien",
            "duree_s": 17,
            "duree_prevue_s": 20,
            "prise": "pronation",
        },
        {"reps": 1, "lest_kg": 15, "methode": "maintien", "duree_s": 12, "prise": "supination", "rpe": 10},
    )
    assert [(s["reps"], s["duree_s"]) for s in faite["series"]] == [(0, 17), (0, 12)]
    assert faite["records"] == []
    assert pese.get("/api/streetlifting/max-reels").json() == []
    (point,) = pese.get(f"/api/streetlifting/evolution/{TRACTION}").json()
    assert (point["tonnage_kg"], point["reps"], point["charge_max_kg"]) == (0, 0, None)
    assert [n["nature"] for n in point["natures"]] == ["maintien"]
    suivi = pese.get(f"/api/streetlifting/technique/{TRACTION}").json()
    assert [(m["prise"], m["duree_s"], m["duree_prevue_s"]) for m in suivi["maintiens"]] == [
        ("pronation", 17, 20),
        ("supination", 12, None),
    ]


def test_un_maintien_sans_secondes_est_refuse(connecte: TestClient) -> None:
    corps = {"exercice_id": TRACTION, "reps": 1, "methode": "maintien"}
    reponse = connecte.post("/api/streetlifting/seances", json={"date": dans(0), "series": [corps]})
    assert reponse.status_code == 422


def test_menton_partielles_et_records(pese: TestClient) -> None:
    seance(pese, {"reps": 1, "lest_kg": 30, "rpe": 9, "menton": "oui"}, jour=-3)
    seance(
        pese,
        {"reps": 1, "lest_kg": 32.5, "rpe": 10, "menton": "limite"},
        {"reps": 1, "lest_kg": 35, "rpe": 10, "menton": "non"},
        {"reps": 1, "lest_kg": 50, "rpe": 9, "methode": "partielle_haute"},
    )
    (maxi,) = pese.get("/api/streetlifting/max-reels").json()
    assert (maxi["actuel"]["charge_kg"], maxi["plus_lourde"], maxi["plus_lourde_coupee"]) == (30, None, None)
    derniere = pese.get("/api/streetlifting/seances").json()
    records = {s["date"]: s["records"][0]["e1rm_lest_kg"] for s in derniere}
    assert records[dans(0)] == 32.5  # « limite » compte dans l'estimation, « non » et la partielle non
    mentons = pese.get(f"/api/streetlifting/technique/{TRACTION}").json()["mentons"]
    assert [(m["oui"], m["limite"], m["non"], m["charge_passee_kg"]) for m in mentons] == [
        (1, 0, 0, 30),
        (0, 1, 1, None),
    ]


def test_le_suivi_lit_ensemble_les_tractions_lestees_et_au_poids_du_corps(pese: TestClient) -> None:
    pdc = next(
        e["id"] for e in pese.get("/api/streetlifting/exercices").json() if e["slug"] == "traction-pdc"
    )
    seance(pese, {"reps": 8, "exercice_id": pdc, "menton": "oui"}, jour=-2)
    seance(
        pese,
        {"reps": 3, "lest_kg": 10, "menton": "non"},
        {"reps": 1, "lest_kg": 5, "methode": "maintien", "duree_s": 9, "type_serie": "montee"},
    )
    for exercice in (TRACTION, pdc):
        suivi = pese.get(f"/api/streetlifting/technique/{exercice}").json()
        assert [(m["oui"], m["non"]) for m in suivi["mentons"]] == [(1, 0), (0, 1)]
        assert suivi["maintiens"] == []  # un maintien d'échauffement ne se compare pas


def test_le_menton_ne_se_note_que_sur_une_traction(connecte: TestClient) -> None:
    corps = {"exercice_id": DIPS, "reps": 5, "menton": "oui"}
    reponse = connecte.post("/api/streetlifting/seances", json={"date": dans(0), "series": [corps]})
    assert reponse.status_code == 422


def test_un_echauffement_ne_compte_ni_dans_le_max_ni_dans_le_volume(pese: TestClient) -> None:
    seance(
        pese,
        {"reps": 1, "lest_kg": 40, "rpe": 10, "type_serie": "montee"},
        {"reps": 5, "lest_kg": 20, "rpe": 8},
    )
    (point,) = pese.get(f"/api/streetlifting/evolution/{TRACTION}").json()
    assert (point["reps"], point["tonnage_kg"], point["charge_max_kg"]) == (5, 485, 20)
    (maxi,) = pese.get("/api/streetlifting/max-reels").json()
    assert maxi["actuel"] is None and maxi["plus_lourde"]["charge_kg"] == 20


# --- Séance du jour --------------------------------------------------------------------------------------


def test_la_seance_du_jour_dit_comment_faire_chaque_ligne(pese: TestClient) -> None:
    du_jour = bloc(
        pese,
        {"exercice": "traction", "series": 2, "reps": 3, "charge_kg": 0, "echauffement": True},
        {
            "exercice": "traction",
            "series": 1,
            "reps": 1,
            "methode": "maintien",
            "duree_s": 20,
            "prise": "pronation",
        },
        {
            "exercice": "traction",
            "series": 3,
            "reps": 5,
            "methode": "pause",
            "pause_s": 2,
            "repos_s": 120,
            "prise": "supination",
            "charge_kg": 10,
        },
        renfo=[
            {"exercice": "scap-pulls", "series": 2, "reps": 8, "echauffement": True},
            {"exercice": "rowing-elastique", "series": 3, "reps": 12, "pause_s": 1},
        ],
    )
    assert [(p["exercice"], p["reps"], p["renfo"]) for p in du_jour["echauffement"]] == [
        ("Scap pulls", 8, True),
        ("Traction lestée", 3, False),
    ]
    maintien, pausee = du_jour["propositions"]
    assert (maintien["duree_s"], maintien["prise"], maintien["lest_kg"]) == (20, "pronation", 0)
    assert (pausee["pause_s"], pausee["repos_s"], pausee["prise"]) == (2, 120, "supination")
    assert [(r["exercice"], r["reps"], r["pause_s"]) for r in du_jour["renfo"]] == [
        ("Rowing élastique", 12, 1)
    ]


def test_le_maintien_suivant_repart_du_dernier(pese: TestClient) -> None:
    seance(pese, {"reps": 1, "lest_kg": 15, "methode": "maintien", "duree_s": 17}, jour=-4)
    du_jour = bloc(
        pese, {"exercice": "traction", "series": 1, "reps": 1, "methode": "maintien", "duree_s": 20}
    )
    (maintien,) = du_jour["propositions"]
    assert maintien["lest_kg"] == 15
    assert maintien["justifications"] == ["Ton dernier maintien : 17 s à 15 kg"]


def test_un_menton_rate_n_alourdit_pas_la_fois_suivante(pese: TestClient) -> None:
    facile = {"reps": 5, "lest_kg": 20, "rpe": 7}
    seance(pese, *[facile | {"menton": "non"}] * 3, jour=-4)
    du_jour = bloc(pese, {"exercice": "traction", "series": 3, "reps": 5, "rpe_cible": 9})
    assert du_jour["propositions"][0]["lest_kg"] <= 20


def test_modifier_la_seance_garde_la_facon_de_faire(pese: TestClient) -> None:
    bloc(
        pese,
        {"exercice": "traction", "series": 3, "reps": 5, "charge_kg": 10},
        renfo=[
            {"exercice": "scap-pulls", "series": 2, "reps": 8, "echauffement": True},
            {"exercice": "curl-marteau", "series": 2, "reps": 12},
        ],
    )
    (prevue,) = pese.get("/api/streetlifting/planning", params={"debut": dans(0), "fin": dans(3)}).json()
    curl = prevue["renfo"][0]["exercice_id"]
    voulu = {
        "action": "modifier",
        "confirme": True,
        "contenu": {
            "exercices": [
                {
                    "exercice_id": TRACTION,
                    "series": 2,
                    "reps": 5,
                    "prise": "neutre",
                    "repos_s": 90,
                    "pause_s": 1,
                }
            ],
            "renfo": [{"exercice_id": curl, "series": 3}],
        },
    }
    chemin = f"/api/streetlifting/blocs/{prevue['bloc_id']}/seances/{prevue['rang_modele']}/changement"
    reponse = pese.post(chemin, json=voulu)
    assert reponse.status_code == 200, reponse.text
    (apres,) = pese.get("/api/streetlifting/planning", params={"debut": dans(0), "fin": dans(3)}).json()
    assert [(e["prise"], e["repos_s"], e["pause_s"]) for e in apres["exercices"]] == [("neutre", 90, 1)]
    assert [(r["series"], r["reps"]) for r in apres["renfo"]] == [(3, 12)]
    assert [p["exercice"] for p in apres["echauffement"]] == ["Scap pulls"]


def test_l_export_raconte_le_menton_et_les_secondes(pese: TestClient) -> None:
    bloc(
        pese,
        {
            "exercice": "traction",
            "series": 1,
            "reps": 1,
            "methode": "maintien",
            "duree_s": 20,
            "charge_kg": 15,
        },
        {"exercice": "traction", "series": 2, "reps": 3, "methode": "pause", "pause_s": 2, "charge_kg": 20},
    )
    pausee = {"reps": 3, "lest_kg": 20, "methode": "pause", "pause_s": 2, "prise": "pronation", "rpe": 8}
    seance(
        pese,
        {"reps": 1, "lest_kg": 15, "methode": "maintien", "duree_s": 17, "prise": "supination"},
        pausee | {"menton": "oui"},
        pausee | {"menton": "limite"},
    )
    exporte = json.loads(pese.get("/api/streetlifting/blocs/pour-ia").json()["contenu"])
    fait = exporte["blocs"][0]["seances"][0]["fait"]
    assert "1×17 s à 15 kg (supination, maintien)" in fait
    assert "2×3 à 20 kg (pronation, pause 2 s), RPE 8, menton 1 oui 1 limite" in fait


# --- Relecture finale du 01/01/2027 ---


@pytest.mark.parametrize(
    ("champs", "pause", "remarque"),
    [
        ({"reps": "5 (pause 2 s)"}, 2, None),
        ({"series": "3x5 pause 2 s", "reps": None}, 2, None),
        ({"reps": "5 reps, descente 3 s"}, None, "seules les répétitions"),
        ({"reps": "5 + 10 s en haut"}, None, "seules les répétitions"),
    ],
)
def test_des_secondes_a_cote_des_repetitions_ne_font_pas_un_maintien(
    champs: dict[str, Any], pause: int | None, remarque: str | None
) -> None:
    lue, avertissements = ligne(**champs)
    assert (lue["series"], lue["reps"], lue.get("pause_s")) == (3, 5, pause)
    assert lue.get("methode") == ("pause" if pause else None)
    assert [remarque in a for a in avertissements] == [True] if remarque else avertissements == []


@pytest.mark.parametrize(
    ("ecrit", "attendu"),
    [
        ("Traction 3x20 s", {"methode": "maintien", "duree_s": 20}),
        ("Traction 3x5 pause 2 s", {"methode": "pause", "pause_s": 2}),
        ("Traction 3x5 @8", {"rpe_cible": 8}),
        ("Traction 3x5 8", {"rpe_cible": 8}),
        ("Traction 3x5 @ 30 kg, repos 3 min", {"charge_kg": 30, "repos_s": 180}),
        ("Traction 3x5 RPE 8 à +12,5 kg", {"charge_kg": 12.5, "rpe_cible": 8}),
    ],
)
def test_une_ligne_ecrite_en_texte(ecrit: str, attendu: dict[str, Any]) -> None:
    resultat = lire(ecrit)  # type: ignore[arg-type]
    assert resultat.bloc is not None and resultat.avertissements == []
    lue = resultat.bloc["seances"][0]["exercices"][0]
    assert lue == {"exercice": "traction", "series": 3, "reps": 1 if "duree_s" in attendu else 5, **attendu}


def test_ce_qui_ne_se_comprend_pas_dans_une_ligne_se_dit() -> None:
    resultat = lire("Traction 3x5 descente 3 s")  # type: ignore[arg-type]
    assert resultat.bloc is not None
    assert "rpe_cible" not in resultat.bloc["seances"][0]["exercices"][0]
    assert "« descente 3 s » non compris" in resultat.avertissements[0]


def test_des_secondes_dans_le_renfo_ne_sont_pas_des_repetitions() -> None:
    resultat = lire(
        {"exercice": "scap-pulls", "series": 3, "reps": "20 s"},
        {"exercice": "traction", "series": 1, "reps": 1},
    )
    assert resultat.bloc is not None
    assert resultat.bloc["seances"][0]["renfo"] == [{"exercice": "scap-pulls", "series": 3}]
    assert any("isolation" in a for a in resultat.avertissements)


def test_des_nombres_demesures_ne_font_pas_tomber_l_apercu() -> None:
    for champs in (
        {"rpe_cible": 1e308},
        {"series": "9" * 400},
        {"duree_s": "9" * 400 + " min"},
        {"reps": 10**400},
    ):
        assert lire({"exercice": "traction", "series": 3, "reps": 5, **champs}).bloc is not None


def test_la_charge_du_texte_va_au_travail_pas_a_l_echauffement(pese: TestClient) -> None:
    bloc(
        pese,
        {"exercice": "traction", "series": 1, "reps": 5, "echauffement": True},
        {"exercice": "traction", "series": 4, "reps": 3},
        nom="Clusters : 4×3 @ 30 kg",
    )
    [lu] = pese.get("/api/streetlifting/blocs").json()
    chauffe, travail = lu["seances"][0]["exercices"]
    assert (chauffe["charge_kg"], chauffe["methode"]) == (None, None)
    assert (travail["charge_kg"], travail["methode"]) == (30, "cluster")


def test_une_methode_precisee_ne_deborde_pas_sur_les_autres_lignes(pese: TestClient) -> None:
    bloc(
        pese,
        {"exercice": "traction", "series": 4, "reps": 3, "methode": "cluster"},
        {"exercice": "dips", "series": 3, "reps": 8},
        nom="Clusters",
    )
    [lu] = pese.get("/api/streetlifting/blocs").json()
    assert [e["methode"] for e in lu["seances"][0]["exercices"]] == ["cluster", None]


def test_une_charge_ou_le_menton_ne_passe_pas_ne_tire_pas_la_suite_vers_le_haut(pese: TestClient) -> None:
    seance(pese, *[{"reps": 3, "lest_kg": 20, "rpe": 8}] * 3, jour=-8)
    seance(pese, *[{"reps": 3, "lest_kg": 40, "rpe": 9, "menton": "non"}] * 3, jour=-3)
    bloc(pese, {"exercice": "traction", "series": 3, "reps": 3, "rpe_cible": 8})
    [proposee] = pese.get("/api/streetlifting/seance-du-jour").json()["propositions"]
    assert 17.5 <= proposee["lest_kg"] <= 22.5


def test_au_poids_du_corps_aucune_charge_n_est_reclamee(pese: TestClient) -> None:
    bloc(pese, {"exercice": "traction-pdc", "series": 3, "reps": 8})
    [proposee] = pese.get("/api/streetlifting/seance-du-jour").json()["propositions"]
    assert not any("charge" in j for j in proposee["justifications"])


def test_l_echauffement_d_un_autre_mouvement_survit_a_une_modification(pese: TestClient) -> None:
    bloc(
        pese,
        {"exercice": "pompes", "series": 1, "reps": 10, "echauffement": True},
        {"exercice": "traction", "series": 1, "reps": 4, "echauffement": True},
        {"exercice": "traction", "series": 3, "reps": 5},
    )
    [lu] = pese.get("/api/streetlifting/blocs").json()
    contenu = {"exercices": [{"exercice_id": TRACTION, "series": 4, "reps": 5}], "renfo": []}
    reponse = pese.post(
        f"/api/streetlifting/blocs/{lu['id']}/seances/0/changement",
        json={"action": "modifier", "contenu": contenu},
    )
    assert reponse.status_code < 300, reponse.text
    [lu] = pese.get("/api/streetlifting/blocs").json()
    lignes = [(e["exercice"], e["series"], e["echauffement"]) for e in lu["seances"][0]["exercices"]]
    assert lignes == [("pompes", 1, True), ("traction", 1, True), ("traction", 4, False)]


def test_des_demandes_demesurees_sont_refusees_proprement(pese: TestClient) -> None:
    grand = 2**70
    assert pese.get(f"/api/streetlifting/seances/{grand}").status_code in (404, 405, 422)
    assert pese.delete(f"/api/vie-courante/nuits/{grand}").status_code == 404
    assert pese.delete(f"/api/streetlifting/blocs/{grand}").status_code == 404
    assert pese.get("/api/vie-courante/nuits?jours=1000000000000").status_code == 422
    corps = {"exercice_id": grand, "titre": "x", "valeur_cible_kg": 50, "date_cible": dans(30)}
    assert pese.post("/api/objectifs", json=corps).status_code in (404, 422)
    programme = {"nom": "B", "type": "force", "cycles": 1, "debut": "0001-01-01"}
    programme["seances"] = [{"nom": "A", "exercices": [{"exercice": "traction", "series": 1, "reps": 1}]}]
    assert pese.post("/api/streetlifting/blocs", json=programme).status_code == 422


def test_le_rappel_annonce_des_secondes_pour_un_maintien() -> None:
    faits = FaitsSeance("Traction", (RappelExercice("Traction lestée", 2, 1, 15, duree_s=20),))
    assert texte_seance(faits, JOUR).lignes[0] == "Traction lestée : 2 × 20 s à +15 kg"


def test_le_bilan_de_la_semaine_ne_compte_pas_l_echauffement(pese: TestClient) -> None:
    chauffe = [{"reps": 3, "lest_kg": 0, "type_serie": "montee"}] * 4
    seance(pese, *chauffe, *[{"reps": 3, "lest_kg": 20, "rpe": 8}] * 3)
    bilan = json.dumps(pese.get("/api/vie-courante/briefings/semaine").json(), ensure_ascii=False)
    assert "3 séries" in bilan and "7 séries" not in bilan


def test_la_qualite_de_la_nuit_se_relit(pese: TestClient) -> None:
    pese.put(f"/api/vie-courante/nuits/{dans(0)}", json={"heures": 6.5, "qualite": 4})
    sommeil = pese.get("/api/vie-courante/etat").json()["sommeil"]
    assert (sommeil["derniere_nuit_h"], sommeil["derniere_nuit_qualite"]) == (6.5, 4)
