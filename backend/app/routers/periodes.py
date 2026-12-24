"""Périodes coloriées sur le calendrier : une note sur plusieurs jours, sans effet sur les séances."""

from fastapi import APIRouter, status
from sqlmodel import col, select

from app.core.acces import a_moi
from app.core.authentification import UtilisateurDep
from app.core.base_de_donnees import SessionDep
from app.models import Periode
from app.schemas.periodes import PeriodeEcrite, PeriodeLue

routeur = APIRouter(prefix="/streetlifting/periodes", tags=["streetlifting"])


@routeur.get("")
def lister_periodes(utilisateur: UtilisateurDep, session: SessionDep) -> list[PeriodeLue]:
    lignes = session.exec(
        select(Periode)
        .where(Periode.utilisateur_id == utilisateur.id)
        .order_by(col(Periode.debut), col(Periode.id))
    ).all()
    return [PeriodeLue.model_validate(p) for p in lignes]


@routeur.post("", status_code=status.HTTP_201_CREATED)
def creer_periode(donnees: PeriodeEcrite, utilisateur: UtilisateurDep, session: SessionDep) -> PeriodeLue:
    assert utilisateur.id is not None  # noqa: S101
    return _enregistrer(session, Periode(utilisateur_id=utilisateur.id, **donnees.model_dump()))


@routeur.put("/{periode_id}", responses={404: {}})
def modifier_periode(
    periode_id: int, donnees: PeriodeEcrite, utilisateur: UtilisateurDep, session: SessionDep
) -> PeriodeLue:
    periode = a_moi(session, Periode, periode_id, utilisateur)
    for champ, valeur in donnees.model_dump().items():
        setattr(periode, champ, valeur)
    return _enregistrer(session, periode)


def _enregistrer(session: SessionDep, periode: Periode) -> PeriodeLue:
    session.add(periode)
    session.commit()
    session.refresh(periode)
    return PeriodeLue.model_validate(periode)


@routeur.delete("/{periode_id}", status_code=status.HTTP_204_NO_CONTENT, responses={404: {}})
def supprimer_periode(periode_id: int, utilisateur: UtilisateurDep, session: SessionDep) -> None:
    session.delete(a_moi(session, Periode, periode_id, utilisateur))
    session.commit()
