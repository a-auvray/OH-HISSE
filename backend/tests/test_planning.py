"""Planning du calendrier, titres des séances faites, charge du programme et réouverture d'un bloc."""

import datetime as dt
from typing import Any

from fastapi.testclient import TestClient

from app.services import vie_courante
from tests.conftest import TRACTION

AUJOURD_HUI = vie_courante.aujourdhui()


def dans(jours: int) -> str:
    return (AUJOURD_HUI + dt.timedelta(days=jours)).isoformat()


def seance_prevue(date: str, **extra: Any) -> dict[str, Any]:
    return {
        "nom": "LOURD",
        "date": date,
        "exercices": [{"exercice": "traction", "series": 4, "reps": 3, "charge_kg": 30}],
        **extra,
    }


def importer(client: TestClient, *seances: dict[str, Any]) -> dict[str, Any]:
    corps = {"nom": "Pic", "type": "force", "cycles": 1, "debut": dans(-10), "seances": list(seances)}
    reponse = client.post("/api/streetlifting/blocs", json=corps)
    assert reponse.status_code == 201, reponse.text
    lu: dict[str, Any] = reponse.json()
    return lu


def planning(client: TestClient) -> list[dict[str, Any]]:
    reponse = client.get("/api/streetlifting/planning", params={"debut": dans(-31), "fin": dans(60)})
    assert reponse.status_code == 200
    liste: list[dict[str, Any]] = reponse.json()
    return liste


def test_une_seance_manquee_attend_au_planning_a_sa_place(connecte: TestClient) -> None:
    importer(connecte, seance_prevue(dans(-3)), seance_prevue(dans(2)), seance_prevue(dans(9)))

    assert [(p["date"], p["statut"]) for p in planning(connecte)] == [
        (dans(-3), "a_rattraper"),
        (dans(2), "prevue"),
        (dans(9), "prevue"),
    ]


def test_une_plage_en_cours_reste_au_planning_aujourd_hui(connecte: TestClient) -> None:
    importer(connecte, seance_prevue(dans(-2), date_fin=dans(3)))

    assert [p["date"] for p in planning(connecte)] == [AUJOURD_HUI.isoformat()]


def test_une_seance_faite_quitte_le_planning(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(0)), seance_prevue(dans(4)))
    corps = {
        "date": AUJOURD_HUI.isoformat(),
        "bloc_id": bloc["id"],
        "rang_modele": 0,
        "series": [{"exercice_id": TRACTION, "reps": 3, "lest_kg": 30}],
    }
    assert connecte.post("/api/streetlifting/seances", json=corps).status_code == 201

    assert [p["rang_modele"] for p in planning(connecte)] == [1]


def test_le_planning_donne_titre_type_et_charge(connecte: TestClient) -> None:
    importer(connecte, seance_prevue(dans(2)))

    [prevue] = planning(connecte)

    assert (prevue["titre"], prevue["type_seance"], prevue["bloc_nom"]) == ("Traction 4×3", "force", "Pic")
    assert prevue["exercices"][0] | {"rpe_cible": None} == {
        "exercice_id": TRACTION,
        "series": 4,
        "reps": 3,
        "rpe_cible": None,
        "charge_kg": 30,
        "charge_ecrite_kg": None,
        "methode": None,
        "prise": None,
        "duree_s": None,
        "pause_s": None,
        "repos_s": None,
    }


def test_un_bloc_clos_ne_programme_plus_rien_jusqu_a_sa_reouverture(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(2)))
    connecte.patch(f"/api/streetlifting/blocs/{bloc['id']}", json={"fin": dans(-1)})
    assert planning(connecte) == []

    reponse = connecte.patch(f"/api/streetlifting/blocs/{bloc['id']}", json={"rouvrir": True})

    assert reponse.json()["fin"] is None
    assert reponse.json()["actif"] is True
    assert len(planning(connecte)) == 1


def test_la_charge_du_programme_est_celle_de_la_seance_du_jour(connecte: TestClient) -> None:
    importer(connecte, seance_prevue(dans(0)))

    jour = connecte.get("/api/streetlifting/seance-du-jour").json()

    assert jour["propositions"][0]["lest_kg"] == 30
    assert jour["propositions"][0]["justifications"][0] == "C'est la charge écrite dans ton programme"
    assert (jour["nom"], jour["type_seance"], jour["consigne"]) == ("Traction 4×3", "force", "LOURD")


def test_une_seance_faite_porte_son_titre_et_son_type(connecte: TestClient) -> None:
    corps = {
        "date": AUJOURD_HUI.isoformat(),
        "nom": "Tractions 5X5 PDC",
        "series": [{"exercice_id": TRACTION, "reps": 5, "lest_kg": 0} for _ in range(5)],
    }
    lue = connecte.post("/api/streetlifting/seances", json=corps).json()

    assert (lue["titre"], lue["type_seance"]) == ("Traction 5×5 PDC", "poids_de_corps")
    assert lue["nom"] == "Tractions 5X5 PDC"  # le nom saisi est conservé


# --- Test 1RM --------------------------------------------------------------------------

TEST_ECRIT = "TEST 1RM : montée 30x3, 37.5, 42.5, 45, puis 47.5 / 50 si fluide"


def seance_de_test(date: str, **extra: Any) -> dict[str, Any]:
    ligne = {"exercice": "traction", "series": [4, 5], "reps": 1, "rpe_cible": 9}
    return {"nom": TEST_ECRIT, "date": date, "exercices": [ligne], **extra}


def test_un_test_deja_importe_a_son_type_et_sa_montee_a_part(connecte: TestClient) -> None:
    importer(connecte, seance_de_test(dans(0)))

    [prevue] = planning(connecte)
    jour = connecte.get("/api/streetlifting/seance-du-jour").json()

    assert (prevue["titre"], prevue["type_seance"]) == ("Test 1RM Traction", "test")
    assert prevue["consigne"] == TEST_ECRIT
    for vue in (prevue, jour):
        assert [(p["reps"], p["charge_kg"]) for p in vue["echauffement"]] == [
            (3, 30),
            (1, 37.5),
            (1, 42.5),
            (1, 45),
        ]
    assert [(e["series"], e["reps"], e["charge_kg"]) for e in prevue["exercices"]] == [
        (1, 1, 47.5),
        (1, 1, 50),
    ]
    assert (jour["nom"], jour["type_seance"]) == ("Test 1RM Traction", "test")
    assert [p["lest_kg"] for p in jour["propositions"]] == [47.5, 50]


def test_un_test_declare_avec_ses_paliers(connecte: TestClient) -> None:
    paliers = [
        {"exercice": "dips", "series": 1, "reps": 3, "charge_kg": 40, "echauffement": True},
        {"exercice": "dips", "series": 1, "reps": 1, "charge_kg": 60},
        {"exercice": "traction", "series": 3, "reps": 8, "charge_kg": 5},
    ]
    importer(connecte, {"nom": "Dips", "type_seance": "test", "date": dans(2), "exercices": paliers})

    [prevue] = planning(connecte)

    assert (prevue["titre"], prevue["type_seance"]) == ("Test 1RM Dips + Traction 3×8", "test")
    assert [p["charge_kg"] for p in prevue["echauffement"]] == [40]
    assert [e["charge_kg"] for e in prevue["exercices"]] == [60, 5]


def test_le_mot_test_sans_single_reste_une_seance_lourde(connecte: TestClient) -> None:
    importer(connecte, seance_prevue(dans(2), nom="Test de forme"))

    assert planning(connecte)[0]["type_seance"] == "force"


def test_un_test_fait_la_tentative_compte_la_montee_non(connecte: TestClient) -> None:
    connecte.post("/api/vie-courante/pesees", json={"date": dans(-1), "poids_kg": 77})
    base = {"exercice_id": TRACTION, "module": "test"}
    series = [
        {**base, "type_serie": "montee", "reps": 3, "lest_kg": 30, "rpe": 8},  # vaudrait un max de +43
        {**base, "type_serie": "montee", "reps": 1, "lest_kg": 45},
        {**base, "reps": 1, "lest_kg": 47.5, "rpe": 10},
        {**base, "reps": 0, "lest_kg": 50, "echec": True},  # tentative ratée
    ]

    lue = connecte.post("/api/streetlifting/seances", json={"date": dans(0), "series": series}).json()

    assert (lue["titre"], lue["type_seance"]) == ("Test 1RM Traction", "test")
    assert [r["e1rm_lest_kg"] for r in lue["records"]] == [47.5]


def test_un_echauffement_se_note_dans_toutes_les_seances(connecte: TestClient) -> None:
    serie = {"exercice_id": TRACTION, "reps": 3, "lest_kg": 30, "type_serie": "montee", "module": "force"}

    assert (
        connecte.post("/api/streetlifting/seances", json={"date": dans(0), "series": [serie]}).status_code
        == 201
    )
