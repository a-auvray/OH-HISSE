"""Niveaux d'assiduité et rangs de force (règles : `regles/niveaux.toml`).

Fonctions pures. L'expérience se déduit de l'historique (rien n'est compté au fil de l'eau) : une séance
corrigée ou effacée corrige les points, sans registre à tenir juste.
"""

import datetime as dt
import math
import tomllib
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.moteurs import succes

FICHIER_REGLES = Path(__file__).parent / "regles" / "niveaux.toml"
PAS_DE_CHARGE_KG = 1.25


@lru_cache
def regles() -> dict[str, Any]:
    with FICHIER_REGLES.open("rb") as f:
        return tomllib.load(f)


# --- Expérience ----------------------------------------------------------------------------------


def _lundi(jour: dt.date) -> dt.date:
    return jour - dt.timedelta(days=jour.weekday())


def experience_d_activite(histoire: succes.Histoire) -> int:
    """Les points gagnés par l'activité, semaine par semaine, chaque semaine plafonnée."""
    r = regles()["experience"]
    jours: defaultdict[dt.date, dict[str, int]] = defaultdict(dict)
    series_notees: defaultdict[dt.date, int] = defaultdict(int)
    for seance in histoire.seances:
        series_notees[seance.jour] += sum(1 for s in seance.series if s.rpe is not None)
        jours[seance.jour]["seance"] = r["seance"]
    for jour, nombre in series_notees.items():
        jours[jour]["series"] = min(nombre * r["serie_notee"], r["serie_notee_max"])
    par_niveau = {"vert": r["sortie_vert"], "rouge": r["sortie_rouge"]}
    for sortie in histoire.sorties:
        points = par_niveau.get(sortie.niveau or "", 0)
        jours[sortie.jour]["sortie"] = max(jours[sortie.jour].get("sortie", 0), points)
    for jour, _ in histoire.nuits:
        jours[jour]["nuit"] = r["nuit"]

    semaines: defaultdict[dt.date, int] = defaultdict(int)
    actives: set[dt.date] = set()
    for jour, gains in jours.items():
        semaines[_lundi(jour)] += sum(gains.values())
        actives.add(_lundi(jour))
    for lundi in {_lundi(jour) for jour in histoire.pesees}:
        semaines[lundi] += r["pesee_semaine"]
        actives.add(lundi)
    for jour, _ in succes.records(histoire.seances):
        semaines[_lundi(jour)] += r["record"]
    for lundi in actives:
        semaines[lundi] += r["semaine_active"]
    plafond = int(r["plafond_semaine"])
    return sum(min(total, plafond) for total in semaines.values())


def experience_des_succes(obtenus: Iterable[succes.Succes]) -> int:
    bareme = regles()["experience"]["succes"]
    return sum(bareme[s.rarete] for s in obtenus if s.affichage != "secret")


# --- Niveaux -------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Niveau:
    niveau: int
    titre: str
    experience: int
    debut: int  # points auxquels ce niveau a commencé
    suivant: int  # points qui ouvrent le suivant


def seuil_du_niveau(niveau: int) -> int:
    r = regles()["niveaux"]
    base, exposant = float(r["base"]), float(r["exposant"])
    points: float = base * float(niveau - 1) ** exposant
    return round(points)


def niveau_de(experience: int) -> Niveau:
    numero = 1
    while seuil_du_niveau(numero + 1) <= experience:
        numero += 1
    titre = next(t for depuis, t in reversed(regles()["niveaux"]["titres"]) if numero >= depuis)
    return Niveau(numero, titre, experience, seuil_du_niveau(numero), seuil_du_niveau(numero + 1))


# --- Rangs de force ------------------------------------------------------------------------------


@dataclass(frozen=True)
class Rang:
    id: str
    nom: str
    rang: str | None  # None : le mouvement n'a jamais été fait avec un poids du corps connu
    marche: int  # 0 (Novice) à 4 (Élite)
    rapport: float | None  # charge ÷ poids du corps, le meilleur
    prochain: str | None
    manque_kg: float | None  # à ajouter à la meilleure charge, au poids actuel
    # De quoi refaire le calcul : cible = seuil du rang suivant × poids actuel.
    meilleur_kg: float | None = None
    seuil: float | None = None
    poids_kg: float | None = None


def rangs(statistiques: dict[str, float], *, reperes_femmes: bool = False) -> list[Rang]:
    r = regles()["rangs"]
    facteur = r["facteur_femmes"] if reperes_femmes else 1.0
    poids = statistiques.get("poids_actuel_kg") or None
    resultat = []
    for mouvement in r["mouvements"]:
        cle = mouvement["stat"]
        rapport = statistiques.get(f"{cle}_sur_poids") or None
        if rapport is None:
            resultat.append(Rang(mouvement["id"], mouvement["nom"], None, 0, None, None, None))
            continue
        seuils = [s * facteur for s in mouvement["seuils"]]
        marche = sum(1 for s in seuils if rapport >= s - 1e-9)
        prochain = r["noms"][marche + 1] if marche < len(seuils) else None
        manque = None
        if prochain is not None and poids is not None:
            ecart = seuils[marche] * poids - statistiques.get(f"{cle}_kg", 0)
            if ecart > 0:  # nul ou négatif : seul le poids du corps a changé depuis ce record
                manque = math.ceil(ecart / PAS_DE_CHARGE_KG - 1e-9) * PAS_DE_CHARGE_KG
        resultat.append(
            Rang(
                mouvement["id"],
                mouvement["nom"],
                r["noms"][marche],
                marche,
                rapport,
                prochain,
                manque,
                meilleur_kg=statistiques.get(f"{cle}_kg"),
                seuil=round(seuils[marche], 3) if prochain else None,
                poids_kg=poids,
            )
        )
    return resultat
