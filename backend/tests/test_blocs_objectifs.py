import json
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.conftest import DIPS, TRACTION

EXEMPLE = Path(__file__).parents[2] / "docs" / "exemples" / "bloc-force.json"
JOUR = "2026-11-18"


def bloc(**extra: Any) -> dict[str, Any]:
    return {
        "nom": "Force test",
        "type": "force",
        "cycles": 2,
        "debut": "2026-11-01",
        "seances": [
            {"nom": "A", "exercices": [{"exercice": "traction", "series": [3, 5], "reps": 5}]},
            {"nom": "B", "exercices": [{"exercice": "dips", "series": 4, "reps": 8, "rpe_cible": 7}]},
        ],
        **extra,
    }


def realiser(client: TestClient, bloc_id: int, rang: int, date: str, rpe: float = 8) -> None:
    exercice = TRACTION if rang == 0 else DIPS
    reps = 5 if rang == 0 else 8
    series = [{"exercice_id": exercice, "reps": reps, "lest_kg": 20, "rpe": rpe} for _ in range(4)]
    corps = {"date": date, "bloc_id": bloc_id, "rang_modele": rang, "series": series}
    assert client.post("/api/streetlifting/seances", json=corps).status_code == 201


def du_jour(client: TestClient) -> dict[str, Any]:
    reponse = client.get("/api/streetlifting/seance-du-jour", params={"jour": JOUR})
    assert reponse.status_code == 200
    resultat: dict[str, Any] = reponse.json()
    return resultat


# --- Import ------------------------------------------------------------------------


def test_l_exemple_de_la_documentation_s_importe(connecte: TestClient) -> None:
    reponse = connecte.post("/api/streetlifting/blocs", json=json.loads(EXEMPLE.read_text(encoding="utf-8")))

    assert reponse.status_code == 201
    assert reponse.json()["seances_total"] == 18  # 3 séances × 6 cycles


def test_l_exemple_a_plusieurs_objectifs_s_importe_tel_quel(connecte: TestClient) -> None:
    fichier = EXEMPLE.with_name("programme-plusieurs-objectifs.json")
    texte = fichier.read_text(encoding="utf-8")

    apercu = connecte.post("/api/streetlifting/blocs/import/apercu", json={"texte": texte}).json()
    reponse = connecte.post("/api/streetlifting/blocs", json=apercu["blocs"][0]["bloc"])

    assert (apercu["erreurs"], apercu["avertissements"]) == ([], [])
    assert apercu["blocs"][0]["erreurs"] == []
    assert reponse.status_code == 201
    lu = reponse.json()
    assert (len(lu["objectifs_ids"]), lu["seances_total"]) == (3, 9)
    assert lu["seances"][-1]["titre"] == "Test 1RM Traction"
    assert [o["blocs"][0]["id"] for o in connecte.get("/api/objectifs").json()] == [lu["id"]] * 3
    # Le même fichier, envoyé sans passer par l'aperçu, est déjà au format exact.
    assert connecte.post("/api/streetlifting/blocs", json=json.loads(texte)).status_code == 201


def _objectif(client: TestClient, exercice: int, cible: float) -> int:
    corps = {
        "titre": f"{exercice} à {cible}",
        "exercice_id": exercice,
        "valeur_cible_kg": cible,
        "date_cible": "2027-03-01",
    }
    reponse = client.post("/api/objectifs", json=corps)
    assert reponse.status_code == 201
    return int(reponse.json()["id"])


def test_un_bloc_porte_un_objectif_par_mouvement(connecte: TestClient) -> None:
    tirage, tirage_bis = _objectif(connecte, TRACTION, 50), _objectif(connecte, TRACTION, 60)
    poussee = _objectif(connecte, DIPS, 70)
    chemin = f"/api/streetlifting/blocs/{connecte.post('/api/streetlifting/blocs', json=bloc()).json()['id']}"

    deux = connecte.patch(chemin, json={"objectifs_ids": [tirage, poussee]})
    refus = connecte.patch(chemin, json={"objectifs_ids": [tirage, tirage_bis]})
    un = connecte.patch(chemin, json={"objectifs_ids": [poussee]})

    assert deux.json()["objectifs_ids"] == [tirage, poussee]
    assert refus.status_code == 422
    assert "Un seul objectif par mouvement" in refus.json()["detail"]
    assert un.json()["objectifs_ids"] == [poussee]
    # Supprimer l'objectif détache le bloc sans l'effacer ; supprimer le bloc garde l'objectif.
    connecte.delete(f"/api/objectifs/{poussee}")
    assert connecte.get("/api/streetlifting/blocs").json()[0]["objectifs_ids"] == []
    connecte.patch(chemin, json={"objectifs_ids": [tirage]})
    assert connecte.delete(chemin).status_code == 204
    assert tirage in [o["id"] for o in connecte.get("/api/objectifs").json()]


def test_l_objectif_choisi_remplace_celui_du_texte_pour_ce_mouvement_seulement(connecte: TestClient) -> None:
    choisi = _objectif(connecte, TRACTION, 50)
    ecrits = [
        {"exercice": "traction", "valeur_cible_kg": 80, "date_cible": "2027-03-01"},
        {"exercice": "dips", "valeur_cible_kg": 70, "date_cible": "2027-03-01"},
    ]

    lu = connecte.post("/api/streetlifting/blocs", json=bloc(objectifs=ecrits, objectif_id=choisi)).json()

    assert lu["objectifs_ids"][0] == choisi
    assert (len(lu["objectifs_ids"]), lu["objectifs_crees"]) == (2, ["Dips lestés : +70 kg"])


def test_une_serie_de_quinze_au_lest_ne_plante_pas(connecte: TestClient) -> None:
    connecte.post("/api/vie-courante/pesees", json={"date": "2026-11-02", "poids_kg": 77})
    longue = [{"nom": "A", "exercices": [{"exercice": "traction", "series": 3, "reps": 15}]}]
    cree = connecte.post("/api/streetlifting/blocs", json=bloc(seances=longue)).json()
    realiser(connecte, cree["id"], 0, "2026-11-10")

    [proposition] = du_jour(connecte)["propositions"]

    # Rien de comparable n'a été fait : c'est à toi de choisir, aucun calcul inventé.
    assert (proposition["reps"], proposition["lest_kg"]) == (15, None)


@pytest.mark.parametrize(
    ("modification", "message"),
    [
        ({"type": "endurance"}, None),
        ({"cycles": 0}, None),
        ({"seances": []}, None),
        (
            {"seances": [{"nom": "A", "exercices": [{"exercice": "planche", "series": 3, "reps": 5}]}]},
            "planche",
        ),
        ({"seances": [{"nom": "A", "exercices": [{"exercice": "dips", "series": [5, 3], "reps": 5}]}]}, None),
        ({"seances": [{"nom": "A", "exercices": [{"exercice": "dips", "series": 3, "reps": 150}]}]}, None),
    ],
)
def test_un_bloc_invalide_est_refuse(
    connecte: TestClient, modification: dict[str, Any], message: str | None
) -> None:
    reponse = connecte.post("/api/streetlifting/blocs", json=bloc(**modification))

    assert reponse.status_code == 422
    if message:
        assert message in reponse.json()["detail"]


# --- Séance du jour ----------------------------------------------------------------------


def test_sans_bloc_un_message_invite_a_en_importer_un(connecte: TestClient) -> None:
    seance = du_jour(connecte)

    assert seance["bloc"] is None
    assert "importe un bloc" in seance["message"]


def test_sans_pesee_le_programme_s_affiche_sans_charge(connecte: TestClient) -> None:
    connecte.post("/api/streetlifting/blocs", json=bloc())

    proposition = du_jour(connecte)["propositions"][0]

    assert proposition["lest_kg"] is None
    assert "pesée" in proposition["justifications"][0]


def test_la_suite_du_bloc_avance_a_chaque_seance_realisee(connecte: TestClient) -> None:
    identifiant = connecte.post("/api/streetlifting/blocs", json=bloc()).json()["id"]
    connecte.post("/api/vie-courante/pesees", json={"date": "2026-11-02", "poids_kg": 75})

    premiere = du_jour(connecte)
    assert (premiere["consigne"], premiere["bloc"]["numero"]) == ("A", 1)
    assert premiere["nom"] == "Traction 3–5×5"  # le titre court, calculé
    assert premiere["propositions"][0]["lest_kg"] is None  # pas encore d'historique

    realiser(connecte, identifiant, 0, "2026-11-08", rpe=7)
    deuxieme = du_jour(connecte)
    assert (deuxieme["consigne"], deuxieme["bloc"]["numero"]) == ("B", 2)

    realiser(connecte, identifiant, 1, "2026-11-10")
    troisieme = du_jour(connecte)
    assert troisieme["consigne"] == "A"  # deuxième cycle
    traction = troisieme["propositions"][0]
    assert traction["lest_kg"] == 22.5  # RPE 7 la dernière fois : la charge monte
    assert traction["series"] == 5
    assert traction["justifications"][0] == "2,5 kg de plus : la dernière fois était facile (effort 7/10)"


def test_un_bloc_termine_n_est_plus_actif(connecte: TestClient) -> None:
    identifiant = connecte.post("/api/streetlifting/blocs", json=bloc(cycles=1)).json()["id"]
    realiser(connecte, identifiant, 0, "2026-11-03")
    realiser(connecte, identifiant, 1, "2026-11-05")

    assert du_jour(connecte)["bloc"] is None
    assert connecte.get("/api/streetlifting/blocs").json()[0]["actif"] is False


def test_un_bloc_futur_n_est_pas_encore_actif(connecte: TestClient) -> None:
    connecte.post("/api/streetlifting/blocs", json=bloc(debut="2026-12-01"))

    assert du_jour(connecte)["bloc"] is None


def test_supprimer_un_bloc_garde_ses_seances(connecte: TestClient) -> None:
    identifiant = connecte.post("/api/streetlifting/blocs", json=bloc()).json()["id"]
    realiser(connecte, identifiant, 0, "2026-11-03")

    connecte.delete(f"/api/streetlifting/blocs/{identifiant}")

    seances = connecte.get("/api/streetlifting/seances").json()
    assert len(seances) == 1
    assert seances[0]["bloc_id"] is None


# --- Objectifs ------------------------------------------------------------------------


def objectif(**extra: Any) -> dict[str, Any]:
    return {
        "titre": "55 kg aux tractions",
        "exercice_id": TRACTION,
        "valeur_cible_kg": 55,
        "date_cible": "2026-12-31",
        **extra,
    }


def test_progression_vers_la_cible(connecte: TestClient) -> None:
    connecte.post("/api/vie-courante/pesees", json={"date": "2026-11-02", "poids_kg": 75})
    debut = [{"exercice_id": TRACTION, "reps": 5, "lest_kg": 10, "rpe": 8}]
    connecte.post("/api/streetlifting/seances", json={"date": "2026-11-09", "series": debut})
    series = [{"exercice_id": TRACTION, "reps": 5, "lest_kg": 20, "rpe": 8}]
    connecte.post("/api/streetlifting/seances", json={"date": "2026-11-16", "series": series})

    lu = connecte.post("/api/objectifs", json=objectif()).json()

    assert lu["exercice"] == "Traction lestée"
    assert lu["progression"]["e1rm_lest_kg"] == pytest.approx(42.1, abs=0.1)
    # Du premier max connu (+29,8 kg) à la cible, et non de zéro.
    assert lu["progression"]["depart_kg"] == pytest.approx(29.8, abs=0.1)
    assert lu["progression"]["pourcentage"] == pytest.approx(49, abs=0.5)
    assert lu["progression"]["cible_atteinte"] is False
    assert lu["statut"] == "en_cours"


def test_un_seul_objectif_principal(connecte: TestClient) -> None:
    premier = connecte.post("/api/objectifs", json=objectif(principal=True)).json()
    connecte.post("/api/objectifs", json=objectif(titre="Dips 60 kg", exercice_id=DIPS, principal=True))

    objectifs = {o["id"]: o for o in connecte.get("/api/objectifs").json()}

    assert objectifs[premier["id"]]["principal"] is False
    assert sum(o["principal"] for o in objectifs.values()) == 1


def test_un_bloc_rattache_apparait_sur_l_objectif(connecte: TestClient) -> None:
    identifiant = connecte.post("/api/objectifs", json=objectif()).json()["id"]
    connecte.post("/api/streetlifting/blocs", json=bloc(objectif_id=identifiant))

    lu = connecte.get("/api/objectifs").json()[0]

    assert [b["nom"] for b in lu["blocs"]] == ["Force test"]


def test_marquer_un_objectif_atteint(connecte: TestClient) -> None:
    identifiant = connecte.post("/api/objectifs", json=objectif()).json()["id"]

    lu = connecte.patch(f"/api/objectifs/{identifiant}/statut", json={"statut": "atteint"}).json()

    assert lu["statut"] == "atteint"


def test_les_objectifs_des_autres_sont_invisibles(connecte: TestClient) -> None:
    identifiant = connecte.post("/api/objectifs", json=objectif()).json()["id"]

    connecte.cookies.clear()
    connecte.post("/api/auth/demo")

    assert identifiant not in {e["id"] for e in connecte.get("/api/objectifs").json()}
    assert connecte.delete(f"/api/objectifs/{identifiant}").status_code == 404
    assert connecte.post("/api/streetlifting/blocs", json=bloc(objectif_id=identifiant)).status_code == 404
