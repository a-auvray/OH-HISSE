"""Titre court et type d'une séance, et ce que dit la consigne écrite d'une séance programmée.

Fonctions pures, partagées par le calendrier, la séance du jour, les blocs et le briefing : la même séance
porte partout le même titre (« Traction 5×5 PDC ») et la même couleur.

Règles (demandées le 07/12/2026) :
- une séance de test est un type à part : son titre dit « Test 1RM Traction », jamais sa montée en charge ;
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

TypeSeance = Literal["test", "force", "volume", "poids_de_corps"]
# Ce à quoi une série se compare : le type de séance, le cluster mis à part.
NatureSerie = Literal["test", "force", "volume", "poids_de_corps", "cluster", "maintien", "partielle_haute"]
# Ce qui change la nature d'une série : elle ne se lit plus comme des répétitions enchaînées.
Methode = Literal[
    "cluster",
    "echelle",
    "degressive",
    "rest_pause",
    "myo_reps",
    "pause",
    "tempo",
    "negative",
    "maintien",
    "partielle_haute",
]
Prise = Literal["supination", "pronation", "neutre"]
# Le menton passe-t-il la barre ?
Menton = Literal["oui", "limite", "non"]
# Les mouvements où la prise et le passage du menton ont un sens.
TRACTIONS = frozenset({"traction", "traction-pdc"})
NOMS_METHODES: dict[Methode, str] = {
    "cluster": "cluster",
    "echelle": "échelle",
    "degressive": "dégressive",
    "rest_pause": "rest-pause",
    "myo_reps": "myo-reps",
    "pause": "pause",
    "tempo": "tempo",
    "negative": "négatives",
    "maintien": "maintien",
    "partielle_haute": "partielles hautes",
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
    montee: bool = False  # un échauffement
    methode: str | None = None
    duree_s: int | None = None  # maintien : les secondes tenues, ou prévues


@dataclass(frozen=True)
class Resume:
    titre: str
    type_seance: TypeSeance


def au_poids_du_corps(ligne: Ligne) -> bool:
    return ligne.slug in TOUJOURS_PDC or (ligne.slug in LESTABLES and ligne.charge == 0)


def type_de_ligne(ligne: Ligne) -> TypeSeance:
    if ligne.module == "test":
        return "test"
    # Sans lest, c'est du poids du corps même saisi dans le module Force.
    if au_poids_du_corps(ligne):
        return "poids_de_corps"
    if ligne.module in ("force", "volume"):
        return "force" if ligne.module == "force" else "volume"
    return "volume" if ligne.reps >= REPS_VOLUME else "force"


def nature(ligne: Ligne) -> NatureSerie:
    """Trois répétitions coupées par des pauses ne se comparent pas à trois répétitions enchaînées."""
    if ligne.methode == "maintien":
        return "maintien"
    if ligne.methode == "partielle_haute":
        return "partielle_haute"
    type_ligne = type_de_ligne(ligne)
    return "cluster" if ligne.methode == "cluster" and type_ligne != "test" else type_ligne


def _format_maintiens(lignes: Sequence[Ligne]) -> str:
    """« 2×20 s maintien », « 2×12–17 s maintien » : les durées varient d'un essai à l'autre."""
    nombre = sum(ligne.series for ligne in lignes)
    durees = [ligne.duree_s for ligne in lignes if ligne.duree_s]
    if not durees:
        return f"{nombre}× maintien"
    bas, haut = min(durees), max(durees)
    return f"{nombre}×{bas if bas == haut else f'{bas}–{haut}'}\u00a0s maintien"


def format_series(lignes: Sequence[Ligne]) -> str:
    """« 3×5 », « 3×3 cluster + 1×1 », « 4–5×1 » : les séries groupées par répétitions et méthode."""
    groupes: dict[tuple[int, str | None], list[int]] = {}
    maintiens = [ligne for ligne in lignes if ligne.methode == "maintien"]
    for ligne in lignes:
        if ligne.methode == "maintien":
            continue
        cle = (ligne.reps, ligne.methode)
        mini, maxi = groupes.get(cle, [0, 0])
        groupes[cle] = [mini + ligne.series, maxi + (ligne.series_max or ligne.series)]
    morceaux = []
    for (reps, methode), (mini, maxi) in groupes.items():
        nombre = f"{mini}×{reps}" if mini == maxi else f"{mini}–{maxi}×{reps}"
        nom = NOMS_METHODES.get(methode) if methode else None  # type: ignore[call-overload]
        morceaux.append(f"{nombre} {nom}" if nom else nombre)
    if maintiens:
        morceaux.append(_format_maintiens(maintiens))
    return " + ".join(morceaux)


def _exercices_testes(lignes: Sequence[Ligne], type_impose: TypeSeance | None) -> dict[str, str]:
    """Les mouvements dont on cherche le max : ceux du module Test, ou les singles d'une séance de test."""
    travailles = {ligne.slug for ligne in lignes if not ligne.montee}

    def teste(ligne: Ligne) -> bool:
        # L'échauffement d'un autre exercice, le même jour, ne fait pas de lui un exercice testé.
        if ligne.montee:
            return ligne.slug not in travailles
        return ligne.reps == 1 and ligne.methode != "maintien"

    retenues = [
        ligne for ligne in lignes if ligne.module == "test" or (type_impose == "test" and teste(ligne))
    ]
    if type_impose == "test" and not retenues:
        retenues = list(lignes)[:1]
    return {ligne.slug: NOMS_COURTS.get(ligne.slug, ligne.nom) for ligne in retenues}


def resumer(
    lignes: Sequence[Ligne], type_impose: TypeSeance | None = None, renfo: Sequence[str] = ()
) -> Resume:
    """Le titre et le type d'une séance. `type_impose` vient d'un programme qui le dit lui-même."""
    teste = _exercices_testes(lignes, type_impose)
    # La montée en charge n'est pas le contenu de la séance : elle ne s'écrit pas dans le titre.
    faits = [ligne for ligne in lignes if not ligne.montee and ligne.slug not in teste]
    travail = [ligne for ligne in faits if not ligne.backoff] or faits
    if teste:
        titre = f"Test 1RM {' + '.join(teste.values())}"
        reste = resumer(travail, renfo=renfo) if travail else None
        return Resume(f"{titre} + {reste.titre}" if reste else titre, "test")
    if not travail:
        return Resume(f"Renfo : {', '.join(renfo[:3])}" if renfo else "Séance", "volume")

    # Un maintien ne fait pas d'une séance de volume une séance de force, sauf s'il n'y a que lui.
    types = [type_de_ligne(x) for x in travail if x.methode != "maintien"] or [
        type_de_ligne(x) for x in travail
    ]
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
        morceaux.append(f"{nom} {format_series(series)}{suffixe}")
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


# « TEST 1RM », « test de max », « test traction », mais pas « test de reps » ni « 80 % du 1RM ».
_TEST = re.compile(r"\btests?\b(?!\s+(?:de\s+|d')?(?:reps?|repetitions?|endurance|volume|max\s+reps?)\b)")
# Une charge : « 30 », « 37.5 », « 42,5 ». La virgule n'est décimale que devant une fraction de disque.
_KG = r"\d{1,3}(?:[.,](?:00?|25|50?|75)(?!\d))?"
_PALIER = re.compile(rf"\s*(?:a\s+)?\+?({_KG})\s*(?:kg)?(?:\s*x\s*({_KG})\s*(?:kg)?)?\s*(?:reps?\b)?")
_SEPARATEUR = re.compile(r"\s*(?:->|[,;/>-]|\bou\b|\bet\b)")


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
    if _TEST.search(simple):
        type_seance = "test"
    elif re.search(r"\bpdc\b|poids d[eu] corps|sans lest", simple):
        type_seance = "poids_de_corps"
    elif re.search(r"\bvolume\b|hypertroph", simple):
        type_seance = "volume"
    elif re.search(r"\blourd|\bforce\b|\b1rm\b|\bactivation\b|\bsingles?\b|\bpic\b", simple):
        type_seance = "force"

    charges = tuple(float(c.replace(",", ".")) for c in _CHARGE.findall(simple))
    charge = charges[0] if charges else (0.0 if type_seance == "poids_de_corps" else None)
    methode = next((m for m, motif in _METHODES_ECRITES if re.search(motif, simple)), None)
    return Consigne(date, date_fin, type_seance, charge, charges, methode)


# --- La montée en charge d'un test, écrite en toutes lettres --------------------------


@dataclass(frozen=True)
class Montee:
    paliers: tuple[tuple[float, int], ...]  # (charge, répétitions), dans l'ordre
    tentatives: tuple[float, ...]  # vide : le texte ne dit pas quelle charge tenter


def _paliers(texte: str) -> tuple[tuple[float, int], ...]:
    """« 30x3, 37.5, 42.5 » : les charges qui se suivent, une répétition par défaut."""
    lus: list[tuple[float, int]] = []
    position = 0
    while m := _PALIER.match(texte, position):
        a = float(m[1].replace(",", "."))
        b = float(m[2].replace(",", ".")) if m[2] else 1.0
        # « 30x3 » ou « 3x30 » : la charge est le plus grand des deux.
        charge, reps = max(a, b), min(a, b)
        if m[2] is None:
            charge, reps = a, 1.0
        lus.append((charge, max(1, int(reps))))
        suite = _SEPARATEUR.match(texte, m.end())
        if not suite:
            break
        position = suite.end()
    return tuple(lus)


def lire_montee(texte: str) -> Montee | None:
    """« montée 30x3, 37.5, 42.5, 45, puis 47.5 / 50 si fluide » : l'échauffement, puis les tentatives.

    Rien n'est deviné : sans le mot « montée » (ou « échauffement ») suivi de charges, on ne sépare rien.
    """
    simple = _sans_accents(texte.replace("—", "-").replace("–", "-").replace("×", "x").replace("→", ">"))
    m = re.search(r"\b(?:montee|echauffement)(?:\s+en\s+charge)?\s*:?", simple)
    if not m:
        return None
    suite = simple[m.end() :]
    avant, _, apres = suite.partition("puis")
    paliers = _paliers(avant)
    if not paliers:
        return None
    # « puis 3 min de repos » n'est pas une tentative : elle est au moins aussi lourde que la montée.
    sommet = max(charge for charge, _ in paliers)
    tentatives = tuple(c for c, reps in _paliers(apres) if reps == 1 and c >= sommet)
    return Montee(paliers, tentatives)
