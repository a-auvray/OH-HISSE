"""Routes du Streetlifting : exercices, séances, évolution."""

import datetime as dt

from fastapi import APIRouter, status

from app.core.acces import a_moi
from app.core.authentification import UtilisateurDep
from app.core.base_de_donnees import SessionDep
from app.models import Bloc, RenfoSeance, Seance, Serie
from app.schemas.streetlifting import (
    ExerciceLu,
    MaxExplique,
    MaxReel,
    PointEvolution,
    SansMax,
    SeanceEcrite,
    SeanceLue,
    SeanceRetouchee,
    SuiviTechnique,
)
from app.services import streetlifting as service
from app.services import suivi, vie_courante

routeur = APIRouter(prefix="/streetlifting", tags=["streetlifting"])


@routeur.get("/exercices")
def lister_exercices(utilisateur: UtilisateurDep, session: SessionDep) -> list[ExerciceLu]:
    return [
        ExerciceLu.model_validate(e, from_attributes=True).model_copy(
            update={"part_poids_du_corps": service.part_du_poids_du_corps(e.slug)}
        )
        for e in service.exercices_accessibles(session, utilisateur)
    ]


@routeur.get("/seances")
def lister_seances(
    utilisateur: UtilisateurDep,
    session: SessionDep,
    debut: dt.date | None = None,
    fin: dt.date | None = None,
) -> list[SeanceLue]:
    pesees = service.pesees(session, utilisateur)
    catalogue = service.exercices_par_id(session, utilisateur)
    reconnues = suivi.seances_reconnues(session, utilisateur, vie_courante.aujourdhui())
    return [
        service.vers_lecture(s, pesees, catalogue, reconnues.get(s.id or 0))
        for s in service.seances(session, utilisateur, debut, fin)
    ]


@routeur.get("/seances/{seance_id}", responses={404: {}})
def lire_seance(seance_id: int, utilisateur: UtilisateurDep, session: SessionDep) -> SeanceLue:
    seance = a_moi(session, Seance, seance_id, utilisateur)
    return _lecture(session, utilisateur, seance)


def _lecture(session: SessionDep, utilisateur: UtilisateurDep, seance: Seance) -> SeanceLue:
    reconnues = suivi.seances_reconnues(session, utilisateur, vie_courante.aujourdhui())
    return service.vers_lecture(
        seance,
        service.pesees(session, utilisateur),
        service.exercices_par_id(session, utilisateur),
        reconnues.get(seance.id or 0),
    )


def _remplir(seance: Seance, donnees: SeanceEcrite) -> None:
    seance.date = donnees.date
    seance.nom = donnees.nom
    seance.ressenti = donnees.ressenti
    seance.note = donnees.note
    seance.bloc_id = donnees.bloc_id
    seance.rang_modele = donnees.rang_modele
    seance.hors_programme = donnees.hors_programme
    seance.series = [Serie(ordre=i, **s.model_dump()) for i, s in enumerate(donnees.series)]
    seance.renfo = [RenfoSeance(**r.model_dump()) for r in donnees.renfo]


def _verifier(donnees: SeanceEcrite, utilisateur: UtilisateurDep, session: SessionDep) -> None:
    service.verifier_seance(session, utilisateur, donnees)
    if donnees.bloc_id is not None:
        a_moi(session, Bloc, donnees.bloc_id, utilisateur)


@routeur.post("/seances", status_code=status.HTTP_201_CREATED, responses={404: {}, 422: {}})
def creer_seance(donnees: SeanceEcrite, utilisateur: UtilisateurDep, session: SessionDep) -> SeanceLue:
    _verifier(donnees, utilisateur, session)
    assert utilisateur.id is not None  # noqa: S101
    seance = Seance(utilisateur_id=utilisateur.id, date=donnees.date)
    _remplir(seance, donnees)
    session.add(seance)
    session.commit()
    session.refresh(seance)
    return _lecture(session, utilisateur, seance)


@routeur.put("/seances/{seance_id}", responses={404: {}, 422: {}})
def modifier_seance(
    seance_id: int, donnees: SeanceEcrite, utilisateur: UtilisateurDep, session: SessionDep
) -> SeanceLue:
    seance = a_moi(session, Seance, seance_id, utilisateur)
    _verifier(donnees, utilisateur, session)
    _remplir(seance, donnees)
    session.add(seance)
    session.commit()
    session.refresh(seance)
    return _lecture(session, utilisateur, seance)


@routeur.delete("/seances/{seance_id}", status_code=status.HTTP_204_NO_CONTENT, responses={404: {}})
def supprimer_seance(seance_id: int, utilisateur: UtilisateurDep, session: SessionDep) -> None:
    """Elle ne compte plus nulle part, mais reste en base : la rétablir la rend telle quelle."""
    service.supprimer(a_moi(session, Seance, seance_id, utilisateur))
    session.commit()


@routeur.patch("/seances/{seance_id}", responses={404: {}, 422: {}})
def retoucher_seance(
    seance_id: int, donnees: SeanceRetouchee, utilisateur: UtilisateurDep, session: SessionDep
) -> SeanceLue:
    """Les gestes du calendrier : autre jour, supprimer, rétablir. Ce qui a été noté ne change jamais."""
    seance = a_moi(session, Seance, seance_id, utilisateur, meme_supprimee=donnees.supprimee is False)
    if donnees.date is not None:
        service.verifier_jour_fait(donnees.date, vie_courante.aujourdhui())
        seance.date = donnees.date
    if donnees.supprimee:
        service.supprimer(seance)
    elif donnees.supprimee is False:
        seance.supprimee_le = None
    session.add(seance)
    session.commit()
    session.refresh(seance)
    return _lecture(session, utilisateur, seance)


@routeur.get("/max/{exercice_id}", responses={422: {}})
def max_explique(
    exercice_id: int, utilisateur: UtilisateurDep, session: SessionDep
) -> MaxExplique | SansMax | None:
    """Le max estimé et son calcul ; le réel seul si aucune série n'en mesure un ; null sans série."""
    service.verifier_exercices(session, utilisateur, {exercice_id})
    return service.max_explique(session, utilisateur, exercice_id, vie_courante.aujourdhui())


@routeur.get("/max-reels")
def max_reels(utilisateur: UtilisateurDep, session: SessionDep) -> list[MaxReel]:
    """Les max vraiment faits, sur une répétition : jamais une estimation."""
    reconnues = suivi.seances_reconnues(session, utilisateur, vie_courante.aujourdhui())
    return service.max_reels(session, utilisateur, {cle: s.bloc for cle, s in reconnues.items()})


@routeur.get("/technique/{exercice_id}", responses={422: {}})
def technique(exercice_id: int, utilisateur: UtilisateurDep, session: SessionDep) -> SuiviTechnique:
    service.verifier_exercices(session, utilisateur, {exercice_id})
    return service.technique(session, utilisateur, exercice_id)


@routeur.get("/evolution/{exercice_id}", responses={422: {}})
def evolution(exercice_id: int, utilisateur: UtilisateurDep, session: SessionDep) -> list[PointEvolution]:
    service.verifier_exercices(session, utilisateur, {exercice_id})
    return service.evolution(session, utilisateur, exercice_id)
