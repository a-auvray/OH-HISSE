"""Routes des objectifs."""

from fastapi import APIRouter, status
from sqlmodel import col, select

from app.core.acces import a_moi
from app.core.authentification import UtilisateurDep
from app.core.base_de_donnees import SessionDep
from app.models import Exercice, Objectif
from app.schemas.objectifs import ObjectifEcrit, ObjectifLu, ObjectifStatut
from app.services import streetlifting as service
from app.services.objectifs import lecture, un_seul_principal, verifier_cible

routeur = APIRouter(prefix="/objectifs", tags=["objectifs"])


def _verifier(donnees: ObjectifEcrit, utilisateur: UtilisateurDep, session: SessionDep) -> None:
    service.verifier_exercices(session, utilisateur, {donnees.exercice_id})
    exercice = session.get(Exercice, donnees.exercice_id)
    assert exercice is not None  # noqa: S101  (vérifié juste au-dessus)
    verifier_cible(exercice, donnees.valeur_cible_kg)


@routeur.get("")
def lister(utilisateur: UtilisateurDep, session: SessionDep) -> list[ObjectifLu]:
    objectifs = session.exec(
        select(Objectif)
        .where(Objectif.utilisateur_id == utilisateur.id)
        .order_by(col(Objectif.principal).desc(), col(Objectif.date_cible))
    ).all()
    return [lecture(session, utilisateur, o) for o in objectifs]


@routeur.post("", status_code=status.HTTP_201_CREATED, responses={422: {}})
def creer(donnees: ObjectifEcrit, utilisateur: UtilisateurDep, session: SessionDep) -> ObjectifLu:
    _verifier(donnees, utilisateur, session)
    assert utilisateur.id is not None  # noqa: S101
    objectif = Objectif(utilisateur_id=utilisateur.id, **donnees.model_dump())
    session.add(objectif)
    session.flush()
    un_seul_principal(session, utilisateur, objectif)
    session.commit()
    session.refresh(objectif)
    return lecture(session, utilisateur, objectif)


@routeur.put("/{objectif_id}", responses={404: {}, 422: {}})
def modifier(
    objectif_id: int, donnees: ObjectifEcrit, utilisateur: UtilisateurDep, session: SessionDep
) -> ObjectifLu:
    objectif = a_moi(session, Objectif, objectif_id, utilisateur)
    _verifier(donnees, utilisateur, session)
    for champ, valeur in donnees.model_dump().items():
        setattr(objectif, champ, valeur)
    un_seul_principal(session, utilisateur, objectif)
    session.add(objectif)
    session.commit()
    session.refresh(objectif)
    return lecture(session, utilisateur, objectif)


@routeur.patch("/{objectif_id}/statut", responses={404: {}})
def changer_statut(
    objectif_id: int, donnees: ObjectifStatut, utilisateur: UtilisateurDep, session: SessionDep
) -> ObjectifLu:
    objectif = a_moi(session, Objectif, objectif_id, utilisateur)
    objectif.statut = donnees.statut
    session.add(objectif)
    session.commit()
    session.refresh(objectif)
    return lecture(session, utilisateur, objectif)


@routeur.delete("/{objectif_id}", status_code=status.HTTP_204_NO_CONTENT, responses={404: {}})
def supprimer(objectif_id: int, utilisateur: UtilisateurDep, session: SessionDep) -> None:
    session.delete(a_moi(session, Objectif, objectif_id, utilisateur))
    session.commit()
