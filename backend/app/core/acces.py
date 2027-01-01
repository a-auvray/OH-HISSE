"""Contrôle d'accès aux lignes personnelles.

Une ligne d'un autre utilisateur est traitée exactement comme une ligne
inexistante (404) : on ne révèle même pas qu'elle existe.
"""

from fastapi import HTTPException, status
from sqlmodel import Session, SQLModel

from app.models import Utilisateur

INTROUVABLE = HTTPException(status.HTTP_404_NOT_FOUND, detail="Introuvable.")


def a_moi[T: SQLModel](
    session: Session,
    modele: type[T],
    identifiant: int,
    utilisateur: Utilisateur,
    *,
    meme_supprimee: bool = False,
) -> T:
    """`meme_supprimee` : seulement pour rétablir une séance supprimée ; ailleurs, elle n'existe plus."""
    # Hors des numéros que la base sait stocker : rien ne peut s'y trouver.
    ligne = session.get(modele, identifiant) if 0 < identifiant < 2**31 else None
    if ligne is None or getattr(ligne, "utilisateur_id", None) != utilisateur.id:
        raise INTROUVABLE
    if getattr(ligne, "supprimee_le", None) is not None and not meme_supprimee:
        raise INTROUVABLE
    return ligne
