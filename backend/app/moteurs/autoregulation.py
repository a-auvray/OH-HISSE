"""Auto-régulation : calcule la séance suivante (note 03 du CDC).

Principe : la charge proposée découle de la même table RPE que le 1RM.

    charge totale = 1RM estimé récent × %(reps, RPE cible)
    lest proposé  = charge totale − poids du corps, arrondi au pas de lest

Si la dernière séance a été plus facile que prévu, le 1RM estimé monte et la
charge suit ; plus dure, elle baisse. Des garde-fous bornent les variations,
et chaque décision est justifiée en une phrase.

Sans série qui mesure un max (cf. `rpe.mesure_un_max`), aucun max n'est inventé : la
charge part de ce qui a vraiment été soulevé, sur au moins autant de répétitions.

L'algorithme n'ajuste que la charge et le nombre de séries dans la plage du
bloc : le programme (exercices, répétitions) reste celui de l'utilisateur.
"""

import tomllib
from dataclasses import dataclass, field, replace
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path
from statistics import mean
from typing import Literal

from app.moteurs.rpe import (
    REPS_MAX,
    Serie,
    arrondir,
    arrondir_dessous,
    arrondir_dessus,
    complete,
    e1rm_seance,
    pourcentage_1rm,
)

TypeBloc = Literal["force", "volume", "deload", "specifique"]


# --- Règles (fichier de configuration) -------------------------------------------


@dataclass(frozen=True)
class Regles:
    pas_de_lest_kg: float
    variation_max: float
    echecs_avant_deload: int
    baisse_deload: float
    reduction_series_deload: float
    tolerance_rpe: float
    # (reps max du format, {type de bloc: RPE}) triés par reps croissantes
    rpe_cible: tuple[tuple[int, dict[str, float]], ...]
    sommeil_court_h: float
    sommeil_tres_court_h: float
    rpe_plafond_si_epuise: float
    premiere_fois_semaines: int
    ajustement_sans_max_kg: float
    # (jours sans le mouvement, baisse de la charge totale), triés par jours croissants
    coupure: tuple[tuple[int, float], ...] = ()

    def rpe_par_defaut(self, type_bloc: TypeBloc, reps: int) -> float:
        colonne = "force" if type_bloc == "specifique" else type_bloc
        for reps_max, valeurs in self.rpe_cible:
            if reps <= reps_max:
                return valeurs[colonne]
        return self.rpe_cible[-1][1][colonne]


FICHIER_REGLES = Path(__file__).parent / "regles" / "autoregulation.toml"


@lru_cache
def charger_regles(chemin: Path = FICHIER_REGLES) -> Regles:
    with chemin.open("rb") as f:
        brut = tomllib.load(f)
    return Regles(
        pas_de_lest_kg=brut["pas_de_lest_kg"],
        variation_max=brut["variation_max"],
        echecs_avant_deload=brut["echecs_avant_deload"],
        baisse_deload=brut["baisse_deload"],
        reduction_series_deload=brut["reduction_series_deload"],
        tolerance_rpe=brut["tolerance_rpe"],
        rpe_cible=tuple(sorted(((int(k), v) for k, v in brut["rpe_cible"].items()), key=lambda kv: kv[0])),
        sommeil_court_h=brut["forme"]["sommeil_court_h"],
        sommeil_tres_court_h=brut["forme"]["sommeil_tres_court_h"],
        rpe_plafond_si_epuise=brut["forme"]["rpe_plafond_si_epuise"],
        premiere_fois_semaines=brut["premiere_fois"]["semaines"],
        ajustement_sans_max_kg=brut["sans_max"]["ajustement_kg"],
        coupure=tuple(sorted((c["jours"], c["baisse"]) for c in brut["coupure"])),
    )


def baisse_apres_coupure(jours: int | None, regles: Regles | None = None) -> float:
    """Ce qu'on retire à la charge totale après `jours` sans le mouvement (0.05 = 5 %)."""
    paliers = (regles or charger_regles()).coupure
    return max((baisse for seuil, baisse in paliers if jours is not None and jours >= seuil), default=0.0)


# --- Entrées et sorties ------------------------------------------------------------


@dataclass(frozen=True)
class ExercicePrevu:
    """Une ligne du programme du bloc."""

    exercice: str
    series_min: int
    series_max: int
    reps: int
    rpe_cible: float | None = None
    # Cluster, échelle… : la séance ne se compare qu'à des séries faites de la même façon.
    methode: str | None = None


CHARGE_A_CHOISIR = (
    "Aucune séance notée en effort (RPE) : choisis la charge, l'appli prendra le relais ensuite"
)


@dataclass(frozen=True)
class Performance:
    """Ce qui a été réalisé sur cet exercice lors d'une séance passée."""

    date: date
    series: tuple[Serie, ...]
    poids_du_corps_kg: float

    @property
    def charge_max_totale(self) -> float:
        return self.poids_du_corps_kg + max(s.lest_kg for s in self.series)

    @property
    def charge_acquise(self) -> float:
        """La plus lourde dont les répétitions sont passées en entier ; 0 si aucune."""
        passees = [s.lest_kg for s in self.series if s.menton != "non"]
        return self.poids_du_corps_kg + max(passees) if passees else 0.0

    @property
    def reps_max(self) -> int:
        """Le format de la séance : le plus grand nombre de répétitions d'une série."""
        return max(s.reps for s in self.series)

    @property
    def lest_max(self) -> float:
        return max(s.lest_kg for s in self.series)

    @property
    def rpe_moyen(self) -> float | None:
        rpes = [10.0 if s.echec else s.rpe for s in self.series if s.echec or s.rpe is not None]
        return mean(r for r in rpes if r is not None) if rpes else None

    @property
    def a_echoue(self) -> bool:
        return any(s.echec for s in self.series)

    @property
    def menton_rate(self) -> bool:
        """Le menton n'est pas passé au moins une fois : on n'alourdit pas avant qu'il passe."""
        return any(s.menton == "non" for s in self.series)


@dataclass(frozen=True)
class Forme:
    """État du jour, fourni par Vie courante (note 08 : croisements). Tout est facultatif."""

    sommeil_h: float | None = None
    # Consigne de récupération (moteur `recuperation`).
    rpe_baisse: float = 0.0
    rpe_plafond: float | None = None
    series_au_minimum: bool = False
    raison_recuperation: str | None = None


@dataclass(frozen=True)
class Proposition:
    exercice: str
    series: int
    reps: int
    rpe_cible: float
    # None : pas encore d'historique, l'utilisateur choisit la charge.
    lest_kg: float | None
    justifications: tuple[str, ...] = field(default=())


# --- Calcul ------------------------------------------------------------------------


def kg(valeur: float) -> str:
    """Format français : 2.5 → « 2,5 kg », 20.0 → « 20 kg »."""
    return f"{valeur:.2f}".rstrip("0").rstrip(".").replace(".", ",") + " kg"


def rpe_txt(valeur: float) -> str:
    return f"{valeur:g}".replace(".", ",")


def phrase_coupure(jours: int, baisse: float) -> str:
    pourcent = f"{baisse * 100:g}".replace(".", ",")
    return f"Reprise après {jours} jours sans ce mouvement : {pourcent} % de moins"


def _e1rm(performance: Performance, exercice: str | None = None) -> float | None:
    return e1rm_seance(list(performance.series), performance.poids_du_corps_kg, exercice)


# Ce qui prouve qu'on sait faire N répétitions enchaînées à cette charge. « pause » et « tempo » rendent la
# série plus dure, pas plus facile ; un cluster ne prouve qu'une répétition, une négative n'en prouve aucune.
METHODES_ENCHAINEES = frozenset({None, "pause", "tempo"})


def _prouve(serie: Serie, reps: int) -> bool:
    if serie.menton == "non":
        return False
    if serie.methode in METHODES_ENCHAINEES:
        return serie.reps >= reps
    return serie.methode == "cluster" and reps == 1 and serie.reps >= 1


def _famille(methode: str | None) -> str:
    """Ce qui se compare : les séries enchaînées entre elles, les clusters entre eux."""
    return "enchainee" if methode in METHODES_ENCHAINEES else str(methode)


def _meme_methode(performance: Performance, methode: str | None) -> Performance | None:
    """La séance réduite aux séries faites comme prévu (cluster avec cluster), ou None."""
    series = tuple(s for s in performance.series if _famille(s.methode) == _famille(methode))
    return replace(performance, series=series) if series else None


def _effort(serie: Serie) -> float | None:
    return 10.0 if serie.echec else serie.rpe


def _deja_fait(
    depuis: list[Performance], prevu: ExercicePrevu, rpe_cible: float
) -> tuple[float, Serie] | None:
    """La charge totale la plus lourde passée sur au moins autant de répétitions, sans effort plus dur."""
    faites = [
        (p.poids_du_corps_kg + s.lest_kg, s)
        for p in depuis
        if not p.a_echoue
        for s in p.series
        if _prouve(s, prevu.reps) and (effort := _effort(s)) is not None and effort <= rpe_cible
    ]
    return max(faites, key=lambda f: f[0], default=None)


def _recentes(historique: list[Performance], jour: date | None, regles: Regles) -> list[Performance]:
    """Les séances des dernières semaines ; à défaut, la dernière connue."""
    jour = jour or historique[-1].date
    limite = jour - timedelta(weeks=regles.premiere_fois_semaines)
    return [p for p in historique if p.date > limite] or historique[-1:]


def _plus_lourde(performances: list[Performance]) -> tuple[Performance, Serie] | None:
    """La charge totale la plus lourde vraiment soulevée (ni négative, ni demi-traction, ni maintien)."""
    faites = [(p, s) for p in performances for s in p.series if complete(s)]
    return max(faites, key=lambda f: f[0].poids_du_corps_kg + f[1].lest_kg, default=None)


def _sans_max(
    prevu: ExercicePrevu,
    rpe_cible: float,
    historique: list[Performance],
    derniere: Performance | None,
    poids_du_corps_kg: float,
    jour: date | None,
    regles: Regles,
) -> tuple[float | None, str]:
    """Charge totale et raison quand aucune séance ne mesure un max : on repart du réel, sans extrapoler."""
    pas = regles.ajustement_sans_max_kg
    if derniere is not None:
        # Le lest suit le poids du corps du jour, comme avec un max : c'est la charge totale qui est gardée.
        total = derniere.poids_du_corps_kg + derniere.lest_max
        effort = derniere.rpe_moyen
        meme = "Même charge totale" if poids_du_corps_kg else "Même charge"
        if derniere.a_echoue:
            return total - pas, f"{kg(pas)} de moins : la dernière fois, tu es allé à l'échec"
        if effort is None:
            return total, f"{meme} que la dernière fois : elle n'a pas été notée en effort (RPE)"
        note = f"(effort {rpe_txt(round(effort, 1))}/10, {rpe_txt(rpe_cible)} visé)"
        if derniere.menton_rate:
            return total, f"{meme} : la dernière fois, le menton n'est pas toujours passé"
        if effort < rpe_cible - regles.tolerance_rpe:
            return total + pas, f"{kg(pas)} de plus : la dernière fois était facile {note}"
        if effort > rpe_cible + regles.tolerance_rpe:
            return total - pas, f"{kg(pas)} de moins : la dernière fois était dure {note}"
        return total, f"{meme} : la dernière fois, l'effort était le bon {note}"

    preuves = [
        (p.poids_du_corps_kg + s.lest_kg, s)
        for p in _recentes(historique, jour, regles)
        for s in p.series
        if _prouve(s, prevu.reps)
    ]
    if not preuves:
        return None, (
            f"Pas de max fiable, et jamais {prevu.reps} répétitions d'affilée récemment : choisis la charge"
        )
    total, serie = max(preuves, key=lambda c: c[0])
    fait = f"{serie.reps} répétition{'s' if serie.reps > 1 else ''}"
    charge = "au poids du corps" if serie.lest_kg == 0 and poids_du_corps_kg else f"à {kg(serie.lest_kg)}"
    return total, f"Pas de max fiable : on reste sur ce que tu as déjà soulevé ({fait} {charge})"


def _cible_selon_sommeil(rpe: float, forme: Forme, regles: Regles, raisons: list[str]) -> float:
    if forme.sommeil_h is None:
        return rpe
    if forme.sommeil_h < regles.sommeil_tres_court_h:
        # Au moins aussi prudent qu'après une nuit courte, et jamais de maximum.
        raisons.append(
            f"Nuit très courte ({rpe_txt(forme.sommeil_h)} h) : effort un cran plus bas, "
            "pas d'essai de maximum aujourd'hui"
        )
        return min(max(6.0, rpe - 1), regles.rpe_plafond_si_epuise)
    if forme.sommeil_h < regles.sommeil_court_h:
        raisons.append(f"Nuit courte ({rpe_txt(forme.sommeil_h)} h) : on vise un effort un cran plus bas")
        return max(6.0, rpe - 1)
    return rpe


def _cible_selon_forme(rpe: float, forme: Forme, regles: Regles, raisons: list[str]) -> float:
    rpe = _cible_selon_sommeil(rpe, forme, regles, raisons)
    avant = rpe
    if forme.rpe_baisse:
        rpe = max(6.0, rpe - forme.rpe_baisse)
    if forme.rpe_plafond is not None and rpe > forme.rpe_plafond:
        rpe = forme.rpe_plafond
    if rpe != avant and forme.raison_recuperation:
        raisons.append(forme.raison_recuperation)
    return rpe


def _series(prevu: ExercicePrevu, derniere: Performance | None, rpe_cible: float, regles: Regles) -> int:
    if derniere is None or derniere.rpe_moyen is None:
        return prevu.series_min
    if derniere.a_echoue or derniere.rpe_moyen > rpe_cible + regles.tolerance_rpe:
        return prevu.series_min
    if derniere.rpe_moyen < rpe_cible - regles.tolerance_rpe:
        return prevu.series_max
    return (prevu.series_min + prevu.series_max + 1) // 2


def proposer(
    prevu: ExercicePrevu,
    type_bloc: TypeBloc,
    historique: list[Performance],
    poids_du_corps_kg: float,
    forme: Forme | None = None,
    regles: Regles | None = None,
    jour: date | None = None,
) -> Proposition:
    """Propose séries, répétitions, RPE cible et lest pour un exercice du programme.

    `historique` : les séances passées sur cet exercice, de la plus ancienne à la plus récente.
    `jour` : le jour de la séance proposée (par défaut, celui de la dernière séance connue).
    """
    regles = regles or charger_regles()
    forme = forme or Forme()
    raisons: list[str] = []

    rpe_cible = prevu.rpe_cible or regles.rpe_par_defaut(type_bloc, prevu.reps)
    rpe_cible = _cible_selon_forme(rpe_cible, forme, regles, raisons)

    enchainee = _famille(prevu.methode) == "enchainee"
    # Le 1RM vient de la dernière séance qui en mesure un, tous formats confondus. Aucune : pas de max.
    reference = next((p for p in reversed(historique) if _e1rm(p, prevu.exercice) is not None), None)
    # … mais les comparaisons (garde-fous, séries, justification) se font dans le même format :
    # des triples lourds ne disent rien de la charge d'une série de 8, ni un cluster d'un triple.
    comparables = [
        c
        for p in historique
        if (c := _meme_methode(p, prevu.methode)) is not None and c.reps_max == prevu.reps
    ]
    if reference is not None and enchainee:
        # Une séance légère au poids du corps n'est pas la « dernière fois » d'une séance lestée.
        comparables = [p for p in comparables if p.lest_max > 0 or _e1rm(p, prevu.exercice) is not None]
    meme_format = comparables
    derniere = meme_format[-1] if meme_format else None
    if derniere is not None and not enchainee:
        # La table du max suppose des répétitions enchaînées : un cluster avance par petits pas.
        reference = None
    if prevu.reps > REPS_MAX:
        reference = None  # au-delà de 12 répétitions, la table ne dit plus rien : on part du réel

    series = _series(prevu, derniere, rpe_cible, regles)
    if forme.series_au_minimum and series > prevu.series_min:
        series = prevu.series_min
        if forme.raison_recuperation and forme.raison_recuperation not in raisons:
            raisons.append(forme.raison_recuperation)
    if type_bloc == "deload":
        series = max(1, round(series * (1 - regles.reduction_series_deload)))
        raisons.append("Bloc de décharge : un tiers de séries en moins")

    if not historique:
        raisons.append(CHARGE_A_CHOISIR)
        return Proposition(prevu.exercice, series, prevu.reps, rpe_cible, None, tuple(raisons))

    echecs_consecutifs = 0
    for performance in reversed(meme_format):
        if not performance.a_echoue:
            break
        echecs_consecutifs += 1
    # La baisse ne joue qu'une fois : après elle, il faut de nouveau deux échecs.
    a_soulager = echecs_consecutifs > 0 and echecs_consecutifs % regles.echecs_avant_deload == 0

    repos = (jour - historique[-1].date).days if jour else 0
    coupure = baisse_apres_coupure(repos, regles)

    # Bornes de la charge totale, à respecter même après l'arrondi.
    plafond: float | None = None
    plancher: float | None = None
    deja: tuple[float, Serie] | None = None
    if derniere is not None and a_soulager:
        # Deux échecs puis une coupure : la plus forte des deux baisses, pas leur somme.
        coupure = coupure if coupure > regles.baisse_deload else 0.0
        total = derniere.charge_max_totale * (1 - (0.0 if coupure else regles.baisse_deload))
        raisons.append(
            f"{round(regles.baisse_deload * 100)} % de moins : "
            f"{regles.echecs_avant_deload} séances de suite avec un échec"
        )
    elif reference is None:
        reel, raison = _sans_max(prevu, rpe_cible, historique, derniere, poids_du_corps_kg, jour, regles)
        raisons.insert(0, raison)
        if reel is None:
            return Proposition(prevu.exercice, series, prevu.reps, rpe_cible, None, tuple(raisons))
        total = reel
    else:
        e1rm = _e1rm(reference, prevu.exercice)
        pourcentage = pourcentage_1rm(prevu.reps, rpe_cible, prevu.exercice)
        assert e1rm is not None and pourcentage is not None  # noqa: S101  (garantis ci-dessus)
        total = e1rm * pourcentage
        if derniere is not None:
            # Garde-fou, par rapport à la charge la plus lourde de la dernière séance de ce format.
            precedent = derniere.charge_max_totale
            bloquee = derniere.a_echoue or derniere.menton_rate
            plafond = precedent if bloquee else precedent * (1 + regles.variation_max)
            # Une décharge doit vraiment alléger : le garde-fou ne la retient pas.
            # Une charge où le menton n'est pas passé n'est pas acquise : elle ne la retient pas non plus.
            acquise = derniere.charge_acquise
            plancher = 0.0 if type_bloc == "deload" else acquise * (1 - regles.variation_max)
            if not plancher <= total <= plafond:
                total = min(max(total, plancher), plafond)
                raisons.append(
                    f"On ne bouge pas de plus de {round(regles.variation_max * 100)} % d'une séance à l'autre"
                )
        elif (lourde := _plus_lourde(_recentes(historique, jour, regles))) is not None:
            # Premier essai du format : le calcul seul ne suffit pas à monter bien au-dessus du réel.
            performance, serie = lourde
            plafond = (performance.poids_du_corps_kg + serie.lest_kg) * (1 + regles.variation_max)
            if total > plafond:
                total = plafond
                raisons.append(
                    f"Pas plus de {round(regles.variation_max * 100)} % au-dessus de ta charge la plus "
                    f"lourde des {regles.premiere_fois_semaines} dernières semaines ({kg(serie.lest_kg)})"
                )

    if coupure:
        # Même si le calcul demandait plus : on ne reprend pas au-dessus de la dernière fois.
        if derniere is not None and reference is not None:
            total = min(total, derniere.charge_max_totale)
        total *= 1 - coupure
        plafond, plancher = total, None
        raisons.append(phrase_coupure(repos, coupure))
    elif derniere is not None and not derniere.a_echoue and type_bloc != "deload":
        # Depuis cette séance, une série plus longue est peut-être passée plus lourd sans plus d'effort.
        deja = _deja_fait([p for p in historique if p.date > derniere.date], prevu, rpe_cible)
        if deja is not None and deja[0] > total:
            total, plafond = deja[0], None
        else:
            deja = None

    lest = arrondir(total - poids_du_corps_kg, regles.pas_de_lest_kg)
    if plafond is not None and poids_du_corps_kg + lest > plafond + 1e-9:
        lest = arrondir_dessous(plafond - poids_du_corps_kg, regles.pas_de_lest_kg)
    elif plancher is not None and poids_du_corps_kg + lest < plancher - 1e-9:
        lest = arrondir_dessus(plancher - poids_du_corps_kg, regles.pas_de_lest_kg)
    if lest < 0:
        lest = 0.0
        raisons.append("Au poids du corps : la charge calculée est inférieure à ton poids")

    if deja is not None:
        serie = deja[1]
        if reference is None:
            raisons.pop(0)  # la raison « dernière fois » ne vaut plus : une série plus récente la dépasse
        raisons.insert(
            0,
            f"{serie.reps} répétitions déjà faites à {kg(serie.lest_kg)} sans forcer plus : on repart de là",
        )
    elif reference is not None and derniere is None:
        format_ = f"{prevu.reps} répétition{'s' if prevu.reps > 1 else ''}"
        raisons.insert(0, f"Première fois à {format_} : calculée d'après ton max estimé")
    elif reference is not None and derniere is not None and derniere.rpe_moyen is not None and not a_soulager:
        raisons.insert(0, _pourquoi(lest, derniere, reference, rpe_cible, regles))

    return Proposition(prevu.exercice, series, prevu.reps, rpe_cible, lest, tuple(raisons))


def _pourquoi(
    lest: float, derniere: Performance, reference: Performance, rpe_cible: float, regles: Regles
) -> str:
    """La vraie raison du changement : l'effort de la dernière fois seulement s'il l'explique."""
    ecart, effort = lest - derniere.lest_max, derniere.rpe_moyen or rpe_cible
    note = f"(effort {rpe_txt(round(effort, 1))}/10)"
    if ecart == 0:
        if abs(effort - rpe_cible) <= regles.tolerance_rpe:
            return "Même charge : la dernière fois, l'effort était le bon"
        return "Même charge que la dernière fois"
    sens = f"{kg(abs(ecart))} de {'plus' if ecart > 0 else 'moins'}"
    if derniere.a_echoue and ecart < 0:
        return f"{sens} : la dernière fois, tu es allé à l'échec"
    if ecart > 0 and effort < rpe_cible:
        return f"{sens} : la dernière fois était facile {note}"
    if ecart < 0 and effort > rpe_cible:
        return f"{sens} : la dernière fois était dure {note}"
    if abs(ecart) < regles.pas_de_lest_kg:
        return f"{sens} : arrondi aux poids disponibles"
    if reference.date != derniere.date:
        return f"{sens} : d'après ton max estimé du {reference.date:%d/%m}"
    return f"{sens} : pour viser un effort de {rpe_txt(rpe_cible)}/10"
