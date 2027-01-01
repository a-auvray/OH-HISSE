"""Un export doit pouvoir revenir : sinon ce n'est pas une sauvegarde."""

import json

from fastapi.testclient import TestClient
from sqlalchemy.engine import Engine

from tests.conftest import MDP, creer_compte


def _remplir(client: TestClient) -> None:
    traction = next(
        e["id"] for e in client.get("/api/streetlifting/exercices").json() if e["slug"] == "traction"
    )
    assert (
        client.post("/api/vie-courante/pesees", json={"date": "2026-11-02", "poids_kg": 77}).status_code
        == 201
    )
    serie = {"exercice_id": traction, "reps": 3, "lest_kg": 30, "methode": "cluster"}
    bloc = {
        "nom": "Pic",
        "type": "force",
        "cycles": 1,
        "debut": "2026-11-02",
        "seances": [{"nom": "A", "exercices": [{"exercice": "traction", "series": 3, "reps": 3}]}],
    }
    cree = client.post("/api/streetlifting/blocs", json=bloc)
    assert cree.status_code == 201, cree.text
    corps = {"date": "2026-11-02", "series": [serie], "bloc_id": cree.json()["id"], "rang_modele": 0}
    assert client.post("/api/streetlifting/seances", json=corps).status_code == 201


def _autre_compte(client: TestClient, moteur: Engine) -> None:
    creer_compte(moteur, "neuf@oh-hisse.fr")
    corps = {"email": "neuf@oh-hisse.fr", "mot_de_passe": MDP}
    assert client.post("/api/auth/connexion", json=corps).status_code == 200


def test_un_export_se_restaure_dans_un_compte_vide(connecte: TestClient, moteur: Engine) -> None:
    _remplir(connecte)
    export = connecte.get("/api/compte/export").json()
    _autre_compte(connecte, moteur)

    reponse = connecte.post("/api/compte/restauration", json=export)

    assert reponse.status_code == 200, reponse.text
    [seance] = connecte.get("/api/streetlifting/seances").json()
    [bloc] = connecte.get("/api/streetlifting/blocs").json()
    assert (seance["series"][0]["lest_kg"], seance["series"][0]["methode"]) == (30, "cluster")
    assert seance["bloc_id"] == bloc["id"]  # le lien suit le nouvel identifiant


def test_les_objectifs_du_bloc_suivent_meme_depuis_un_ancien_export(
    connecte: TestClient, moteur: Engine
) -> None:
    _remplir(connecte)
    visee = {"titre": "Cap", "exercice_id": 1, "valeur_cible_kg": 50, "date_cible": "2027-03-01"}
    objectif = connecte.post("/api/objectifs", json=visee).json()["id"]
    bloc = connecte.get("/api/streetlifting/blocs").json()[0]["id"]
    connecte.patch(f"/api/streetlifting/blocs/{bloc}", json={"objectifs_ids": [objectif]})
    export = connecte.get("/api/compte/export").json()
    # Avant cette version, le bloc portait lui-même son unique objectif.
    ancien = {c: v for c, v in export.items() if c != "blocobjectif"}
    ancien["bloc"] = [{**b, "objectif_id": objectif} for b in export["bloc"]]

    for rang, contenu in enumerate((export, ancien)):
        creer_compte(moteur, f"neuf{rang}@oh-hisse.fr")
        corps = {"email": f"neuf{rang}@oh-hisse.fr", "mot_de_passe": MDP}
        connecte.post("/api/auth/connexion", json=corps)
        assert connecte.post("/api/compte/restauration", json=contenu).status_code == 200
        [cap] = connecte.get("/api/objectifs").json()
        assert connecte.get("/api/streetlifting/blocs").json()[0]["objectifs_ids"] == [cap["id"]]


def test_la_restauration_n_ecrase_rien(connecte: TestClient) -> None:
    _remplir(connecte)
    export = connecte.get("/api/compte/export").json()

    assert connecte.post("/api/compte/restauration", json=export).status_code == 409
    assert len(connecte.get("/api/streetlifting/seances").json()) == 1


def test_un_lien_vers_une_ligne_absente_du_fichier_annule_tout(connecte: TestClient, moteur: Engine) -> None:
    _remplir(connecte)
    export = connecte.get("/api/compte/export").json()
    export["serie"][0]["seance_id"] = 999
    _autre_compte(connecte, moteur)

    assert connecte.post("/api/compte/restauration", json=export).status_code == 409
    assert connecte.get("/api/streetlifting/seances").json() == []


def test_les_spots_ne_doublent_pas_et_les_periodes_reviennent(connecte: TestClient, moteur: Engine) -> None:
    _remplir(connecte)
    connecte.get("/api/marine/spots")
    periode = {"debut": "2026-11-10", "fin": "2026-11-14", "libelle": "Pologne", "couleur": "ocre"}
    cree = connecte.post("/api/streetlifting/periodes", json=periode)
    assert cree.status_code == 201, cree.text
    export = connecte.get("/api/compte/export").json()
    _autre_compte(connecte, moteur)
    connecte.get("/api/marine/spots")  # la page Marine crée les trois spots par défaut

    assert connecte.post("/api/compte/restauration", json=export).status_code == 200

    assert len(connecte.get("/api/marine/spots").json()) == 3
    vue = connecte.get("/api/streetlifting/periodes?debut=2026-11-01&fin=2026-11-30").json()
    assert [p["libelle"] for p in vue] == ["Pologne"]


def test_la_version_d_avant_d_un_bloc_revient_aussi(connecte: TestClient, moteur: Engine) -> None:
    _remplir(connecte)
    [bloc] = connecte.get("/api/streetlifting/blocs").json()
    seances = [{"nom": "A", "exercices": [{"exercice": "traction", "series": 5, "reps": 2}]}]
    texte = {"id": bloc["id"], "nom": "Pic 2", "type": "force", "cycles": 1, "seances": seances}
    remplace = connecte.post(
        "/api/streetlifting/blocs/import",
        json={"texte": json.dumps(texte), "choix": {"0": bloc["id"]}},
    )
    assert remplace.status_code < 300, remplace.text
    export = connecte.get("/api/compte/export").json()
    assert len(export["versionbloc"]) == 1
    _autre_compte(connecte, moteur)
    assert connecte.post("/api/compte/restauration", json=export).status_code == 200
    [revenu] = connecte.get("/api/streetlifting/blocs").json()
    assert connecte.post(f"/api/streetlifting/blocs/{revenu['id']}/revenir").status_code < 300
    [avant] = connecte.get("/api/streetlifting/blocs").json()
    assert (avant["nom"], avant["seances_realisees"]) == ("Pic", 1)
