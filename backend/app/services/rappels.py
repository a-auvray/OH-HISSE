"""Rappels : de la base vers le moteur, et retour.

Les charges et la forme du jour viennent de `blocs.seance_du_jour`, le service de la page « Séance du jour » :
un rappel ne peut donc pas annoncer autre chose que l'appli.
"""

import datetime as dt
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.models import EtatRappel, Nuit, Pesee, ReglagesRappels, Utilisateur
from app.moteurs import rappels as moteur
from app.moteurs.rappels import Choix, Decision, Etat, Faits, Genre, Mesure, Occurrence, Reglages, Section
from app.services import blocs, streetlifting, suivi


def reglages(session: Session, utilisateur: Utilisateur) -> ReglagesRappels:
    """Les réglages enregistrés, ou ceux de départ (pas encore en base)."""
    assert utilisateur.id is not None  # noqa: S101
    ligne = session.exec(
        select(ReglagesRappels).where(ReglagesRappels.utilisateur_id == utilisateur.id)
    ).first()
    return ligne or ReglagesRappels(utilisateur_id=utilisateur.id)


def _pour_le_moteur(ligne: ReglagesRappels) -> Reglages:
    return Reglages(**ligne.model_dump(exclude={"id", "utilisateur_id", "fenetre"}))


# --- Les faits du jour -------------------------------------------------------------------------


def _valeurs(
    session: Session, utilisateur: Utilisateur, debut: dt.date, fin: dt.date
) -> tuple[dict[dt.date, float], dict[dt.date, float]]:
    """Poids et heures de sommeil notés, par jour."""
    pesees = session.exec(
        select(Pesee).where(Pesee.utilisateur_id == utilisateur.id, Pesee.date >= debut, Pesee.date <= fin)
    ).all()
    nuits = session.exec(
        select(Nuit).where(Nuit.utilisateur_id == utilisateur.id, Nuit.date >= debut, Nuit.date <= fin)
    ).all()
    return {p.date: p.poids_kg for p in pesees}, {n.date: n.heures for n in nuits}


def _prevues(tous: dict[int, suivi.Suivi], jour: dt.date) -> list[tuple[dt.date, dt.date]]:
    """Les séances datées à faire ce jour-là : ni faites, ni abandonnées, là où on les a décalées."""
    return [
        (m.date, m.date_fin or m.date)
        for lu in tous.values()
        if lu.bloc.fin is None or lu.bloc.fin >= jour
        for rang, m in enumerate(lu.modeles)
        if m.date is not None and m.date <= jour <= (m.date_fin or m.date)
        if rang not in lu.rangs_faits and rang not in lu.abandonnees
    ]


def _faits(session: Session, utilisateur: Utilisateur, r: Reglages, jour: dt.date) -> Faits:
    poids, nuits = _valeurs(session, utilisateur, jour, jour) if r.saisie else ({}, {})
    manque: list[Mesure] = []
    if r.saisie and not poids:
        manque.append("poids")
    if r.saisie and not nuits:
        manque.append("sommeil")
    prevues = _prevues(suivi.suivis(session, utilisateur, jour), jour) if r.seance else []
    return Faits(tuple(manque), tuple(prevues))


def _section_seance(session: Session, utilisateur: Utilisateur, faits: Faits, jour: dt.date) -> Section:
    seance = blocs.seance_du_jour(session, utilisateur, jour)
    en_plage = all(debut != fin for debut, fin in faits.seances)
    return moteur.texte_seance(
        moteur.FaitsSeance(
            nom=seance.nom or "à faire",
            exercices=tuple(
                moteur.Exercice(p.exercice, p.series, p.reps, p.lest_kg, p.charge_externe, p.duree_s)
                for p in seance.propositions
            ),
            alertes=tuple(seance.forme.consignes) if seance.forme else (),
            dernier_jour=min(fin for _, fin in faits.seances) if en_plage else None,
        ),
        jour,
    )


def _section_bilan(session: Session, utilisateur: Utilisateur, prevu: dt.date, jour: dt.date) -> Section:
    lundi = moteur.semaine_du_bilan(prevu)
    dimanche = lundi + dt.timedelta(days=6)
    # Deux programmes le même jour donnent une seule séance. Deux séances du même programme en restent deux,
    # même prévues sur les mêmes jours (« deux séances entre le 14 et le 20 »).
    faites: set[int | None] = set()
    manquees: set[tuple[dt.date | None, dt.date, int]] = set()
    for lu in suivi.suivis(session, utilisateur, jour).values():
        par_rang = {position % len(lu.modeles): s.id for position, s in lu.faites.items()}
        deja: Counter[tuple[dt.date | None, dt.date]] = Counter()
        for rang, m in enumerate(lu.modeles):
            quand = m.date_fin or m.date
            if quand is None or not lundi <= quand <= dimanche or rang in lu.abandonnees:
                continue
            if rang in par_rang:
                faites.add(par_rang[rang])
            elif lu.bloc.fin is None or lu.bloc.fin >= quand:  # sinon, le programme s'est arrêté avant
                manquees.add((m.date, quand, deja[m.date, quand]))
                deja[m.date, quand] += 1
    realisees = streetlifting.seances(session, utilisateur, lundi, dimanche)
    poids, nuits = _valeurs(session, utilisateur, lundi, dimanche)
    return moteur.texte_bilan(
        moteur.FaitsBilan(
            lundi=lundi,
            jusqu_a=min(dimanche, jour),
            prevues=len(faites) + len(manquees),
            faites=len(faites),
            autres=sum(1 for s in realisees if s.id not in faites),
            poids=poids,
            nuits=nuits,
        )
    )


# --- Le rappel en cours ------------------------------------------------------------------------


@dataclass(frozen=True)
class Lecture:
    decision: Decision
    sections: list[Section]
    reports: list[tuple[Choix, dt.datetime]]
    fin: dt.datetime  # la fin de la plage d'aujourd'hui


def _etats(session: Session, utilisateur: Utilisateur) -> dict[Genre, EtatRappel]:
    lignes = session.exec(select(EtatRappel).where(EtatRappel.utilisateur_id == utilisateur.id)).all()
    return {ligne.genre: ligne for ligne in lignes}  # type: ignore[misc]


def _decider(
    session: Session, utilisateur: Utilisateur, instant: dt.datetime
) -> tuple[Reglages, Faits, Decision]:
    r = _pour_le_moteur(reglages(session, utilisateur))
    faits = _faits(session, utilisateur, r, moteur.jour_de(instant))
    etats = {
        genre: Etat(e.jour, e.montre_le, e.reporte_a, e.vu)
        for genre, e in _etats(session, utilisateur).items()
    }
    return r, faits, moteur.evaluer(r, faits, etats, instant)


def lire(session: Session, utilisateur: Utilisateur, instant: dt.datetime) -> Lecture:
    r, faits, decision = _decider(session, utilisateur, instant)
    jour = moteur.jour_de(instant)
    sections = []
    for o in decision.dus:
        if o.genre == "saisie":
            sections.append(moteur.texte_saisie(faits.manque))
        elif o.genre == "seance":
            sections.append(_section_seance(session, utilisateur, faits, jour))
        else:
            sections.append(_section_bilan(session, utilisateur, o.jour, jour))
    return Lecture(
        decision,
        sections,
        moteur.reports_possibles(decision.dus, r, instant),
        moteur.instant_de(jour, r.fin),
    )


def apercu(session: Session, utilisateur: Utilisateur, jour: dt.date) -> list[Section]:
    """Ce que chaque rappel dirait aujourd'hui, même éteint ou hors de son heure."""
    r = Reglages(saisie=True, seance=True)
    faits = _faits(session, utilisateur, r, jour)
    saisie = (
        moteur.texte_saisie(faits.manque)
        if faits.manque
        else Section(
            "saisie", "Poids et sommeil déjà notés", ("Pas de rappel aujourd'hui.",), "/vie-courante"
        )
    )
    seance = (
        _section_seance(session, utilisateur, faits, jour)
        if faits.seances
        else Section(
            "seance", "Aucune séance prévue aujourd'hui", ("Pas de rappel aujourd'hui.",), "/streetlifting"
        )
    )
    choisi = reglages(session, utilisateur).bilan_jour
    dernier = jour - dt.timedelta(days=(jour.weekday() - choisi) % 7)
    return [saisie, seance, _section_bilan(session, utilisateur, dernier, jour)]


# --- Ce qui arrive au rappel -------------------------------------------------------------------


def _noter(session: Session, utilisateur: Utilisateur, voulues: Sequence[Occurrence], **valeurs: Any) -> None:
    assert utilisateur.id is not None  # noqa: S101
    identifiant = utilisateur.id
    for essai in (1, 2):
        lignes = _etats(session, utilisateur)
        for o in voulues:
            ligne = lignes.get(o.genre)
            if ligne is None:
                ligne = EtatRappel(utilisateur_id=identifiant, genre=o.genre, jour=o.jour)
            elif ligne.jour != o.jour:
                ligne.jour, ligne.montre_le, ligne.reporte_a, ligne.vu = o.jour, None, None, False
            for champ, valeur in valeurs.items():
                setattr(ligne, champ, valeur)
            session.add(ligne)
        try:
            session.commit()
            return
        except IntegrityError:
            # L'appli et le programme Windows ont créé la même ligne au même instant : on relit.
            session.rollback()
            if essai == 2:
                raise


def montrer(
    session: Session, utilisateur: Utilisateur, dus: Sequence[Occurrence], quand: dt.datetime
) -> None:
    """Le rappel est à l'écran : il ne sera pas notifié une seconde fois."""
    _noter(session, utilisateur, dus, montre_le=quand)


def ecarter(session: Session, utilisateur: Utilisateur, dus: Sequence[Occurrence]) -> None:
    """« C'est vu » : plus de rappel pour cette fois."""
    _noter(session, utilisateur, dus, vu=True)


def reporter(
    session: Session, utilisateur: Utilisateur, choix: Choix, instant: dt.datetime
) -> dt.datetime | None:
    """Reporte ce qui est à l'écran et ce qui l'était déjà : un seul report en attente. Rend le moment du
    retour, ou None si la plage horaire se termine avant."""
    r, faits, decision = _decider(session, utilisateur, instant)
    en_attente = {
        genre
        for genre, e in _etats(session, utilisateur).items()
        if e.reporte_a is not None and e.reporte_a > instant and not e.vu
    }
    actuelles = moteur.occurrences(r, faits, moteur.jour_de(instant))
    voulues = [o for o in actuelles if o in decision.dus or o.genre in en_attente]
    if not voulues:
        return None
    moment = moteur.report(choix, r, instant)
    _noter(session, utilisateur, voulues, montre_le=instant, reporte_a=moment)
    retours = [q for o in voulues if (q := moteur.quand(o, r, None, moment)) is not None]
    return min(retours, default=None)
