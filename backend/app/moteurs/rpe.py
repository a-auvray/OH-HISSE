"""Table RPE et 1RM estimé, sur la charge totale (poids du corps + lest).

La table de Tuchscherer relie un nombre de répétitions et un RPE à un
pourcentage du 1RM. Elle ne dépend en fait que de l'**effort équivalent** :

    effort = répétitions + répétitions en réserve,   avec  réserve = 10 − RPE

5 reps à RPE 8 et 7 reps à RPE 10 valent toutes deux un effort de 7, soit 81,1 %.
"""

import tomllib
from dataclasses import dataclass
from itertools import pairwise
from math import ceil, floor
from pathlib import Path
from statistics import mean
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
    # Tractions : « oui », « limite », « non », ou None si ce n'est pas précisé.
    menton: str | None = None


# Une pause tenue à chaque répétition ne facilite rien : la table reste prudente, elle ne gonfle pas le max.
# Toutes les autres méthodes changent ce que la répétition veut dire.
METHODES_MESURABLES = frozenset({None, "pause"})


def _hors_table(serie: Serie) -> bool:
    """Une méthode que la table ne sait pas lire, ou un menton qui n'est pas passé : pas une répétition."""
    return serie.methode not in METHODES_MESURABLES or serie.menton == "non"


def complete(serie: Serie) -> bool:
    """Au moins une répétition entière, du bas jusqu'au menton au-dessus de la barre.

    Une négative ne fait que descendre, un maintien ne bouge pas, une demi-traction ne fait que le haut.
    """
    return (
        serie.reps >= 1
        and serie.methode not in ("negative", "maintien", "partielle_haute")
        and serie.menton != "non"
    )


def e1rm_total(serie: Serie, poids_du_corps_kg: float, exercice: str | None = None) -> float | None:
    """1RM estimé sur la charge totale, ou None si la série ne permet pas de l'estimer.

    - Sans RPE : pas d'estimation (décision du CDC : formule RPE seule).
    - En échec : les répétitions réussies comptent à RPE 10.
    - Avec une méthode (cluster, échelle…) : pas d'estimation. La table suppose des répétitions
      enchaînées ; un cluster (repos entre les répétitions) la gonflerait. Choix de modélisation.
      Exception : la pause tenue à chaque répétition, qui rend la série plus dure et non plus facile.
    - Menton pas passé : pas d'estimation.
    """
    rpe = 10.0 if serie.echec else serie.rpe
    if _hors_table(serie) or rpe is None or serie.reps < 1:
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
    # Une tentative ratée (0 répétition) ne mesure rien, et n'efface pas le single réussi juste avant.
    if _hors_table(serie) or rpe is None or serie.reps < 1:
        return False
    return rpe >= RPE_MIN_ESTIMATION and serie.reps + (10 - rpe) <= EFFORT_MAX_ESTIMATION


def _vrai_single(serie: Serie) -> bool:
    """Une répétition à la limite : un max mesuré, pas une estimation."""
    return serie.reps == 1 and (serie.echec or serie.rpe == RPE_MAX)


def series_mesurantes(series: list[Serie]) -> list[Serie]:
    """Les séries d'une séance qui disent son max.

    Une répétition à la limite, à la charge la plus lourde du jour, fait foi seule ; sinon toutes comptent.
    """
    mesurent = [s for s in series if mesure_un_max(s)]
    lourde = max((s.lest_kg for s in mesurent), default=0.0)
    vrai = next((s for s in mesurent if _vrai_single(s) and s.lest_kg == lourde), None)
    return [vrai] if vrai else mesurent


def e1rm_seance(series: list[Serie], poids_du_corps_kg: float, exercice: str | None = None) -> float | None:
    """1RM d'une séance : la moyenne de ses séries qui en mesurent un.

    Ni la plus flatteuse (le RPE des dernières séries est souvent sous-évalué), ni la plus lourde (en
    alourdir une seule pouvait faire baisser le max). Jamais moins que ce qui a vraiment été soulevé.
    """
    explication = expliquer_seance(series, poids_du_corps_kg, exercice)
    return explication.e1rm_total_kg if explication else None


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


@dataclass(frozen=True)
class ExplicationSeance:
    """Le max d'une séance et les séries dont il est la moyenne."""

    series: tuple[Explication, ...]
    mesure: bool  # vrai : un single à la limite, donc un max réel
    e1rm_total_kg: float
    bas_total_kg: float
    haut_total_kg: float
    fiabilite: Literal["bonne", "moyenne", "faible"]  # celle de la série la moins sûre


def expliquer_seance(
    series: list[Serie], poids_du_corps_kg: float, exercice: str | None = None
) -> ExplicationSeance | None:
    retenues = series_mesurantes(series)
    details = [e for s in retenues if (e := expliquer(s, poids_du_corps_kg, exercice)) is not None]
    if not details:
        return None
    souleve = max(e.charge_soulevee_kg for e in details)
    total = max(souleve, mean(e.e1rm_total_kg for e in details))
    ordre: tuple[Literal["faible", "moyenne", "bonne"], ...] = ("faible", "moyenne", "bonne")
    return ExplicationSeance(
        series=tuple(details),
        # Un menton « limite » compte dans l'estimation, mais ne fait pas un max réel.
        mesure=len(retenues) == 1 and _vrai_single(retenues[0]) and retenues[0].menton != "limite",
        e1rm_total_kg=total,
        bas_total_kg=max(souleve, mean(e.bas_total_kg for e in details)),
        haut_total_kg=max(total, mean(e.haut_total_kg for e in details)),
        fiabilite=min((e.fiabilite for e in details), key=ordre.index),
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


def arrondir_dessus(kg: float, pas: float) -> float:
    """Le plus petit multiple du pas qui atteint `kg`."""
    return round(ceil(kg / pas - 1e-9) * pas, 2)
