"""Titre court et type d'une séance, et ce que dit la consigne écrite d'une séance programmée.

Fonctions pures, partagées par le calendrier, la séance du jour, les blocs et le briefing : la même séance
porte partout le même titre (« Traction 5×5 PDC ») et la même couleur.

Règles (demandées le 07/12/2026) :
- dès qu'il y a un exercice de force, la séance est une séance de force ; sinon volume, sinon poids de corps ;
- à la charge, 5 répétitions ou moins, c'est de la force ; 6 et plus, du volume ;
- un exercice lestable fait sans lest est « au poids du corps » (suffixe PDC) ; lesté, aucun suffixe.
"""

import datetime as dt
import re
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

TypeSeance = Literal["force", "volume", "poids_de_corps"]
# Ce qui change la nature d'une série : elle ne se lit plus comme des répétitions enchaînées.
Methode = Literal["cluster", "echelle", "degressive", "rest_pause", "myo_reps", "pause", "tempo", "negative"]
NOMS_METHODES: dict[Methode, str] = {
    "cluster": "cluster",
    "echelle": "échelle",
    "degressive": "dégressive",
    "rest_pause": "rest-pause",
    "myo_reps": "myo-reps",
    "pause": "pause",
    "tempo": "tempo",
    "negative": "négatives",
}
# Reconnues dans la consigne écrite. « pause » et « tempo » décrivent souvent un simple détail
# d'exécution (« descente 2 s ») : elles ne sont prises que si le programme les déclare.
_METHODES_ECRITES: tuple[tuple[Methode, str], ...] = (
    ("cluster", r"\bclusters?\b"),
    ("echelle", r"\bechelles?\b|\bladders?\b"),
    ("degressive", r"\bdegressi(f|ve)s?\b|\bdrop[ -]?sets?\b"),
    ("rest_pause", r"\brest[ -]?pause\b"),
    ("myo_reps", r"\bmyo[ -]?reps?\b"),
)

REPS_VOLUME = 6
NOMS_COURTS = {
    "traction": "Traction",
    "traction-pdc": "Traction",
    "dips": "Dips",
    "dips-pdc": "Dips",
    "muscle-up": "Muscle-up",
    "muscle-up-pdc": "Muscle-up",
    "developpe-couche": "Développé",
    "souleve-de-terre": "Soulevé",
    "pompes": "Pompes",
    "squat-pdc": "Squat",
}
LESTABLES = frozenset({"traction", "dips", "muscle-up"})
TOUJOURS_PDC = frozenset({"traction-pdc", "dips-pdc", "muscle-up-pdc", "pompes", "squat-pdc"})
# Nommer « PDC » n'apporte rien quand l'exercice n'existe qu'au poids du corps.
SANS_SUFFIXE = frozenset({"pompes"})


@dataclass(frozen=True)
class Ligne:
    """Une série faite (series = 1), ou une ligne de programme (plusieurs séries, parfois une plage)."""

    slug: str
    nom: str
    reps: int
    series: int = 1
    series_max: int | None = None
    charge: float | None = None  # lest, ou charge à la barre ; None : pas encore choisie
    module: str | None = None
    backoff: bool = False
    methode: str | None = None


@dataclass(frozen=True)
class Resume:
    titre: str
    type_seance: TypeSeance


def au_poids_du_corps(ligne: Ligne) -> bool:
    return ligne.slug in TOUJOURS_PDC or (ligne.slug in LESTABLES and ligne.charge == 0)


def type_de_ligne(ligne: Ligne) -> TypeSeance:
    # Sans lest, c'est du poids du corps même saisi dans le module Force.
    if au_poids_du_corps(ligne):
        return "poids_de_corps"
    if ligne.module in ("force", "volume"):
        return "force" if ligne.module == "force" else "volume"
    return "volume" if ligne.reps >= REPS_VOLUME else "force"


def _format(lignes: Sequence[Ligne]) -> str:
    """« 3×5 », « 3×3 cluster + 1×1 », « 4–5×1 » : les séries groupées par répétitions et méthode."""
    groupes: dict[tuple[int, str | None], list[int]] = {}
    for ligne in lignes:
        cle = (ligne.reps, ligne.methode)
        mini, maxi = groupes.get(cle, [0, 0])
        groupes[cle] = [mini + ligne.series, maxi + (ligne.series_max or ligne.series)]
    morceaux = []
    for (reps, methode), (mini, maxi) in groupes.items():
        nombre = f"{mini}×{reps}" if mini == maxi else f"{mini}–{maxi}×{reps}"
        nom = NOMS_METHODES.get(methode) if methode else None  # type: ignore[call-overload]
        morceaux.append(f"{nombre} {nom}" if nom else nombre)
    return " + ".join(morceaux)


def resumer(
    lignes: Sequence[Ligne], type_impose: TypeSeance | None = None, renfo: Sequence[str] = ()
) -> Resume:
    """Le titre et le type d'une séance. `type_impose` vient d'un programme qui le dit lui-même."""
    travail = [ligne for ligne in lignes if not ligne.backoff] or list(lignes)
    if not travail:
        return Resume(f"Renfo : {', '.join(renfo[:3])}" if renfo else "Séance", "volume")

    types = [type_de_ligne(ligne) for ligne in travail]
    type_seance: TypeSeance
    if type_impose:
        type_seance = type_impose
    elif "force" in types:
        type_seance = "force"
    else:
        type_seance = "volume" if "volume" in types else "poids_de_corps"
    groupes: dict[tuple[str, bool], list[Ligne]] = {}
    for ligne in travail:
        pdc = au_poids_du_corps(ligne) or (type_impose == "poids_de_corps" and ligne.charge is None)
        groupes.setdefault((ligne.slug, pdc), []).append(ligne)
    # L'exercice qui fait le type de la séance passe en tête du titre.
    ordre = sorted(
        groupes.items(), key=lambda g: 0 if any(type_de_ligne(x) == type_seance for x in g[1]) else 1
    )

    morceaux = []
    for (slug, pdc), series in ordre[:2]:
        nom = NOMS_COURTS.get(slug, series[0].nom)
        suffixe = " PDC" if pdc and slug not in SANS_SUFFIXE else ""
        morceaux.append(f"{nom} {_format(series)}{suffixe}")
    titre = " + ".join(morceaux)
    if len(ordre) > 2:
        titre += f" +{len(ordre) - 2}"
    if any(ligne.backoff for ligne in lignes):
        titre += " · back-off"
    return Resume(titre, type_seance)


# --- Ce que dit la consigne écrite d'une séance programmée ---------------------------


@dataclass(frozen=True)
class Consigne:
    date: dt.date | None = None
    date_fin: dt.date | None = None
    type_seance: TypeSeance | None = None
    charge: float | None = None
    # Toutes les charges écrites, dans l'ordre : une par ligne du programme.
    charges: tuple[float, ...] = ()
    methode: Methode | None = None


MOIS = {
    "janv": 1, "janvier": 1, "fevr": 2, "fevrier": 2, "mars": 3, "avr": 4, "avril": 4, "mai": 5, "juin": 6,
    "juil": 7, "juillet": 7, "aout": 8, "sept": 9, "septembre": 9, "oct": 10, "octobre": 10, "nov": 11,
    "novembre": 11, "dec": 12, "decembre": 12,
}  # fmt: skip
_MOIS = "|".join(sorted(MOIS, key=len, reverse=True))
# « Mar. 8 ou mer. 9 déc. », « 14-20 déc. », « Ven. 11 déc. », « 1er janv. »
_PLAGE = re.compile(
    rf"\b(\d{{1,2}})(?:er)?\s*(?:-|–|—|au|ou|et)\s*(?:[a-z]{{3,8}}\.?\s+)?(\d{{1,2}})(?:er)?\s+({_MOIS})\b"
)
_JOUR = re.compile(rf"\b(\d{{1,2}})(?:er)?\s+({_MOIS})\b")
_CHARGE = re.compile(r"@\s*\+?\s*(\d+(?:[.,]\d+)?)\s*kg")


def _sans_accents(texte: str) -> str:
    return unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode().lower()


def _dater(jour: int, mois: int, reference: dt.date) -> dt.date | None:
    """La date de ce jour et de ce mois la plus proche à partir d'un peu avant la référence."""
    for annee in (reference.year - 1, reference.year, reference.year + 1):
        try:
            date = dt.date(annee, mois, jour)
        except ValueError:
            continue
        if date >= reference - dt.timedelta(days=45):
            return date
    return None


def lire_consigne(texte: str, reference: dt.date) -> Consigne:
    """Date, type et charge écrits en toutes lettres dans le nom d'une séance programmée.

    Ne devine rien : ce qui n'est pas écrit reste vide.
    """
    simple = _sans_accents(texte.replace("—", "-").replace("–", "-").replace("×", "x"))
    # « 2 - Ven. 11 déc. » : le numéro de la séance n'est pas un jour du mois.
    simple = re.sub(r"^\s*\d{1,2}\s*[-.)]\s*(?=[a-z])", "", simple)
    date = date_fin = None
    if (m := _PLAGE.search(simple)) and int(m[1]) < int(m[2]):
        date = _dater(int(m[1]), MOIS[m[3]], reference)
        date_fin = _dater(int(m[2]), MOIS[m[3]], reference)
    elif m := _JOUR.search(simple):
        date = _dater(int(m[1]), MOIS[m[2]], reference)

    type_seance: TypeSeance | None = None
    if re.search(r"\bpdc\b|poids d[eu] corps|sans lest", simple):
        type_seance = "poids_de_corps"
    elif re.search(r"\bvolume\b|hypertroph", simple):
        type_seance = "volume"
    elif re.search(r"\blourd|\bforce\b|\btest\b|\b1rm\b|\bactivation\b|\bsingles?\b|\bpic\b", simple):
        type_seance = "force"

    charges = tuple(float(c.replace(",", ".")) for c in _CHARGE.findall(simple))
    charge = charges[0] if charges else (0.0 if type_seance == "poids_de_corps" else None)
    methode = next((m for m, motif in _METHODES_ECRITES if re.search(motif, simple)), None)
    return Consigne(date, date_fin, type_seance, charge, charges, methode)
