"""Ce qui protège l'application une fois en ligne : limites d'essais et en-têtes."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlmodel import Session

from app.core.entetes import POLITIQUE_DE_CONTENU, ajouter_entetes
from app.core.securite import LimiteurTentatives, hacher_mot_de_passe
from app.models import Utilisateur
from app.routers import auth

EMAIL = "moi@oh-hisse.fr"
MDP = "une-phrase-de-passe-solide"


@pytest.fixture
def compte(session: Session) -> None:
    session.add(Utilisateur(email=EMAIL, nom_affiche="Moi", mdp_hash=hacher_mot_de_passe(MDP)))
    session.commit()


@pytest.fixture
def adresse_changeante(monkeypatch: pytest.MonkeyPatch) -> None:
    """Un attaquant qui écrit une adresse différente dans `X-Forwarded-For` à chaque essai."""
    compteur = iter(range(10_000))
    monkeypatch.setattr(auth, "_ip", lambda requete: f"10.0.{next(compteur)}.1")


def essayer(client: TestClient, email: str = EMAIL, mdp: str = "faux-mot-de-passe") -> int:
    return client.post("/api/auth/connexion", json={"email": email, "mot_de_passe": mdp}).status_code


def test_changer_d_adresse_ne_permet_pas_de_deviner_un_mot_de_passe(
    client: TestClient, compte: None, adresse_changeante: None
) -> None:
    assert [essayer(client) for _ in range(10)] == [401] * 10

    assert essayer(client) == 429
    assert essayer(client, mdp=MDP) == 429  # même le bon mot de passe attend


def test_un_compte_vise_ne_bloque_pas_les_autres(
    client: TestClient, compte: None, adresse_changeante: None
) -> None:
    for _ in range(11):
        essayer(client, email="victime@oh-hisse.fr")

    assert essayer(client, mdp=MDP) == 200


def test_les_reussites_ne_comptent_pas_comme_des_echecs(
    client: TestClient, compte: None, adresse_changeante: None
) -> None:
    assert [essayer(client, mdp=MDP) for _ in range(15)] == [200] * 15


def test_un_plafond_global_borne_les_essais_sur_des_comptes_au_hasard(
    client: TestClient, adresse_changeante: None
) -> None:
    statuts = [essayer(client, email=f"inconnu{i}@oh-hisse.fr") for i in range(61)]

    assert statuts[:60] == [401] * 60
    assert statuts[60] == 429


def test_la_memoire_du_limiteur_est_bornee(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(LimiteurTentatives, "CLES_MAX", 3)
    limiteur = LimiteurTentatives(maximum=1, fenetre_s=60)

    for cle in "abcdef":
        assert limiteur.autoriser(cle)

    assert len(limiteur._essais) == 3
    assert not limiteur.autoriser("f")  # les clés récentes restent surveillées


def test_regarder_la_limite_ne_compte_pas() -> None:
    limiteur = LimiteurTentatives(maximum=1, fenetre_s=60)

    assert not limiteur.depasse("x")
    assert not limiteur.depasse("x")
    limiteur.noter("x")
    assert limiteur.depasse("x")


# --- En-têtes -------------------------------------------------------------------------


def test_les_reponses_portent_les_entetes_de_securite(client: TestClient) -> None:
    reponse = client.get("/api/sante")

    assert reponse.headers["X-Content-Type-Options"] == "nosniff"
    assert reponse.headers["X-Frame-Options"] == "DENY"
    assert reponse.headers["Content-Security-Policy"] == POLITIQUE_DE_CONTENU
    assert "Strict-Transport-Security" not in reponse.headers  # pas en local


def test_la_politique_n_autorise_ni_script_externe_ni_script_en_ligne() -> None:
    regles = dict(regle.split(" ", 1) for regle in POLITIQUE_DE_CONTENU.split("; "))

    assert regles["script-src"] == "'self'"
    assert regles["frame-ancestors"] == "'none'"
    assert regles["default-src"] == "'self'"


def test_en_production_le_navigateur_exige_https() -> None:
    application = FastAPI()
    ajouter_entetes(application, en_production=True)

    reponse = TestClient(application).get("/nulle-part")

    assert reponse.headers["Strict-Transport-Security"].startswith("max-age=")
