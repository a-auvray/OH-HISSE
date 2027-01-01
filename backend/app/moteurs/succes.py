"""Succès : ce qu'on a fait, résumé en statistiques, comparé au catalogue (`regles/succes.toml`).

Fonctions pures : elles ne connaissent ni la base ni l'heure (le jour est donné). Les statistiques portent sur
**tout l'historique**, jamais sur l'instant : une série de semaines compte même si elle est finie.
"""

import datetime as dt
import itertools
import tomllib
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Literal

from app.moteurs import rpe

FICHIER_CATALOGUE = Path(__file__).parent / "regles" / "succes.toml"

Categorie = Literal["streetlifting", "marine", "vie_courante", "objectifs", "secret"]
Rarete = Literal["commun", "rare", "epique", "mythique"]
Affichage = Literal["visible", "masque", "secret"]

# Un 1RM estimé n'est retenu que s'il vient d'une série lourde : au-delà, la table RPE devine trop.
RPE_MIN_ESTIMATION = 8.0
REPS_MAX_ESTIMATION = 6
EAU_ROUGE_C = 8.0  # même seuil que le niveau de danger (marine.toml)
EAU_MINIMALE_C = 5.0  # en dessous, la mer est classée noire : rien ne compte
BONNE_NUIT_H = 7.0


@dataclass(frozen=True)
class Succes:
    id: str
    nom: str
    description: str
    categorie: Categorie
    rarete: Rarete
    affichage: Affichage
    marque: str
    stat: str
    seuil: float


@lru_cache
def catalogue() -> tuple[Succes, ...]:
    with FICHIER_CATALOGUE.open("rb") as f:
        return tuple(Succes(**ligne) for ligne in tomllib.load(f)["succes"])


def nouveaux(liste: Iterable[Succes], statistiques: dict[str, float], deja_obtenus: set[str]) -> list[Succes]:
    """Les succès que ces statistiques débloquent et qui ne l'étaient pas encore."""
    return [s for s in liste if s.id not in deja_obtenus and statistiques.get(s.stat, 0) >= s.seuil]


# --- Entrées -------------------------------------------------------------------------------------


@dataclass(frozen=True)
class SerieFaite:
    slug: str
    charge_externe: bool
    reps: int
    lest_kg: float
    rpe: float | None = None
    echec: bool = False
    type_serie: str = "travail"
    methode: str | None = None
    menton: str | None = None
    reps_prevues: int | None = None
    rpe_cible: float | None = None


@dataclass(frozen=True)
class SeanceFaite:
    jour: dt.date
    series: tuple[SerieFaite, ...]
    poids_kg: float | None = None  # poids du corps retenu ce jour-là


@dataclass(frozen=True)
class SortieFaite:
    jour: dt.date
    type: str
    duree_min: int
    niveau: str | None  # vert, rouge, noir ; None sans conditions
    tempete: bool = False
    spot_id: int | None = None
    distance_m: float | None = None
    eau_c: float | None = None
    vent_kmh: float | None = None
    vagues_m: float | None = None
    # Temps conseillé pour la température de l'eau ; None : pas de limite liée au froid.
    conseille_min: int | None = None


@dataclass(frozen=True)
class Histoire:
    aujourdhui: dt.date
    inscrit_le: dt.date
    rang_inscription: int | None = None  # 1 pour le premier compte ; None pour un bac à sable démo
    seances: tuple[SeanceFaite, ...] = field(default=())
    sorties: tuple[SortieFaite, ...] = field(default=())
    pesees: tuple[dt.date, ...] = field(default=())
    nuits: tuple[tuple[dt.date, float], ...] = field(default=())
    objectifs: int = 0
    objectifs_atteints: int = 0
    blocs_termines: int = 0
    poids_actuel_kg: float | None = None
    poids_max_kg: float | None = None  # la pesée la plus haute


# --- Outils sur les dates ------------------------------------------------------------------------


def _lundi(jour: dt.date) -> dt.date:
    return jour - dt.timedelta(days=jour.weekday())


def plus_longue_suite(jours: Iterable[dt.date], pas: dt.timedelta) -> int:
    """Longueur de la plus longue suite de dates espacées exactement de `pas`."""
    tries = sorted(set(jours))
    meilleure = courante = 0
    precedent: dt.date | None = None
    for jour in tries:
        courante = courante + 1 if precedent is not None and jour - precedent == pas else 1
        meilleure = max(meilleure, courante)
        precedent = jour
    return meilleure


def maximum_sur(jours: Iterable[dt.date], duree_jours: int) -> int:
    """Le plus grand nombre de dates tenant dans une fenêtre de `duree_jours` jours (doublons comptés)."""
    tries = sorted(jours)
    meilleur = debut = 0
    for fin, jour in enumerate(tries):
        while (jour - tries[debut]).days >= duree_jours:
            debut += 1
        meilleur = max(meilleur, fin - debut + 1)
    return meilleur


# --- Streetlifting -------------------------------------------------------------------------------


def _estimation(serie: SerieFaite, poids_kg: float) -> float | None:
    """1RM estimé (charge totale) d'une série lourde de travail, sinon None."""
    lourd = serie.echec or (serie.rpe is not None and serie.rpe >= RPE_MIN_ESTIMATION)
    if serie.type_serie != "travail" or not lourd or serie.reps > REPS_MAX_ESTIMATION:
        return None
    if serie.menton == "limite":
        return None  # compté dans le max estimé, jamais comme un record
    return rpe.e1rm_total(
        rpe.Serie(serie.reps, serie.lest_kg, serie.rpe, serie.echec, serie.methode, serie.menton),
        poids_kg,
        serie.slug,
    )


def force_prouvee(serie: SerieFaite, poids_kg: float | None) -> float | None:
    """Ce que la série prouve, en charge ajoutée ou à la barre : ce qui a réellement été soulevé.

    Un max estimé ne valide ni palier, ni rang, ni classement : il faut avoir fait la répétition. Un cluster
    en prouve une ; une négative, un maintien, une demi-traction ou un menton qui ne passe pas franchement la
    barre n'en prouvent aucune.
    """
    faite = rpe.Serie(serie.reps, serie.lest_kg, serie.rpe, serie.echec, serie.methode, serie.menton)
    return serie.lest_kg if rpe.complete(faite) and serie.menton != "limite" else None


def records(seances: tuple[SeanceFaite, ...]) -> list[tuple[dt.date, str]]:
    """Les records de 1RM estimé battus : (jour, exercice). La première fois d'un exercice n'en est pas un."""
    meilleurs: dict[str, float] = {}
    battus: list[tuple[dt.date, str]] = []
    for seance in sorted(seances, key=lambda s: s.jour):
        du_jour: dict[str, float] = {}
        for serie in seance.series:
            base = 0.0 if serie.charge_externe else seance.poids_kg
            estimation = _estimation(serie, base) if base is not None else None
            if estimation is not None:
                du_jour[serie.slug] = max(du_jour.get(serie.slug, 0.0), estimation)
        for slug, valeur in du_jour.items():
            if slug in meilleurs and valeur > meilleurs[slug] + 0.01:
                battus.append((seance.jour, slug))
            meilleurs[slug] = max(meilleurs.get(slug, 0.0), valeur)
    return battus


def _dans_le_mille(seance: SeanceFaite) -> bool:
    prevues = [s for s in seance.series if s.reps_prevues is not None and s.rpe_cible is not None]
    return len(prevues) >= 4 and all(
        not s.echec
        and s.rpe is not None
        and s.reps >= (s.reps_prevues or 0)
        and abs(s.rpe - (s.rpe_cible or 0)) <= 0.5
        for s in prevues
    )


def _streetlifting(seances: tuple[SeanceFaite, ...]) -> dict[str, float]:
    stats: defaultdict[str, float] = defaultdict(float)
    ordre = sorted(seances, key=lambda s: s.jour)
    familles = {
        "traction": "lest_traction_kg",
        "dips": "lest_dips_kg",
        "developpe-couche": "developpe_kg",
        "souleve-de-terre": "souleve_kg",
    }
    # Le rapport au poids du corps de chacun : « lest_traction_kg » → « lest_traction_sur_poids ».
    ratios = {slug: cle.removesuffix("_kg") + "_sur_poids" for slug, cle in familles.items()}
    # Présentes même à zéro : le catalogue peut toutes les citer.
    for cle in (
        *familles.values(),
        *ratios.values(),
        "series_lestees",
        "muscle_ups",
        "exercices_en_record_30j",
    ):
        stats[cle] = 0.0
    for seance in ordre:
        for serie in seance.series:
            if serie.reps >= 1 and not serie.charge_externe and serie.lest_kg > 0:
                stats["series_lestees"] += 1
            if serie.reps >= 1 and serie.slug in ("muscle-up", "muscle-up-pdc"):
                stats["muscle_ups"] += serie.reps
            force = force_prouvee(serie, seance.poids_kg)
            if force is not None and serie.slug in familles:
                cle = familles[serie.slug]
                stats[cle] = max(stats[cle], force)
                if seance.poids_kg:
                    ratio = ratios[serie.slug]
                    stats[ratio] = max(stats[ratio], round(force / seance.poids_kg, 3))

    battus = records(seances)
    stats["seances"] = len(ordre)
    stats["records"] = len(battus)
    for jour, _ in battus:
        recents = {slug for j, slug in battus if 0 <= (jour - j).days < 30}
        stats["exercices_en_record_30j"] = max(stats["exercices_en_record_30j"], len(recents))
    par_semaine: defaultdict[dt.date, int] = defaultdict(int)
    for seance in ordre:
        par_semaine[_lundi(seance.jour)] += 1
    stats["semaines_assidues"] = plus_longue_suite(
        (lundi for lundi, n in par_semaine.items() if n >= 2), dt.timedelta(weeks=1)
    )
    stats["retours"] = sum(1 for a, b in itertools.pairwise(ordre) if (b.jour - a.jour).days >= 28)
    stats["seances_dans_le_mille"] = sum(1 for s in ordre if _dans_le_mille(s))
    return dict(stats)


# --- Marine --------------------------------------------------------------------------------------


def dans_les_temps(sortie: SortieFaite) -> bool:
    return sortie.eau_c is not None and (
        sortie.conseille_min is None or sortie.duree_min <= sortie.conseille_min
    )


def _sorties_froides(sorties: list[SortieFaite], sous_c: float) -> int:
    """Eau sous `sous_c`, mais rien d'autre de dangereux : temps conseillé tenu, mer et vent calmes."""
    return sum(
        1
        for s in sorties
        if s.eau_c is not None
        and EAU_MINIMALE_C <= s.eau_c < sous_c
        # Au rouge, seulement quand c'est la température qui le vaut (sous 8 °C).
        and (s.niveau == "vert" or (s.niveau == "rouge" and s.eau_c < EAU_ROUGE_C))
        and dans_les_temps(s)
        and (s.vent_kmh is None or s.vent_kmh < 30)
        and (s.vagues_m is None or s.vagues_m < 1.0)
    )


def _marine(sorties: tuple[SortieFaite, ...]) -> dict[str, float]:
    ordre = sorted(sorties, key=lambda s: s.jour)
    vertes = [s for s in ordre if s.niveau == "vert"]
    nages = [(s.distance_m or 0) / 1000 for s in vertes if s.type == "nage"]
    suite = meilleure_suite = 0
    for sortie in ordre:
        suite = suite + 1 if dans_les_temps(sortie) else 0
        meilleure_suite = max(meilleure_suite, suite)
    return {
        "sorties": len(ordre),
        "sorties_30j": maximum_sur((s.jour for s in ordre), 30),
        "plages": len({s.spot_id for s in ordre if s.spot_id is not None}),
        "km_nages": round(sum(nages), 3),
        "plus_longue_nage_km": max(nages, default=0),
        "sorties_brise": sum(1 for s in vertes if s.vent_kmh is not None and 20 <= s.vent_kmh < 30),
        "sorties_houle": sum(1 for s in vertes if s.vagues_m is not None and 0.5 <= s.vagues_m < 1.0),
        "sorties_eau_fraiche": sum(
            1 for s in vertes if s.eau_c is not None and 10 <= s.eau_c < 15 and dans_les_temps(s)
        ),
        **{f"sorties_sous_{t}": _sorties_froides(ordre, t) for t in (14, 12, 10, 8)},
        # Hiver de décembre à février, printemps de mars à mai, etc.
        "saisons": len({s.jour.month % 12 // 3 for s in vertes}),
        "sorties_a_l_heure_de_suite": meilleure_suite,
        "tempetes": sum(1 for s in ordre if s.tempete),
    }


# --- Vie courante, objectifs, ancienneté ---------------------------------------------------------


def _vie(histoire: Histoire) -> dict[str, float]:
    bonnes = [jour for jour, heures in histoire.nuits if heures >= BONNE_NUIT_H]
    jours_seances = {s.jour for s in histoire.seances}
    jours_sorties = {s.jour for s in histoire.sorties}
    semaines: defaultdict[dt.date, defaultdict[str, int]] = defaultdict(lambda: defaultdict(int))
    for cle, jours in (
        ("seances", [s.jour for s in histoire.seances]),
        ("sorties", [s.jour for s in histoire.sorties]),
        ("pesees", list(histoire.pesees)),
        ("nuits", [jour for jour, _ in histoire.nuits]),
    ):
        for jour in jours:
            semaines[_lundi(jour)][cle] += 1
    actifs = jours_seances | jours_sorties | set(histoire.pesees) | {jour for jour, _ in histoire.nuits}
    return {
        "pesees": len(histoire.pesees),
        "semaines_pesees": plus_longue_suite((_lundi(j) for j in histoire.pesees), dt.timedelta(weeks=1)),
        "bonnes_nuits_de_suite": plus_longue_suite(bonnes, dt.timedelta(days=1)),
        "bonnes_nuits_sur_40j": maximum_sur(set(bonnes), 40),
        "plus_longue_nuit_h": max((heures for _, heures in histoire.nuits), default=0),
        "jours_terre_et_mer": len(jours_seances & jours_sorties),
        "semaines_completes": sum(
            1
            for s in semaines.values()
            if s["seances"] >= 2 and s["sorties"] >= 1 and s["pesees"] >= 1 and s["nuits"] >= 5
        ),
        "jours_actifs": len(actifs),
        "objectifs": histoire.objectifs,
        "objectifs_atteints": histoire.objectifs_atteints,
        "blocs_termines": histoire.blocs_termines,
        "jours_depuis_inscription": max(0, (histoire.aujourdhui - histoire.inscrit_le).days),
        "pionnier": 1 if histoire.rang_inscription is not None and histoire.rang_inscription <= 20 else 0,
        "poids_actuel_kg": histoire.poids_actuel_kg or 0,
        "poids_max_kg": histoire.poids_max_kg or 0,
    }


def statistiques(histoire: Histoire) -> dict[str, float]:
    """Toutes les statistiques que le catalogue peut citer."""
    return {**_streetlifting(histoire.seances), **_marine(histoire.sorties), **_vie(histoire)}
