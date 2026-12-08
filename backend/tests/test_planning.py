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


def test_seules_les_seances_a_venir_sont_au_planning(connecte: TestClient) -> None:
    importer(connecte, seance_prevue(dans(-3)), seance_prevue(dans(2)), seance_prevue(dans(9)))

    assert [(p["date"], p["rang_modele"]) for p in planning(connecte)] == [(dans(2), 1), (dans(9), 2)]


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
        "methode": None,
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
