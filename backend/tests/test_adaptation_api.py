"""Séances reconnues, suite du programme et objectif : de la base jusqu'à l'API."""

import datetime as dt
from typing import Any

from fastapi.testclient import TestClient

from app.services import vie_courante
from tests.conftest import TRACTION

AUJOURD_HUI = vie_courante.aujourdhui()


def dans(jours: int) -> str:
    return (AUJOURD_HUI + dt.timedelta(days=jours)).isoformat()


def prevue(jours: int, charge: float | None = 20, **extra: Any) -> dict[str, Any]:
    ligne = {"exercice": "traction", "series": 3, "reps": 5, "rpe_cible": 8, "charge_kg": charge}
    return {"nom": f"Séance {jours}", "date": dans(jours), "exercices": [ligne], **extra}


def importer(client: TestClient, *seances: dict[str, Any], **extra: Any) -> dict[str, Any]:
    corps = {
        "nom": "Pic",
        "type": "force",
        "cycles": 1,
        "debut": dans(-20),
        "seances": list(seances),
        **extra,
    }
    reponse = client.post("/api/streetlifting/blocs", json=corps)
    assert reponse.status_code == 201, reponse.text
    lu: dict[str, Any] = reponse.json()
    return lu


def faire(client: TestClient, jours: int, rpe: float, lest: float = 20, **extra: Any) -> dict[str, Any]:
    series = [{"exercice_id": TRACTION, "reps": 5, "lest_kg": lest, "rpe": rpe}] * 3
    reponse = client.post("/api/streetlifting/seances", json={"date": dans(jours), "series": series, **extra})
    assert reponse.status_code == 201, reponse.text
    lue: dict[str, Any] = reponse.json()
    return lue


def peser(client: TestClient) -> None:
    client.post("/api/vie-courante/pesees", json={"date": dans(-15), "poids_kg": 77})


def le_bloc(client: TestClient) -> dict[str, Any]:
    lu: dict[str, Any] = client.get("/api/streetlifting/blocs").json()[0]
    return lu


def du_jour(client: TestClient) -> dict[str, Any]:
    lue: dict[str, Any] = client.get("/api/streetlifting/seance-du-jour").json()
    return lue


def planning(client: TestClient) -> list[dict[str, Any]]:
    liste: list[dict[str, Any]] = client.get(
        "/api/streetlifting/planning", params={"debut": dans(0), "fin": dans(60)}
    ).json()
    return liste


def test_une_seance_saisie_a_la_main_est_reconnue(connecte: TestClient) -> None:
    bloc = importer(connecte, prevue(-5), prevue(3))
    lue = faire(connecte, -4, 8)

    assert lue["programme"] == {
        "bloc_id": bloc["id"],
        "bloc": "Pic",
        "rang_modele": 0,
        "titre": "Traction 3×5",
        "date": dans(-5),
        "date_fin": None,
        "automatique": True,
    }
    assert lue["bloc_id"] is None  # rien n'est écrit à ta place
    apres = le_bloc(connecte)
    assert (apres["seances_realisees"], apres["faites"]) == (
        1,
        [{"rang_modele": 0, "seance_id": lue["id"], "date": dans(-4)}],
    )
    assert du_jour(connecte)["bloc"]["numero"] == 2


def test_hors_programme_ou_une_autre_seance_se_choisissent(connecte: TestClient) -> None:
    bloc = importer(connecte, prevue(-5), prevue(3))
    lue = faire(connecte, -5, 8)
    chemin = f"/api/streetlifting/seances/{lue['id']}"
    corps = {"date": lue["date"], "series": [{"exercice_id": TRACTION, "reps": 5, "lest_kg": 20}]}

    dehors = connecte.put(chemin, json={**corps, "hors_programme": True}).json()
    ailleurs = connecte.put(chemin, json={**corps, "bloc_id": bloc["id"], "rang_modele": 1}).json()
    contradiction = connecte.put(chemin, json={**corps, "bloc_id": bloc["id"], "hors_programme": True})

    assert (dehors["programme"], dehors["hors_programme"]) == (None, True)
    assert (ailleurs["programme"]["rang_modele"], ailleurs["programme"]["automatique"]) == (1, False)
    assert contradiction.status_code == 422


def test_une_seance_dure_se_surveille_deux_changent_la_suite(connecte: TestClient) -> None:
    peser(connecte)
    importer(connecte, prevue(-9), prevue(-5), prevue(2), prevue(6))

    faire(connecte, -9, 10)
    surveille = le_bloc(connecte)["adaptations"]
    assert planning(connecte)[0]["exercices"][0]["charge_kg"] == 20
    assert "une seule ne suffit pas" in du_jour(connecte)["propositions"][0]["justifications"][1]

    faire(connecte, -5, 10)
    [demain, ensuite] = planning(connecte)

    assert "une seule ne suffit pas" in surveille[0]
    for seance in (demain, ensuite):
        assert (seance["exercices"][0]["charge_kg"], seance["exercices"][0]["charge_ecrite_kg"]) == (15, 20)
        assert seance["adaptations"][0].startswith("5 % de moins que ton programme : 2 séances plus dures")
    [proposition] = du_jour(connecte)["propositions"]
    assert (proposition["lest_kg"], proposition["charge_ecrite_kg"]) == (15, 20)
    assert proposition["justifications"][1] == "Ton programme écrivait +20 kg"
    assert le_bloc(connecte)["adaptations"][0].startswith("Traction lestée : 5 % de moins")
    # Le programme enregistré, lui, n'a pas changé.
    assert [s["exercices"][0]["charge_kg"] for s in le_bloc(connecte)["seances"]] == [20] * 4


def test_corriger_une_seance_corrige_la_suite(connecte: TestClient) -> None:
    peser(connecte)
    importer(connecte, prevue(-9), prevue(-5), prevue(2))
    faire(connecte, -9, 10)
    dure = faire(connecte, -5, 10)
    assert planning(connecte)[0]["exercices"][0]["charge_kg"] == 15

    connecte.delete(f"/api/streetlifting/seances/{dure['id']}")

    assert planning(connecte)[0]["exercices"][0]["charge_kg"] == 20


def test_ce_qui_explique_une_seance_dure(connecte: TestClient) -> None:
    peser(connecte)
    importer(connecte, prevue(-9), prevue(-5), prevue(2))
    connecte.put(f"/api/vie-courante/nuits/{dans(-9)}", json={"heures": 4.5})
    faire(connecte, -9, 10)
    assert "après une nuit de 4,5 h" in le_bloc(connecte)["adaptations"][0]

    faire(connecte, -5, 10, ressenti=3)

    # Deux séances dures, mais expliquées toutes les deux : on ne touche à rien.
    assert "un jour sans (3/10 de ressenti)" in le_bloc(connecte)["adaptations"][0]
    assert planning(connecte)[0]["exercices"][0]["charge_kg"] == 20


def test_pas_encore_recupere_explique_aussi(connecte: TestClient) -> None:
    peser(connecte)
    importer(connecte, prevue(-5), prevue(2))
    tres_dure = [{"exercice_id": TRACTION, "reps": 8, "lest_kg": 10, "echec": True}] * 10
    connecte.post(
        "/api/streetlifting/seances", json={"date": dans(-6), "series": tres_dure, "hors_programme": True}
    )
    faire(connecte, -5, 10)

    assert "sans récupération complète" in le_bloc(connecte)["adaptations"][0]


def test_une_nuit_courte_n_allege_que_le_jour_meme(connecte: TestClient) -> None:
    peser(connecte)
    importer(connecte, prevue(0), prevue(4))
    faire(connecte, -8, 8, hors_programme=True)
    connecte.put(f"/api/vie-courante/nuits/{dans(0)}", json={"heures": 4})

    [proposition] = du_jour(connecte)["propositions"]

    assert (proposition["lest_kg"], proposition["charge_ecrite_kg"]) == (17.5, 20)
    assert proposition["justifications"][0] == "2 % de moins aujourd'hui seulement : nuit courte"
    assert [p["exercices"][0]["charge_kg"] for p in planning(connecte)] == [20, 20]


def test_un_test_garde_ses_charges_apres_une_nuit_courte(connecte: TestClient) -> None:
    peser(connecte)
    single = {"exercice": "traction", "series": 1, "reps": 1, "rpe_cible": 9, "charge_kg": 45}
    importer(connecte, {"nom": "Test", "date": dans(0), "type_seance": "test", "exercices": [single]})
    connecte.put(f"/api/vie-courante/nuits/{dans(0)}", json={"heures": 4})

    assert du_jour(connecte)["propositions"][0]["lest_kg"] == 45


def test_apres_une_coupure_seule_la_reprise_est_allegee(connecte: TestClient) -> None:
    peser(connecte)
    importer(connecte, prevue(0), prevue(4))
    faire(connecte, -14, 8, hors_programme=True)

    reprise, ensuite = planning(connecte)

    assert (reprise["exercices"][0]["charge_kg"], ensuite["exercices"][0]["charge_kg"]) == (17.5, 20)
    assert reprise["adaptations"] == ["Reprise après 14 jours sans ce mouvement : 2,5 % de moins"]


def test_une_charge_laissee_a_l_appli_est_jugee_sur_ce_qu_elle_proposait(connecte: TestClient) -> None:
    peser(connecte)
    importer(connecte, prevue(-9, None), prevue(-5, None), prevue(2, None))
    for jours in (-9, -5):
        demande = {"reps_prevues": 5, "lest_prevu_kg": 20, "rpe_cible": 8}
        series = [{"exercice_id": TRACTION, "reps": 5, "lest_kg": 20, "rpe": 10, **demande}] * 3
        connecte.post("/api/streetlifting/seances", json={"date": dans(jours), "series": series})

    # La charge suivante n'est pas écrite : c'est toujours l'auto-régulation qui la calcule.
    assert planning(connecte)[0]["exercices"][0]["charge_kg"] is None
    assert "2 séances plus dures que prévu" in le_bloc(connecte)["adaptations"][0]


def test_l_objectif_est_revu_sans_etre_modifie(connecte: TestClient) -> None:
    peser(connecte)
    voulu = {"exercice": "traction", "valeur_cible_kg": 45, "date_cible": dans(14)}
    importer(connecte, prevue(-9), prevue(-5), prevue(2), objectifs=[voulu])
    faire(connecte, -9, 10)
    [avant] = connecte.get("/api/objectifs").json()
    faire(connecte, -5, 10)
    [apres] = connecte.get("/api/objectifs").json()

    assert avant["revision"] is None
    assert apres["valeur_cible_kg"] == 45
    # 97 kg soulevés cinq fois à la limite : 112,4 kg en tout, soit +35,4 kg ; deux semaines de plus.
    assert (apres["revision"]["cible_kg"], apres["revision"]["niveau_kg"]) == (36.25, 35.4)
    assert apres["revision"]["raison"] == (
        "2 séances plus dures que prévu : ton niveau actuel est estimé à +35,4 kg, et il reste 14 jours"
    )


def test_un_objectif_sans_programme_commence_n_est_pas_revu(connecte: TestClient) -> None:
    voulu = {"exercice": "traction", "valeur_cible_kg": 45, "date_cible": dans(30)}
    importer(connecte, prevue(9), objectifs=[voulu], debut=dans(5))
    assert connecte.get("/api/objectifs").json()[0]["revision"] is None


def test_plus_facile_que_prevu_l_objectif_monte(connecte: TestClient) -> None:
    peser(connecte)
    voulu = {"exercice": "traction", "valeur_cible_kg": 30, "date_cible": dans(1)}
    importer(connecte, prevue(-13, 25), prevue(-9, 25), prevue(-5, 25), prevue(2, 25), objectifs=[voulu])
    for jours in (-13, -9):
        faire(connecte, jours, 7, 30)

    [objectif] = connecte.get("/api/objectifs").json()

    assert objectif["revision"]["sens"] == "hausse"
    assert objectif["revision"]["cible_kg"] == 35  # 5 % au plus sur la charge totale
    assert objectif["revision"]["raison"].endswith("et il reste 1 jour")


def test_un_programme_dont_toutes_les_dates_sont_passees_est_fini(connecte: TestClient) -> None:
    importer(connecte, prevue(-9), prevue(-5))
    assert le_bloc(connecte)["actif"] is False
    assert du_jour(connecte)["bloc"] is None


def test_une_seance_n_est_reconnue_que_par_un_programme(connecte: TestClient) -> None:
    importer(connecte, prevue(-5), prevue(3))
    importer(connecte, prevue(-5), prevue(3), nom="Récent", debut=dans(-10))

    assert faire(connecte, -5, 8)["programme"]["bloc"] == "Récent"
    assert [b["seances_realisees"] for b in connecte.get("/api/streetlifting/blocs").json()] == [1, 0]
