"""Démarre Oh Hisse ! en local : interface, base, sauvegarde et serveur, dans un seul processus Python.

    .venv\\Scripts\\python.exe scripts\\demarrer.py [--reconstruire] [--sans-synchro]

Lancé par `lancer.bat` (donc aussi par `Oh Hisse.exe`). Chaque étape se saute quand rien n'a changé :

- l'interface n'est reconstruite que si une source est plus récente que `frontend/dist` ;
- les migrations ne sont jouées que si la base n'est pas à la dernière révision (et la base est alors
  sauvegardée *avant*, pas après) ;
- la sauvegarde datée est faite une fois le serveur prêt, et seulement si la base a changé ;
- les dépendances ne sont synchronisées que si `uv.lock` ou `pyproject.toml` a changé : le script s'arrête
  alors avec le code 10 et `lancer.bat` lance `uv sync`, puis le relance (Python ne tourne pas pendant la
  mise à jour de son propre environnement).

Chaque ligne du journal porte le temps écoulé : c'est la mesure du lancement. Les messages restent sans
accents (la fenêtre noire de Windows n'affiche pas l'UTF-8).

Codes de sortie : 0 arrêt normal, 1 échec expliqué à l'écran, 10 dépendances à synchroniser.
"""

import os
import shutil
import subprocess
import sys
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import uvicorn

DEBUT = time.perf_counter()
BACKEND = Path(__file__).resolve().parents[1]
RACINE = BACKEND.parent
FRONTEND = RACINE / "frontend"
TEMOIN_SYNCHRO = BACKEND / ".venv" / ".oh-hisse-synchro"
CODE_SYNCHRO = 10


def note(message: str) -> None:
    print(f"[{time.perf_counter() - DEBUT:5.2f} s] {message}", flush=True)


def echec(message: str) -> int:
    print(f"\n[!] {message}", flush=True)
    return 1


def construire_interface() -> int:
    """Construit `frontend/dist` avec Vite appelé directement (`npx` seul coûte ~0,8 s)."""
    from app.core.lancement import interface_a_jour

    if "--reconstruire" not in sys.argv and interface_a_jour(FRONTEND):
        note("Interface a jour, pas de reconstruction.")
        return 0
    node = shutil.which("node")
    vite = FRONTEND / "node_modules" / "vite" / "bin" / "vite.js"
    if node is None or not vite.is_file():
        return echec("Node.js ou l'interface installee est introuvable : https://nodejs.org/ puis relance.")
    note("Construction de l'interface...")
    resultat = subprocess.run(  # noqa: S603  (commande fixe : node et le Vite du projet)
        [node, str(vite), "build", "--logLevel", "warn"], cwd=FRONTEND, check=False
    )
    if resultat.returncode != 0:
        return echec("L'interface n'a pas pu etre construite.")
    note("Interface construite.")
    return 0


def migrer_la_base(url: str) -> int:
    """Passe les migrations si la base n'est pas à jour, après l'avoir sauvegardée."""
    from app.core.lancement import migration_necessaire
    from app.core.sauvegarde import chemin_sqlite, sauvegarder

    base = chemin_sqlite(url)
    if base is not None and not migration_necessaire(base, BACKEND / "alembic" / "versions"):
        note("Base a jour, pas de migration.")
        return 0
    try:
        if base is not None and base.is_file():
            copie = sauvegarder(base, RACINE / "sauvegardes", maintenant=datetime.now())
            note(f"Sauvegarde avant migration : {copie.name}")
        from alembic.config import Config

        from alembic import command

        os.chdir(BACKEND)  # alembic.ini et ses chemins sont relatifs au dossier backend
        command.upgrade(Config(str(BACKEND / "alembic.ini")), "head")
    except Exception as erreur:  # n'importe quel échec doit rester lisible à l'écran
        return echec(
            f"La mise a jour de la base a echoue ({erreur}) : rien n'a ete modifie, "
            "ta derniere sauvegarde est dans le dossier sauvegardes."
        )
    note("Base migree.")
    return 0


def sauvegarder_quand_pret(serveur: uvicorn.Server, url: str) -> None:
    """Attend que le serveur réponde, le signale, puis sauvegarde la base si elle a changé."""
    from app.core.lancement import sauvegarde_utile
    from app.core.sauvegarde import chemin_sqlite, sauvegarder

    while not serveur.started:
        time.sleep(0.05)
    note("Pret.")
    base = chemin_sqlite(url)
    dossier = RACINE / "sauvegardes"
    if base is not None and sauvegarde_utile(base, dossier):
        copie = sauvegarder(base, dossier, maintenant=datetime.now())
        note(f"Sauvegarde : {copie.name}")


def main() -> int:
    from app.core.lancement import dependances_a_jour

    if "--sans-synchro" not in sys.argv and not dependances_a_jour(
        TEMOIN_SYNCHRO, BACKEND / "uv.lock", BACKEND / "pyproject.toml"
    ):
        note("Dependances a synchroniser.")
        return CODE_SYNCHRO

    if (code := construire_interface()) != 0:
        return code

    from app.core.config import parametres

    url = parametres().url_base_de_donnees
    if (code := migrer_la_base(url)) != 0:
        return code

    import uvicorn

    port = int(os.environ.get("OH_HISSE_PORT", "8000"))
    os.chdir(BACKEND)
    serveur = uvicorn.Server(
        uvicorn.Config("app.main:app", host="127.0.0.1", port=port, timeout_graceful_shutdown=1)
    )
    threading.Thread(target=sauvegarder_quand_pret, args=(serveur, url), daemon=True).start()
    note(f"Oh Hisse ! demarre sur http://localhost:{port} (Ctrl+C pour arreter)")
    serveur.run()
    return 0


if __name__ == "__main__":
    sys.exit(main())
