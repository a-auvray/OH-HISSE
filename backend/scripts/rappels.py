"""Répond au programme Windows des rappels (`outils/rappels/Rappels.cs`), quand l'application est fermée.

    .venv\\Scripts\\python.exe scripts\\rappels.py voir
    .venv\\Scripts\\python.exe scripts\\rappels.py reporter 30min|1h|soir

Ne lit que la base locale, et n'y écrit que l'état des rappels (montré, reporté). Aucune migration ici : si la
base n'est pas encore à jour, il ne dit rien et repasse dans une heure ; l'application la mettra à jour.
"""

import datetime as dt
import sys
from pathlib import Path
from typing import cast, get_args

from sqlalchemy.exc import OperationalError
from sqlmodel import Session

BACKEND = Path(__file__).resolve().parents[1]


def main(args: list[str]) -> int:
    from app.core.authentification import premier_compte
    from app.core.base_de_donnees import moteur
    from app.core.config import parametres
    from app.core.lancement import migration_necessaire
    from app.core.sauvegarde import chemin_sqlite
    from app.moteurs.rappels import Choix
    from app.services import rappels_windows, vie_courante

    base = chemin_sqlite(parametres().url_base_de_donnees)
    if base is None or args[:1] not in (["voir"], ["reporter"]):
        print("Base locale et « voir » ou « reporter » attendus.", file=sys.stderr)
        return 1
    choix = args[1] if args[0] == "reporter" and len(args) > 1 else None
    if choix is not None and choix not in get_args(Choix):
        print(f"Report inconnu : {choix}", file=sys.stderr)
        return 1

    instant = vie_courante.maintenant()
    lignes = {
        "base": str(base.resolve()),
        "prochain": str(int((instant + dt.timedelta(hours=1)).timestamp())),
    }
    if base.is_file() and not migration_necessaire(base, BACKEND / "alembic" / "versions"):
        try:
            with Session(moteur) as session:
                lignes = rappels_windows.reponse(
                    session, premier_compte(session), instant, base.resolve(), cast("Choix | None", choix)
                )
        except OperationalError as erreur:
            if "locked" not in str(erreur):
                raise
            # L'application est en train d'écrire : on repasse dans une minute.
            lignes["prochain"] = str(int((instant + dt.timedelta(minutes=1)).timestamp()))
    for nom, valeur in lignes.items():
        print(f"{nom}={valeur}")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    sys.stderr.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    sys.exit(main(sys.argv[1:]))
