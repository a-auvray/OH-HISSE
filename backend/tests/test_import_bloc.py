"""Import d'un bloc : exercices reconnus par leur nom, séries en texte, objectif créé depuis le JSON."""

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.services.blocs import resoudre_exercice
from tests.conftest import EXERCICES_DE_BASE

CONNUS = {"traction": (1, "Tractions"), "dips": (2, "Dips"), "muscle-up": (3, "Muscle-up")}

OBJECTIF = {"exercice": "traction", "valeur_cible_kg": 55, "date_cible": "2027-02-15"}


def bloc(**extra: Any) -> dict[str, Any]:
    return {
        "nom": "Force test",
        "type": "force",
        "cycles": 2,
        "debut": "2026-11-01",
        "seances": [{"nom": "A", "exercices": [{"exercice": "traction", "series": 3, "reps": 5}]}],
        **extra,
    }


def objectifs(client: TestClient) -> list[dict[str, Any]]:
    reponse = client.get("/api/objectifs")
    assert reponse.status_code == 200
    liste: list[dict[str, Any]] = reponse.json()
    return liste


# --- Reconnaissance des exercices ----------------------------------------------------


@pytest.mark.parametrize(
    ("ecrit", "slug"),
    [
        ("traction", "traction"),
        ("Tractions", "traction"),
        ("TRACTION", "traction"),
        ("dips", "dips"),
        ("Dip", "dips"),
        ("muscle-up", "muscle-up"),
        ("Muscle up", "muscle-up"),
        ("muscle_ups", "muscle-up"),
    ],
)
def test_un_exercice_se_reconnait_a_son_nom(ecrit: str, slug: str) -> None:
    assert resoudre_exercice(ecrit, CONNUS) == slug


# Tous les exercices communs, comme la migration les crée.
COMMUNS = {slug: (i, nom) for i, (slug, nom, _, _) in enumerate(EXERCICES_DE_BASE, start=1)}


@pytest.mark.parametrize(
    ("ecrit", "slug"),
    [
        ("developpe-couche", "developpe-couche"),
        ("Développé couché", "developpe-couche"),
        ("developpe couche", "developpe-couche"),
        ("DEVELOPPE_COUCHE", "developpe-couche"),
        ("souleve-de-terre", "souleve-de-terre"),
        ("Soulevé de terre", "souleve-de-terre"),
        ("souleve de terre", "souleve-de-terre"),
        ("Squats", "squat"),
        ("Curl", "curl"),
        ("Élévations latérales", "elevations-laterales"),
        ("elevations frontales", "elevations-frontales"),
        ("Extension triceps", "extension-triceps"),
    ],
)
def test_les_nouveaux_exercices_se_reconnaissent_a_leur_nom(ecrit: str, slug: str) -> None:
    assert resoudre_exercice(ecrit, COMMUNS) == slug


def test_un_exercice_inconnu_n_est_pas_devine() -> None:
    assert resoudre_exercice("planche", COMMUNS) is None


def test_le_programme_garde_les_identifiants_meme_si_le_nom_est_ecrit_autrement(connecte: TestClient) -> None:
    corps = bloc(seances=[{"nom": "A", "exercices": [{"exercice": "Muscle up", "series": 3, "reps": 1}]}])

    reponse = connecte.post("/api/streetlifting/blocs", json=corps)

    assert reponse.status_code == 201
    assert reponse.json()["seances"][0]["exercices"][0]["exercice"] == "muscle-up"


# --- Séries écrites en texte ---------------------------------------------------------


@pytest.mark.parametrize(
    ("ecrit", "attendu"),
    [("4", 4), ("3-5", [3, 5]), ("3–5", [3, 5]), ("3 à 5", [3, 5]), (4, 4), ([2, 4], [2, 4])],
)
def test_les_series_s_ecrivent_comme_on_veut(connecte: TestClient, ecrit: object, attendu: object) -> None:
    corps = bloc(seances=[{"nom": "A", "exercices": [{"exercice": "traction", "series": ecrit, "reps": 5}]}])

    reponse = connecte.post("/api/streetlifting/blocs", json=corps)

    assert reponse.status_code == 201
    assert reponse.json()["seances"][0]["exercices"][0]["series"] == attendu


def test_des_series_illisibles_sont_refusees(connecte: TestClient) -> None:
    corps = bloc(
        seances=[{"nom": "A", "exercices": [{"exercice": "traction", "series": "beaucoup", "reps": 5}]}]
    )

    assert connecte.post("/api/streetlifting/blocs", json=corps).status_code == 422


# --- Objectif créé depuis le JSON ----------------------------------------------------


def test_l_objectif_du_json_est_cree_et_rattache(connecte: TestClient) -> None:
    reponse = connecte.post("/api/streetlifting/blocs", json=bloc(objectif=OBJECTIF))

    assert reponse.status_code == 201
    lu = reponse.json()
    assert lu["objectifs_crees"] == ["Traction lestée : +55 kg"]
    [objectif] = objectifs(connecte)
    assert lu["objectifs_ids"] == [objectif["id"]]
    assert objectif["titre"] == "Traction lestée : +55 kg"
    assert objectif["exercice"] == "Traction lestée"
    assert objectif["valeur_cible_kg"] == 55
    assert objectif["date_cible"] == "2027-02-15"
    assert objectif["statut"] == "en_cours"
    assert objectif["blocs"][0]["id"] == lu["id"]


def test_le_premier_objectif_devient_le_principal(connecte: TestClient) -> None:
    connecte.post("/api/streetlifting/blocs", json=bloc(objectif=OBJECTIF))

    assert objectifs(connecte)[0]["principal"] is True


def test_un_objectif_ne_prend_pas_la_place_du_principal_sans_le_dire(connecte: TestClient) -> None:
    connecte.post("/api/streetlifting/blocs", json=bloc(objectif=OBJECTIF))
    autre = {"exercice": "dips", "valeur_cible_kg": 70, "date_cible": "2027-03-01"}

    connecte.post("/api/streetlifting/blocs", json=bloc(nom="Second", objectif=autre))

    par_titre = {o["titre"]: o for o in objectifs(connecte)}
    assert par_titre["Traction lestée : +55 kg"]["principal"] is True
    assert par_titre["Dips lestés : +70 kg"]["principal"] is False


def test_un_objectif_peut_demander_a_etre_le_principal(connecte: TestClient) -> None:
    connecte.post("/api/streetlifting/blocs", json=bloc(objectif=OBJECTIF))
    autre = {"exercice": "dips", "valeur_cible_kg": 70, "date_cible": "2027-03-01", "principal": True}

    connecte.post("/api/streetlifting/blocs", json=bloc(nom="Second", objectif=autre))

    par_titre = {o["titre"]: o for o in objectifs(connecte)}
    assert par_titre["Dips lestés : +70 kg"]["principal"] is True
    assert par_titre["Traction lestée : +55 kg"]["principal"] is False


def test_le_titre_peut_etre_donne(connecte: TestClient) -> None:
    objectif = {**OBJECTIF, "titre": "Mon cap des 55"}

    reponse = connecte.post("/api/streetlifting/blocs", json=bloc(objectif=objectif))

    assert reponse.json()["objectifs_crees"] == ["Mon cap des 55"]


def test_une_cible_au_poids_du_corps_a_un_titre_lisible(connecte: TestClient) -> None:
    objectif = {"exercice": "Dips", "valeur_cible_kg": 0, "date_cible": "2027-03-01"}

    reponse = connecte.post("/api/streetlifting/blocs", json=bloc(objectif=objectif))

    assert reponse.json()["objectifs_crees"] == ["Dips lestés : au poids du corps"]


def test_un_objectif_deja_present_est_retrouve_pas_duplique(connecte: TestClient) -> None:
    premier = connecte.post("/api/streetlifting/blocs", json=bloc(objectif=OBJECTIF)).json()

    second = connecte.post("/api/streetlifting/blocs", json=bloc(nom="Suite", objectif=OBJECTIF)).json()

    assert (second["objectifs_crees"], second["objectifs_retrouves"]) == ([], ["Traction lestée : +55 kg"])
    assert second["objectifs_ids"] == premier["objectifs_ids"]
    assert len(objectifs(connecte)) == 1


def test_un_objectif_de_meme_titre_est_retrouve(connecte: TestClient) -> None:
    premier = connecte.post("/api/streetlifting/blocs", json=bloc(objectif=OBJECTIF)).json()
    # Même titre, autre date : c'est le même cap, pas un nouvel objectif.
    decale = {**OBJECTIF, "date_cible": "2027-06-01"}

    second = connecte.post("/api/streetlifting/blocs", json=bloc(nom="Suite", objectif=decale)).json()

    assert second["objectifs_ids"] == premier["objectifs_ids"]
    assert len(objectifs(connecte)) == 1


def test_un_objectif_abandonne_n_est_pas_ressuscite(connecte: TestClient) -> None:
    premier = connecte.post("/api/streetlifting/blocs", json=bloc(objectif=OBJECTIF)).json()
    connecte.patch(f"/api/objectifs/{premier['objectifs_ids'][0]}/statut", json={"statut": "abandonne"})

    second = connecte.post("/api/streetlifting/blocs", json=bloc(nom="Retour", objectif=OBJECTIF)).json()

    assert len(second["objectifs_crees"]) == 1
    assert second["objectifs_ids"] != premier["objectifs_ids"]


def test_sans_objectif_rien_n_est_cree(connecte: TestClient) -> None:
    lu = connecte.post("/api/streetlifting/blocs", json=bloc()).json()

    assert (lu["objectifs_ids"], lu["objectifs_crees"], lu["objectifs_retrouves"]) == ([], [], [])
    assert objectifs(connecte) == []


def test_objectif_et_objectif_id_ensemble_sont_refuses(connecte: TestClient) -> None:
    reponse = connecte.post("/api/streetlifting/blocs", json=bloc(objectif=OBJECTIF, objectif_id=1))

    assert reponse.status_code == 422
    assert "pas les deux" in reponse.text


def test_un_exercice_inconnu_dans_l_objectif_est_refuse_sans_rien_creer(connecte: TestClient) -> None:
    objectif = {"exercice": "planche", "valeur_cible_kg": 100, "date_cible": "2027-03-01"}

    reponse = connecte.post("/api/streetlifting/blocs", json=bloc(objectif=objectif))

    assert reponse.status_code == 422
    assert "planche" in reponse.json()["detail"]
    assert connecte.get("/api/streetlifting/blocs").json() == []
    assert objectifs(connecte) == []


def test_une_cible_hors_limites_est_refusee(connecte: TestClient) -> None:
    objectif = {**OBJECTIF, "valeur_cible_kg": 700}

    assert connecte.post("/api/streetlifting/blocs", json=bloc(objectif=objectif)).status_code == 422


# --- Aperçu avant import -------------------------------------------------------------

COLLE_DEPUIS_UNE_CONVERSATION = """Voici ton programme :
```json
{
  “nom”: “Pull cap 60”,
  "cycles": "4",
  "objectif": { "exercice": "Tractions", "cible": "60 kg" },
  "seances": [
    { "nom": "A", "exercices": ["Traction lestée 5x3 RPE 8", "Rowing 4x8"], },
  ],
}
```"""


def apercu(client: TestClient, texte: str) -> dict[str, Any]:
    reponse = client.post("/api/streetlifting/blocs/import/apercu", json={"texte": texte})
    assert reponse.status_code == 200
    lu: dict[str, Any] = reponse.json()
    premier = lu["blocs"][0] if lu["blocs"] else {"bloc": None, "avertissements": [], "erreurs": []}
    return lu | {
        "bloc": premier["bloc"],
        "avertissements": lu["avertissements"] + premier["avertissements"],
        "erreurs": lu["erreurs"] + premier["erreurs"],
    }


def test_l_apercu_lit_un_texte_imparfait_sans_rien_enregistrer(connecte: TestClient) -> None:
    lu = apercu(connecte, COLLE_DEPUIS_UNE_CONVERSATION)

    assert lu["erreurs"] == []
    assert lu["bloc"]["nom"] == "Pull cap 60"
    assert lu["bloc"]["seances"][0]["exercices"] == [
        {"exercice": "traction", "series": 5, "reps": 3, "rpe_cible": 8.0, "charge_kg": None, "methode": None}
        | {"echauffement": False, "prise": None, "duree_s": None, "pause_s": None, "repos_s": None}
    ]
    assert lu["noms"]["traction"] == "Traction lestée"
    assert any("espaces invisibles" in a for a in lu["avertissements"])
    assert any("Rowing" in a for a in lu["avertissements"])
    assert connecte.get("/api/streetlifting/blocs").json() == []
    assert objectifs(connecte) == []


def test_ce_que_montre_l_apercu_s_importe_tel_quel(connecte: TestClient) -> None:
    lu = apercu(connecte, COLLE_DEPUIS_UNE_CONVERSATION)

    reponse = connecte.post("/api/streetlifting/blocs", json=lu["bloc"])

    assert reponse.status_code == 201
    assert reponse.json()["objectifs_crees"] == ["Traction lestée : +60 kg"]


def test_l_apercu_d_un_texte_casse_dit_ou_corriger(connecte: TestClient) -> None:
    lu = apercu(connecte, '{\n  "nom": "x",\n  "type" "force"\n}')

    assert lu["bloc"] is None
    assert lu["erreurs"][0]["ligne"] == 3
    assert lu["erreurs"][0]["correction"]


@pytest.mark.parametrize("ecrit", ["test", "Test 1RM", "test-max", "1RM"])
def test_l_import_comprend_une_seance_de_test(connecte: TestClient, ecrit: str) -> None:
    lignes = [
        {"exercice": "traction", "series": 1, "reps": 3, "charge_kg": 30, "echauffement": True},
        {"exercice": "traction", "series": 1, "reps": 1, "charge_kg": 47.5},
    ]
    bloc = {"nom": "Pic", "seances": [{"nom": "Jour J", "type_seance": ecrit, "exercices": lignes}]}

    [seance] = apercu(connecte, json.dumps(bloc))["bloc"]["seances"]

    assert seance["type_seance"] == "test"
    assert [e["echauffement"] for e in seance["exercices"]] == [True, False]
