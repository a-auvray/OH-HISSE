"""Fatigue par muscle : combien de temps avant que chaque muscle soit de nouveau prêt.

Chaque série ajoute une **dose** à chacun des muscles qu'elle engage :

    dose = coefficient(exercice, prise, muscle) × exp(−λ · RIR) × (N / 10)^γ × facteur de charge

avec RIR = 10 − RPE (0 à l'échec) et N = répétitions + réserve. La fatigue d'un muscle est la somme
des doses, chacune décroissant avec le temps : les séances s'additionnent. Le muscle est prêt quand sa
fatigue repasse sous un seuil θ, calé sur une seule séance de référence (cf. `regles/muscles.toml`).

    restant = τ · ln(fatigue / θ)

Un malus en heures (ressenti, nuit courte, longue nage) revient à multiplier la dose par exp(h / τ).

L'état global suit les gros muscles ; un petit muscle fatigué ne donne qu'un avertissement. Les
exercices sans répartition connue (ajoutés par l'utilisateur) gardent l'ancien minuteur par type de
séance. Fonctions pures. Sources et limites : docs/recuperation-par-muscle.md.
"""

import datetime as dt
import math
import tomllib
from collections.abc import Iterable
from dataclasses import dataclass, replace
from functools import lru_cache
from pathlib import Path
from statistics import median
from typing import Any

from app.moteurs.recuperation import (
    NuitResumee,
    SeanceResumee,
    SerieResumee,
    SortieResumee,
    duree_seance,
    majuscule,
    regles_vie_courante,
)

FICHIER_REGLES = Path(__file__).parent / "regles" / "muscles.toml"
PRISE_PAR_DEFAUT = "pronation"


@lru_cache
def regles_muscles() -> dict[str, Any]:
    with FICHIER_REGLES.open("rb") as f:
        return tomllib.load(f)


# --- Entrées et sorties ---------------------------------------------------------------------------


@dataclass(frozen=True)
class SerieDosee:
    exercice: str  # slug
    reps: int
    rpe: float | None
    echec: bool = False
    prise: str | None = None
    lest_kg: float | None = None  # lest ou charge à la barre ; None : inconnu (aucune correction)
    prises: tuple[str | None, ...] = ()  # cluster à prises mêlées : une par répétition
    montee: bool = False  # échauffement : facile, sauf RPE noté
    duree_s: int | None = None  # maintien chronométré : les secondes tenues, à la place des répétitions


@dataclass(frozen=True)
class RenfoDose:
    exercice: str  # slug
    series: int


@dataclass(frozen=True)
class SeanceDosee:
    jour: dt.date
    series: tuple[SerieDosee, ...] = ()  # travail et back-off : les deux fatiguent
    renfo: tuple[RenfoDose, ...] = ()
    ressenti: int | None = None


@dataclass(frozen=True)
class EtatMuscle:
    code: str
    nom: str
    gros: bool
    restant_h: float
    depuis: dt.date | None  # dernière séance qui a sollicité ce muscle

    @property
    def recupere(self) -> bool:
        return self.restant_h <= 0


@dataclass(frozen=True)
class EtatMusculaire:
    restant_h: float  # état global : le pire des gros muscles, ou le minuteur général
    muscles: tuple[EtatMuscle, ...]  # tous, du plus long à récupérer au plus court
    petits_fatigues: tuple[str, ...]  # petits muscles encore fatigués (avertissement seulement)
    raisons: tuple[str, ...]
    avertissements: tuple[str, ...] = ()
    total_h: float = 0.0  # durée de la récupération en cours (pour la jauge)
    fin: dt.datetime | None = None  # prochain effort intense conseillé
    general_h: float = 0.0  # reste du minuteur hors muscles (longue nage, exercices personnels)

    @property
    def recupere(self) -> bool:
        return self.restant_h <= 0

    def muscle(self, code: str) -> EtatMuscle:
        return next(m for m in self.muscles if m.code == code)


# --- Dose d'une série et d'une séance -------------------------------------------------------------


def cle_exercice(exercice: str, prise: str | None, regles: dict[str, Any]) -> str | None:
    """La ligne de répartition de l'exercice (les tractions en ont une par prise)."""
    parts = regles["parts"]
    exercice = exercice.removesuffix("-pdc")  # la version au poids du corps engage les mêmes muscles
    avec_prise = f"{exercice}.{prise or PRISE_PAR_DEFAUT}"
    if avec_prise in parts:
        return avec_prise
    return exercice if exercice in parts else None


def parts(exercice: str, prise: str | None = None, regles: dict[str, Any] | None = None) -> dict[str, float]:
    """Répartition affichée, en fractions de somme 1 ; vide pour un exercice inconnu."""
    r = regles or regles_muscles()
    cle = cle_exercice(exercice, prise, r)
    if cle is None:
        return {}
    ligne = r["parts"][cle]
    total = sum(ligne.values())
    return {muscle: valeur / total for muscle, valeur in ligne.items()}


def coefficients(
    exercice: str, prise: str | None = None, regles: dict[str, Any] | None = None
) -> dict[str, float]:
    """Effort relatif de chaque muscle : le moteur principal vaut 1."""
    repartition = parts(exercice, prise, regles)
    maximum = max(repartition.values(), default=0.0)
    return {muscle: part / maximum for muscle, part in repartition.items()}


def facteur(reps: int, rir: float, regles: dict[str, Any] | None = None) -> float:
    """Poids d'une série selon sa proximité de l'échec et le nombre de répétitions jusqu'à l'échec."""
    m = (regles or regles_muscles())["modele"]
    jusqu_a_l_echec = max(1.0, min(reps + rir, float(m["reps_plafond"])))
    proximite = math.exp(-float(m["lambda_rir"]) * rir)
    return float(proximite * (jusqu_a_l_echec / float(m["reps_reference"])) ** float(m["gamma_reps"]))


def reserve(serie: SerieDosee, regles: dict[str, Any] | None = None) -> float:
    """Répétitions en réserve : 0 à l'échec, 10 − RPE sinon, valeur par défaut sans RPE."""
    if serie.echec:
        return 0.0
    if serie.rpe is None:
        modele = (regles or regles_muscles())["modele"]
        return float(modele["rir_montee" if serie.montee else "rir_sans_rpe"])
    return 10 - serie.rpe


def facteur_charge(serie: SerieDosee, rir: float, regles: dict[str, Any] | None = None) -> float:
    """Lourd et court fatigue davantage ; au poids du corps sans forcer, nettement moins.

    Entre les deux, le facteur suit le lest : 1,25 kg ne transforme pas une série en série lourde.
    """
    c = (regles or regles_muscles())["charge"]
    if serie.lest_kg is None:
        return 1.0
    sans_lest = float(c["poids_du_corps"]) if rir >= float(c["reserve_facile"]) else 1.0
    leste = float(c["lourd"]) if serie.reps <= int(c["reps_lourd"]) else 1.0
    return sans_lest + (leste - sans_lest) * min(1.0, max(0.0, serie.lest_kg) / float(c["lest_plein_kg"]))


def poids_serie(serie: SerieDosee, regles: dict[str, Any] | None = None) -> float:
    """Ce que pèse une série : effort, répétitions et charge.

    Une série plus longue ne fatigue jamais moins qu'une série de `reps_lourd` à la même charge et à la
    même réserve : la 6e répétition ne fait pas disparaître ce que les 5 premières avaient de lourd.
    """
    r = regles or regles_muscles()
    if serie.duree_s:
        serie = replace(serie, reps=max(1, round(serie.duree_s / float(r["modele"]["secondes_par_rep"]))))
    rir, limite = reserve(serie, r), int(r["charge"]["reps_lourd"])
    poids = facteur(serie.reps, rir, r) * facteur_charge(serie, rir, r)
    if serie.reps <= limite:
        return poids
    courte = replace(serie, reps=limite)
    return max(poids, facteur(limite, rir, r) * facteur_charge(courte, rir, r))


def completer_rpe(series: tuple[SerieDosee, ...]) -> list[SerieDosee]:
    """Une série sans RPE prend celui des séries notées du même exercice à la même charge.

    Noter la première série d'un 5×5 vaut pour les cinq : sans cela les autres seraient comptées dures.
    """
    notes: dict[tuple[str, float | None], list[float]] = {}
    for s in series:
        # Ni un maintien ni un échauffement ne disent l'effort d'une série de travail à la même charge.
        if s.rpe is not None and not s.duree_s and not s.montee:
            notes.setdefault((s.exercice, s.lest_kg), []).append(s.rpe)
    return [
        replace(s, rpe=median(connus))
        if s.rpe is None
        and not s.echec
        and not s.duree_s
        and not s.montee
        and (connus := notes.get((s.exercice, s.lest_kg)))
        else s
        for s in series
    ]


def doses_serie(serie: SerieDosee, regles: dict[str, Any] | None = None) -> dict[str, float]:
    r = regles or regles_muscles()
    # Prises mêlées : chaque répétition du cluster pèse autant, avec la répartition de sa prise.
    prises = serie.prises or (serie.prise,)
    poids = poids_serie(serie, r) / len(prises)
    return _additionner(
        {muscle: c * poids for muscle, c in coefficients(serie.exercice, prise, r).items()}
        for prise in prises
    )


def doses_renfo(renfo: RenfoDose, regles: dict[str, Any] | None = None) -> dict[str, float]:
    r = regles or regles_muscles()
    m = r["modele"]
    poids = facteur(int(m["reps_renfo"]), float(m["rir_renfo"]), r) * renfo.series
    return {muscle: c * poids for muscle, c in coefficients(renfo.exercice, None, r).items()}


def _additionner(doses: Iterable[dict[str, float]]) -> dict[str, float]:
    total: dict[str, float] = {}
    for dose in doses:
        for muscle, valeur in dose.items():
            total[muscle] = total.get(muscle, 0.0) + valeur
    return total


def doses_seance(seance: SeanceDosee, regles: dict[str, Any] | None = None) -> dict[str, float]:
    """Séries-équivalentes reçues par chaque muscle pendant la séance."""
    r = regles or regles_muscles()
    return _additionner(
        [doses_serie(s, r) for s in completer_rpe(seance.series)] + [doses_renfo(x, r) for x in seance.renfo]
    )


# --- Calage et habituation ------------------------------------------------------------------------


def seuil(regles: dict[str, Any] | None = None) -> float:
    """θ : la séance de référence laisse son muscle le plus chargé à `calage.heures`."""
    r = regles or regles_muscles()
    calage = r["calage"]
    series = [
        SerieDosee(ligne["exercice"], ligne["reps"], ligne["rpe"], prise=ligne.get("prise"))
        for ligne in calage["series"]
        for _ in range(ligne["nombre"])
    ]
    doses = _additionner(doses_serie(s, r) for s in series)
    return max(doses.values()) * math.exp(-float(calage["heures"]) / float(r["modele"]["tau_h"]))


def constantes_de_temps(
    seances: list[SeanceDosee], jour: dt.date, regles: dict[str, Any] | None = None
) -> dict[str, float]:
    """τ de chaque muscle : un peu plus court pour un muscle habitué à son volume (effet léger)."""
    r = regles or regles_muscles()
    h = r["habituation"]
    fin = jour - dt.timedelta(days=int(h["exclus_jours"]))
    debut = fin - dt.timedelta(days=int(h["fenetre_jours"]))
    chronique = _additionner(doses_seance(s, r) for s in seances if debut < s.jour <= fin)
    tau = float(r["modele"]["tau_h"])
    return {
        muscle: tau
        * (1 - float(h["reduction_max"]) * min(1.0, chronique.get(muscle, 0.0) / float(h["dose_habituee"])))
        for muscle in r["muscles"]
    }


def montees_de_volume(
    seances: list[SeanceDosee], jour: dt.date, regles: dict[str, Any] | None = None
) -> tuple[str, ...]:
    """Muscles dont le volume des 7 derniers jours dépasse nettement celui des 4 semaines précédentes."""
    r = regles or regles_muscles()
    m = r["montee_volume"]
    semaines = [
        _additionner(
            doses_seance(s, r)
            for s in seances
            if jour - dt.timedelta(days=7 * (n + 1)) < s.jour <= jour - dt.timedelta(days=7 * n)
        )
        for n in range(5)  # la semaine en cours, puis les quatre précédentes
    ]
    alertes = []
    for code, infos in r["muscles"].items():
        recente = semaines[0].get(code, 0.0)
        passees = [s.get(code, 0.0) for s in semaines[1:]]
        habituelle = sum(passees) / len(passees)
        if (
            recente >= float(m["dose_min"])
            and sum(p > 0 for p in passees) >= int(m["semaines_d_historique"])
            and recente >= float(m["facteur"]) * habituelle
        ):
            alertes.append(
                f"Volume en forte hausse ({infos['nom'].lower()}) : {recente:.0f} séries-équivalentes "
                f"en 7 jours contre {habituelle:.0f} d'habitude"
            )
    return tuple(alertes)


# --- État à un instant ----------------------------------------------------------------------------


def _malus_h(seance: SeanceDosee, nuits: list[NuitResumee], recup: dict[str, Any]) -> tuple[float, list[str]]:
    """Les heures que le ressenti et la nuit suivante ajoutent à cette séance."""
    heures, raisons = 0.0, []
    if seance.ressenti is not None and seance.ressenti <= int(recup["ressenti_rouge_max"]):
        heures += float(recup["ressenti_rouge_h"])
        raisons.append(f"Ressenti {seance.ressenti}/10 : +{recup['ressenti_rouge_h']} h")
    lendemain = seance.jour + dt.timedelta(days=1)
    nuit = next((n for n in nuits if n.jour == lendemain), None)
    if nuit and nuit.heures < float(recup["nuit_courte_max_h"]):
        heures += float(recup["nuit_courte_h"])
        raisons.append(f"Nuit courte ({nuit.heures:g} h) : +{recup['nuit_courte_h']} h")
    return heures, raisons


def _hors_repartition(seance: SeanceDosee, regles: dict[str, Any]) -> SeanceResumee | None:
    """Les séries d'exercices sans répartition connue, pour l'ancien minuteur par type de séance."""
    inconnues = tuple(
        SerieResumee(s.reps, s.rpe, s.echec)
        for s in seance.series
        if cle_exercice(s.exercice, s.prise, regles) is None
    )
    return SeanceResumee(seance.jour, inconnues, seance.ressenti) if inconnues else None


def etat(
    seances: list[SeanceDosee],
    sorties: list[SortieResumee],
    nuits: list[NuitResumee],
    maintenant: dt.datetime,
    regles: dict[str, Any] | None = None,
    recup: dict[str, Any] | None = None,
) -> EtatMusculaire:
    """Rejoue séances et sorties dans l'ordre et dit où en est chaque muscle à `maintenant`.

    `recup` : les règles de `vie_courante.toml` (heure des séances, malus, mer).
    """
    r = regles or regles_muscles()
    v = recup or regles_vie_courante()["recuperation"]
    mer = r["mer"]
    theta = seuil(r)
    tau = constantes_de_temps(seances, maintenant.date(), r)

    def heure_de(seance: SeanceDosee) -> dt.datetime:
        return dt.datetime.combine(seance.jour, dt.time(int(v["heure_seance"])), maintenant.tzinfo)

    evenements: list[tuple[dt.datetime, SeanceDosee | SortieResumee]] = [
        *((heure_de(s), s) for s in seances),
        *((s.debut, s) for s in sorties),
    ]
    evenements = sorted((e for e in evenements if e[0] <= maintenant), key=lambda e: e[0])

    fatigue = dict.fromkeys(r["muscles"], 0.0)
    depuis: dict[str, dt.date] = {}
    general: dt.datetime | None = None  # minuteur hors muscles : longue nage, exercices personnels
    debut_general: dt.datetime | None = None
    raisons_generales: list[str] = []
    notes_seances: dict[dt.date, list[str]] = {}
    avertissements: list[str] = []
    derniere_seance: dt.datetime | None = None
    courant: dt.datetime | None = None

    def decroitre(jusque: dt.datetime) -> None:
        nonlocal courant
        if courant is not None:
            heures = (jusque - courant).total_seconds() / 3600
            for muscle in fatigue:
                fatigue[muscle] *= math.exp(-heures / tau[muscle])
        courant = jusque

    def decaler(heures: float) -> None:
        """Ajoute (ou retire) des heures à tout ce qui est encore fatigué."""
        for muscle in fatigue:
            if fatigue[muscle] > theta:
                fatigue[muscle] *= math.exp(heures / tau[muscle])

    for instant, objet in evenements:
        decroitre(instant)
        if isinstance(objet, SeanceDosee):
            derniere_seance = instant
            heures, notes = _malus_h(objet, nuits, v)
            if notes:
                notes_seances[objet.jour] = notes
            for muscle, dose in doses_seance(objet, r).items():
                fatigue[muscle] += dose * math.exp(heures / tau[muscle])
                if dose >= theta / 2:  # une trace de stabilisation n'explique pas la fatigue
                    depuis[muscle] = objet.jour
            if (autres := _hors_repartition(objet, r)) is not None:
                duree, details = duree_seance(autres, nuits, v)
                candidat = instant + dt.timedelta(hours=duree)
                if general is None or candidat > general:
                    general, debut_general, raisons_generales = candidat, instant, details
            continue

        sortie = objet
        longue = sortie.type == "nage" and sortie.duree_min > int(v["sortie_dure_minutes"])
        froide = sortie.eau_c is not None and sortie.eau_c < float(v["sortie_dure_eau_c"])
        douce = sortie.eau_c is not None and sortie.eau_c >= float(v["recup_active_eau_c"])
        if longue:
            decaler(float(v["sortie_dure_h"]))
            base = general if general is not None and general > instant else instant
            if base == instant:
                debut_general, raisons_generales = instant, []
            general = base + dt.timedelta(hours=float(v["sortie_dure_h"]))
            cause = f"{sortie.duree_min} min de {sortie.type}"
            raisons_generales.append(f"{majuscule(cause)} : +{v['sortie_dure_h']} h")
        elif douce and sortie.duree_min <= int(v["recup_active_minutes"]):
            decaler(-float(v["recup_active_h"]))
            if general is not None and general > instant:
                general = max(instant, general - dt.timedelta(hours=float(v["recup_active_h"])))
                raisons_generales.append(f"Baignade de récupération active : −{v['recup_active_h']} h")
        # Le froid n'allonge pas la fatigue, mais juste après une séance il freine l'adaptation.
        if (
            froide
            and derniere_seance is not None
            and instant - derniere_seance <= dt.timedelta(hours=float(mer["avertir_froid_apres_seance_h"]))
            and maintenant - instant <= dt.timedelta(hours=float(mer["avertissement_visible_h"]))
        ):
            avertissements.append(
                f"Eau à {sortie.eau_c:g} °C juste après ta séance : le froid peut freiner la prise de muscle"
            )

    decroitre(maintenant)
    avertissements.extend(
        montees_de_volume([s for s in seances if heure_de(s) <= maintenant], maintenant.date(), r)
    )

    muscles = sorted(
        (
            EtatMuscle(
                code,
                infos["nom"],
                bool(infos["gros"]),
                round(tau[code] * math.log(fatigue[code] / theta), 1) if fatigue[code] > theta else 0.0,
                depuis.get(code),
            )
            for code, infos in r["muscles"].items()
        ),
        key=lambda m: -m.restant_h,
    )
    restant_general = (
        max(0.0, round((general - maintenant).total_seconds() / 3600, 1)) if general is not None else 0.0
    )
    pire = next((m for m in muscles if m.gros and not m.recupere), None)
    restant = max(pire.restant_h if pire else 0.0, restant_general)

    raisons: list[str] = []
    total = 0.0
    if pire and pire.restant_h >= restant_general:
        total = pire.restant_h
        if pire.depuis:
            raisons = [f"{pire.nom} : séance du {pire.depuis:%d/%m}", *notes_seances.get(pire.depuis, [])]
            debut = dt.datetime.combine(pire.depuis, dt.time(int(v["heure_seance"])), maintenant.tzinfo)
            total += (maintenant - debut).total_seconds() / 3600
        else:
            raisons = [f"{pire.nom} : fatigue accumulée"]
    elif restant_general > 0 and debut_general is not None:
        raisons = raisons_generales
        total = restant_general + (maintenant - debut_general).total_seconds() / 3600
    if not raisons:
        fatigue_restante = any(not m.recupere for m in muscles)
        raisons = ["Gros muscles récupérés" if fatigue_restante else "Aucun effort récent"]

    petits = tuple(
        m.nom for m in muscles if not m.gros and m.restant_h > float(r["global"]["alerte_petit_muscle_h"])
    )
    return EtatMusculaire(
        restant,
        tuple(muscles),
        petits,
        tuple(raisons),
        tuple(avertissements),
        total_h=round(total, 1),
        fin=maintenant + dt.timedelta(hours=restant) if restant > 0 else None,
        general_h=restant_general,
    )


def restant_pour(
    etat_musculaire: EtatMusculaire,
    exercice: str,
    prise: str | None = None,
    regles: dict[str, Any] | None = None,
) -> tuple[float, str | None]:
    """Heures avant de pouvoir pousser cet exercice, et le muscle qui le retient.

    Chaque muscle compte à hauteur de son rôle (coefficient : 1 pour le moteur principal) : un dos
    fatigué retient les tractions, pas le squat. Un exercice sans répartition connue suit l'état global.
    """
    roles = coefficients(exercice, prise, regles)
    if not roles:
        return etat_musculaire.restant_h, None
    pire, nom = etat_musculaire.general_h, None
    for muscle in etat_musculaire.muscles:
        retenu = muscle.restant_h * roles.get(muscle.code, 0.0)
        if retenu > pire:
            pire, nom = retenu, muscle.nom
    return round(pire, 1), nom
