"""Qui fait la requête ? Dépendance à placer sur toutes les routes privées.

L'autorisation repose sur une règle unique : chaque donnée appartient à un
utilisateur, et une route ne lit ou n'écrit que les données de
`UtilisateurDep`. Le compte démo ne peut donc jamais atteindre mes données.
"""

from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, status
from sqlmodel import Session, col, select

from app.core.base_de_donnees import SessionDep, en_utc, maintenant
from app.core.config import parametres
from app.core.securite import NOM_COOKIE, lire_jeton
from app.models import Utilisateur

NON_CONNECTE = HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Connexion requise.")


def premier_compte(session: Session) -> Utilisateur | None:
    """Le compte de cet ordinateur : le premier compte personnel, jamais un bac à sable démo."""
    return session.exec(
        select(Utilisateur).where(col(Utilisateur.est_demo).is_(False)).order_by(col(Utilisateur.id))
    ).first()


def utilisateur_courant(
    session: SessionDep,
    jeton: Annotated[str | None, Cookie(alias=NOM_COOKIE)] = None,
) -> Utilisateur:
    contenu = lire_jeton(jeton) if jeton else None
    utilisateur = session.get(Utilisateur, contenu[0]) if contenu else None
    if utilisateur is not None and contenu and utilisateur.version_session != contenu[1]:
        utilisateur = None  # mot de passe changé depuis : ce jeton ne vaut plus rien
    if utilisateur is None and parametres().sans_connexion:
        utilisateur = premier_compte(session)
    if utilisateur is None:
        raise NON_CONNECTE
    if utilisateur.expire_le is not None and en_utc(utilisateur.expire_le) <= maintenant():
        raise NON_CONNECTE
    return utilisateur


UtilisateurDep = Annotated[Utilisateur, Depends(utilisateur_courant)]


def administrateur(utilisateur: UtilisateurDep) -> Utilisateur:
    if utilisateur.est_demo or not utilisateur.est_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Réservé à l'administrateur.")
    return utilisateur


def compte_personnel(utilisateur: UtilisateurDep) -> Utilisateur:
    """Un vrai compte : un bac à sable démo n'a ni mot de passe ni données à emporter."""
    if utilisateur.est_demo:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Indisponible dans la démo.")
    return utilisateur


AdminDep = Annotated[Utilisateur, Depends(administrateur)]
CompteDep = Annotated[Utilisateur, Depends(compte_personnel)]
