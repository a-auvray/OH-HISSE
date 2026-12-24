"""Ce que le programme Windows demande : la notification à montrer, et quand redemander.

La réponse est faite de lignes `nom=valeur`, faciles à lire sans bibliothèque ; la notification est donnée
toute prête (le XML des notifications Windows). Aucune règle ni aucun texte n'est écrit dans le programme.
"""

import datetime as dt
from pathlib import Path
from xml.etree import ElementTree as ET

from sqlmodel import Session

from app.models import Utilisateur
from app.moteurs.rappels import Choix, Section
from app.services import rappels

LIBELLES: dict[Choix, str] = {"30min": "Dans 30 min", "1h": "Dans 1 h", "soir": "Ce soir"}


def textes(sections: list[Section]) -> list[str]:
    """Trois lignes de texte au plus, c'est ce que Windows affiche. Le premier rappel est détaillé."""
    premiere, *autres = sections
    corps = [premiere.titre, " · ".join(premiere.lignes)]
    if premiere.alerte:
        corps[1] = f"{corps[1]}\n{premiere.alerte}".strip()
    if autres:
        corps.append("Et aussi : " + ", ".join(s.titre[:1].lower() + s.titre[1:] for s in autres))
    return [t for t in corps if t]


def notification(lecture: rappels.Lecture) -> str:
    toast = ET.Element("toast", launch="ouvrir")
    modele = ET.SubElement(ET.SubElement(toast, "visual"), "binding", template="ToastGeneric")
    for texte in textes(lecture.sections):
        ET.SubElement(modele, "text").text = texte
    boutons = ET.SubElement(toast, "actions")
    for choix, _ in lecture.reports:
        ET.SubElement(boutons, "action", content=LIBELLES[choix], arguments=choix)
    ET.SubElement(boutons, "action", content="Ouvrir", arguments="ouvrir")
    # Un retour à la ligne dans le texte couperait la réponse : il est écrit en référence de caractère.
    return ET.tostring(toast, encoding="unicode").replace("\n", "&#10;")


def _secondes(instant: dt.datetime) -> int:
    return int(instant.timestamp())


def reponse(
    session: Session,
    utilisateur: Utilisateur | None,
    instant: dt.datetime,
    base: Path,
    choix: Choix | None = None,
) -> dict[str, str]:
    """La décision du moment, notée comme montrée. `choix` : le bouton de report qu'on vient de toucher."""
    if utilisateur is None:
        return {"base": str(base), "prochain": str(_secondes(instant + dt.timedelta(hours=1)))}
    if choix is not None:
        rappels.reporter(session, utilisateur, choix, instant)
    lecture = rappels.lire(session, utilisateur, instant)
    lignes = {"base": str(base), "prochain": str(_secondes(lecture.decision.prochain))}
    if lecture.sections:
        if lecture.decision.a_signaler:
            rappels.montrer(session, utilisateur, lecture.decision.dus, instant)
        lignes |= {
            "cle": " | ".join(s.titre for s in lecture.sections),
            "fenetre": "1" if rappels.reglages(session, utilisateur).fenetre else "0",
            "signaler": "1" if lecture.decision.a_signaler else "0",
            "expire": str(_secondes(lecture.fin)),
            "chemin": lecture.sections[0].chemin,
            "xml": notification(lecture),
        }
    return lignes
