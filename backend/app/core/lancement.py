"""Décisions du lancement local : que faut-il refaire, que peut-on sauter ?

Fonctions sans effet de bord, qui n'importent que la bibliothèque standard : `scripts/demarrer.py` les appelle
avant d'avoir chargé FastAPI, SQLAlchemy ou Alembic (près d'une seconde d'imports qu'un lancement ordinaire
n'a pas à payer deux fois).
"""

import re
import sqlite3
from collections.abc import Iterable, Iterator
from pathlib import Path

PREFIXE_SAUVEGARDE = "oh-hisse-"
# `revision: str = 'abc123'` ou `revision = "abc123"` (le typage vient du modèle d'Alembic).
_REVISION = re.compile(r"^revision\s*(?::[^=\n]+)?=\s*['\"](\w+)['\"]", re.MULTILINE)
_PARENTE = re.compile(r"^down_revision\s*(?::[^=\n]+)?=\s*(.+)$", re.MULTILINE)


def tete_alembic(dossier_versions: Path) -> str | None:
    """Identifiant de la dernière migration : celle dont aucune autre ne descend. None si ambiguë ou absente.

    Plusieurs têtes (deux branches de migrations) est une erreur qu'Alembic signale lui-même ; on renvoie
    alors None pour lui laisser la main plutôt que de deviner.
    """
    revisions: set[str] = set()
    parentes: set[str] = set()
    for fichier in dossier_versions.glob("*.py"):
        texte = fichier.read_text(encoding="utf-8")
        trouve = _REVISION.search(texte)
        if trouve is None:
            continue
        revisions.add(trouve.group(1))
        parente = _PARENTE.search(texte)
        if parente is not None:
            parentes.update(re.findall(r"['\"](\w+)['\"]", parente.group(1)))
    tetes = revisions - parentes
    return next(iter(tetes)) if len(tetes) == 1 else None


def revision_courante(base: Path) -> str | None:
    """Révision de la base SQLite ; None si elle n'existe pas encore ou n'a pas de version."""
    if not base.is_file():
        return None
    try:
        # Lecture seule : ne crée rien et n'attend aucun verrou d'écriture.
        connexion = sqlite3.connect(f"{base.resolve().as_uri()}?mode=ro", uri=True, timeout=5)
        try:
            ligne = connexion.execute("select version_num from alembic_version").fetchone()
        finally:
            connexion.close()
    except sqlite3.Error:
        return None
    return str(ligne[0]) if ligne else None


def migration_necessaire(base: Path, dossier_versions: Path) -> bool:
    """Vrai s'il faut passer `alembic upgrade head`. En cas de doute (tête introuvable), vrai."""
    tete = tete_alembic(dossier_versions)
    return tete is None or revision_courante(base) != tete


def _plus_recent(fichiers: Iterable[Path]) -> float:
    return max((f.stat().st_mtime for f in fichiers if f.is_file()), default=0.0)


def sources_interface(frontend: Path) -> Iterator[Path]:
    """Ce qui, une fois modifié, rend `dist/` périmé."""
    for sous_dossier in ("src", "public"):
        yield from (f for f in (frontend / sous_dossier).rglob("*") if f.is_file())
    for nom in ("index.html", "package.json", "package-lock.json", "vite.config.ts"):
        yield frontend / nom
    yield from frontend.glob("tsconfig*.json")


def interface_a_jour(frontend: Path) -> bool:
    """L'interface construite existe et est plus récente que toutes ses sources."""
    index = frontend / "dist" / "index.html"
    return index.is_file() and index.stat().st_mtime >= _plus_recent(sources_interface(frontend))


def dependances_a_jour(temoin: Path, *fichiers: Path) -> bool:
    """Le témoin (posé après une synchronisation réussie) est plus récent que les fichiers de dépendances."""
    return temoin.is_file() and temoin.stat().st_mtime >= _plus_recent(fichiers)


def sauvegarde_utile(base: Path, dossier: Path) -> bool:
    """Une copie n'a de sens que si la base a changé depuis la dernière.

    Sans cela, dix lancements dans la journée feraient défiler les 30 copies gardées et effaceraient
    les plus anciennes, qui sont justement celles qui servent après une erreur découverte tard.
    """
    if not base.is_file():
        return False
    existantes = (
        [f.stat().st_mtime for f in dossier.glob(f"{PREFIXE_SAUVEGARDE}*.db")] if dossier.is_dir() else []
    )
    return not existantes or base.stat().st_mtime > max(existantes)
