"""Vie courante : de la base vers les moteurs (récupération, cheat meal, sommeil)."""

import datetime as dt
from dataclasses import dataclass
from zoneinfo import ZoneInfo

from sqlmodel import Session, col, select

from app.models import CheatMeal, Nuit, SortieMer, Utilisateur
from app.moteurs import cheat_meal, fatigue, recuperation, sommeil
from app.moteurs.fatigue import RenfoDose, SeanceDosee, SerieDosee
from app.moteurs.recuperation import NuitResumee, SeanceResumee, SerieResumee, SortieResumee
from app.services import streetlifting

PARIS = ZoneInfo("Europe/Paris")
# Assez d'historique pour l'habituation (28 jours avant la semaine en cours) et la fatigue qui traîne.
JOURS_D_HISTORIQUE = 42


def maintenant() -> dt.datetime:
    return dt.datetime.now(PARIS)


def aujourdhui() -> dt.date:
    """Le jour, à Paris : le serveur peut être en UTC, le jour ne change pas à la même heure."""
    return maintenant().date()


@dataclass(frozen=True)
class Donnees:
    seances: list[SeanceResumee]  # séries de travail, pour le verdict « écart mérité ? »
    dosees: list[SeanceDosee]  # tout ce qui fatigue : travail, back-off, renfo
    sorties: list[SortieResumee]
    nuits: list[NuitResumee]
    dernier_cheat_meal: dt.date | None


def donnees(session: Session, utilisateur: Utilisateur, instant: dt.datetime) -> Donnees:
    depuis = instant.date() - dt.timedelta(days=JOURS_D_HISTORIQUE)
    slugs = {e.id: e.slug for e in streetlifting.exercices_accessibles(session, utilisateur)}
    lignes = streetlifting.seances(session, utilisateur, debut=depuis, fin=instant.date())
    seances = [
        SeanceResumee(
            s.date,
            tuple(
                SerieResumee(x.reps, x.rpe, x.echec)
                for x in s.series
                if x.type_serie == streetlifting.TRAVAIL
            ),
            s.ressenti,
        )
        for s in lignes
        if any(x.type_serie == streetlifting.TRAVAIL for x in s.series)
    ]
    dosees = [
        SeanceDosee(
            s.date,
            tuple(
                SerieDosee(slugs[x.exercice_id], x.reps, x.rpe, x.echec, x.prise, x.lest_kg) for x in s.series
            ),
            tuple(RenfoDose(slugs[x.exercice_id], x.series) for x in s.renfo),
            s.ressenti,
        )
        for s in lignes
    ]
    sorties = [
        SortieResumee(s.debut, s.duree_min, s.type, s.eau_c)  # type: ignore[arg-type]
        for s in session.exec(
            select(SortieMer).where(
                SortieMer.utilisateur_id == utilisateur.id,
                SortieMer.debut >= dt.datetime.combine(depuis, dt.time(), PARIS),
            )
        ).all()
    ]
    nuits = [
        NuitResumee(n.date, n.heures)
        for n in session.exec(
            select(Nuit).where(Nuit.utilisateur_id == utilisateur.id, Nuit.date >= depuis)
        ).all()
    ]
    dernier = session.exec(
        select(CheatMeal)
        .where(CheatMeal.utilisateur_id == utilisateur.id, CheatMeal.date <= instant.date())
        .order_by(col(CheatMeal.date).desc())
    ).first()
    return Donnees(seances, dosees, sorties, nuits, dernier.date if dernier else None)


def etat_musculaire(d: Donnees, instant: dt.datetime) -> fatigue.EtatMusculaire:
    return fatigue.etat(d.dosees, d.sorties, d.nuits, instant)


def etat_recuperation(d: Donnees, instant: dt.datetime) -> recuperation.EtatRecuperation:
    """L'état global (jauge, briefing, assistant de sortie), tiré de la récupération par muscle.

    Les petits muscles fatigués et l'eau froide ne changent pas la jauge : ils s'ajoutent aux raisons.
    """
    return resume(etat_musculaire(d, instant))


def resume(e: fatigue.EtatMusculaire) -> recuperation.EtatRecuperation:
    notes = [f"À surveiller : {nom.lower()} (récupération en cours)" for nom in e.petits_fatigues]
    return recuperation.EtatRecuperation(
        e.restant_h, e.total_h, e.fin, (*e.raisons, *notes, *e.avertissements)
    )


def verdict_cheat_meal(d: Donnees, instant: dt.datetime) -> cheat_meal.VerdictCheatMeal:
    return cheat_meal.verdict(d.seances, d.sorties, d.dernier_cheat_meal, instant)


def tendance_sommeil(d: Donnees, instant: dt.datetime) -> sommeil.Tendance:
    return sommeil.tendance(d.nuits, instant.date())
