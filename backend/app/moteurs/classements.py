"""Saisons et scores des classements entre amis (règles : `regles/classements.toml`).

Fonctions pures. Les statistiques d'une saison sont gardées avec celles des succès, **sans** les repères
propres à la personne (repères femmes) : ils s'appliquent à la lecture, et changer ce réglage vaut tout de
suite.

En mer, rien ne récompense le danger : seules les sorties au vert comptent, et la distance seulement si le
temps conseillé n'a pas été dépassé.
"""

import datetime as dt
import tomllib
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.moteurs import niveaux, succes

FICHIER_REGLES = Path(__file__).parent / "regles" / "classements.toml"


@lru_cache
def regles() -> dict[str, Any]:
    with FICHIER_REGLES.open("rb") as f:
        return tomllib.load(f)


# --- Saisons -------------------------------------------------------------------------------------


ELITE = 3  # place du seuil Élite : c'est lui qui vaut 100 points, pas Légende


@dataclass(frozen=True)
class Saison:
    nom: str  # « 2026-T4 »
    debut: dt.date
    fin: dt.date


def saison_de(jour: dt.date) -> Saison:
    trimestre = (jour.month - 1) // 3
    debut = dt.date(jour.year, 3 * trimestre + 1, 1)
    suivant = dt.date(jour.year + (trimestre == 3), (3 * trimestre + 3) % 12 + 1, 1)
    return Saison(f"{jour.year}-T{trimestre + 1}", debut, suivant - dt.timedelta(days=1))


def saison_precedente(saison: Saison) -> Saison:
    return saison_de(saison.debut - dt.timedelta(days=1))


# --- Ce qu'on garde d'une saison -----------------------------------------------------------------


def _mouvements() -> dict[str, str]:
    """Exercice → identifiant du mouvement classé."""
    return {
        "traction": "traction",
        "dips": "dips",
        "developpe-couche": "developpe",
        "souleve-de-terre": "souleve",
    }


@dataclass(frozen=True)
class Mesure:
    jour: dt.date
    mouvement: str
    charge_kg: float  # le lest, ou la barre
    poids_kg: float

    @property
    def corrigee(self) -> float:
        return float(self.charge_kg / self.poids_kg ** float(regles()["force"]["exposant"]))


def _mesures(seances: tuple[succes.SeanceFaite, ...]) -> list[Mesure]:
    """Chaque série qui prouve quelque chose, dans l'ordre des jours."""
    mesures = []
    for seance in sorted(seances, key=lambda s: s.jour):
        if not seance.poids_kg:
            continue
        for serie in seance.series:
            mouvement = _mouvements().get(serie.slug)
            charge = succes.force_prouvee(serie, seance.poids_kg)
            if mouvement and charge is not None and charge > 0:
                mesures.append(Mesure(seance.jour, mouvement, charge, seance.poids_kg))
    return mesures


def statistiques_de_saison(histoire: succes.Histoire, saison: Saison) -> dict[str, float]:
    """Les nombres d'une saison, clés préfixées par son nom."""
    mesures = _mesures(histoire.seances)
    debut_base = saison.debut - dt.timedelta(days=int(regles()["progression"]["jours_de_base"]))
    stats: dict[str, float] = {}
    jours_mesures = set()
    premieres: dict[str, tuple[dt.date, float]] = {}
    for mesure in mesures:
        jour, mouvement, valeur = mesure.jour, mesure.mouvement, mesure.corrigee
        if saison.debut <= jour <= saison.fin:
            jours_mesures.add(jour)
            cle = f"{saison.nom}:force:{mouvement}"
            if valeur > stats.get(cle, 0):
                # La charge et le poids du jour sont gardés : le score doit pouvoir se refaire à la main.
                stats[cle] = valeur
                stats[f"{cle}:charge"] = mesure.charge_kg
                stats[f"{cle}:poids"] = mesure.poids_kg
            premier_jour, premiere = premieres.get(mouvement, (jour, 0))
            if jour == premier_jour:
                premieres[mouvement] = (jour, max(premiere, valeur))
        elif debut_base <= jour < saison.debut:
            cle = f"{saison.nom}:base:{mouvement}"
            stats[cle] = max(stats.get(cle, 0), valeur)
    for mouvement, (_, valeur) in premieres.items():
        stats.setdefault(f"{saison.nom}:base:{mouvement}", valeur)

    vertes = [s for s in histoire.sorties if saison.debut <= s.jour <= saison.fin and s.niveau == "vert"]
    stats[f"{saison.nom}:seances"] = len(jours_mesures)
    stats[f"{saison.nom}:semaines_en_mer"] = len(
        {s.jour - dt.timedelta(days=s.jour.weekday()) for s in vertes}
    )
    stats[f"{saison.nom}:km"] = round(
        sum((s.distance_m or 0) / 1000 for s in vertes if s.type == "nage" and succes.dans_les_temps(s)), 3
    )
    return stats


# --- Scores --------------------------------------------------------------------------------------


def points(valeur: float, mouvement: str, *, reperes_femmes: bool) -> float:
    """100 points = le seuil Élite du mouvement, au poids de référence."""
    r = regles()["force"]
    rangs = niveaux.regles()["rangs"]
    elite = next(m["seuils"][ELITE] for m in rangs["mouvements"] if m["id"] == mouvement)
    reference = float(r["poids_reference_femmes_kg" if reperes_femmes else "poids_reference_kg"])
    if reperes_femmes:
        elite *= rangs["facteur_femmes"]
    return float(100 * valeur / (elite * reference ** (1 - float(r["exposant"]))))


def _score(stats: dict[str, float], prefixe: str, mouvements: list[str], *, reperes_femmes: bool) -> float:
    return sum(points(stats.get(f"{prefixe}:{m}", 0), m, reperes_femmes=reperes_femmes) for m in mouvements)


@dataclass(frozen=True)
class DetailMouvement:
    mouvement: str  # identifiant : traction, dips, developpe, souleve
    charge_kg: float
    poids_kg: float
    points: float
    compte: bool  # fait partie des meilleurs additionnés


@dataclass(frozen=True)
class Scores:
    force: float | None
    progression: float | None  # en pourcentage
    semaines_en_mer: int | None
    km: float | None
    detail: tuple[DetailMouvement, ...] = ()
    base: float | None = None  # le score de force d'avant, d'où part la progression
    seances: int = 0


def scores(stats: dict[str, float], saison: str, *, reperes_femmes: bool = False) -> Scores:
    """Les quatre scores d'une saison ; None quand il n'y a rien à classer."""
    prefixe = f"{saison}:force"
    faits = [m for m in _mouvements().values() if stats.get(f"{prefixe}:{m}")]
    faits.sort(key=lambda m: -points(stats[f"{prefixe}:{m}"], m, reperes_femmes=reperes_femmes))
    comptes = faits[: int(regles()["force"]["mouvements_comptes"])]
    force = _score(stats, prefixe, comptes, reperes_femmes=reperes_femmes) if comptes else None
    detail = tuple(
        DetailMouvement(
            m,
            stats[f"{prefixe}:{m}:charge"],
            stats[f"{prefixe}:{m}:poids"],
            round(points(stats[f"{prefixe}:{m}"], m, reperes_femmes=reperes_femmes), 1),
            m in comptes,
        )
        for m in faits
    )

    progression = base = None
    nombre_seances = int(stats.get(f"{saison}:seances", 0))
    if force and nombre_seances >= regles()["progression"]["seances_minimum"]:
        base = _score(stats, f"{saison}:base", comptes, reperes_femmes=reperes_femmes)
        if base > 0:
            gain = 100 * (force - base) / base
            progression = round(max(0.0, min(gain, regles()["progression"]["gain_maximum"])), 1)

    semaines = int(stats.get(f"{saison}:semaines_en_mer", 0))
    km = stats.get(f"{saison}:km", 0)
    return Scores(
        round(force, 1) if force else None,
        progression,
        semaines or None,
        round(km, 2) or None,
        detail,
        round(base, 1) if base else None,
        nombre_seances,
    )
