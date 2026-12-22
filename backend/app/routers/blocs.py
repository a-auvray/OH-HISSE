"""Routes des blocs d'entraînement et de la séance du jour."""

import datetime as dt

from fastapi import APIRouter, status

from app.core.acces import a_moi
from app.core.authentification import UtilisateurDep
from app.core.base_de_donnees import SessionDep
from app.models import Bloc, Objectif
from app.schemas.blocs import (
    ApercuBloc,
    BlocImporte,
    BlocLu,
    BlocModifie,
    SeanceDuJour,
    SeancePrevue,
    TexteDeBloc,
)
from app.services import blocs as service
from app.services import suivi, vie_courante

routeur = APIRouter(prefix="/streetlifting", tags=["streetlifting"])


@routeur.get("/blocs")
def lister_blocs(utilisateur: UtilisateurDep, session: SessionDep) -> list[BlocLu]:
    jour = vie_courante.aujourdhui()
    tous = suivi.suivis(session, utilisateur, jour)
    return [
        service.vers_lecture(session, utilisateur, b, jour, tous[b.id or 0])
        for b in service.blocs(session, utilisateur)
    ]


@routeur.post("/blocs/apercu")
def apercu_bloc(donnees: TexteDeBloc, utilisateur: UtilisateurDep, session: SessionDep) -> ApercuBloc:
    """Ce que l'import comprendrait du texte collé, sans rien enregistrer."""
    return service.apercu(session, utilisateur, donnees.texte, vie_courante.aujourdhui())


@routeur.post("/blocs", status_code=status.HTTP_201_CREATED, responses={404: {}, 422: {}})
def importer_bloc(donnees: BlocImporte, utilisateur: UtilisateurDep, session: SessionDep) -> BlocLu:
    """Importe le contenu d'un fichier JSON de bloc (format de la note 03 du CDC).

    Les `objectifs` du JSON sont créés (ou retrouvés s'ils existent déjà) et rattachés au bloc.
    """
    donnees = service.verifier_programme(session, utilisateur, donnees)
    # L'objectif choisi à l'écran l'emporte sur celui que le texte décrit pour le même mouvement.
    choisi = a_moi(session, Objectif, donnees.objectif_id, utilisateur) if donnees.objectif_id else None
    objectifs: list[Objectif] = [choisi] if choisi else []
    crees: list[str] = []
    retrouves: list[str] = []
    for voulu in donnees.objectifs:
        if choisi and service.exercice_vise(session, utilisateur, voulu) == choisi.exercice_id:
            continue
        objectif, cree = service.objectif_du_bloc(session, utilisateur, voulu)
        objectifs.append(objectif)
        (crees if cree else retrouves).append(objectif.titre)
    assert utilisateur.id is not None  # noqa: S101
    bloc = Bloc(
        utilisateur_id=utilisateur.id,
        nom=donnees.nom,
        type=donnees.type,
        cycles=donnees.cycles,
        programme=[s.model_dump(mode="json") for s in donnees.seances],
        debut=donnees.debut or vie_courante.aujourdhui(),
    )
    session.add(bloc)
    session.flush()
    service.rattacher(session, bloc, objectifs)
    session.commit()
    session.refresh(bloc)
    lu = service.vers_lecture(session, utilisateur, bloc, vie_courante.aujourdhui())
    lu.objectifs_crees, lu.objectifs_retrouves = crees, retrouves
    return lu


@routeur.patch("/blocs/{bloc_id}", responses={404: {}, 422: {}})
def modifier_bloc(
    bloc_id: int, donnees: BlocModifie, utilisateur: UtilisateurDep, session: SessionDep
) -> BlocLu:
    bloc = a_moi(session, Bloc, bloc_id, utilisateur)
    if donnees.nom is not None:
        bloc.nom = donnees.nom
    if donnees.objectifs_ids is not None:
        voulus = [a_moi(session, Objectif, i, utilisateur) for i in donnees.objectifs_ids]
        service.rattacher(session, bloc, voulus)
    if donnees.rouvrir:
        bloc.fin = None
    elif donnees.fin is not None:
        bloc.fin = donnees.fin
    session.add(bloc)
    session.commit()
    session.refresh(bloc)
    return service.vers_lecture(session, utilisateur, bloc, vie_courante.aujourdhui())


@routeur.delete("/blocs/{bloc_id}", status_code=status.HTTP_204_NO_CONTENT, responses={404: {}})
def supprimer_bloc(bloc_id: int, utilisateur: UtilisateurDep, session: SessionDep) -> None:
    """Supprime le bloc ; ses séances réalisées sont conservées (détachées du bloc)."""
    session.delete(a_moi(session, Bloc, bloc_id, utilisateur))
    session.commit()


@routeur.get("/planning")
def planning(
    utilisateur: UtilisateurDep, session: SessionDep, debut: dt.date, fin: dt.date
) -> list[SeancePrevue]:
    """Les séances programmées à venir, pour le calendrier."""
    return service.planning(session, utilisateur, debut, fin, vie_courante.aujourdhui())


@routeur.get("/seance-du-jour")
def seance_du_jour(
    utilisateur: UtilisateurDep, session: SessionDep, jour: dt.date | None = None
) -> SeanceDuJour:
    return service.seance_du_jour(session, utilisateur, jour or vie_courante.aujourdhui())
