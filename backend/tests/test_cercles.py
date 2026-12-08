"""Cercles : on ne voit que les siens, et seulement des scores."""

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlmodel import Session, select

from app.models import Cercle, MembreCercle
from app.services import vie_courante
from tests.conftest import MDP, TRACTION, creer_compte

MOI = "moi@oh-hisse.fr"
POTE = "pote@oh-hisse.fr"


def connecter(client: TestClient, email: str) -> None:
    client.cookies.clear()
    reponse = client.post("/api/auth/connexion", json={"email": email, "mot_de_passe": MDP})
    assert reponse.status_code == 200


def creer_cercle(client: TestClient, nom: str = "Les potes") -> dict[str, Any]:
    reponse = client.post("/api/cercles", json={"nom": nom})
    assert reponse.status_code == 201
    cercle: dict[str, Any] = reponse.json()
    return cercle


def s_entrainer(client: TestClient, lest: float) -> None:
    aujourd_hui = vie_courante.aujourdhui().isoformat()
    pesee = client.post("/api/vie-courante/pesees", json={"date": aujourd_hui, "poids_kg": 75})
    assert pesee.status_code in (201, 409)
    series = [{"exercice_id": TRACTION, "reps": 1, "lest_kg": lest, "rpe": 10}]
    seance = client.post("/api/streetlifting/seances", json={"date": aujourd_hui, "series": series})
    assert seance.status_code == 201


def deux_amis(client: TestClient, moteur: Engine) -> int:
    creer_compte(moteur, MOI)
    creer_compte(moteur, POTE)
    connecter(client, MOI)
    cercle = creer_cercle(client)
    s_entrainer(client, 20)
    connecter(client, POTE)
    saisi = f" {cercle['code'][:4].lower()}-{cercle['code'][4:]} "  # recopié à la main
    assert client.post("/api/cercles/rejoindre", json={"code": saisi}).status_code == 200
    s_entrainer(client, 40)
    identifiant: int = cercle["id"]
    return identifiant


def tableaux(client: TestClient, cercle: int, saison: str = "actuelle") -> dict[str, Any]:
    reponse = client.get(f"/api/cercles/{cercle}/classements", params={"saison": saison})
    assert reponse.status_code == 200
    lus: dict[str, Any] = reponse.json()
    return lus


def test_deux_amis_se_classent(client: TestClient, moteur: Engine) -> None:
    cercle = deux_amis(client, moteur)

    force = tableaux(client, cercle)["force"]

    assert [(ligne["rang"], ligne["nom"], ligne["moi"]) for ligne in force] == [
        (1, "pote", True),
        (2, "moi", False),
    ]
    assert force[0]["valeur"] > force[1]["valeur"]
    assert tableaux(client, cercle, "precedente")["force"] == []


def test_un_tableau_ne_montre_que_nom_titre_et_score(client: TestClient, moteur: Engine) -> None:
    cercle = deux_amis(client, moteur)

    lus = client.get(f"/api/cercles/{cercle}/classements")

    corps = lus.json()
    assert set(corps["force"][0]) == {"rang", "nom", "titre", "valeur", "moi"}
    # Le détail (avec le poids) n'est que le mien : une seule charge, la mienne (40 kg), pas celle de l'autre.
    assert [m["charge_kg"] for m in corps["mon_calcul"]["mouvements"]] == [40]
    for secret in (POTE, MOI):
        assert secret not in lus.text


def test_ne_plus_partager_retire_du_tableau(client: TestClient, moteur: Engine) -> None:
    cercle = deux_amis(client, moteur)

    corps = {"streetlifting": False, "marine": True}
    assert client.put(f"/api/cercles/{cercle}/partage", json=corps).status_code == 200

    assert [ligne["nom"] for ligne in tableaux(client, cercle)["force"]] == ["moi"]


def test_un_cercle_dont_je_ne_suis_pas_est_introuvable(client: TestClient, moteur: Engine) -> None:
    cercle = deux_amis(client, moteur)
    creer_compte(moteur, "inconnu@oh-hisse.fr")
    connecter(client, "inconnu@oh-hisse.fr")

    assert client.get(f"/api/cercles/{cercle}/classements").status_code == 404
    assert client.delete(f"/api/cercles/{cercle}/moi").status_code == 404
    assert client.get("/api/cercles").json() == []
    assert client.post("/api/cercles/rejoindre", json={"code": "AAAAAAAAAA"}).status_code == 404


def test_le_dernier_parti_ferme_le_cercle(client: TestClient, moteur: Engine) -> None:
    cercle = deux_amis(client, moteur)

    assert client.delete(f"/api/cercles/{cercle}/moi").status_code == 204
    connecter(client, MOI)
    assert client.get("/api/cercles").json()[0]["membres"] == 1
    assert client.delete(f"/api/cercles/{cercle}/moi").status_code == 204

    with Session(moteur) as session:
        assert session.exec(select(Cercle)).all() == []
        assert session.exec(select(MembreCercle)).all() == []


def test_supprimer_son_compte_quitte_les_cercles(client: TestClient, moteur: Engine) -> None:
    deux_amis(client, moteur)

    assert client.post("/api/compte/suppression", json={"mot_de_passe_actuel": MDP}).status_code == 204

    with Session(moteur) as session:
        assert len(session.exec(select(MembreCercle)).all()) == 1
        assert len(session.exec(select(Cercle)).all()) == 1  # il reste quelqu'un


def test_la_demo_n_a_pas_de_cercle(client: TestClient) -> None:
    assert client.post("/api/auth/demo").status_code == 201

    assert client.get("/api/cercles").status_code == 403
    assert client.post("/api/cercles", json={"nom": "x"}).status_code == 403
