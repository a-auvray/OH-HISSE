"""Décisions du lancement local : ce qu'on peut sauter sans risque, et ce qu'on ne saute jamais."""

import os
import sqlite3
from pathlib import Path

import bcrypt
import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory

from app.core import securite
from app.core.lancement import (
    PREFIXE_SAUVEGARDE,
    dependances_a_jour,
    interface_a_jour,
    migration_necessaire,
    revision_courante,
    sauvegarde_utile,
    tete_alembic,
)
from app.core.sauvegarde import PREFIXE

VERSIONS = Path(__file__).resolve().parents[1] / "alembic" / "versions"


def dater(fichier: Path, instant: float) -> Path:
    fichier.parent.mkdir(parents=True, exist_ok=True)
    if not fichier.exists():
        fichier.write_text("x", encoding="utf-8")
    os.utime(fichier, (instant, instant))
    return fichier


def migration(dossier: Path, nom: str, revision: str, parente: str) -> None:
    """Une migration écrite comme le modèle d'Alembic (annotations de type comprises)."""
    dossier.mkdir(parents=True, exist_ok=True)
    (dossier / f"{nom}.py").write_text(
        f"revision: str = '{revision}'\ndown_revision: Union[str, Sequence[str], None] = {parente}\n",
        encoding="utf-8",
    )


def base_migree(chemin: Path, revision: str | None) -> Path:
    connexion = sqlite3.connect(chemin)
    connexion.execute("create table alembic_version (version_num varchar(32) not null)")
    if revision:
        connexion.execute("insert into alembic_version values (?)", (revision,))
    connexion.commit()
    connexion.close()
    return chemin


# --- Migrations --------------------------------------------------------------------


def test_la_tete_est_la_migration_dont_personne_ne_descend(tmp_path: Path) -> None:
    migration(tmp_path, "a", "aaa111", "None")
    migration(tmp_path, "b", "bbb222", "'aaa111'")
    migration(tmp_path, "c", "ccc333", "'bbb222'")

    assert tete_alembic(tmp_path) == "ccc333"


def test_deux_tetes_ou_aucune_migration_laissent_la_main_a_alembic(tmp_path: Path) -> None:
    assert tete_alembic(tmp_path) is None
    migration(tmp_path, "a", "aaa111", "None")
    migration(tmp_path, "b", "bbb222", "'aaa111'")
    migration(tmp_path, "c", "ccc333", "'aaa111'")

    assert tete_alembic(tmp_path) is None


def test_une_fusion_de_branches_est_comprise(tmp_path: Path) -> None:
    migration(tmp_path, "a", "aaa111", "None")
    migration(tmp_path, "b", "bbb222", "'aaa111'")
    migration(tmp_path, "c", "ccc333", "'aaa111'")
    migration(tmp_path, "d", "ddd444", "('bbb222', 'ccc333')")

    assert tete_alembic(tmp_path) == "ddd444"


def test_la_tete_lue_est_celle_que_donne_alembic() -> None:
    """Le garde-fou : si l'analyse des fichiers dérivait d'Alembic, on sauterait une migration à tort."""
    config = Config()
    config.set_main_option("script_location", str(VERSIONS.parent))

    assert tete_alembic(VERSIONS) == ScriptDirectory.from_config(config).get_current_head()


def test_la_migration_n_est_sautee_que_si_la_base_est_a_la_tete(tmp_path: Path) -> None:
    migration(tmp_path / "v", "a", "aaa111", "None")
    migration(tmp_path / "v", "b", "bbb222", "'aaa111'")

    assert migration_necessaire(tmp_path / "absente.db", tmp_path / "v")
    assert migration_necessaire(base_migree(tmp_path / "vieille.db", "aaa111"), tmp_path / "v")
    assert migration_necessaire(base_migree(tmp_path / "vide.db", None), tmp_path / "v")
    assert not migration_necessaire(base_migree(tmp_path / "a_jour.db", "bbb222"), tmp_path / "v")


def test_une_base_sans_table_de_version_est_a_migrer(tmp_path: Path) -> None:
    sqlite3.connect(tmp_path / "neuve.db").close()

    assert revision_courante(tmp_path / "neuve.db") is None
    assert revision_courante(tmp_path / "absente.db") is None


def test_lire_la_revision_ne_modifie_pas_la_base(tmp_path: Path) -> None:
    base = base_migree(tmp_path / "a.db", "aaa111")
    avant = dater(base, 1_000_000).stat().st_mtime

    assert revision_courante(base) == "aaa111"
    assert base.stat().st_mtime == avant


# --- Interface et dépendances ---------------------------------------------------------


def test_l_interface_n_est_reconstruite_que_si_une_source_a_change(tmp_path: Path) -> None:
    dater(tmp_path / "src" / "App.tsx", 1_000)
    dater(tmp_path / "index.html", 1_000)
    dater(tmp_path / "package.json", 1_000)

    assert not interface_a_jour(tmp_path)  # jamais construite

    dater(tmp_path / "dist" / "index.html", 2_000)
    assert interface_a_jour(tmp_path)

    dater(tmp_path / "src" / "App.tsx", 3_000)
    assert not interface_a_jour(tmp_path)


def test_un_changement_de_configuration_ou_de_ressource_reconstruit_aussi(tmp_path: Path) -> None:
    dater(tmp_path / "dist" / "index.html", 2_000)
    for nom in ("vite.config.ts", "package-lock.json", "tsconfig.app.json", "public/icone.svg"):
        dater(tmp_path / nom, 1_000)
        assert interface_a_jour(tmp_path), nom
        dater(tmp_path / nom, 3_000)
        assert not interface_a_jour(tmp_path), nom
        dater(tmp_path / nom, 1_000)


def test_les_dependances_sont_a_jour_si_le_temoin_est_plus_recent(tmp_path: Path) -> None:
    verrou = dater(tmp_path / "uv.lock", 1_000)
    projet = dater(tmp_path / "pyproject.toml", 1_000)
    temoin = tmp_path / ".venv" / "temoin"

    assert not dependances_a_jour(temoin, verrou, projet)  # environnement jamais synchronisé

    dater(temoin, 2_000)
    assert dependances_a_jour(temoin, verrou, projet)

    dater(verrou, 3_000)
    assert not dependances_a_jour(temoin, verrou, projet)


# --- Sauvegarde ----------------------------------------------------------------------


def test_pas_de_copie_inutile_si_la_base_n_a_pas_change(tmp_path: Path) -> None:
    base = dater(tmp_path / "oh-hisse.db", 1_000)
    dossier = tmp_path / "sauvegardes"

    assert sauvegarde_utile(base, dossier)  # aucune sauvegarde encore

    dater(dossier / f"{PREFIXE_SAUVEGARDE}20261201-080000.db", 2_000)
    assert not sauvegarde_utile(base, dossier)

    dater(base, 3_000)
    assert sauvegarde_utile(base, dossier)


def test_pas_de_sauvegarde_sans_base(tmp_path: Path) -> None:
    assert not sauvegarde_utile(tmp_path / "absente.db", tmp_path / "sauvegardes")


def test_le_prefixe_des_sauvegardes_est_le_meme_partout() -> None:
    assert PREFIXE_SAUVEGARDE == PREFIXE


# --- Hash factice -----------------------------------------------------------------------


def test_le_hash_factice_n_est_calcule_qu_a_la_premiere_connexion(monkeypatch: pytest.MonkeyPatch) -> None:
    securite._hash_factice.cache_clear()
    appels: list[bytes] = []
    vrai_hachage = bcrypt.hashpw

    def espion(mot_de_passe: bytes, sel: bytes) -> bytes:
        appels.append(mot_de_passe)
        resultat: bytes = vrai_hachage(mot_de_passe, sel)
        return resultat

    monkeypatch.setattr(bcrypt, "hashpw", espion)

    assert not securite.verifier_mot_de_passe("n'importe quoi", None)
    assert not securite.verifier_mot_de_passe("autre chose", None)
    assert appels == [b"oh-hisse-factice"]  # un seul calcul pour deux comptes inconnus
