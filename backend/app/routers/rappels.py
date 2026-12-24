"""Routes des rappels : ce qu'il y a à rappeler, reporter, régler, et le programme Windows."""

from fastapi import APIRouter, HTTPException, status

from app.core import programme_windows
from app.core.authentification import CompteDep
from app.core.base_de_donnees import SessionDep
from app.moteurs.rappels import Section
from app.schemas.rappels import (
    ProgrammeVoulu,
    ProgrammeWindows,
    RappelEnCours,
    Reglages,
    ReportDemande,
    ReportFait,
    ReportPossible,
    SectionRappel,
)
from app.services import rappels as service
from app.services import vie_courante

routeur = APIRouter(prefix="/rappels", tags=["rappels"], responses={403: {}})


def _section(s: Section) -> SectionRappel:
    return SectionRappel(
        genre=s.genre, titre=s.titre, lignes=list(s.lignes), alerte=s.alerte, chemin=s.chemin
    )


@routeur.get("")
def en_cours(utilisateur: CompteDep, session: SessionDep) -> RappelEnCours:
    lecture = service.lire(session, utilisateur, vie_courante.maintenant())
    return RappelEnCours(
        sections=[_section(s) for s in lecture.sections],
        reports=[ReportPossible(choix=c, moment=m) for c, m in lecture.reports],
        prochain=lecture.decision.prochain,
    )


@routeur.post("/montre", status_code=status.HTTP_204_NO_CONTENT)
def montre(utilisateur: CompteDep, session: SessionDep) -> None:
    """L'appli l'affiche, sous les yeux de l'utilisateur : inutile de le notifier en plus."""
    instant = vie_courante.maintenant()
    decision = service.lire(session, utilisateur, instant).decision
    if decision.a_signaler:
        service.montrer(session, utilisateur, decision.dus, instant)


@routeur.post("/vu", status_code=status.HTTP_204_NO_CONTENT)
def vu(utilisateur: CompteDep, session: SessionDep) -> None:
    lecture = service.lire(session, utilisateur, vie_courante.maintenant())
    service.ecarter(session, utilisateur, lecture.decision.dus)


@routeur.post("/reporter")
def reporter(demande: ReportDemande, utilisateur: CompteDep, session: SessionDep) -> ReportFait:
    return ReportFait(
        revient_le=service.reporter(session, utilisateur, demande.choix, vie_courante.maintenant())
    )


@routeur.get("/reglages")
def lire_reglages(utilisateur: CompteDep, session: SessionDep) -> Reglages:
    return Reglages.model_validate(service.reglages(session, utilisateur), from_attributes=True)


@routeur.put("/reglages")
def regler(voulus: Reglages, utilisateur: CompteDep, session: SessionDep) -> Reglages:
    ligne = service.reglages(session, utilisateur)
    ligne.sqlmodel_update(voulus.model_dump())
    session.add(ligne)
    session.commit()
    return voulus


@routeur.get("/apercu")
def apercu(utilisateur: CompteDep, session: SessionDep) -> list[SectionRappel]:
    """Ce que chaque rappel dirait aujourd'hui."""
    return [_section(s) for s in service.apercu(session, utilisateur, vie_courante.aujourdhui())]


# --- Le programme Windows ----------------------------------------------------------------------


@routeur.get("/programme")
def programme(utilisateur: CompteDep) -> ProgrammeWindows:
    if not programme_windows.disponible():
        return ProgrammeWindows(
            disponible=False,
            active=False,
            en_marche=False,
            a_jour=False,
            notifications_bloquees=False,
            probleme=None,
            raccourci=None,
        )
    lieux = programme_windows.emplacements()
    etat = programme_windows.etat(lieux)
    return ProgrammeWindows(
        disponible=True,
        active=etat.active,
        en_marche=etat.en_marche,
        a_jour=etat.a_jour,
        notifications_bloquees=programme_windows.notifications_bloquees(lieux.nom),
        probleme=etat.probleme,
        raccourci=str(lieux.raccourci),
    )


@routeur.put("/programme", responses={409: {}})
def changer_le_programme(voulu: ProgrammeVoulu, utilisateur: CompteDep) -> ProgrammeWindows:
    if not programme_windows.disponible():
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Ce programme n'existe que pour l'appli installée sur ton Windows."
        )
    lieux = programme_windows.emplacements()
    try:
        if voulu.action == "activer":
            programme_windows.activer(lieux)
        else:
            programme_windows.desactiver(lieux)
    except (programme_windows.ProgrammeImpossible, OSError) as erreur:
        raise HTTPException(status.HTTP_409_CONFLICT, str(erreur)) from erreur
    return programme(utilisateur)
