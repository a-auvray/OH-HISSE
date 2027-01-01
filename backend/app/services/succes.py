"""Succès : lecture de l'historique, calcul quand il a changé, enregistrement.

Les succès ne sont pas recalculés à chaque affichage. Toute écriture d'une donnée personnelle marque le suivi
de son propriétaire « à recalculer » (écouteur ci-dessous, donc sans rien ajouter aux routes d'écriture) ; le
calcul a lieu à la consultation suivante. Il relit tout l'historique de la personne : à l'échelle d'un compte
c'est peu, et cela reste juste après une correction ou une suppression.
"""

import datetime as dt
import zlib
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import event, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as SessionSql
from sqlmodel import Session, col, func, select

from app.models import (
    Nuit,
    Objectif,
    SortieMer,
    SuccesObtenu,
    SuiviSucces,
    Utilisateur,
)
from app.models.commun import Personnel
from app.moteurs import classements, niveaux, poids, recommandations
from app.moteurs import succes as moteur
from app.services import blocs, marine, streetlifting, suivi, vie_courante

PARIS = ZoneInfo("Europe/Paris")
VENT_PLAUSIBLE_KMH = 200  # au-delà, c'est une faute de frappe, pas une tempête


@event.listens_for(SessionSql, "after_flush")
def _marquer_a_recalculer(session: SessionSql, _contexte: Any) -> None:
    proprietaires = {
        objet.utilisateur_id
        for objet in (*session.new, *session.dirty, *session.deleted)
        if isinstance(objet, Personnel) and not isinstance(objet, SuccesObtenu | SuiviSucces)
    }
    if proprietaires:
        session.connection().execute(
            update(SuiviSucces)
            .where(col(SuiviSucces.utilisateur_id).in_(proprietaires))
            .values(a_recalculer=True)
        )


# À augmenter quand les statistiques calculées changent : les suivis gardés sont alors refaits.
VERSION_CALCUL = 7


def version_catalogue() -> int:
    regles = f"{VERSION_CALCUL}|{niveaux.regles()['experience']}|{classements.regles()}|"
    regles += "|".join(f"{s.id}:{s.stat}:{s.seuil}" for s in moteur.catalogue())
    return zlib.crc32(regles.encode()) & 0x7FFFFFFF


def _seances(session: Session, utilisateur: Utilisateur) -> tuple[moteur.SeanceFaite, ...]:
    exercices = {e.id: e for e in streetlifting.exercices_accessibles(session, utilisateur)}
    pesees = streetlifting.pesees(session, utilisateur)
    faites = []
    for seance in streetlifting.seances(session, utilisateur):
        du_jour = poids.poids_a_la_date(pesees, seance.date)
        series = tuple(
            moteur.SerieFaite(
                slug=exercices[s.exercice_id].slug,
                charge_externe=exercices[s.exercice_id].charge_externe,
                reps=s.reps,
                lest_kg=s.lest_kg,
                rpe=s.rpe,
                echec=s.echec,
                type_serie=s.type_serie,
                methode=s.methode,
                menton=s.menton,
                reps_prevues=s.reps_prevues,
                rpe_cible=s.rpe_cible,
            )
            for s in seance.series
            # Un exercice personnel peut porter n'importe quel nom : seuls les communs comptent.
            if s.exercice_id in exercices
            and exercices[s.exercice_id].utilisateur_id is None
            and not streetlifting.simple_echauffement(s)
        )
        faites.append(moteur.SeanceFaite(seance.date, series, du_jour.kg if du_jour else None))
    return tuple(faites)


def _sortie(sortie: SortieMer) -> moteur.SortieFaite:
    niveau, tempete = marine.danger_sortie(sortie)
    return moteur.SortieFaite(
        jour=sortie.debut.astimezone(PARIS).date(),
        type=sortie.type,
        duree_min=sortie.duree_min,
        niveau=niveau,
        tempete=tempete and (sortie.vent_kmh or 0) <= VENT_PLAUSIBLE_KMH,
        spot_id=sortie.spot_id,
        distance_m=sortie.distance_m,
        eau_c=sortie.eau_c,
        vent_kmh=sortie.vent_kmh,
        vagues_m=sortie.vagues_m,
        conseille_min=None if sortie.eau_c is None else recommandations.durees(sortie.eau_c).conseille_min,
    )


def histoire(session: Session, utilisateur: Utilisateur, jour: dt.date) -> moteur.Histoire:
    assert utilisateur.id is not None  # noqa: S101
    moi = utilisateur.id
    rang = None
    if not utilisateur.est_demo:
        requete = (
            select(func.count())
            .select_from(Utilisateur)
            .where(col(Utilisateur.est_demo).is_(False), col(Utilisateur.id) <= moi)
        )
        rang = int(session.exec(requete).one())
    objectifs = session.exec(select(Objectif).where(Objectif.utilisateur_id == moi)).all()
    actuel = poids.poids_a_la_date(streetlifting.pesees(session, utilisateur), jour)
    return moteur.Histoire(
        aujourdhui=jour,
        inscrit_le=utilisateur.cree_le.astimezone(PARIS).date(),
        rang_inscription=rang,
        seances=_seances(session, utilisateur),
        sorties=tuple(
            _sortie(s) for s in session.exec(select(SortieMer).where(SortieMer.utilisateur_id == moi)).all()
        ),
        pesees=tuple(p.date for p in streetlifting.pesees(session, utilisateur)),
        nuits=tuple(
            (n.date, n.heures) for n in session.exec(select(Nuit).where(Nuit.utilisateur_id == moi)).all()
        ),
        objectifs=len(objectifs),
        objectifs_atteints=sum(1 for o in objectifs if o.statut == "atteint"),
        blocs_termines=sum(
            1
            for s in suivi.suivis(session, utilisateur, jour).values()
            if len(s.faites) >= blocs.total(s.bloc)
        ),
        poids_actuel_kg=actuel.kg if actuel else None,
        poids_max_kg=max((p.poids_kg for p in streetlifting.pesees(session, utilisateur)), default=None),
    )


def _suivi(session: Session, utilisateur: Utilisateur) -> SuiviSucces | None:
    return session.exec(select(SuiviSucces).where(SuiviSucces.utilisateur_id == utilisateur.id)).first()


def obtenus(session: Session, utilisateur: Utilisateur) -> dict[str, SuccesObtenu]:
    lignes = session.exec(select(SuccesObtenu).where(SuccesObtenu.utilisateur_id == utilisateur.id)).all()
    return {ligne.succes_id: ligne for ligne in lignes}


def actualiser(session: Session, utilisateur: Utilisateur) -> dict[str, float]:
    """Les statistiques à jour ; ne recalcule (et n'attribue) que si quelque chose a changé."""
    jour, version = vie_courante.aujourdhui(), version_catalogue()
    suivi = _suivi(session, utilisateur)
    if suivi and not suivi.a_recalculer and suivi.jour == jour and suivi.version_catalogue == version:
        return suivi.statistiques
    assert utilisateur.id is not None  # noqa: S101
    vecu = histoire(session, utilisateur, jour)
    statistiques = moteur.statistiques(vecu)
    statistiques["xp_activite"] = niveaux.experience_d_activite(vecu)
    actuelle = classements.saison_de(jour)
    for saison in (actuelle, classements.saison_precedente(actuelle)):
        statistiques.update(classements.statistiques_de_saison(vecu, saison))
    for succes in moteur.nouveaux(moteur.catalogue(), statistiques, set(obtenus(session, utilisateur))):
        session.add(SuccesObtenu(utilisateur_id=utilisateur.id, succes_id=succes.id))
    if suivi is None:
        suivi = SuiviSucces(
            utilisateur_id=utilisateur.id, jour=jour, version_catalogue=version, statistiques=statistiques
        )
    else:
        suivi.a_recalculer = False
        suivi.jour, suivi.version_catalogue, suivi.statistiques = jour, version, statistiques
    session.add(suivi)
    try:
        session.commit()
    except IntegrityError:
        # Deux onglets en même temps : l'autre vient d'enregistrer la même chose.
        session.rollback()
    return statistiques
