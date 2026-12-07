"""La progression d'un objectif part du max réel, pas de zéro."""

import datetime as dt
from typing import Any

from fastapi.testclient import TestClient

from app.services import vie_courante
from tests.conftest import TRACTION

AUJOURD_HUI = vie_courante.aujourdhui()


def il_y_a(jours: int) -> str:
    return (AUJOURD_HUI - dt.timedelta(days=jours)).isoformat()


def peser(client: TestClient, jours: int = 40) -> None:
    assert (
        client.post("/api/vie-courante/pesees", json={"date": il_y_a(jours), "poids_kg": 75}).status_code
        == 201
    )


def seance(client: TestClient, jours: int, lest: float) -> None:
    corps = {
        "date": il_y_a(jours),
        "series": [{"exercice_id": TRACTION, "reps": 1, "lest_kg": lest, "rpe": 10}],
    }
    assert client.post("/api/streetlifting/seances", json=corps).status_code == 201


def viser(client: TestClient, **extra: Any) -> dict[str, Any]:
    corps = {
        "titre": "Traction +50",
        "exercice_id": TRACTION,
        "valeur_cible_kg": 50,
        "date_cible": (AUJOURD_HUI + dt.timedelta(days=60)).isoformat(),
        **extra,
    }
    reponse = client.post("/api/objectifs", json=corps)
    assert reponse.status_code == 201, reponse.text
    lu: dict[str, Any] = reponse.json()
    return lu


def test_sans_depart_indique_la_premiere_estimation_sert_de_depart(connecte: TestClient) -> None:
    peser(connecte)
    seance(connecte, 20, 40)
    seance(connecte, 5, 45)

    progression = viser(connecte)["progression"]

    assert (progression["depart_kg"], progression["e1rm_lest_kg"], progression["pourcentage"]) == (40, 45, 50)


def test_une_seule_estimation_ne_vaut_aucun_progres(connecte: TestClient) -> None:
    peser(connecte)
    seance(connecte, 5, 40)

    assert viser(connecte)["progression"]["pourcentage"] == 0


def test_le_depart_indique_ecarte_les_seances_d_avant(connecte: TestClient) -> None:
    peser(connecte)
    seance(connecte, 10, 48)  # une estimation flatteuse, antérieure à l'objectif

    objectif = viser(connecte, depart_kg=40)

    assert objectif["depart_kg"] == 40
    assert objectif["progression"]["e1rm_lest_kg"] == 40
    assert objectif["progression"]["pourcentage"] == 0


def test_les_seances_depuis_le_depart_font_avancer(connecte: TestClient) -> None:
    peser(connecte)
    objectif = viser(connecte, depart_kg=40)
    seance(connecte, 0, 45)

    lu = connecte.get("/api/objectifs").json()[0]

    assert lu["id"] == objectif["id"]
    assert lu["progression"]["pourcentage"] == 50


def test_on_indique_et_on_efface_le_depart_d_un_objectif_existant(connecte: TestClient) -> None:
    peser(connecte)
    objectif = viser(connecte)

    indique = connecte.patch(f"/api/objectifs/{objectif['id']}/depart", json={"depart_kg": 38}).json()
    efface = connecte.patch(f"/api/objectifs/{objectif['id']}/depart", json={"depart_kg": None}).json()

    assert indique["progression"]["depart_kg"] == 38
    assert efface["depart_kg"] is None
    assert efface["progression"] is None


def test_modifier_un_objectif_sans_parler_du_depart_le_garde(connecte: TestClient) -> None:
    objectif = viser(connecte, depart_kg=40)
    corps = {k: objectif[k] for k in ("titre", "exercice_id", "valeur_cible_kg", "date_cible")}

    lu = connecte.put(f"/api/objectifs/{objectif['id']}", json=corps).json()

    assert lu["depart_kg"] == 40


def test_le_depart_se_donne_dans_le_json_d_un_bloc(connecte: TestClient) -> None:
    texte = (
        '{"nom": "x", "seances": [{"exercices": ["traction 3x5"]}], '
        '"objectif": {"exercice": "traction", "cible": 50, "max actuel": 40}}'
    )
    apercu = connecte.post("/api/streetlifting/blocs/apercu", json={"texte": texte}).json()
    assert connecte.post("/api/streetlifting/blocs", json=apercu["bloc"]).status_code == 201

    assert connecte.get("/api/objectifs").json()[0]["depart_kg"] == 40


def test_une_estimation_qui_depasse_deja_la_cible_demande_le_max_reel(connecte: TestClient) -> None:
    peser(connecte)
    seance(connecte, 5, 52)  # l'estimation dépasse les +50 visés

    progression = viser(connecte)["progression"]

    assert progression["depart_a_preciser"] is True
    assert (progression["pourcentage"], progression["cible_atteinte"]) == (0, False)
