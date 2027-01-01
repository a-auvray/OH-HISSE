"""Une migration ne doit jamais perdre de données : on migre une base remplie, pas une base vide.

Sur SQLite, Alembic modifie une table en la recréant ; avec les clés étrangères actives, supprimer l'ancienne
efface en cascade tout ce qui y renvoie. C'est arrivé pendant le développement des invitations.
"""

import os
import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest

from tests.conftest import SOUS_POSTGRESQL

BACKEND = Path(__file__).parent.parent

pytestmark = pytest.mark.skipif(SOUS_POSTGRESQL, reason="Migrations rejouées sur un fichier SQLite jetable")

DONNEES = """
INSERT INTO utilisateur (id, email, nom_affiche, cree_le, est_demo)
    VALUES (1, 'a@b.fr', 'A', '2026-11-01', 0), (2, 'c@d.fr', 'C', '2026-11-02', 0);
INSERT INTO pesee (utilisateur_id, date, poids_kg) VALUES (1, '2026-11-16', 80.0);
INSERT INTO nuit (utilisateur_id, date, heures) VALUES (1, '2026-11-16', 8.0);
INSERT INTO seance (id, utilisateur_id, date) VALUES (1, 1, '2026-11-16');
INSERT INTO serie (seance_id, exercice_id, ordre, reps, lest_kg, rpe, echec, type_serie)
    VALUES (1, 1, 0, 5, 20.0, 8.0, 0, 'travail');
INSERT INTO objectif
    (id, utilisateur_id, titre, type, exercice_id, valeur_cible_kg, date_cible, principal, statut)
    VALUES (1, 1, 'Cap', 'max', 1, 50, '2027-01-01', 1, 'en_cours');
INSERT INTO bloc (id, utilisateur_id, nom, type, cycles, programme, debut, objectif_id)
    VALUES (1, 1, 'Pic', 'force', 1, '[]', '2026-11-01', 1),
    (2, 1, 'Libre', 'force', 1, '[]', '2026-11-01', NULL);
UPDATE seance SET bloc_id = 1, rang_modele = 0;
INSERT INTO spot (id, utilisateur_id, nom, latitude, longitude, ordre)
    VALUES (1, 1, 'Plage', 49.3, -0.3, 0);
INSERT INTO sortiemer (utilisateur_id, spot_id, type, debut, duree_min, conditions_relevees)
    VALUES (1, 1, 'nage', '2026-11-16 12:00:00', 30, 0);
"""
TABLES = ("utilisateur", "pesee", "nuit", "seance", "serie", "spot", "sortiemer", "objectif", "bloc")


def alembic(base: Path, *args: str) -> None:
    env = {**os.environ, "OH_HISSE_URL_BASE_DE_DONNEES": f"sqlite:///{base}"}
    subprocess.run([sys.executable, "-m", "alembic", *args], cwd=BACKEND, env=env, check=True)  # noqa: S603


def compter(base: Path) -> dict[str, int]:
    connexion = sqlite3.connect(base)
    try:
        return {t: connexion.execute(f"select count(*) from {t}").fetchone()[0] for t in TABLES}  # noqa: S608
    finally:
        connexion.close()


def test_les_invitations_gardent_tout_et_nomment_l_administrateur(tmp_path: Path) -> None:
    base = tmp_path / "remplie.db"
    alembic(base, "upgrade", "c4f1a8d36e57")
    connexion = sqlite3.connect(base)
    connexion.executescript(DONNEES)
    connexion.commit()
    connexion.close()
    avant = compter(base)

    alembic(base, "upgrade", "head")
    assert compter(base) == avant
    connexion = sqlite3.connect(base)
    comptes = connexion.execute("select id, est_admin, version_session from utilisateur order by id")
    assert comptes.fetchall() == [(1, 1, 0), (2, 0, 0)]
    # Le bloc garde son objectif (devenu une ligne à part) et la séance garde son bloc.
    assert connexion.execute("select bloc_id, objectif_id from blocobjectif").fetchall() == [(1, 1)]
    assert connexion.execute("select bloc_id, rang_modele from seance").fetchall() == [(1, 0)]
    assert connexion.execute("PRAGMA foreign_key_check").fetchall() == []
    connexion.close()

    alembic(base, "downgrade", "c4f1a8d36e57")  # revenir en arrière ne doit rien perdre non plus
    assert compter(base) == avant
    connexion = sqlite3.connect(base)
    assert connexion.execute("select id, objectif_id from bloc order by id").fetchall() == [(1, 1), (2, None)]
    assert connexion.execute("select bloc_id from seance").fetchall() == [(1,)]
    connexion.close()


def test_agir_sur_le_calendrier_n_ajoute_que_des_colonnes(tmp_path: Path) -> None:
    """Rien de ce qui existe ne change, dans les deux sens ; en arrière, une séance supprimée réapparaît."""
    base = tmp_path / "remplie.db"
    alembic(base, "upgrade", "c4f1a8d36e57")
    connexion = sqlite3.connect(base)
    connexion.executescript(DONNEES)
    connexion.commit()
    connexion.close()
    alembic(base, "upgrade", "a7d3e9c5b814")
    connexion = sqlite3.connect(base)
    connexion.execute(
        "insert into changementseance (utilisateur_id, bloc_id, rang, action, du, au, fait_le)"
        " values (1, 1, 0, 'deplacer', '2026-11-16', '2026-11-18', '2026-11-16 10:00:00')"
    )
    connexion.commit()
    avant = "\n".join(connexion.iterdump())
    connexion.close()

    alembic(base, "upgrade", "b8e2f6c4a197")
    connexion = sqlite3.connect(base)
    assert connexion.execute("select supprimee_le from seance").fetchall() == [(None,)]
    assert connexion.execute("select retiree, contenu from changementseance").fetchall() == [(0, None)]
    connexion.execute("update seance set supprimee_le = '2026-12-27 10:00:00'")
    connexion.commit()
    connexion.close()

    alembic(base, "downgrade", "a7d3e9c5b814")
    connexion = sqlite3.connect(base)
    assert "\n".join(connexion.iterdump()) == avant
    connexion.close()
