"""Table RPE et 1RM estimé, sur la charge totale (poids du corps + lest).

La table de Tuchscherer relie un nombre de répétitions et un RPE à un
pourcentage du 1RM. Elle ne dépend en fait que de l'**effort équivalent** :

    effort = répétitions + répétitions en réserve,   avec  réserve = 10 − RPE

5 reps à RPE 8 et 7 reps à RPE 10 valent toutes deux un effort de 7, soit 81,1 %.
"""

import tomllib
from dataclasses import dataclass
from itertools import pairwise
from math import floor
from pathlib import Path
from typing import Literal

with (Path(__file__).parent / "regles" / "autoregulation.toml").open("rb") as _f:
    _ESTIMATION = tomllib.load(_f)["estimation"]

# % du 1RM pour un effort équivalent de 1 à 16 (ligne « RPE 10 » de la table, prolongée).
POURCENTAGES = (
    100.0,
    95.5,
    92.2,
    89.2,
    86.3,
    83.7,
    81.1,
    78.6,
    76.2,
    73.9,
    70.7,
    68.0,
    65.3,
    62.6,
    59.9,
    57.3,
)

RPE_MIN, RPE_MAX = 6.0, 10.0
# Une série mesure un maximum si elle est assez dure (RPE minimal) **et** assez courte (répétitions faites +
# en réserve). Raisons et sources : `regles/autoregulation.toml` et docs/recherche/max-estime.md.
RPE_MIN_ESTIMATION = float(_ESTIMATION["rpe_min"])
EFFORT_MAX_ESTIMATION = float(_ESTIMATION["effort_max"])
REPS_MAX = 12


# Développé couché : répétitions maximales observées en moyenne à chaque % du 1RM, d'après la méta-régression
# de Nuzzo, Pinto, Nosaka et Steele (2023, Sports Medicine, doi:10.1007/s40279-023-01937-7) : environ 4
# répétitions à 90 %, 8,8 à 80 %, 14,1 à 70 %. Les autres exercices gardent la table ci-dessus.
COURBE_DEVELOPPE = ((1.0, 100.0), (4.0, 90.0), (8.8, 80.0), (14.1, 70.0))
EXERCICE_DEVELOPPE = "developpe-couche"


def _selon_la_courbe(effort: float) -> float:
    """% du 1RM sur la courbe du développé (droite entre deux points, prolongée après le dernier)."""
    dernier = COURBE_DEVELOPPE[-1][0]
    for (bas, pct_bas), (haut, pct_haut) in pairwise(COURBE_DEVELOPPE):
        if effort <= haut or haut == dernier:
            return pct_bas - (effort - bas) / (haut - bas) * (pct_bas - pct_haut)
    raise AssertionError("courbe vide")  # pragma: no cover


def pourcentage_effort(effort: float, exercice: str | None = None) -> float:
    """Fraction du 1RM pour un effort équivalent (répétitions faites + répétitions encore possibles)."""
    effort = min(max(effort, 1.0), float(len(POURCENTAGES)))
    if exercice == EXERCICE_DEVELOPPE:
        return _selon_la_courbe(effort) / 100
    bas = floor(effort)
    if effort == bas:
        return POURCENTAGES[bas - 1] / 100
    # Les RPE en demi-points tombent entre deux lignes : on interpole.
    return (POURCENTAGES[bas - 1] + POURCENTAGES[bas]) / 200


def pourcentage_1rm(reps: int, rpe: float, exercice: str | None = None) -> float | None:
    """Fraction du 1RM (0 à 1) que représente une série, ou None hors de la table."""
    if not (1 <= reps <= REPS_MAX) or not (RPE_MIN <= rpe <= RPE_MAX) or (rpe * 2) % 1:
        return None
    return pourcentage_effort(reps + (10 - rpe), exercice)


@dataclass(frozen=True)
class Serie:
    """Une série réalisée. `lest_kg` peut valoir 0 (poids du corps seul)."""

    reps: int
    lest_kg: float
    rpe: float | None
    echec: bool = False
    # Cluster, échelle, tempo… : la série ne se compare plus à des répétitions enchaînées.
    methode: str | None = None


def e1rm_total(serie: Serie, poids_du_corps_kg: float, exercice: str | None = None) -> float | None:
    """1RM estimé sur la charge totale, ou None si la série ne permet pas de l'estimer.

    - Sans RPE : pas d'estimation (décision du CDC : formule RPE seule).
    - En échec : les répétitions réussies comptent à RPE 10.
    - Avec une méthode (cluster, échelle…) : pas d'estimation. La table suppose des répétitions
      enchaînées ; un cluster (repos entre les répétitions) la gonflerait. Choix de modélisation.
    """
    rpe = 10.0 if serie.echec else serie.rpe
    if serie.methode or rpe is None or serie.reps < 1:
        return None
    pourcentage = pourcentage_1rm(serie.reps, rpe, exercice)
    if pourcentage is None:
        return None
    return (poids_du_corps_kg + serie.lest_kg) / pourcentage


def mesure_un_max(serie: Serie) -> bool:
    """Assez près de l'échec et assez courte pour que la table dise quelque chose du maximum.

    12 répétitions à RPE 7 en « valent » 15 : une répétition d'erreur sur le ressenti y déplace le max de
    près de 7 kg, et la table n'y décrit plus la force maximale.
    """
    rpe = 10.0 if serie.echec else serie.rpe
    if serie.methode or rpe is None:
        return False
    return rpe >= RPE_MIN_ESTIMATION and serie.reps + (10 - rpe) <= EFFORT_MAX_ESTIMATION


def serie_de_reference(
    series: list[Serie], poids_du_corps_kg: float, exercice: str | None = None
) -> tuple[Serie, float] | None:
    """La série qui mesure le max d'une séance, et ce max : la plus lourde, la première à ce poids.

    Pas la plus flatteuse : prendre le meilleur résultat de toutes les séries gonfle le max, car le RPE des
    séries suivantes est souvent sous-évalué. Les charges lourdes et la première série, faite fraîche, sont
    les plus informatives. Seules comptent les séries qui mesurent un maximum (`mesure_un_max`).
    """
    candidates = [
        (s, e)
        for s in series
        if mesure_un_max(s) and (e := e1rm_total(s, poids_du_corps_kg, exercice)) is not None
    ]
    if not candidates:
        return None
    # `max` garde le premier des ex aequo : la première série à la charge la plus lourde.
    return max(candidates, key=lambda c: c[0].lest_kg)


def meilleur_e1rm(series: list[Serie], poids_du_corps_kg: float, exercice: str | None = None) -> float | None:
    """1RM estimé d'une séance, d'après sa série de référence."""
    reference = serie_de_reference(series, poids_du_corps_kg, exercice)
    return reference[1] if reference else None


@dataclass(frozen=True)
class Explication:
    """Le calcul d'un max, étape par étape, tel qu'on peut le montrer."""

    reps: int
    lest_kg: float
    rpe: float  # 10 pour un échec
    en_reserve: float
    effort: float  # répétitions faites + en réserve
    charge_soulevee_kg: float  # poids du corps compris pour un exercice au lest
    pourcentage: float  # 0 à 1
    e1rm_total_kg: float
    # Fourchette si le ressenti est faux d'une répétition, dans un sens ou dans l'autre.
    bas_total_kg: float
    haut_total_kg: float
    fiabilite: Literal["bonne", "moyenne", "faible"]


def expliquer(serie: Serie, poids_du_corps_kg: float, exercice: str | None = None) -> Explication | None:
    """Pourquoi ce max : les nombres du calcul, la fourchette et la confiance qu'on peut lui accorder."""
    total = e1rm_total(serie, poids_du_corps_kg, exercice)
    if total is None:
        return None
    rpe = 10.0 if serie.echec else serie.rpe
    assert rpe is not None  # noqa: S101  (garanti par e1rm_total)
    effort = serie.reps + (10 - rpe)
    charge = poids_du_corps_kg + serie.lest_kg
    # Près de l'échec et en peu de répétitions, le ressenti est plus juste (Halperin 2022 ; Zourdos 2021).
    fiabilite: Literal["bonne", "moyenne", "faible"]
    if serie.reps <= 5 and rpe >= 9:
        fiabilite = "bonne"
    elif serie.reps <= 8 and rpe >= 8:
        fiabilite = "moyenne"
    else:
        fiabilite = "faible"
    return Explication(
        reps=serie.reps,
        lest_kg=serie.lest_kg,
        rpe=rpe,
        en_reserve=10 - rpe,
        effort=effort,
        charge_soulevee_kg=charge,
        pourcentage=charge / total,
        e1rm_total_kg=total,
        bas_total_kg=charge / pourcentage_effort(effort - 1, exercice),
        haut_total_kg=charge / pourcentage_effort(effort + 1, exercice),
        fiabilite=fiabilite,
    )


def en_lest(e1rm_total_kg: float, poids_du_corps_kg: float) -> float:
    """1RM affiché « en lest » : on retire le poids du corps."""
    return e1rm_total_kg - poids_du_corps_kg


def arrondir(kg: float, pas: float) -> float:
    """Arrondit au pas de lest disponible (1,25 kg par défaut)."""
    return round(round(kg / pas) * pas, 2)


def arrondir_dessous(kg: float, pas: float) -> float:
    """Le plus grand multiple du pas qui ne dépasse pas `kg` : pour une limite, pas pour une cible."""
    return round(floor(kg / pas + 1e-9) * pas, 2)
