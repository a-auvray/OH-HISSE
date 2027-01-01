"""Rappels : que faut-il rappeler maintenant, et quand regarder de nouveau ?

Trois rappels (saisie du jour, séance prévue, bilan de la semaine), une seule notification. Fonctions pures :
l'instant, les réglages, ce qui est noté et ce qui a déjà été montré entrent ; la décision sort. L'appli et le
programme Windows posent la même question à ce même moteur.

- **Plage horaire** : rien n'est montré avant `debut` ni à partir de `fin`. Un rappel manqué
  (ordinateur éteint) est donc montré plus tard dans la journée s'il en est encore temps, une seule fois.
- **Une occurrence par jour** : la saisie et la séance valent pour le jour même ; le bilan attend jusqu'au
  lendemain.
- **Reporter** remplace le report précédent : il n'y a jamais deux reports en attente.

Les instants se comparent en UTC : à l'heure de Paris, une heure n'existe pas ou existe deux fois au
changement d'heure.
"""

import datetime as dt
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from statistics import mean
from typing import Literal
from zoneinfo import ZoneInfo

from app.moteurs.briefing import JOURS, MOIS

PARIS = ZoneInfo("Europe/Paris")

Genre = Literal["seance", "saisie", "bilan"]
Choix = Literal["30min", "1h", "soir"]
Mesure = Literal["poids", "sommeil"]

# « Ce soir » : 19 h, ou une heure avant la fin de la plage si elle se termine plus tôt.
SOIR = dt.time(19)
DIMANCHE = 6


@dataclass(frozen=True)
class Reglages:
    debut: dt.time = dt.time(8)
    fin: dt.time = dt.time(21)
    saisie: bool = True
    saisie_heure: dt.time = dt.time(8)
    seance: bool = True
    seance_heure: dt.time = dt.time(8)
    bilan: bool = True
    bilan_jour: int = DIMANCHE  # 0 : lundi
    bilan_heure: dt.time = SOIR

    def heure(self, genre: Genre) -> dt.time:
        return {"seance": self.seance_heure, "saisie": self.saisie_heure, "bilan": self.bilan_heure}[genre]


@dataclass(frozen=True)
class Faits:
    """Ce qu'il en est aujourd'hui."""

    manque: tuple[Mesure, ...] = ()
    # Premier et dernier jour possibles des séances prévues, ni faites ni abandonnées, à leur date actuelle.
    seances: tuple[tuple[dt.date, dt.date], ...] = ()


@dataclass(frozen=True)
class Etat:
    """Ce qui est déjà arrivé à un rappel, pour l'occurrence de `jour`."""

    jour: dt.date
    montre_le: dt.datetime | None = None
    reporte_a: dt.datetime | None = None
    vu: bool = False


@dataclass(frozen=True)
class Occurrence:
    genre: Genre
    jour: dt.date
    limite: dt.date  # dernier jour où la montrer


@dataclass(frozen=True)
class Decision:
    dus: tuple[Occurrence, ...]  # à montrer maintenant, en une seule notification
    a_signaler: bool  # au moins un n'a pas encore été montré (ou revient après un report)
    prochain: dt.datetime  # quand la réponse peut changer d'elle-même (UTC)


def instant_de(jour: dt.date, heure: dt.time) -> dt.datetime:
    return dt.datetime.combine(jour, heure, PARIS).astimezone(dt.UTC)


def jour_de(instant: dt.datetime) -> dt.date:
    return instant.astimezone(PARIS).date()


def occurrences(reglages: Reglages, faits: Faits, jour: dt.date) -> list[Occurrence]:
    """Les rappels qui ont une raison d'être ce jour-là, quelle que soit l'heure."""
    voulues = []
    # Une séance à faire « entre le 14 et le 20 » : le premier jour, puis le dernier. Pas tous les jours.
    if reglages.seance and any(jour in bornes for bornes in faits.seances):
        voulues.append(Occurrence("seance", jour, jour))
    if reglages.saisie and faits.manque:
        voulues.append(Occurrence("saisie", jour, jour))
    if reglages.bilan:
        depuis = (jour.weekday() - reglages.bilan_jour) % 7
        if depuis <= 1:
            prevu = jour - dt.timedelta(days=depuis)
            voulues.append(Occurrence("bilan", prevu, prevu + dt.timedelta(days=1)))
    return voulues


def quand(
    occurrence: Occurrence, reglages: Reglages, etat: Etat | None, depuis: dt.datetime
) -> dt.datetime | None:
    """Le premier moment, à partir de `depuis`, où ce rappel peut se montrer. None : plus jamais."""
    depuis = max(depuis.astimezone(dt.UTC), instant_de(occurrence.jour, reglages.heure(occurrence.genre)))
    if etat is not None and etat.reporte_a is not None:
        depuis = max(depuis, etat.reporte_a.astimezone(dt.UTC))
    jour = jour_de(depuis)
    while jour <= occurrence.limite:
        moment = max(depuis, instant_de(jour, reglages.debut))
        if moment < instant_de(jour, reglages.fin):
            return moment
        jour += dt.timedelta(days=1)
    return None


def evaluer(reglages: Reglages, faits: Faits, etats: Mapping[Genre, Etat], instant: dt.datetime) -> Decision:
    instant = instant.astimezone(dt.UTC)
    jour = jour_de(instant)
    # Demain, tout recommence : nouvelles données à noter, nouvelle séance.
    reveils = [instant_de(jour + dt.timedelta(days=1), reglages.debut)]
    dus = []
    a_signaler = False
    for occurrence in occurrences(reglages, faits, jour):
        etat = etats.get(occurrence.genre)
        if etat is not None and etat.jour != occurrence.jour:
            etat = None  # c'était une autre fois
        if etat is not None and etat.vu:
            continue
        moment = quand(occurrence, reglages, etat, instant)
        if moment is None:
            continue
        if moment > instant:
            reveils.append(moment)
            continue
        dus.append(occurrence)
        reveils.append(instant_de(jour, reglages.fin))
        # Montré avant l'heure voulue : il revient d'un report, ou l'heure a été changée depuis.
        voulu = instant_de(occurrence.jour, reglages.heure(occurrence.genre))
        if etat is not None and etat.reporte_a is not None:
            voulu = max(voulu, etat.reporte_a)
        a_signaler |= etat is None or etat.montre_le is None or etat.montre_le < voulu
    return Decision(tuple(dus), a_signaler, min(reveils))


# --- Reporter ----------------------------------------------------------------------------------


def heure_du_soir(reglages: Reglages) -> dt.time:
    fin = reglages.fin.hour * 60 + reglages.fin.minute - 60
    debut = reglages.debut.hour * 60 + reglages.debut.minute
    minutes = max(debut, min(SOIR.hour * 60 + SOIR.minute, fin))
    return dt.time(minutes // 60, minutes % 60)


def report(choix: Choix, reglages: Reglages, instant: dt.datetime) -> dt.datetime:
    """Le moment demandé. « Ce soir » demandé quand c'est déjà le soir : dans une heure."""
    instant = instant.astimezone(dt.UTC)
    if choix == "30min":
        return instant + dt.timedelta(minutes=30)
    soir = instant_de(jour_de(instant), heure_du_soir(reglages))
    if choix == "soir" and soir > instant:
        return soir
    return instant + dt.timedelta(hours=1)


def reports_possibles(
    dus: Sequence[Occurrence], reglages: Reglages, instant: dt.datetime
) -> list[tuple[Choix, dt.datetime]]:
    """Les choix tenables : on ne propose pas « dans 1 h » si la plage se termine avant."""
    choix: list[tuple[Choix, dt.datetime]] = []
    for c in ("30min", "1h", "soir"):
        moment = report(c, reglages, instant)
        if c == "soir" and moment != instant_de(jour_de(instant), heure_du_soir(reglages)):
            continue  # c'est déjà le soir
        if any(quand(o, reglages, None, moment) == moment for o in dus):
            choix.append((c, moment))
    return choix


# --- Les textes --------------------------------------------------------------------------------


@dataclass(frozen=True)
class Section:
    """Un rappel en mots. Plusieurs sections : toujours une seule notification."""

    genre: Genre
    titre: str
    lignes: tuple[str, ...]
    chemin: str  # la page où agir
    alerte: str | None = None


@dataclass(frozen=True)
class Exercice:
    """Une ligne de la séance du jour, telle que l'auto-régulation l'a calculée."""

    nom: str
    series: int
    reps: int
    charge_kg: float | None
    charge_externe: bool = False
    duree_s: int | None = None  # un maintien : des secondes, pas des répétitions


@dataclass(frozen=True)
class FaitsSeance:
    nom: str
    exercices: tuple[Exercice, ...]
    alertes: tuple[str, ...] = ()
    dernier_jour: dt.date | None = None  # séance à faire dans une plage de jours


@dataclass(frozen=True)
class FaitsBilan:
    lundi: dt.date
    jusqu_a: dt.date  # dernier jour compté : dimanche, ou aujourd'hui si la semaine n'est pas finie
    prevues: int
    faites: int  # parmi celles qui étaient prévues
    autres: int  # faites, sans avoir été prévues cette semaine-là
    poids: Mapping[dt.date, float]
    nuits: Mapping[dt.date, float]


def semaine_du_bilan(jour: dt.date) -> dt.date:
    """Le lundi de la semaine résumée : celle qui se termine le dimanche, sinon la dernière semaine finie."""
    lundi = jour - dt.timedelta(days=jour.weekday())
    return lundi if jour.weekday() == DIMANCHE else lundi - dt.timedelta(days=7)


def nombre(valeur: float) -> str:
    return f"{valeur:.2f}".rstrip("0").rstrip(".").replace(".", ",")


def pluriel(n: int, mot: str) -> str:
    return f"{n} {' '.join(m + 's' * (n > 1) for m in mot.split())}"


def _charge(e: Exercice) -> str:
    if e.charge_kg is None:
        return "charge à choisir"
    if e.charge_externe:
        return f"à {nombre(e.charge_kg)} kg"
    return f"à +{nombre(e.charge_kg)} kg" if e.charge_kg else "au poids du corps"


def texte_saisie(manque: Sequence[Mesure]) -> Section:
    if len(manque) == 2:
        titre, ligne = "Poids et sommeil à noter", "Rien n'est encore noté pour aujourd'hui."
    elif "poids" in manque:
        titre, ligne = "Poids à noter", "Ton sommeil est déjà noté."
    else:
        titre, ligne = "Sommeil à noter", "Ton poids est déjà noté."
    return Section("saisie", titre, (ligne,), "/vie-courante")


def texte_seance(f: FaitsSeance, jour: dt.date) -> Section:
    lignes = [
        f"{e.nom} : {e.series} × {f'{e.duree_s} s' if e.duree_s else e.reps} {_charge(e)}"
        for e in f.exercices
    ]
    if f.dernier_jour is not None:
        fin = f"{JOURS[f.dernier_jour.weekday()]} {f.dernier_jour.day}"
        lignes.append("Dernier jour pour la faire" if f.dernier_jour == jour else f"À faire d'ici {fin}")
    return Section(
        "seance",
        f"Séance du jour : {f.nom}",
        tuple(lignes),
        "/streetlifting/seance-du-jour",
        " · ".join(f.alertes) or None,
    )


def _periode(lundi: dt.date) -> str:
    dimanche = lundi + dt.timedelta(days=6)
    mois = f" {MOIS[lundi.month - 1]}" if lundi.month != dimanche.month else ""
    return f"du {lundi.day}{mois} au {dimanche.day} {MOIS[dimanche.month - 1]}"


def texte_bilan(f: FaitsBilan) -> Section:
    lignes = []
    if f.prevues:
        lignes.append(f"{pluriel(f.faites, 'séance faite')} sur {pluriel(f.prevues, 'prévue')}")
        if f.autres:
            lignes.append(f"{pluriel(f.autres, 'autre séance faite')}")
    elif f.autres:
        lignes.append(f"{pluriel(f.autres, 'séance faite')}, rien n'était prévu au calendrier")
    else:
        lignes.append("Aucune séance faite ni prévue")

    jours = [f.lundi + dt.timedelta(days=n) for n in range((f.jusqu_a - f.lundi).days + 1)]
    for nom, unite, compte, valeurs in (
        ("Poids", "kg", "jour noté", f.poids),
        ("Sommeil", "h", "nuit notée", f.nuits),
    ):
        notes = [valeurs[j] for j in jours if j in valeurs]
        if not notes:
            lignes.append(f"{nom} : rien de noté")
            continue
        absents = [f"{JOURS[j.weekday()][:3]}." for j in jours if j not in valeurs]
        suite = f" ; manque {', '.join(absents)}" if absents else ""
        lignes.append(
            f"{nom} moyen : {nombre(round(mean(notes), 1))} {unite} ({pluriel(len(notes), compte)}{suite})"
        )
    return Section("bilan", f"Ta semaine {_periode(f.lundi)}", tuple(lignes), "/vie-courante/briefings")
