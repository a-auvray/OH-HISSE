"""Fixtures communes : chaque test reçoit une base SQLite en mémoire, neuve."""

import datetime as dt
import os
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlmodel import Session, SQLModel

import app.models  # noqa: F401  (enregistre les tables)
from app.core.base_de_donnees import creer_moteur, obtenir_session
from app.core.securite import hacher_mot_de_passe
from app.main import app as application
from app.models import Exercice, Utilisateur
from app.services import vie_courante

# (slug, nom, catégorie, charge externe seule) : les mêmes exercices communs que la migration.
EXERCICES_DE_BASE = [
    ("traction", "Traction lestée", "principal", False),
    ("dips", "Dips lestés", "principal", False),
    ("muscle-up", "Muscle-up lesté", "principal", False),
    ("developpe-couche", "Développé couché", "principal", True),
    ("souleve-de-terre", "Soulevé de terre", "principal", True),
    ("curl", "Curl", "renfo", True),
    ("extension-triceps", "Extension triceps", "renfo", True),
    ("elevations-laterales", "Élévations latérales", "renfo", True),
    ("elevations-frontales", "Élévations frontales", "renfo", True),
    ("squat", "Squat", "renfo", True),
    ("traction-pdc", "Traction poids de corps", "poids_de_corps", False),
    ("dips-pdc", "Dips poids de corps", "poids_de_corps", False),
    ("muscle-up-pdc", "Muscle-up poids de corps", "poids_de_corps", False),
    ("pompes", "Pompes", "poids_de_corps", False),
    ("squat-pdc", "Squat poids de corps", "poids_de_corps", False),
    ("curl-marteau", "Curl marteau", "renfo", True),
    ("rowing-elastique", "Rowing élastique", "renfo", True),
    ("scap-pulls", "Scap pulls", "renfo", True),
]
TRACTION, DIPS, MUSCLE_UP, DEVELOPPE_COUCHE, SOULEVE_DE_TERRE, CURL = 1, 2, 3, 4, 5, 6
TRACTION_PDC, POMPES = 11, 14
MDP = "une-phrase-de-passe-solide"


# Midi, aujourd'hui, à Paris. La récupération se compte en heures : à l'heure réelle, la « séance d'hier »
# n'aurait que 8 h juste après minuit, et des tests tomberaient la nuit. Le jour ne change pas en route.
MIDI = vie_courante.maintenant().replace(hour=12, minute=0, second=0, microsecond=0)


@pytest.fixture(autouse=True)
def il_est_midi(monkeypatch: pytest.MonkeyPatch) -> None:
    def midi() -> dt.datetime:
        return MIDI

    monkeypatch.setattr(vie_courante, "maintenant", midi)


@pytest.fixture(autouse=True)
def limiteurs_neufs() -> Iterator[None]:
    """Chaque test part de limiteurs vides : sinon les bacs à sable démo s'accumulent d'un test à l'autre."""
    from app.routers.auth import LIMITEURS
    from app.routers.cercles import limiteur_codes

    for limiteur in (*LIMITEURS, limiteur_codes):
        limiteur.reinitialiser()
    yield


# Par défaut, SQLite en mémoire. La CI rejoue aussi toute la suite sur PostgreSQL, la base de prod :
#   OH_HISSE_URL_TESTS=postgresql+psycopg://oh_hisse:oh_hisse@localhost:5432/oh_hisse_tests
URL_TESTS = os.environ.get("OH_HISSE_URL_TESTS")
SOUS_POSTGRESQL = bool(URL_TESTS)


@pytest.fixture(scope="session")
def moteur_postgresql() -> Iterator[Engine]:
    assert URL_TESTS
    moteur = creer_moteur(URL_TESTS)
    SQLModel.metadata.drop_all(moteur)
    SQLModel.metadata.create_all(moteur)
    yield moteur
    SQLModel.metadata.drop_all(moteur)
    moteur.dispose()


@pytest.fixture
def moteur(request: pytest.FixtureRequest) -> Iterator[Engine]:
    if SOUS_POSTGRESQL:
        moteur: Engine = request.getfixturevalue("moteur_postgresql")
        # Base vidée entre deux tests, compteurs d'identifiants remis à 1.
        tables = ", ".join(f'"{t.name}"' for t in SQLModel.metadata.sorted_tables)
        with moteur.begin() as connexion:
            connexion.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    else:
        # Connexion unique : sinon chaque connexion verrait sa propre base en mémoire, vide.
        moteur = creer_moteur("sqlite://", connexion_unique=True)
        SQLModel.metadata.create_all(moteur)
    # Les exercices de base, comme la migration les insère.
    with Session(moteur) as session:
        for slug, nom, categorie, externe in EXERCICES_DE_BASE:
            session.add(Exercice(slug=slug, nom=nom, categorie=categorie, charge_externe=externe))
        session.commit()
    yield moteur
    if not SOUS_POSTGRESQL:
        moteur.dispose()


@pytest.fixture
def session(moteur: Engine) -> Iterator[Session]:
    with Session(moteur) as session:
        yield session


@pytest.fixture(autouse=True)
def sans_rechauffement(monkeypatch: pytest.MonkeyPatch) -> None:
    """Le démarrage de l'application réchauffe le cache d'Open-Meteo : jamais de réseau dans les tests."""
    monkeypatch.setattr("app.main.rechauffer_open_meteo", lambda service: None)


@pytest.fixture
def client(moteur: Engine, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    # Le ménage du démarrage (cycle de vie) doit lui aussi viser la base de test.
    monkeypatch.setattr("app.main.moteur", moteur)

    def session_de_test() -> Iterator[Session]:
        with Session(moteur) as session:
            yield session

    application.dependency_overrides[obtenir_session] = session_de_test
    with TestClient(application) as client:
        yield client
    application.dependency_overrides.clear()


def creer_compte(moteur: Engine, email: str) -> int:
    with Session(moteur) as session:
        compte = Utilisateur(email=email, nom_affiche=email.split("@")[0], mdp_hash=hacher_mot_de_passe(MDP))
        session.add(compte)
        session.commit()
        assert compte.id is not None
        return compte.id


@pytest.fixture
def connecte(client: TestClient, moteur: Engine) -> TestClient:
    """Client connecté à un compte personnel tout neuf."""
    creer_compte(moteur, "moi@oh-hisse.fr")
    reponse = client.post("/api/auth/connexion", json={"email": "moi@oh-hisse.fr", "mot_de_passe": MDP})
    assert reponse.status_code == 200
    return client
