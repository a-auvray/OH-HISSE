"""Réservé à l'administrateur : inviter un pote, débloquer un mot de passe.

Les liens ne sont montrés qu'une fois, à l'administrateur, qui les transmet lui-même : aucun envoi d'e-mail,
donc aucun service extérieur à configurer.
"""

from datetime import datetime

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from sqlmodel import col, select

from app.core.authentification import AdminDep
from app.core.base_de_donnees import SessionDep, en_utc
from app.models import Utilisateur
from app.services import comptes

routeur = APIRouter(prefix="/admin", tags=["administration"])


class LienCree(BaseModel):
    jeton: str
    expire_le: datetime


class CompteLu(BaseModel):
    id: int
    nom_affiche: str
    email: str
    cree_le: datetime


@routeur.get("/comptes", responses={403: {}})
def lister_comptes(_: AdminDep, session: SessionDep) -> list[CompteLu]:
    lignes = session.exec(
        select(Utilisateur).where(col(Utilisateur.est_demo).is_(False)).order_by(col(Utilisateur.id))
    ).all()
    return [CompteLu.model_validate(u, from_attributes=True) for u in lignes]


@routeur.post("/invitations", status_code=status.HTTP_201_CREATED, responses={403: {}})
def inviter(_: AdminDep, session: SessionDep) -> LienCree:
    jeton, lien = comptes.creer_lien(session, "invitation")
    return LienCree(jeton=jeton, expire_le=en_utc(lien.expire_le))


@routeur.post(
    "/comptes/{compte_id}/reinitialisation",
    status_code=status.HTTP_201_CREATED,
    responses={403: {}, 404: {}},
)
def debloquer(compte_id: int, _: AdminDep, session: SessionDep) -> LienCree:
    compte = session.get(Utilisateur, compte_id)
    if compte is None or compte.est_demo:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Introuvable.")
    jeton, lien = comptes.creer_lien(session, "reinitialisation", compte_id)
    return LienCree(jeton=jeton, expire_le=en_utc(lien.expire_le))
