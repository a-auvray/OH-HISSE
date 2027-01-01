"""Développé couché et soulevé de terre : le 1RM part de la charge à la barre, sans poids du corps."""

import datetime as dt
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.services import vie_courante
from tests.conftest import CURL, DEVELOPPE_COUCHE, DIPS, SOULEVE_DE_TERRE, TRACTION

# 5 reps à RPE 8 : effort 7, soit 83,75 % sur la courbe du développé (Nuzzo 2023) → 100 ÷ 0,8375 = 119,4 kg.
DEVELOPPE = {"exercice_id": DEVELOPPE_COUCHE, "reps": 5, "lest_kg": 100, "rpe": 8}
# 3 reps à RPE 8,5 : effort 4,5, entre 89,2 et 86,3 % → 87,75 % → 160 ÷ 0,8775 = 182,3 kg.
SOULEVE = {"exercice_id": SOULEVE_DE_TERRE, "reps": 3, "lest_kg": 160, "rpe": 8.5}
TRACTION_LESTEE = {"exercice_id": TRACTION, "reps": 5, "lest_kg": 20, "rpe": 8}


def poster(client: TestClient, series: list[dict[str, Any]], date: str = "2026-11-16") -> dict[str, Any]:
    reponse = client.post("/api/streetlifting/seances", json={"date": date, "series": series})
    assert reponse.status_code == 201, reponse.text
    corps: dict[str, Any] = reponse.json()
    return corps


def peser(client: TestClient, kg: float, date: str = "2026-11-16") -> None:
    assert client.post("/api/vie-courante/pesees", json={"date": date, "poids_kg": kg}).status_code == 201


# --- 1RM et records ---------------------------------------------------------------------------------


def test_le_1rm_du_developpe_se_calcule_sans_pesee(connecte: TestClient) -> None:
    relue = poster(connecte, [DEVELOPPE])

    (record,) = relue["records"]
    assert record["exercice_id"] == DEVELOPPE_COUCHE
    assert record["e1rm_total_kg"] == pytest.approx(119.4, abs=0.05)
    assert record["e1rm_lest_kg"] == record["e1rm_total_kg"]  # rien à retrancher : pas de poids du corps
    assert record["charge_externe"] is True


def test_le_1rm_du_souleve_de_terre(connecte: TestClient) -> None:
    (record,) = poster(connecte, [SOULEVE])["records"]
    assert record["e1rm_total_kg"] == pytest.approx(182.3, abs=0.05)


def test_la_pesee_ne_change_pas_le_1rm_d_une_charge_externe(connecte: TestClient) -> None:
    sans = poster(connecte, [DEVELOPPE], "2026-11-15")["records"][0]["e1rm_total_kg"]
    peser(connecte, 75, "2026-11-01")
    avec = poster(connecte, [DEVELOPPE], "2026-11-16")["records"][0]["e1rm_total_kg"]
    assert sans == avec


def test_une_traction_lestee_a_toujours_besoin_de_la_pesee(connecte: TestClient) -> None:
    relue = poster(connecte, [TRACTION_LESTEE, DEVELOPPE])

    assert [r["exercice_id"] for r in relue["records"]] == [DEVELOPPE_COUCHE]  # pas de record aux tractions

    peser(connecte, 75)
    relue = poster(connecte, [TRACTION_LESTEE, DEVELOPPE], "2026-11-17")
    traction = next(r for r in relue["records"] if r["exercice_id"] == TRACTION)
    assert traction["e1rm_lest_kg"] == pytest.approx(42.1, abs=0.1)  # exemple du CDC, inchangé
    assert traction["charge_externe"] is False


def test_un_backoff_ne_compte_jamais_au_developpe(connecte: TestClient) -> None:
    seul = poster(connecte, [DEVELOPPE], "2026-11-15")["records"][0]["e1rm_total_kg"]
    leger = {**DEVELOPPE, "reps": 12, "lest_kg": 140, "rpe": 6, "type_serie": "backoff"}

    relue = poster(connecte, [DEVELOPPE, leger], "2026-11-16")

    assert relue["records"][0]["e1rm_total_kg"] == seul


# --- Courbes ------------------------------------------------------------------------------------------


def test_la_courbe_du_developpe_n_ajoute_pas_le_poids_du_corps(connecte: TestClient) -> None:
    peser(connecte, 75)
    poster(connecte, [DEVELOPPE, DEVELOPPE])

    (point,) = connecte.get(f"/api/streetlifting/evolution/{DEVELOPPE_COUCHE}").json()

    assert point["e1rm_lest_kg"] == point["e1rm_total_kg"]
    assert point["tonnage_kg"] == 1000  # 2 séries × 5 reps × 100 kg, sans les 75 kg du corps
    assert point["poids_du_corps_kg"] is None
    assert point["charge_externe"] is True


def test_la_courbe_du_developpe_existe_sans_aucune_pesee(connecte: TestClient) -> None:
    poster(connecte, [DEVELOPPE])
    (point,) = connecte.get(f"/api/streetlifting/evolution/{DEVELOPPE_COUCHE}").json()
    assert point["e1rm_total_kg"] == pytest.approx(119.4, abs=0.05)


def test_le_tonnage_de_la_semaine_ne_compte_pas_le_poids_du_corps_au_developpe(connecte: TestClient) -> None:
    aujourdhui = vie_courante.aujourdhui().isoformat()
    peser(connecte, 75, aujourdhui)
    poster(connecte, [DEVELOPPE] * 4, aujourdhui)

    volume = connecte.get("/api/vie-courante/briefings/semaine").json()["sections"][0]

    assert volume["lignes"][0] == "4 séries · tonnage 2 t"  # 4 × 5 × 100 kg


# --- Objectifs ----------------------------------------------------------------------------------------


def objectif(exercice_id: int, cible: float) -> dict[str, Any]:
    return {
        "titre": "Cible",
        "exercice_id": exercice_id,
        "valeur_cible_kg": cible,
        "date_cible": (dt.date.today() + dt.timedelta(days=90)).isoformat(),
    }


def test_l_objectif_au_developpe_est_une_charge_a_la_barre(connecte: TestClient) -> None:
    poster(connecte, [DEVELOPPE], vie_courante.aujourdhui().isoformat())

    reponse = connecte.post("/api/objectifs", json=objectif(DEVELOPPE_COUCHE, 140))

    assert reponse.status_code == 201
    lu = reponse.json()
    assert lu["charge_externe"] is True
    assert lu["progression"]["e1rm_lest_kg"] == pytest.approx(119.4, abs=0.05)
    # Une seule estimation : c'est le départ, rien n'est encore parcouru.
    assert lu["progression"]["depart_kg"] == pytest.approx(119.4, abs=0.05)
    assert lu["progression"]["pourcentage"] == 0
    assert lu["progression"]["cible_atteinte"] is False


def test_une_charge_a_la_barre_de_zero_n_a_pas_de_sens(connecte: TestClient) -> None:
    reponse = connecte.post("/api/objectifs", json=objectif(SOULEVE_DE_TERRE, 0))
    assert reponse.status_code == 422
    assert "barre" in reponse.json()["detail"]


def test_le_poids_du_corps_reste_une_cible_valide_aux_tractions(connecte: TestClient) -> None:
    assert connecte.post("/api/objectifs", json=objectif(TRACTION, 0)).status_code == 201


def test_on_ne_vise_pas_un_1rm_sur_un_exercice_de_renfo(connecte: TestClient) -> None:
    assert connecte.post("/api/objectifs", json=objectif(CURL, 20)).status_code == 422


def test_la_cible_au_souleve_peut_depasser_300_kg(connecte: TestClient) -> None:
    assert connecte.post("/api/objectifs", json=objectif(SOULEVE_DE_TERRE, 320)).status_code == 201
    serie = {**SOULEVE, "lest_kg": 320}
    assert (
        connecte.post(
            "/api/streetlifting/seances", json={"date": "2026-11-16", "series": [serie]}
        ).status_code
        == 201
    )


# --- Import d'un bloc et séance du jour ---------------------------------------------------------------


def bloc(exercices: list[dict[str, Any]], **extra: Any) -> dict[str, Any]:
    return {
        "nom": "Force banc",
        "type": "force",
        "cycles": 4,
        "debut": (vie_courante.aujourdhui() - dt.timedelta(days=7)).isoformat(),
        "seances": [{"nom": "A", "exercices": exercices}],
        **extra,
    }


def test_un_bloc_peut_programmer_developpe_et_souleve_par_leur_nom(connecte: TestClient) -> None:
    exercices = [
        {"exercice": "Développé couché", "series": 3, "reps": 5},
        {"exercice": "Soulevé de terre", "series": 2, "reps": 3},
    ]

    reponse = connecte.post("/api/streetlifting/blocs", json=bloc(exercices))

    assert reponse.status_code == 201
    assert [e["exercice"] for e in reponse.json()["seances"][0]["exercices"]] == [
        "developpe-couche",
        "souleve-de-terre",
    ]


def test_l_isolation_se_programme_en_nombre_de_series(connecte: TestClient) -> None:
    reponse = connecte.post(
        "/api/streetlifting/blocs", json=bloc([{"exercice": "Curl", "series": 3, "reps": 10}])
    )
    assert reponse.status_code == 201
    [seance] = reponse.json()["seances"]
    assert seance["exercices"] == []
    assert [(r["exercice"], r["series"], r["reps"]) for r in seance["renfo"]] == [("curl", 3, 10)]
    du_jour = connecte.get("/api/streetlifting/seance-du-jour").json()
    assert [(r["exercice"], r["series"]) for r in du_jour["renfo"]] == [("Curl", 3)]


def test_l_objectif_d_un_bloc_au_developpe_porte_la_charge_a_la_barre(connecte: TestClient) -> None:
    visee = {"exercice": "développé couché", "valeur_cible_kg": 140, "date_cible": "2027-03-01"}
    corps = bloc([{"exercice": "developpe-couche", "series": 3, "reps": 5}], objectif=visee)

    reponse = connecte.post("/api/streetlifting/blocs", json=corps)

    assert reponse.status_code == 201
    (cree,) = connecte.get("/api/objectifs").json()
    assert cree["titre"] == "Développé couché à 140 kg"
    assert cree["charge_externe"] is True


def test_la_seance_du_jour_ne_demande_pas_de_pesee_pour_le_developpe(connecte: TestClient) -> None:
    connecte.post(
        "/api/streetlifting/blocs", json=bloc([{"exercice": "developpe-couche", "series": 3, "reps": 5}])
    )

    avant = connecte.get("/api/streetlifting/seance-du-jour").json()["propositions"][0]
    assert not any("pesée" in j for j in avant["justifications"])  # pas de pesée requise
    assert avant["lest_kg"] is None  # pas encore d'historique : la charge est à choisir
    assert avant["charge_externe"] is True

    # Six jours plus tôt : la récupération est terminée, la cible de RPE reste celle du bloc.
    poster(connecte, [DEVELOPPE] * 3, (vie_courante.aujourdhui() - dt.timedelta(days=6)).isoformat())

    apres = connecte.get("/api/streetlifting/seance-du-jour").json()["propositions"][0]
    assert apres["lest_kg"] == 100  # 123,3 kg de 1RM × 81,1 % (5 reps, RPE 8) : la charge de la barre
    assert apres["charge_externe"] is True


def test_la_seance_du_jour_demande_toujours_la_pesee_pour_les_tractions(connecte: TestClient) -> None:
    connecte.post("/api/streetlifting/blocs", json=bloc([{"exercice": "traction", "series": 3, "reps": 5}]))

    proposition = connecte.get("/api/streetlifting/seance-du-jour").json()["propositions"][0]

    assert any("pesée" in j for j in proposition["justifications"])
    assert proposition["charge_externe"] is False


def test_le_max_du_developpe_s_explique_sans_poids_du_corps(connecte: TestClient) -> None:
    poster(connecte, [DEVELOPPE], vie_courante.aujourdhui().isoformat())

    lu = connecte.get(f"/api/streetlifting/max/{DEVELOPPE_COUCHE}").json()

    assert lu["charge_externe"] is True
    assert lu["poids_du_corps_kg"] is None
    assert lu["courbe"] == "developpe"
    (serie,) = lu["series"]
    assert (serie["charge_soulevee_kg"], serie["effort"], serie["max_kg"]) == (100, 7, 119.4)
    assert lu["max_kg"] == pytest.approx(119.4, abs=0.05)
    assert lu["bas_kg"] < lu["max_kg"] < lu["haut_kg"]


def test_le_max_aux_tractions_ajoute_le_poids_du_corps(connecte: TestClient) -> None:
    peser(connecte, 75)
    poster(connecte, [TRACTION_LESTEE], vie_courante.aujourdhui().isoformat())

    lu = connecte.get(f"/api/streetlifting/max/{TRACTION}").json()

    assert (lu["poids_du_corps_kg"], lu["courbe"]) == (75, "generale")
    assert lu["series"][0]["charge_soulevee_kg"] == 95
    assert lu["max_kg"] == pytest.approx(95 / 0.811 - 75, abs=0.05)


def test_sans_serie_dure_il_n_y_a_pas_de_max_a_expliquer(connecte: TestClient) -> None:
    assert connecte.get(f"/api/streetlifting/max/{DEVELOPPE_COUCHE}").json() is None


def test_des_series_trop_longues_montrent_le_reel_sans_max(connecte: TestClient) -> None:
    peser(connecte, 77)
    dips = {"exercice_id": DIPS, "reps": 12, "lest_kg": 15, "rpe": 7}
    seance = poster(connecte, [dips])

    lu = connecte.get(f"/api/streetlifting/max/{DIPS}").json()

    assert seance["records"] == []
    assert lu == {
        "charge_externe": False,
        "reel_kg": 15,
        "reel_reps": 12,
        "reel_date": "2026-11-16",
        "reel_methode": None,
        "reel_coupee": None,
        "effort_max": 10,
        "rpe_min": 7,
    }
