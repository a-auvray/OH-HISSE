"""Cercles d'amis et leurs classements.

Réservé aux vrais comptes : la démo n'a personne à qui se comparer, et ne doit voir personne.
"""

import secrets

from fastapi import APIRouter, HTTPException, status
from sqlmodel import Session, col, func, select

from app.core.authentification import CompteDep
from app.core.base_de_donnees import SessionDep
from app.core.securite import LimiteurTentatives
from app.models import Cercle, MembreCercle, Utilisateur
from app.schemas.classements import (
    CercleLu,
    Classements,
    CodeDeCercle,
    Epoque,
    NomDeCercle,
    Partage,
)
from app.services import classements as service

routeur = APIRouter(prefix="/cercles", tags=["cercles"])

limiteur_codes = LimiteurTentatives(maximum=20, fenetre_s=60)  # par compte : on ne devine pas un code
# Sans O/0 ni I/1 : un code se dicte.
ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CERCLES_MAX = 10


def _appartenance(session: Session, utilisateur: Utilisateur, cercle_id: int) -> MembreCercle:
    membre = session.exec(
        select(MembreCercle).where(
            MembreCercle.cercle_id == cercle_id, MembreCercle.utilisateur_id == utilisateur.id
        )
    ).first()
    if membre is None:  # un cercle dont on n'est pas est traité comme inexistant
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Introuvable.")
    return membre


def _lu(session: Session, membre: MembreCercle) -> CercleLu:
    cercle = session.get(Cercle, membre.cercle_id)
    assert cercle is not None and cercle.id is not None  # noqa: S101
    effectif = session.exec(
        select(func.count()).select_from(MembreCercle).where(MembreCercle.cercle_id == cercle.id)
    ).one()
    return CercleLu(
        id=cercle.id,
        nom=cercle.nom,
        code=cercle.code,
        membres=int(effectif),
        partage=Partage(streetlifting=membre.partage_streetlifting, marine=membre.partage_marine),
    )


def _entrer(session: Session, utilisateur: Utilisateur, cercle: Cercle) -> CercleLu:
    assert utilisateur.id is not None and cercle.id is not None  # noqa: S101
    deja = session.exec(select(MembreCercle).where(MembreCercle.utilisateur_id == utilisateur.id)).all()
    membre = next((m for m in deja if m.cercle_id == cercle.id), None)
    if membre is None:
        if len(deja) >= CERCLES_MAX:
            raise HTTPException(status.HTTP_409_CONFLICT, f"Pas plus de {CERCLES_MAX} cercles.")
        membre = MembreCercle(cercle_id=cercle.id, utilisateur_id=utilisateur.id)
        session.add(membre)
    session.commit()
    session.refresh(membre)
    return _lu(session, membre)


@routeur.get("", responses={403: {}})
def mes_cercles(utilisateur: CompteDep, session: SessionDep) -> list[CercleLu]:
    membres = session.exec(
        select(MembreCercle)
        .where(MembreCercle.utilisateur_id == utilisateur.id)
        .order_by(col(MembreCercle.id))
    ).all()
    return [_lu(session, m) for m in membres]


@routeur.post("", status_code=status.HTTP_201_CREATED, responses={403: {}, 409: {}, 422: {}})
def creer(demande: NomDeCercle, utilisateur: CompteDep, session: SessionDep) -> CercleLu:
    nom = demande.nom.strip()
    if not nom:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Donne un nom au cercle.")
    cercle = Cercle(nom=nom, code="".join(secrets.choice(ALPHABET) for _ in range(10)))
    session.add(cercle)
    session.flush()
    return _entrer(session, utilisateur, cercle)


@routeur.post("/rejoindre", responses={403: {}, 404: {}, 409: {}, 429: {}})
def rejoindre(demande: CodeDeCercle, utilisateur: CompteDep, session: SessionDep) -> CercleLu:
    if not limiteur_codes.autoriser(str(utilisateur.id)):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Trop d'essais. Réessaie dans une minute.")
    code = "".join(demande.code.upper().split()).replace("-", "")
    cercle = session.exec(select(Cercle).where(Cercle.code == code)).first()
    if cercle is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Aucun cercle avec ce code.")
    return _entrer(session, utilisateur, cercle)


@routeur.put("/{cercle_id}/partage", responses={403: {}, 404: {}})
def partager(cercle_id: int, partage: Partage, utilisateur: CompteDep, session: SessionDep) -> CercleLu:
    membre = _appartenance(session, utilisateur, cercle_id)
    membre.partage_streetlifting = partage.streetlifting
    membre.partage_marine = partage.marine
    session.add(membre)
    session.commit()
    session.refresh(membre)
    return _lu(session, membre)


@routeur.delete("/{cercle_id}/moi", status_code=status.HTTP_204_NO_CONTENT, responses={403: {}, 404: {}})
def quitter(cercle_id: int, utilisateur: CompteDep, session: SessionDep) -> None:
    session.delete(_appartenance(session, utilisateur, cercle_id))
    session.flush()
    reste = session.exec(select(MembreCercle).where(MembreCercle.cercle_id == cercle_id)).first()
    cercle = session.get(Cercle, cercle_id)
    if reste is None and cercle is not None:
        session.delete(cercle)
    session.commit()


@routeur.get("/{cercle_id}/classements", responses={403: {}, 404: {}})
def classements(
    cercle_id: int, utilisateur: CompteDep, session: SessionDep, saison: Epoque = "actuelle"
) -> Classements:
    _appartenance(session, utilisateur, cercle_id)
    return service.classements(session, utilisateur, cercle_id, saison)
