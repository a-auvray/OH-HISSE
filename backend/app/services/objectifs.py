"""Objectifs : progression vers la cible (partagée par les routes et les briefings)."""

import datetime as dt

from fastapi import HTTPException, status
from sqlmodel import Session, col, select

from app.models import Bloc, BlocObjectif, Exercice, Objectif, Utilisateur
from app.schemas.objectifs import BlocAssocie, ObjectifLu, Progression
from app.services import streetlifting as service
from app.services import suivi, vie_courante

# Le 1RM « actuel » : le meilleur estimé sur les quatre dernières semaines.
FENETRE_PROGRESSION = dt.timedelta(weeks=4)


def verifier_cible(exercice: Exercice, valeur_cible_kg: float) -> None:
    """Un objectif vise le 1RM d'un exercice principal ; en charge externe, la cible est la barre."""
    if exercice.categorie != "principal":
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"« {exercice.nom} » est un exercice de renfo : on ne vise pas de 1RM dessus.",
        )
    if exercice.charge_externe and valeur_cible_kg <= 0:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Pour « {exercice.nom} », la cible est la charge à la barre : elle doit dépasser 0 kg.",
        )


def progression(
    session: Session, utilisateur: Utilisateur, objectif: Objectif, jour: dt.date
) -> Progression | None:
    """Le chemin parcouru du max de départ à la cible (et non de zéro à la cible).

    Départ : le max que tu as indiqué, et alors seules les séances depuis ce jour comptent ; sinon la
    première estimation connue.
    """
    points = [
        p for p in service.evolution(session, utilisateur, objectif.exercice_id) if p.e1rm_lest_kg is not None
    ]
    depart = objectif.depart_kg
    if depart is not None:
        points = [p for p in points if objectif.depart_le is None or p.date >= objectif.depart_le]
    elif points:
        depart = points[0].e1rm_lest_kg
    if depart is None:
        return None
    cible = objectif.valeur_cible_kg
    if points:
        recents = [p for p in points if p.date > jour - FENETRE_PROGRESSION] or [points[-1]]
        meilleur = max(recents, key=lambda p: p.e1rm_lest_kg or 0)
        assert meilleur.e1rm_lest_kg is not None  # noqa: S101
        actuel, le = meilleur.e1rm_lest_kg, meilleur.date
    else:
        actuel, le = depart, objectif.depart_le or jour
    # L'estimation de départ dépasse déjà la cible : elle contredit l'objectif (on ne vise pas ce qu'on
    # a). Sans max indiqué, on ne l'annonce pas « atteint », on le demande.
    a_preciser = objectif.depart_kg is None and depart >= cible > 0
    # Une cible atteinte le reste, même quand la séance sort des quatre dernières semaines.
    atteinte = not a_preciser and any((p.e1rm_lest_kg or 0) >= cible for p in points)
    if a_preciser:
        pourcentage = 0.0
    elif atteinte or actuel >= cible:
        pourcentage = 100.0
    elif cible <= depart:
        pourcentage = 0.0
    else:
        pourcentage = min(100.0, max(0.0, (actuel - depart) / (cible - depart) * 100))
    return Progression(
        e1rm_lest_kg=actuel,
        le=le,
        pourcentage=round(pourcentage, 1),
        cible_atteinte=(atteinte or actuel >= cible) and not a_preciser,
        depart_kg=depart,
        depart_a_preciser=a_preciser,
    )


def lecture(session: Session, utilisateur: Utilisateur, objectif: Objectif) -> ObjectifLu:
    jour = vie_courante.aujourdhui()
    exercice = session.get(Exercice, objectif.exercice_id)
    blocs = session.exec(
        select(Bloc)
        .join(BlocObjectif, col(BlocObjectif.bloc_id) == Bloc.id)
        .where(BlocObjectif.objectif_id == objectif.id)
        .order_by(col(Bloc.debut))
    ).all()
    assert objectif.id is not None and exercice is not None  # noqa: S101
    return ObjectifLu(
        id=objectif.id,
        titre=objectif.titre,
        type=objectif.type,
        exercice_id=objectif.exercice_id,
        exercice=exercice.nom,
        charge_externe=exercice.charge_externe,
        valeur_cible_kg=objectif.valeur_cible_kg,
        date_cible=objectif.date_cible,
        principal=objectif.principal,
        depart_kg=objectif.depart_kg,
        statut=objectif.statut,
        jours_restants=(objectif.date_cible - jour).days,
        progression=progression(session, utilisateur, objectif, jour),
        revision=suivi.reviser_objectif(session, utilisateur, objectif, exercice, list(blocs), jour),
        calcul=suivi.calcul_du_max(session, utilisateur, objectif, exercice, jour),
        blocs=[BlocAssocie(id=b.id, nom=b.nom) for b in blocs if b.id is not None],
    )


def objectif_principal(session: Session, utilisateur: Utilisateur) -> ObjectifLu | None:
    """L'objectif principal en cours, sinon le premier objectif en cours."""
    en_cours = session.exec(
        select(Objectif)
        .where(Objectif.utilisateur_id == utilisateur.id, Objectif.statut == "en_cours")
        .order_by(col(Objectif.principal).desc(), col(Objectif.date_cible))
    ).first()
    return lecture(session, utilisateur, en_cours) if en_cours else None


def un_seul_principal(session: Session, utilisateur: Utilisateur, garder: Objectif) -> None:
    """Un seul objectif principal par personne : `garder` l'est, les autres ne le sont plus."""
    if not garder.principal:
        return
    for autre in session.exec(
        select(Objectif).where(Objectif.utilisateur_id == utilisateur.id, Objectif.id != garder.id)
    ).all():
        if autre.principal:
            autre.principal = False
            session.add(autre)
