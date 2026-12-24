"""Le petit programme Windows des rappels : l'installer, le retirer, savoir où il en est.

Rien n'est installé tant qu'on ne l'a pas demandé dans les réglages. Activer fait trois choses, et désactiver
défait les deux dernières :

1. construire `Oh Hisse Rappels.exe` à la racine du projet (compilateur C# de Windows, aucun téléchargement) ;
2. écrire une clé du registre de l'utilisateur, exigée par Windows pour afficher le nom et l'icône ;
3. poser un raccourci dans le dossier Démarrage, visible et supprimable à la main, et le lancer.

Seulement sur un ordinateur Windows, en usage local sans connexion : jamais sur une version en ligne.
"""

import contextlib
import ctypes
import os
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

from app.core.config import RACINE_DEPOT, parametres
from app.core.sauvegarde import chemin_sqlite

CLE_DES_NOTIFICATIONS = r"Software\Microsoft\Windows\CurrentVersion"
CLE_DES_IDENTITES = r"Software\Classes\AppUserModelId"
SANS_FENETRE = 0x08000000  # CREATE_NO_WINDOW


class ProgrammeImpossible(Exception):
    """Avec un message à montrer tel quel."""


@dataclass(frozen=True)
class Emplacements:
    """Où tout se trouve. Un essai en donne d'autres, pour ne rien toucher de réel."""

    racine: Path
    demarrage: Path
    nom: str = "OhHisse.Rappels"  # verrou du programme et identité de ses notifications
    registre: bool = True

    @property
    def programme(self) -> Path:
        return self.racine / "Oh Hisse Rappels.exe"

    @property
    def source(self) -> Path:
        return self.racine / "outils" / "rappels" / "Rappels.cs"

    @property
    def icone(self) -> Path:
        return self.racine / "outils" / "rappels" / "icone.png"

    @property
    def raccourci(self) -> Path:
        return self.demarrage / "Oh Hisse - rappels.lnk"

    @property
    def journal(self) -> Path:
        return self.racine / "journal-rappels.txt"


def emplacements() -> Emplacements:
    apps = Path(os.environ.get("APPDATA", Path.home()))
    return Emplacements(
        racine=RACINE_DEPOT,
        demarrage=apps / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup",
    )


def disponible() -> bool:
    p = parametres()
    return (
        sys.platform == "win32"
        and p.sans_connexion
        and not p.en_production
        and chemin_sqlite(p.url_base_de_donnees) is not None
    )


@dataclass(frozen=True)
class EtatProgramme:
    active: bool
    en_marche: bool
    a_jour: bool
    probleme: str | None


def etat(lieux: Emplacements) -> EtatProgramme:
    try:
        probleme = lieux.journal.read_text(encoding="utf-8-sig").strip().splitlines()[0]
    except OSError, IndexError:
        probleme = None
    active = lieux.raccourci.is_file()
    return EtatProgramme(active, _en_marche(lieux.nom), _a_jour(lieux), probleme if active else None)


def _a_jour(lieux: Emplacements) -> bool:
    programme = lieux.programme
    return programme.is_file() and programme.stat().st_mtime >= lieux.source.stat().st_mtime


def activer(lieux: Emplacements) -> None:
    """Construit, inscrit et démarre. Rejouable : c'est aussi la mise à jour."""
    arreter(lieux.nom)
    if not _a_jour(lieux):
        _construire(lieux)
    try:
        if lieux.registre:
            _inscrire(lieux)
        _poser_le_raccourci(lieux)
        # Par le raccourci, comme au démarrage de Windows. `start` détache le programme : fermer l'appli
        # arrête le serveur et tout ce qu'il a lancé, mais pas lui.
        _lancer(["cmd.exe", "/c", "start", "", str(lieux.raccourci)], {})
    except ProgrammeImpossible:
        desactiver(lieux)  # tout ou rien
        raise
    _attendre(lieux.nom, en_marche=True)


def desactiver(lieux: Emplacements) -> None:
    lieux.raccourci.unlink(missing_ok=True)
    arreter(lieux.nom)
    if lieux.registre:
        _desinscrire(lieux)
    lieux.journal.unlink(missing_ok=True)


def _lancer(commande: list[str], variables: dict[str, str]) -> None:
    try:
        resultat = subprocess.run(  # noqa: S603  (commandes fixes, chemins du projet)
            commande,
            env={**os.environ, **variables},
            capture_output=True,
            timeout=60,
            check=False,
            creationflags=SANS_FENETRE,
        )
    except (OSError, subprocess.TimeoutExpired) as erreur:
        raise ProgrammeImpossible(f"Windows a refusé : {erreur}") from erreur
    if resultat.returncode != 0:
        detail = (resultat.stdout + resultat.stderr).decode("utf-8", "replace").strip()
        raise ProgrammeImpossible(f"Windows a refusé : {detail[:400]}")


def commande_de_construction(lieux: Emplacements) -> list[str]:
    windows = Path(os.environ.get("WINDIR", r"C:\Windows"))
    net = windows / "Microsoft.NET" / "Framework64" / "v4.0.30319"
    api = windows / "System32" / "WinMetadata"
    references = [
        *(api / f"{n}.winmd" for n in ("Windows.Foundation", "Windows.UI", "Windows.Data")),
        *(
            net / f"{n}.dll"
            for n in (
                "System.Runtime",
                "System.Runtime.InteropServices.WindowsRuntime",
                "System.Runtime.WindowsRuntime",
            )
        ),
    ]
    references += [net / "System.Windows.Forms.dll", net / "System.Drawing.dll"]
    return [
        str(net / "csc.exe"),
        "/nologo",
        "/target:winexe",
        "/optimize+",
        f"/out:{lieux.programme}",
        f"/win32icon:{lieux.racine / 'outils' / 'lanceur' / 'oh-hisse.ico'}",
        *(f"/r:{r}" for r in references),
        str(lieux.source),
    ]


def _construire(lieux: Emplacements) -> None:
    commande = commande_de_construction(lieux)
    if not Path(commande[0]).is_file():
        raise ProgrammeImpossible("Le compilateur fourni avec Windows est introuvable.")
    # Windows garde le fichier un instant après l'arrêt du programme.
    for essai in range(30):
        try:
            lieux.programme.unlink(missing_ok=True)
            break
        except PermissionError:
            if essai == 29:
                raise ProgrammeImpossible("L'ancien programme est encore ouvert : réessaie.") from None
            time.sleep(0.1)
    _lancer(commande, {})


def _poser_le_raccourci(lieux: Emplacements) -> None:
    # Les chemins passent par l'environnement : rien à échapper dans la commande.
    script = (
        "$ErrorActionPreference='Stop';"
        "$l=(New-Object -ComObject WScript.Shell).CreateShortcut($env:OH_LIEN);"
        "$l.TargetPath=$env:OH_CIBLE;$l.Arguments=$env:OH_ARGUMENTS;$l.WorkingDirectory=$env:OH_DOSSIER;"
        "$l.Description='Rappels d''Oh Hisse ! Supprimer ce raccourci les arrête.';$l.Save()"
    )
    _lancer(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
        {
            "OH_LIEN": str(lieux.raccourci),
            "OH_CIBLE": str(lieux.programme),
            "OH_ARGUMENTS": f'--raccourci "{lieux.raccourci}" --nom {lieux.nom}',
            "OH_DOSSIER": str(lieux.racine),
        },
    )


def _attendre(nom: str, *, en_marche: bool, secondes: float = 5) -> None:
    fin = time.monotonic() + secondes
    while _en_marche(nom) != en_marche and time.monotonic() < fin:
        time.sleep(0.05)


# --- Ce qui n'existe que sous Windows ----------------------------------------------------------


def _en_marche(nom: str) -> bool:
    """Le programme tient un verrou tant qu'il tourne."""
    if sys.platform != "win32":
        return False
    noyau = ctypes.WinDLL("kernel32")
    noyau.OpenMutexW.restype = ctypes.c_void_p
    verrou = noyau.OpenMutexW(0x00100000, False, f"Local\\{nom}")  # SYNCHRONIZE
    if not verrou:
        return False
    noyau.CloseHandle(ctypes.c_void_p(verrou))
    return True


def arreter(nom: str) -> None:
    """Lui demande de s'arrêter, et attend qu'il l'ait fait. Rien n'est tué."""
    if sys.platform != "win32":
        return
    noyau = ctypes.WinDLL("kernel32")
    noyau.OpenEventW.restype = ctypes.c_void_p
    signal = noyau.OpenEventW(0x0002, False, f"Local\\{nom}.Arret")  # EVENT_MODIFY_STATE
    if not signal:
        return
    noyau.SetEvent(ctypes.c_void_p(signal))
    noyau.CloseHandle(ctypes.c_void_p(signal))
    _attendre(nom, en_marche=False, secondes=10)


def notifications_bloquees(nom: str) -> bool:
    """Notifications coupées dans Windows, pour tout le monde ou pour Oh Hisse. On lit, on ne change rien."""
    if sys.platform != "win32":
        return False
    import winreg

    for chemin, valeur in (
        (r"PushNotifications", "ToastEnabled"),
        (rf"Notifications\Settings\{nom}", "Enabled"),
    ):
        with (
            contextlib.suppress(FileNotFoundError),
            winreg.OpenKey(winreg.HKEY_CURRENT_USER, rf"{CLE_DES_NOTIFICATIONS}\{chemin}") as cle,
        ):
            if winreg.QueryValueEx(cle, valeur)[0] == 0:
                return True
    return False


def _inscrire(lieux: Emplacements) -> None:
    if sys.platform != "win32":
        return
    import winreg

    try:
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, rf"{CLE_DES_IDENTITES}\{lieux.nom}") as cle:
            winreg.SetValueEx(cle, "DisplayName", 0, winreg.REG_SZ, "Oh Hisse !")
            winreg.SetValueEx(cle, "IconUri", 0, winreg.REG_SZ, str(lieux.icone))
    except OSError as erreur:
        raise ProgrammeImpossible(f"Windows a refusé : {erreur}") from erreur


def _desinscrire(lieux: Emplacements) -> None:
    if sys.platform != "win32":
        return
    import winreg

    with contextlib.suppress(FileNotFoundError):
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, rf"{CLE_DES_IDENTITES}\{lieux.nom}")
