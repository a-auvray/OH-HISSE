"""Exercices au poids du corps (pompes, tractions, dips…), noms explicites et module de saisie."""

import datetime as dt
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.moteurs.import_bloc import ExerciceConnu, trouver_exercice
from app.services import vie_courante
from tests.conftest import CURL, EXERCICES_DE_BASE, POMPES, TRACTION, TRACTION_PDC

AUJOURDHUI = vie_courante.aujourdhui().isoformat()  # le jour de Paris, pas date.today()
COMMUNS = [
    ExerciceConnu(slug, nom, categorie, externe) for slug, nom, categorie, externe in EXERCICES_DE_BASE
]


def pompes(reps: int = 10, **extra: Any) -> dict[str, Any]:
    return {"exercice_id": POMPES, "reps": reps, "lest_kg": 0, "rpe": 8, **extra}


def poster(client: TestClient, series: list[dict[str, Any]], date: str = AUJOURDHUI) -> dict[str, Any]:
    reponse = client.post("/api/streetlifting/seances", json={"date": date, "series": series})
    assert reponse.status_code == 201, reponse.text
    corps: dict[str, Any] = reponse.json()
    return corps


def peser(client: TestClient, kg: float) -> None:
    corps = {"date": AUJOURDHUI, "poids_kg": kg}
    assert client.post("/api/vie-courante/pesees", json=corps).status_code == 201


def test_les_exercices_au_poids_du_corps_sont_proposes(connecte: TestClient) -> None:
    exercices = {e["slug"]: e for e in connecte.get("/api/streetlifting/exercices").json()}

    assert exercices["traction"]["nom"] == "Traction lestée"
    assert exercices["developpe-couche"]["nom"] == "Développé couché"
    pdc = {s: e["nom"] for s, e in exercices.items() if e["categorie"] == "poids_de_corps"}
    assert pdc == {
        "traction-pdc": "Traction poids de corps",
        "dips-pdc": "Dips poids de corps",
        "muscle-up-pdc": "Muscle-up poids de corps",
        "pompes": "Pompes",
        "squat-pdc": "Squat poids de corps",
    }


def test_les_exercices_disent_la_part_du_poids_du_corps_soulevee(connecte: TestClient) -> None:
    exercices = {e["slug"]: e for e in connecte.get("/api/streetlifting/exercices").json()}

    assert exercices["pompes"]["part_poids_du_corps"] == 0.69
    assert exercices["traction-pdc"]["part_poids_du_corps"] == 1

    # La même règle que l'analyse : 10 pompes à 80 kg, c'est 10 fois 0,69 fois 80 kg.
    peser(connecte, 80)
    poster(connecte, [pompes(10)])
    point = connecte.get(f"/api/streetlifting/evolution/{POMPES}").json()[0]
    assert point["tonnage_kg"] == round(10 * 80 * exercices["pompes"]["part_poids_du_corps"], 1)


def test_le_poids_se_demande_a_la_date_d_une_seance(connecte: TestClient) -> None:
    jours = {jours: (vie_courante.aujourdhui() - dt.timedelta(days=jours)).isoformat() for jours in (0, 40)}
    for jour, kg in ((jours[40], 70), (jours[0], 80)):
        assert (
            connecte.post("/api/vie-courante/pesees", json={"date": jour, "poids_kg": kg}).status_code == 201
        )

    assert connecte.get("/api/vie-courante/poids").json()["kg"] == 80
    assert connecte.get("/api/vie-courante/poids", params={"jour": jours[40]}).json()["kg"] == 70


def test_le_module_et_la_prise_sont_gardes(connecte: TestClient) -> None:
    series = [
        {"exercice_id": TRACTION_PDC, "reps": 12, "rpe": 8, "prise": "neutre", "module": "poids_de_corps"},
        {"exercice_id": TRACTION, "reps": 5, "lest_kg": 20, "rpe": 8, "module": "force"},
        {"exercice_id": TRACTION, "reps": 8, "lest_kg": 10, "rpe": 7, "module": "volume"},
        pompes(),
    ]

    relue = poster(connecte, series)

    assert [s["module"] for s in relue["series"]] == ["poids_de_corps", "force", "volume", None]
    assert relue["series"][0]["prise"] == "neutre"


def test_un_module_inconnu_est_refuse(connecte: TestClient) -> None:
    corps = {"date": AUJOURDHUI, "series": [pompes(module="cardio")]}
    assert connecte.post("/api/streetlifting/seances", json=corps).status_code == 422


def test_pas_de_1rm_au_poids_du_corps(connecte: TestClient) -> None:
    peser(connecte, 80)

    relue = poster(connecte, [pompes(), {"exercice_id": TRACTION_PDC, "reps": 8, "rpe": 9}])

    assert relue["records"] == []


def test_les_pompes_fatiguent_les_pectoraux_et_les_tractions_pdc_le_dos(connecte: TestClient) -> None:
    impact = poster(connecte, [pompes(20), pompes(20)])["impact"]
    assert impact[0]["code"] == "pectoraux"

    impact = poster(connecte, [{"exercice_id": TRACTION_PDC, "reps": 10, "rpe": 8}])["impact"]
    assert impact[0]["code"] == "dorsaux"


def test_le_tonnage_des_pompes_ne_compte_qu_une_part_du_poids(connecte: TestClient) -> None:
    peser(connecte, 80)
    poster(connecte, [pompes(10)] * 10)  # 10 × 10 × 80 × 0,69 = 5 520 kg

    volume = connecte.get("/api/vie-courante/briefings/semaine").json()["sections"][0]

    assert volume["lignes"][0] == "10 séries · tonnage 5,5 t"


def test_un_bloc_programme_des_pompes_sans_charge_ni_pesee(connecte: TestClient) -> None:
    bloc = {
        "nom": "Volume",
        "type": "volume",
        "cycles": 2,
        "debut": (vie_courante.aujourdhui() - dt.timedelta(days=3)).isoformat(),
        "seances": [{"nom": "A", "exercices": [{"exercice": "pompes", "series": [3, 4], "reps": 12}]}],
    }
    assert connecte.post("/api/streetlifting/blocs", json=bloc).status_code == 201

    (proposition,) = connecte.get("/api/streetlifting/seance-du-jour").json()["propositions"]

    assert proposition["lest_kg"] == 0
    assert proposition["series"] == 3
    assert proposition["part_poids_du_corps"] == 0.69  # les kilos hissés comptent comme dans l'analyse
    assert not any("pesée" in j or "historique" in j for j in proposition["justifications"])


def test_pas_d_objectif_sur_un_exercice_au_poids_du_corps(connecte: TestClient) -> None:
    objectif = {"titre": "x", "exercice_id": POMPES, "valeur_cible_kg": 10, "date_cible": "2027-03-01"}
    assert connecte.post("/api/objectifs", json=objectif).status_code == 422


def test_le_renfo_reste_a_part(connecte: TestClient) -> None:
    corps = {"date": AUJOURDHUI, "series": [{"exercice_id": CURL, "reps": 10, "rpe": 8}]}
    assert connecte.post("/api/streetlifting/seances", json=corps).status_code == 422


@pytest.mark.parametrize(
    ("ecrit", "slug"),
    [
        ("Traction poids de corps", "traction-pdc"),
        ("tractions au poids du corps", "traction-pdc"),
        ("traction pdc", "traction-pdc"),
        ("traction-pdc", "traction-pdc"),
        ("Dips poids de corps", "dips-pdc"),
        ("muscle-up pdc", "muscle-up-pdc"),
        ("Squat au poids du corps", "squat-pdc"),
        ("Pompes", "pompes"),
        ("push up", "pompes"),
        ("Traction lestée", "traction"),
        ("Tractions", "traction"),
        ("Dips lestés", "dips"),
        ("Muscle-up lesté", "muscle-up"),
        ("squat", "squat"),
    ],
)
def test_l_import_distingue_lest_et_poids_du_corps(ecrit: str, slug: str) -> None:
    trouve = trouver_exercice(ecrit, COMMUNS)
    assert trouve is not None
    assert trouve.slug == slug
