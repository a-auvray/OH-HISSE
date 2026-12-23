"""Adapte la suite d'un programme à ce qui a vraiment été fait.

Fonctions pures. Principe, seuils, sources et hypothèses : docs/recherche/adaptation-du-programme.md.

Le programme écrit ne change jamais : on rejoue les séances faites dans l'ordre, et on en tire un
facteur à appliquer aux charges à venir. Une séance se compare à ce qui était demandé ce jour-là, et
rien ne bouge sur une seule séance.
"""

import datetime as dt
import tomllib
from collections.abc import Callable, Sequence
from dataclasses import dataclass, replace
from functools import lru_cache
from pathlib import Path
from statistics import mean
from typing import Literal

from app.moteurs.autoregulation import baisse_apres_coupure
from app.moteurs.rpe import POURCENTAGES, RPE_MAX, RPE_MIN, Serie, arrondir, pourcentage_effort

Sens = Literal["baisse", "hausse"]
# Moins d'un demi pour cent d'écart avec le programme : autant dire le programme.
NEGLIGEABLE = 0.005


@dataclass(frozen=True)
class Regles:
    tolerance_jours: int
    ecart_reps: int
    seuil: float
    rpe_informatif: float
    seances: int
    jours: int
    poids_necessaire: float
    poids_attenue: float
    baisse_max: float
    hausse_max: float
    total_min: float
    total_max: float
    sommeil_h: float
    ressenti: int
    recuperation_h: float
    baisse_du_jour: float
    progres_par_semaine: float
    seances_niveau: int
    jours_niveau: int
    rpe_cluster_dur: float
    marge_hausse_kg: float
    objectif_baisse_max: float
    objectif_hausse_max: float


FICHIER_REGLES = Path(__file__).parent / "regles" / "adaptation.toml"


@lru_cache
def charger_regles(chemin: Path = FICHIER_REGLES) -> Regles:
    with chemin.open("rb") as f:
        brut = tomllib.load(f)
    objectif = brut["objectif"]
    return Regles(
        **brut["rattachement"],
        **brut["jugement"],
        **brut["tendance"],
        **brut["attenuantes"],
        baisse_du_jour=brut["jour"]["baisse"],
        progres_par_semaine=objectif["progres_par_semaine"],
        seances_niveau=objectif["seances"],
        jours_niveau=objectif["jours"],
        rpe_cluster_dur=objectif["rpe_cluster_dur"],
        marge_hausse_kg=objectif["marge_hausse_kg"],
        objectif_baisse_max=objectif["baisse_max"],
        objectif_hausse_max=objectif["hausse_max"],
    )


# --- Une séance comparée à ce qui était prévu -----------------------------------------


@dataclass(frozen=True)
class Demande:
    """Ce que le programme demandait pour une série."""

    reps: int
    rpe: float
    charge_kg: float
    # Charge calculée par l'appli le jour même : elle suivait déjà la forme, le facteur ne s'y ajoute pas.
    calculee: bool = False


@dataclass(frozen=True)
class SeanceFaite:
    date: dt.date
    poids_kg: float  # poids du corps pris en compte ce jour-là (0 pour une charge externe)
    series: tuple[tuple[Serie, Demande], ...]
    # Jours depuis la fois précédente sur ce mouvement ; None : première fois.
    repos_jours: int | None = None


def _capacite(charge: float, reps: int, rpe: float, exercice: str | None) -> float | None:
    """Le max que « vaut » cette série d'après la table ; None si la table ne va pas si loin."""
    effort = reps + (RPE_MAX - max(rpe, RPE_MIN))
    return None if effort > len(POURCENTAGES) else charge / pourcentage_effort(effort, exercice)


def ecart(seance: SeanceFaite, facteur: float, exercice: str | None, regles: Regles) -> float | None:
    """De combien la séance s'écarte de ce qui était demandé (−0,06 = 6 % plus dure), ou None."""
    ecarts = []
    for serie, demande in seance.series:
        effort = RPE_MAX if serie.echec else serie.rpe
        if effort is None or (effort < regles.rpe_informatif and demande.rpe < regles.rpe_informatif):
            continue
        voulu = (seance.poids_kg + demande.charge_kg) * (1 if demande.calculee else facteur)
        faite = _capacite(seance.poids_kg + serie.lest_kg, serie.reps, effort, exercice)
        prevue = _capacite(voulu, demande.reps, demande.rpe, exercice)
        if faite is not None and prevue:
            ecarts.append(faite / prevue - 1)
    return mean(ecarts) if ecarts else None


# --- Une tendance, ou une mauvaise séance ? -------------------------------------------


@dataclass(frozen=True)
class Jugement:
    date: dt.date
    ecart: float
    dure: bool
    facile: bool
    attenuante: str | None = None  # ce qui explique une séance dure


@dataclass(frozen=True)
class Decision:
    sens: Sens
    dates: tuple[dt.date, ...]  # les séances qui la justifient
    le: dt.date


@dataclass(frozen=True)
class Suite:
    facteur: float = 1.0  # à appliquer à la charge totale des séances à venir
    jugements: tuple[Jugement, ...] = ()
    decision: Decision | None = None

    @property
    def a_surveiller(self) -> Jugement | None:
        """La dernière séance était dure, mais une seule ne suffit pas pour changer la suite."""
        dernier = self.jugements[-1] if self.jugements else None
        if dernier is None or not dernier.dure:
            return None
        return None if self.decision and self.decision.le == dernier.date else dernier


def _tendance(fenetre: Sequence[Jugement], regles: Regles) -> tuple[float, Sens] | None:
    """Le changement qu'imposent les dernières séances, ou None."""
    moyenne = mean(j.ecart for j in fenetre)
    dures = [j for j in fenetre if j.dure]
    poids = sum(regles.poids_attenue if j.attenuante else 1.0 for j in dures)
    if poids >= regles.poids_necessaire and moyenne < 0:
        return max(moyenne, -regles.baisse_max), "baisse"
    if not dures and sum(j.facile for j in fenetre) >= regles.poids_necessaire:
        return min(moyenne, regles.hausse_max), "hausse"
    return None


def suivre(
    seances: Sequence[SeanceFaite],
    exercice: str | None = None,
    attenuante: Callable[[dt.date], str | None] = lambda _: None,
    regles: Regles | None = None,
) -> Suite:
    """Rejoue les séances du programme sur un mouvement, de la plus ancienne à la plus récente.

    `attenuante` : ce qui explique une séance dure ce jour-là (nuit courte…), demandé seulement si utile.
    """
    regles = regles or charger_regles()
    suite = Suite()
    fenetre: list[Jugement] = []
    for seance in seances:
        demande = min(suite.facteur, 1 - baisse_apres_coupure(seance.repos_jours))
        mesure = ecart(seance, demande, exercice, regles)
        if mesure is None:
            continue
        dure = mesure <= -regles.seuil
        jugement = Jugement(
            seance.date, mesure, dure, mesure >= regles.seuil, attenuante(seance.date) if dure else None
        )
        limite = seance.date - dt.timedelta(days=regles.jours)
        fenetre = [*(j for j in fenetre if j.date > limite), jugement][-regles.seances :]
        suite = replace(suite, jugements=(*suite.jugements, jugement))
        changement = _tendance(fenetre, regles)
        if changement is None:
            continue
        variation, sens = changement
        facteur = min(max(suite.facteur * (1 + variation), 1 + regles.total_min), 1 + regles.total_max)
        if abs(facteur - 1) < NEGLIGEABLE:
            facteur = 1.0
        dates = tuple(j.date for j in fenetre if (j.dure if sens == "baisse" else j.facile))
        suite = replace(suite, facteur=facteur, decision=Decision(sens, dates, seance.date))
        # Le niveau a changé : on repart de zéro, il faudra de nouveau deux séances pour en changer.
        fenetre = []
    return suite


# --- Les charges à venir --------------------------------------------------------------


def adapter_charge(charge_kg: float, poids_kg: float, facteur: float, pas: float) -> float:
    """La charge écrite dans le programme, une fois le facteur appliqué à la charge totale."""
    if facteur == 1:
        return charge_kg
    return max(0.0, arrondir((poids_kg + charge_kg) * facteur - poids_kg, pas))


def _dates(dates: Sequence[dt.date]) -> str:
    textes = [f"{d.day}/{d.month}" for d in dates]
    return textes[0] if len(textes) == 1 else f"{', '.join(textes[:-1])} et {textes[-1]}"


def pourcent(valeur: float) -> str:
    return f"{abs(valeur) * 100:.1f}".removesuffix(".0").replace(".", ",") + " %"


def expliquer(suite: Suite) -> str | None:
    """Ce qui change dans la suite du programme, et pourquoi, en une phrase."""
    decision = suite.decision
    if decision is not None and suite.facteur != 1:
        sens = "moins" if suite.facteur < 1 else "plus"
        effort = "dures" if decision.sens == "baisse" else "faciles"
        # Une baisse déjà en partie rattrapée (ou l'inverse) : le dire, sinon la phrase se contredit.
        retour = {"moins": "remonte à ", "plus": "redescend à "}[sens]
        ton = "La charge " + retour if (sens == "moins") != (decision.sens == "baisse") else ""
        return (
            f"{ton}{pourcent(suite.facteur - 1)} de {sens} que ton programme : "
            f"{len(decision.dates)} séances plus {effort} que prévu ({_dates(decision.dates)})"
        )
    return None


def expliquer_surveillance(suite: Suite) -> str | None:
    j = suite.a_surveiller
    if j is None:
        return None
    cause = f", {j.attenuante}" if j.attenuante else ""
    return (
        f"Séance du {j.date.day}/{j.date.month} plus dure que prévu{cause} : "
        "une seule ne suffit pas, le programme ne change pas"
    )


# --- L'objectif ------------------------------------------------------------------------


@dataclass(frozen=True)
class Mesure:
    date: dt.date
    total_kg: float  # max estimé, poids du corps compris


@dataclass(frozen=True)
class Revision:
    cible_total_kg: float
    niveau_total_kg: float
    sens: Sens


@dataclass(frozen=True)
class Niveau:
    """Le niveau actuel, et ce dont il est fait : de quoi refaire le calcul à la main."""

    total_kg: float
    mesures: tuple[Mesure, ...]  # celles dont on fait la moyenne
    plafond: Mesure | None  # le cluster dur, plus récent, qui limite cette moyenne


def niveau_actuel(
    mesures: Sequence[Mesure], clusters: Sequence[Mesure], jour: dt.date, regles: Regles | None = None
) -> Niveau | None:
    """Le niveau actuel : moyenne des dernières mesures, plafonnée par un cluster dur plus récent."""
    regles = regles or charger_regles()
    limite = jour - dt.timedelta(days=regles.jours_niveau)
    recentes = [m for m in mesures if limite < m.date <= jour][-regles.seances_niveau :]
    depuis = recentes[-1].date if recentes else limite
    plafonds = [c for c in clusters if depuis < c.date <= jour]
    plafond = min(plafonds, key=lambda c: c.total_kg, default=None)
    moyenne = mean(m.total_kg for m in recentes) if recentes else None
    if plafond is not None and (moyenne is None or plafond.total_kg < moyenne):
        return Niveau(plafond.total_kg, tuple(recentes), plafond)
    return None if moyenne is None else Niveau(moyenne, tuple(recentes), None)


def capacite_cluster(serie: Serie, poids_kg: float, exercice: str | None, regles: Regles) -> float | None:
    """Ce qu'un cluster dur prouve au plus : avec des pauses, on fait au moins aussi bien que d'une traite."""
    effort = RPE_MAX if serie.echec else serie.rpe
    if serie.methode != "cluster" or effort is None or effort < regles.rpe_cluster_dur or serie.reps < 1:
        return None
    return _capacite(poids_kg + serie.lest_kg, serie.reps, effort, exercice)


def reviser(
    cible_total_kg: float,
    sens: Sens,
    mesures: Sequence[Mesure],
    clusters: Sequence[Mesure],
    jour: dt.date,
    echeance: dt.date,
    regles: Regles | None = None,
) -> Revision | None:
    """La cible que la tendance rend plus juste, ou None si celle d'origine tient."""
    regles = regles or charger_regles()
    lu = niveau_actuel(mesures, clusters, jour, regles)
    if lu is None or echeance < jour:
        return None
    niveau = lu.total_kg
    projection = niveau * (1 + regles.progres_par_semaine * (echeance - jour).days / 7)
    if sens == "baisse" and projection < cible_total_kg:
        cible = max(projection, cible_total_kg * (1 - regles.objectif_baisse_max))
    elif sens == "hausse" and projection > cible_total_kg + regles.marge_hausse_kg:
        cible = min(projection, cible_total_kg * (1 + regles.objectif_hausse_max))
    else:
        return None
    return Revision(cible, niveau, sens)
