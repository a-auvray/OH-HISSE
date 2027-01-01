"""Ramène un bloc écrit librement à son format exact, en annonçant tout ce qui a été deviné.

Fonctions pures ; règles dans `regles/import_bloc.toml`. Le principe : ne refuser que ce qu'on ne peut
pas deviner raisonnablement. Le reste devient un avertissement, lu dans l'aperçu avant d'importer.
Un exercice inconnu n'est jamais remplacé par un autre : il est écarté, et dit.
"""

import datetime as dt
import re
import tomllib
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.moteurs.seances import TRACTIONS

ANNEES = (2000, 2100)
FICHIER_REGLES = Path(__file__).parent / "regles" / "import_bloc.toml"


@lru_cache
def regles_import() -> dict[str, Any]:
    with FICHIER_REGLES.open("rb") as f:
        return tomllib.load(f)


@dataclass(frozen=True)
class ExerciceConnu:
    slug: str
    nom: str
    categorie: str = "principal"
    charge_externe: bool = False


@dataclass(frozen=True)
class Probleme:
    champ: str
    message: str
    correction: str


@dataclass
class Resultat:
    bloc: dict[str, Any] | None = None
    id: int | None = None  # le numéro du bloc dans l'appli, quand le texte vient d'elle
    avertissements: list[str] = field(default_factory=list)
    erreurs: list[Probleme] = field(default_factory=list)


def sans_accents(texte: str) -> str:
    return unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode().lower()


def cle_exercice(texte: str) -> str:
    """Forme comparable d'un nom : sans accents, mots de manière (« lesté »), liaisons ni pluriels."""
    ignores = set(regles_import()["mots_ignores"]["mots"])
    mots = [m for m in re.split(r"[^a-z0-9]+", sans_accents(texte)) if m and m not in ignores]
    return "".join(m.removesuffix("s") if len(m) > 2 else m for m in mots)


POIDS_DE_CORPS = re.compile(r"\b(au )?poids (de|du) corps\b|\bpdc\b|\bbodyweight\b|\bnon leste[es]*\b")


def trouver_exercice(texte: str, connus: list[ExerciceConnu]) -> ExerciceConnu | None:
    """L'exercice désigné : « traction », « Tractions lestées », « Dév. couché », « bench »…

    « … au poids du corps » vise la version du même nom au poids du corps, quand elle existe.
    """
    au_poids_du_corps = bool(POIDS_DE_CORPS.search(sans_accents(texte)))
    nom = POIDS_DE_CORPS.sub(" ", sans_accents(texte))
    cle = cle_exercice(nom)
    if not cle:
        return None
    synonymes: dict[str, list[str]] = regles_import()["synonymes"]
    for exercice in connus:
        formes = {
            cle_exercice(exercice.slug),
            cle_exercice(exercice.nom),
            *map(cle_exercice, synonymes.get(exercice.slug, [])),
        }
        if texte == exercice.slug or cle in formes:
            if au_poids_du_corps:
                return next((e for e in connus if e.slug == f"{exercice.slug}-pdc"), exercice)
            return exercice
    return None


def _champs(objet: dict[str, Any], voulus: tuple[str, ...], lieu: str, resultat: Resultat) -> dict[str, Any]:
    """Les champs reconnus (quel que soit le nom employé) ; ceux qu'on ne connaît pas sont signalés."""
    alias: dict[str, list[str]] = regles_import()["champs"]
    normalises = {re.sub(r"[^a-z0-9]+", "_", sans_accents(c)).strip("_"): c for c in objet}
    trouves: dict[str, Any] = {}
    pris: set[str] = set()
    for champ in voulus:
        for nom in alias.get(champ, [champ]):
            if nom in normalises and nom not in pris:
                trouves[champ] = objet[normalises[nom]]
                pris.add(nom)
                break
    # Ce que l'appli écrit elle-même pour l'IA (« faite_le »…) se relit sans remarque.
    pris |= set(regles_import()["reconnus"]["champs"])
    for normalise, original in normalises.items():
        if normalise not in pris:
            resultat.avertissements.append(f"{lieu} : champ « {original} » ignoré.")
    return trouves


DEMESURE = 1e9


def _nombres(valeur: object) -> list[float]:
    """Les nombres contenus dans une valeur : 5, "5", "8,5", "3-5", "+55 kg", [3, 5]."""
    if isinstance(valeur, bool) or valeur is None:
        return []
    if isinstance(valeur, int | float):
        # Un nombre démesuré est une faute de frappe : mieux vaut « illisible » qu'un calcul impossible.
        return [float(valeur)] if abs(valeur) < DEMESURE else []
    if isinstance(valeur, list):
        return [n for element in valeur for n in _nombres(element)]
    if isinstance(valeur, str):
        lus = (float(n.replace(",", ".")) for n in re.findall(r"\d+(?:[.,]\d+)?", valeur))
        return [n for n in lus if n < DEMESURE]
    return []


def _borner(valeur: int, bas: int, haut: int, quoi: str, lieu: str, resultat: Resultat) -> int:
    bornee = min(max(valeur, bas), haut)
    if bornee != valeur:
        resultat.avertissements.append(f"{lieu} : {quoi} {valeur} hors limites, ramené à {bornee}.")
    return bornee


def _texte(valeur: object) -> str:
    return valeur.strip()[:120] if isinstance(valeur, str) else ""


def _date(valeur: object) -> dt.date | None:
    """La date écrite, si elle est plausible : l'an 1 ou 20226 sont des fautes de frappe."""
    lue = _date_ecrite(valeur)
    return lue if lue is not None and ANNEES[0] <= lue.year <= ANNEES[1] else None


def _date_ecrite(valeur: object) -> dt.date | None:
    if not isinstance(valeur, str):
        return None
    texte = valeur.strip()
    try:
        if m := re.fullmatch(r"(\d{4})-(\d{1,2})-(\d{1,2}).*", texte):
            return dt.date(int(m[1]), int(m[2]), int(m[3]))
        if m := re.fullmatch(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})", texte):
            annee = int(m[3])
            return dt.date(annee + 2000 if annee < 100 else annee, int(m[2]), int(m[1]))
    except ValueError:
        return None
    return None


def _series_et_reps(champs: dict[str, Any], lieu: str, resultat: Resultat) -> tuple[int | list[int], int]:
    defauts, limites = regles_import()["defauts"], regles_import()["limites"]
    series_brut, reps_brut = champs.get("series"), champs.get("reps")
    # « 4x8 » écrit dans l'un des deux champs donne les deux.
    for brut in (series_brut, reps_brut):
        if isinstance(brut, str) and (m := re.search(r"(\d{1,6})\s*[x×*]\s*(\d{1,6})", brut)):
            series_brut, reps_brut = int(m[1]), int(m[2])
            break

    series_lues = [int(n) for n in _nombres(series_brut)]
    if not series_lues:
        series_lues = [defauts["series"]]
        resultat.avertissements.append(f"{lieu} : nombre de séries absent, {defauts['series']} retenues.")
    bas = _borner(min(series_lues[:2]), 1, limites["series"], "séries", lieu, resultat)
    haut = _borner(max(series_lues[:2]), 1, limites["series"], "séries", lieu, resultat)

    reps_lues = [int(n) for n in _nombres(reps_brut)]
    if not reps_lues:
        resultat.avertissements.append(f"{lieu} : répétitions absentes, {defauts['reps']} retenues.")
        reps = int(defauts["reps"])
    else:
        reps = min(reps_lues)
        if len(set(reps_lues)) > 1:
            resultat.avertissements.append(f"{lieu} : plage de répétitions, {reps} retenues.")
    reps = _borner(reps, 1, limites["reps"], "répétitions", lieu, resultat)
    return (bas if bas == haut else [bas, haut]), reps


def _rpe(valeur: object, lieu: str, resultat: Resultat) -> float | None:
    if valeur is None or valeur == "":
        return None
    nombres = _nombres(valeur)
    if not nombres:
        resultat.avertissements.append(f"{lieu} : RPE « {valeur} » illisible, laissé libre.")
        return None
    rpe = nombres[0]
    if isinstance(valeur, str) and "rir" in sans_accents(valeur):
        rpe = 10 - rpe
        resultat.avertissements.append(f"{lieu} : « {valeur} » lu comme RPE {rpe:g}.")
    limites = regles_import()["limites"]
    corrige = min(max(round(rpe * 2) / 2, limites["rpe_min"]), limites["rpe_max"])
    if corrige != rpe:
        resultat.avertissements.append(f"{lieu} : RPE {rpe:g} ramené à {corrige:g}.")
    return float(corrige)


def _secondes(valeur: object) -> int | None:
    """Une durée en secondes : 20, « 20 s », « 2 min 30 », « 2:30 », « 2-3 min » (la plus courte)."""
    if isinstance(valeur, str):
        # Les tirets longs (« 2–3 min ») avant d'ôter les accents, qui les effacerait : 23 minutes.
        texte = sans_accents(re.sub("[’′]", "'", re.sub("[‐-―−]", "-", valeur)))
        if m := re.search(r"(\d{1,4})\s*:\s*([0-5]\d)\b", texte):
            return int(m[1]) * 60 + int(m[2])
        if m := re.search(r"(\d{1,4})\s*h(?:eures?)?\s*(\d{1,2})?\b", texte):
            return int(m[1]) * 3600 + int(m[2] or 0) * 60
        if m := re.search(
            r"(\d{1,6}(?:[.,]\d+)?)\s*(?:(?:-|a)\s*\d+(?:[.,]\d+)?\s*)?(?:min\w*|mn|m\b|')\s*(\d{1,6})?",
            texte,
        ):
            return round(float(m[1].replace(",", ".")) * 60) + int(m[2] or 0)
    nombres = _nombres(valeur)
    return round(nombres[0]) if nombres else None


def _duree(
    champs: dict[str, Any], champ: str, quoi: str, haut: int, lieu: str, resultat: Resultat, bas: int = 0
) -> int | None:
    brut = champs.get(champ)
    if brut is None or brut == "" or isinstance(brut, bool):
        return None
    lue = _secondes(brut)
    if lue is None:
        resultat.avertissements.append(f"{lieu} : {quoi} « {brut} » illisible, laissé libre.")
        return None
    return _borner(lue, bas, haut, f"{quoi} (en secondes)", lieu, resultat)


def _prise(texte: str) -> str | None:
    """La prise nommée dans un texte : « supination », « chin-up », « prise neutre »."""
    mots = re.split(r"[^a-z]+", sans_accents(texte))
    colle = "".join(mots)
    prises: dict[str, list[str]] = regles_import()["prises"]
    return next((p for p, noms in prises.items() if any(n in mots or n == colle for n in noms)), None)


def _sans_prise(texte: str) -> str:
    """« Traction prise neutre » sans sa prise : le mouvement seul."""
    connues = {n for noms in regles_import()["prises"].values() for n in noms} | {"prise", "en", "grip"}
    return " ".join(m for m in re.split(r"[^a-z0-9]+", sans_accents(texte)) if m not in connues)


UNITE = r"(?:s|secs?|secondes?|mn|min|minutes?)\b\.?"
DUREE = rf"\d{{1,6}}(?:\s*(?:-|a)\s*\d{{1,6}})?\s*{UNITE}"


def _duree_dans_les_reps(champs: dict[str, Any], maintien: bool, lieu: str, resultat: Resultat) -> None:
    """Une durée écrite à la place, ou à côté, des répétitions.

    « 3×20 s » ou « 20 s » : un maintien de vingt secondes. « 5 (pause 2 s) » : cinq répétitions avec deux
    secondes de pause. « 5, descente 3 s » : cinq répétitions, et le reste est dit ignoré.
    """
    for champ in ("series", "reps"):
        brut = champs.get(champ)
        if not isinstance(brut, str):
            continue
        texte = sans_accents(re.sub("[‐-―−]", "-", brut.replace("×", "x"))).strip()
        if not re.search(DUREE, texte):
            continue
        tenue = rf"(?:(\d{{1,6}})\s*[x*]\s*)?({DUREE})"
        m = re.search(tenue, texte) if maintien else re.fullmatch(tenue, texte)
        if m:
            champs.setdefault("duree_s", m[2])
            champs[champ] = None
            if m[1]:
                champs["series"] = int(m[1])
            continue
        if pause := re.search(rf"pause\w*\s*(?:de\s*)?({DUREE})", texte):
            champs.setdefault("pause_s", pause[1])
            texte = texte.replace(pause[0], " ")
        if re.search(DUREE, texte):
            texte = re.sub(DUREE, " ", texte)
            resultat.avertissements.append(f"{lieu} : « {brut} », seules les répétitions sont retenues.")
        champs[champ] = texte


def _en_une_ligne(texte: str, lieu: str, resultat: Resultat) -> dict[str, Any]:
    """« Traction 5x3 @8 », « Dips 4x5 @ 30 kg, pause 2 s », « Traction 3x20 s »."""
    m = re.fullmatch(rf"\s*(.*?)\s*[:,-]?\s*(\d+\s*[x×*]\s*\d+(?:\s*{UNITE})?)\s*(.*)", texte, re.IGNORECASE)
    if not m:
        return {"exercice": texte}
    lus: dict[str, Any] = {"exercice": m[1], "series": m[2]}
    reste = sans_accents(m[3])
    for champ, motif in (
        ("pause_s", rf"pause\w*\s*(?:de\s*)?({DUREE})"),
        ("repos_s", rf"repos\s*(?:de\s*)?({DUREE})"),
        ("charge_kg", r"(?:@|\ba\b)?\s*\+?\s*(\d+(?:[.,]\d+)?)\s*kg\b"),
        ("rpe_cible", r"((?:@|rpe)\s*\d+(?:[.,]\d+)?|rir\s*\d+|\d+\s*rir)"),
    ):
        if trouve := re.search(motif, reste):
            lus[champ] = trouve[1]
            reste = reste.replace(trouve[0], " ", 1)
    if re.fullmatch(r"\s*\d+(?:[.,]\d+)?\s*", reste) and "rpe_cible" not in lus:
        lus["rpe_cible"] = reste  # « Traction 5x3 8 »
    elif re.search(r"[a-z0-9]", reste):
        resultat.avertissements.append(f"{lieu} : « {reste.strip(' ,;:-')} » non compris, ignoré.")
    return lus


def _vrai(valeur: object) -> bool:
    return valeur is True or (
        isinstance(valeur, str) and sans_accents(valeur).strip() in ("oui", "true", "vrai")
    )


def _exercice(
    brut: object, lieu: str, connus: list[ExerciceConnu], resultat: Resultat, echauffement: bool = False
) -> dict[str, Any] | None:
    if isinstance(brut, str):
        brut = _en_une_ligne(brut, lieu, resultat)
    if not isinstance(brut, dict):
        resultat.avertissements.append(f"{lieu} : ligne illisible, ignorée.")
        return None
    champs = _champs(
        brut,
        (
            "exercice",
            "series",
            "reps",
            "rpe_cible",
            "charge_kg",
            "methode",
            "echauffement",
            "prise",
            "duree_s",
            "pause_s",
            "repos_s",
        ),
        lieu,
        resultat,
    )
    if echauffement:
        champs["echauffement"] = True
    nom = _texte(champs.get("exercice"))
    if not nom:
        resultat.avertissements.append(f"{lieu} : exercice sans nom, ignoré.")
        return None
    exercice = trouver_exercice(nom, connus)
    if exercice is None and _prise(nom):
        exercice = trouver_exercice(_sans_prise(nom), connus)
    if exercice is None:
        noms = ", ".join(e.nom for e in connus)
        resultat.avertissements.append(f"{lieu} : « {nom} » inconnu, ignoré. Connus : {noms}.")
        return None
    lieu = f"{lieu} ({exercice.nom})"
    if exercice.categorie == "renfo":
        return _renfo(champs, exercice, lieu, resultat)
    if exercice.categorie != "poids_de_corps" and POIDS_DE_CORPS.search(sans_accents(nom)):
        resultat.avertissements.append(f"{lieu} : pas de version au poids du corps, charge à choisir.")
    methode = _methode_et_duree(champs, lieu, resultat)
    if methode == "maintien":
        if any(n > 1 for n in _nombres(champs.get("reps"))):
            resultat.avertissements.append(f"{lieu} : maintien, compté en secondes et non en répétitions.")
        champs["reps"] = 1
    series, reps = _series_et_reps(champs, lieu, resultat)
    propre: dict[str, Any] = {"exercice": exercice.slug, "series": series, "reps": reps}
    rpe = _rpe(champs.get("rpe_cible"), lieu, resultat)
    if rpe is not None:
        propre["rpe_cible"] = rpe
    charges = _nombres(champs.get("charge_kg"))
    if charges and 0 <= charges[0] <= 600:
        propre["charge_kg"] = charges[0]
    if _vrai(champs.get("echauffement")):
        propre["echauffement"] = True
    if methode:
        propre["methode"] = methode
    for champ in ("duree_s", "pause_s", "repos_s"):
        if champs.get(champ) is not None:
            propre[champ] = champs[champ]
    ecrite = _texte(champs.get("prise"))
    prise = _prise(ecrite) if ecrite else None
    if ecrite and prise is None:
        resultat.avertissements.append(
            f"{lieu} : prise « {ecrite} » inconnue, laissée libre (pronation, supination ou neutre)."
        )
    if exercice.slug in TRACTIONS:
        if prise := prise or _prise(nom):
            propre["prise"] = prise
    elif prise:
        resultat.avertissements.append(f"{lieu} : la prise ne se précise que pour les tractions, ignorée.")
    return propre


def _methode_et_duree(champs: dict[str, Any], lieu: str, resultat: Resultat) -> str | None:
    """La méthode de la ligne. Remplace aussi, dans `champs`, durée, pause et repos par des secondes."""
    limites = regles_import()["limites"]
    ecrite = _texte(champs.get("methode"))
    methode = _methode(ecrite) if ecrite else None
    if ecrite and methode is None:
        resultat.avertissements.append(f"{lieu} : méthode « {ecrite} » inconnue, série normale.")
    _duree_dans_les_reps(champs, methode == "maintien", lieu, resultat)
    a_pause = champs.get("pause_s") is True
    duree = _duree(champs, "duree_s", "maintien", limites["duree_s"], lieu, resultat, bas=1)
    pause = _duree(champs, "pause_s", "pause", limites["pause_s"], lieu, resultat)
    champs["repos_s"] = _duree(champs, "repos_s", "repos", limites["repos_s"], lieu, resultat)
    champs["pause_s"] = pause
    if methode is None:
        # Des secondes à tenir font un maintien ; une pause à chaque répétition, une série à pause.
        methode = "maintien" if duree else "pause" if pause or a_pause else None
    if methode == "maintien" and duree is None:
        resultat.avertissements.append(
            f"{lieu} : maintien sans durée (« duree_s »), à noter pendant la séance."
        )
    if methode != "maintien" and duree is not None:
        resultat.avertissements.append(f"{lieu} : durée ignorée, elle ne sert qu'aux maintiens.")
        duree = None
    champs["duree_s"] = duree
    return methode


def _renfo(champs: dict[str, Any], exercice: ExerciceConnu, lieu: str, resultat: Resultat) -> dict[str, Any]:
    """L'isolation se compte en séries, comme dans la saisie. Répétitions, pause et repos : un rappel."""
    limites = regles_import()["limites"]
    _duree_dans_les_reps(champs, False, lieu, resultat)
    if champs.get("reps") is None:
        champs.pop("reps", None)
    # Les répétitions absentes ne manquent pas ici : elles ne servent pas au calcul.
    ecrites = bool(_nombres(champs.get("reps"))) or bool(
        re.search(r"\d\s*[x×*]\s*\d", str(champs.get("series")))
    )
    series, reps = _series_et_reps({"reps": 1, **champs}, lieu, resultat)
    if isinstance(series, list):
        series = series[0]
        resultat.avertissements.append(f"{lieu} : plage de séries, {series} retenues.")
    if any(champs.get(c) is not None for c in ("rpe_cible", "charge_kg", "methode", "prise", "duree_s")):
        resultat.avertissements.append(
            f"{lieu} : isolation, seuls les séries, les répétitions, la pause et le repos sont retenus."
        )
    propre: dict[str, Any] = {"exercice": exercice.slug, "series": series}
    if ecrites:
        propre["reps"] = reps
    for champ, quoi in (("pause_s", "pause"), ("repos_s", "repos")):
        if (lue := _duree(champs, champ, quoi, limites[champ], lieu, resultat)) is not None:
            propre[champ] = lue
    if _vrai(champs.get("echauffement")):
        propre["echauffement"] = True
    return propre


def _methode(texte: str) -> str | None:
    cle = re.sub(r"[^a-z]+", "", sans_accents(texte))
    methodes: dict[str, list[str]] = regles_import()["methodes"]
    return next((m for m, noms in methodes.items() if cle in noms), None)


def _seances(brut: object, connus: list[ExerciceConnu], resultat: Resultat) -> list[dict[str, Any]]:
    limites = regles_import()["limites"]
    if isinstance(brut, dict):
        # {"Lundi": [...], "Jeudi": [...]} : le nom du champ est celui de la séance.
        brut = [{"nom": nom, "exercices": contenu} for nom, contenu in brut.items()]
    if not isinstance(brut, list):
        return []
    seances: list[dict[str, Any]] = []
    for rang, seance in enumerate(brut):
        nom_defaut = f"Séance {chr(ord('A') + rang % 26)}"
        if isinstance(seance, list):
            seance = {"exercices": seance}
        if not isinstance(seance, dict):
            resultat.avertissements.append(f"{nom_defaut} : illisible, ignorée.")
            continue
        champs = _champs(
            seance,
            (
                "nom",
                "exercices",
                "renfo",
                "date_seance",
                "date_fin",
                "type_seance",
                "consigne",
                "echauffement",
            ),
            nom_defaut,
            resultat,
        )
        nom = _texte(champs.get("nom")) or nom_defaut
        lignes = _en_liste(champs.get("exercices")) + _en_liste(champs.get("renfo"))
        # « echauffement » peut aussi être une liste, à part des exercices.
        echauffement = champs.get("echauffement")
        a_part = len(echauffement) if isinstance(echauffement, list) else 0
        if isinstance(echauffement, list):
            lignes = echauffement + lignes
        elif echauffement is not None:
            resultat.avertissements.append(
                f"{nom} : échauffement écrit en texte, ignoré. Mets-le dans la consigne, ou en liste."
            )
        lues = [
            e
            for i, ligne in enumerate(lignes)
            if (e := _exercice(ligne, f"{nom}, ligne {i + 1}", connus, resultat, i < a_part)) is not None
        ]
        isolation = {e.slug for e in connus if e.categorie == "renfo"}
        propres = [e for e in lues if e["exercice"] not in isolation]
        renfo = [e for e in lues if e["exercice"] in isolation]
        if not lues:
            resultat.avertissements.append(f"{nom} : aucun exercice utilisable, séance ignorée.")
            continue
        if len(propres) > limites["exercices_par_seance"]:
            resultat.avertissements.append(f"{nom} : trop d'exercices, les premiers sont gardés.")
        propre: dict[str, Any] = {"nom": nom, "exercices": propres[: limites["exercices_par_seance"]]}
        if len(renfo) > limites["renfo_par_seance"]:
            resultat.avertissements.append(f"{nom} : trop d'isolation, les premiers sont gardés.")
        if renfo:
            propre["renfo"] = renfo[: limites["renfo_par_seance"]]
        if date := _date(champs.get("date_seance")):
            propre["date"] = date.isoformat()
            if (fin := _date(champs.get("date_fin"))) and fin > date:
                propre["date_fin"] = fin.isoformat()
        type_voulu = re.sub(r"[^a-z0-9]+", "_", sans_accents(str(champs.get("type_seance") or "")))
        types: dict[str, list[str]] = regles_import()["types_de_seance"]
        if connu := next((t for t, noms in types.items() if type_voulu.strip("_") in noms), None):
            propre["type_seance"] = connu
        if isinstance(consigne := champs.get("consigne"), str) and consigne.strip():
            propre["consigne"] = consigne.strip()[:600]
        seances.append(propre)
    if len(seances) > limites["seances"]:
        resultat.avertissements.append(f"Plus de {limites['seances']} séances : les premières sont gardées.")
    return seances[: limites["seances"]]


def _en_liste(valeur: object) -> list[Any]:
    if isinstance(valeur, list):
        return valeur
    return [valeur] if isinstance(valeur, dict | str) and valeur else []


def _objectifs(
    brut: object, connus: list[ExerciceConnu], premier: str | None, jour: dt.date, resultat: Resultat
) -> list[dict[str, Any]]:
    """Un objectif (ancien format) ou une liste : un par mouvement, le premier écrit l'emporte."""
    noms = {e.slug: e.nom for e in connus}
    gardes: dict[str, dict[str, Any]] = {}
    for ligne in brut if isinstance(brut, list) else [brut]:
        objectif = _objectif(ligne, connus, premier, jour, resultat)
        if objectif is None:
            continue
        slug = objectif["exercice"]
        if slug in gardes:
            resultat.avertissements.append(
                f"Deux objectifs pour {noms[slug]} : un seul par mouvement, le premier est gardé."
            )
        else:
            gardes[slug] = objectif
    maxi = regles_import()["limites"]["objectifs"]
    return list(gardes.values())[:maxi]


def _objectif(
    brut: object,
    connus: list[ExerciceConnu],
    premier: str | None,
    jour: dt.date,
    resultat: Resultat,
) -> dict[str, Any] | None:
    if isinstance(brut, str):
        # « 55 kg de lest aux tractions » ou « Développé couché à 140 kg ».
        charge = re.search(r"(\d+(?:[.,]\d+)?)\s*kg", brut)
        reste = re.sub(r"\+?\d+(?:[.,]\d+)?\s*kg", " ", brut)
        brut = {"titre": brut, "exercice": reste, "valeur_cible_kg": charge[1] if charge else None}
    if not isinstance(brut, dict):
        resultat.avertissements.append("Objectif illisible, ignoré.")
        return None
    champs = _champs(
        brut,
        ("titre", "exercice", "valeur_cible_kg", "date_cible", "type", "principal", "depart_kg"),
        "Objectif",
        resultat,
    )
    # Dans un objectif, « nom » désigne son titre, pas l'exercice.
    nom = _texte(champs.get("exercice"))
    principaux = [e for e in connus if e.categorie == "principal"]
    exercice = trouver_exercice(nom, principaux)
    if exercice is None and nom:
        exercice = next((e for e in principaux if cle_exercice(e.nom) in cle_exercice(nom)), None)
    if exercice is None and not nom and premier:
        exercice = next((e for e in principaux if e.slug == premier), None)
        if exercice:
            resultat.avertissements.append(f"Objectif sans exercice : {exercice.nom} retenu.")
    if exercice is None:
        resultat.avertissements.append(f"Objectif : exercice « {nom} » non reconnu, objectif ignoré.")
        return None
    charges = _nombres(champs.get("valeur_cible_kg"))
    if not charges or charges[0] > 600 or (exercice.charge_externe and charges[0] <= 0):
        resultat.avertissements.append("Objectif sans charge cible utilisable (kg) : objectif ignoré.")
        return None
    date = _date(champs.get("date_cible"))
    if date is None:
        jours = int(regles_import()["defauts"]["objectif_jours"])
        date = jour + dt.timedelta(days=jours)
        resultat.avertissements.append(f"Objectif sans date : le {date:%d/%m/%Y} retenu (12 semaines).")
    objectif: dict[str, Any] = {
        "exercice": exercice.slug,
        "valeur_cible_kg": charges[0],
        "date_cible": date.isoformat(),
    }
    departs = _nombres(champs.get("depart_kg"))
    if departs and 0 <= departs[0] <= 600:
        objectif["depart_kg"] = departs[0]
    if titre := _texte(champs.get("titre")):
        objectif["titre"] = titre
    if sans_accents(str(champs.get("type", ""))).startswith("compet"):
        objectif["type"] = "competition"
    if isinstance(champs.get("principal"), bool):
        objectif["principal"] = champs["principal"]
    return objectif


def _type_de_bloc(valeur: object, resultat: Resultat) -> str:
    defaut = str(regles_import()["defauts"]["type"])
    texte = re.sub(r"[^a-z]+", "_", sans_accents(str(valeur or ""))).strip("_")
    for type_bloc, mots in regles_import()["types_de_bloc"].items():
        if any(texte == m or m in texte.split("_") for m in mots):
            return str(type_bloc)
    raison = f"type « {valeur} » inconnu" if valeur else "type de bloc absent"
    resultat.avertissements.append(f"Bloc : {raison}, « {defaut} » retenu.")
    return defaut


def _regrouper(avertissements: list[str]) -> list[str]:
    """Un programme de plusieurs mois répète la même remarque à chaque séance : une seule suffit."""
    par_message: dict[str, list[str]] = {}
    for texte in avertissements:
        par_message.setdefault(texte.partition(" : ")[2] or texte, []).append(texte)
    maxi = regles_import()["limites"]["meme_avertissement"]
    regroupes: list[str] = []
    for message, textes in par_message.items():
        if len(textes) > maxi:
            lieu = textes[0].partition(" : ")[0]
            regroupes.append(f"{lieu}, et {len(textes) - 1} autres fois : {message}")
        else:
            regroupes += textes
    return regroupes


def _est_un_bloc(valeur: object) -> bool:
    """Un objet qui contient des séances (et non une séance, qui contient des exercices)."""
    if not isinstance(valeur, dict):
        return False
    noms = set(regles_import()["champs"]["seances"])
    return any(re.sub(r"[^a-z0-9]+", "_", sans_accents(c)).strip("_") in noms for c in valeur)


def _deballer(valeur: object) -> object:
    """{"bloc": {...}} ou {"programme": {...}} : le contenu."""
    if isinstance(valeur, dict) and len(valeur) == 1:
        ((cle, contenu),) = valeur.items()
        if sans_accents(cle) in ("bloc", "programme", "block", "program") and isinstance(contenu, dict):
            return contenu
    return valeur


def separer(valeurs: Iterable[object]) -> list[object]:
    """Les blocs contenus dans un texte : `{"blocs": [...]}`, une liste, plusieurs JSON à la suite."""
    enveloppes = set(regles_import()["reconnus"]["enveloppes"])
    buts = set(regles_import()["champs"]["objectif"])
    blocs: list[object] = []
    for valeur in valeurs:
        if isinstance(valeur, list) and any(_est_un_bloc(_deballer(v)) for v in valeur):
            blocs += valeur
            continue
        if isinstance(valeur, dict) and not _est_un_bloc(valeur):
            cles = {re.sub(r"[^a-z0-9]+", "_", sans_accents(c)).strip("_"): c for c in valeur}
            if cle := next((cles[c] for c in cles if c in enveloppes), None):
                contenu = valeur[cle]
                if isinstance(contenu, dict) and not _est_un_bloc(contenu):
                    # {"blocs": {"Force": {...}, "Volume": {...}}}
                    contenu = [
                        {"nom": nom, **b} if isinstance(b, dict) and "nom" not in b else b
                        for nom, b in contenu.items()
                    ]
                contenu = contenu if isinstance(contenu, list) else [contenu]
                communs = next((valeur[cles[c]] for c in cles if c in buts), None)
                blocs += [_avec_objectifs(b, communs) for b in contenu]
                continue
        blocs.append(valeur)
    return blocs


def _avec_objectifs(bloc: object, communs: object) -> object:
    """Des objectifs écrits une fois pour tous les blocs vont à chacun ; les siens l'emportent."""
    if not communs or not isinstance(bloc, dict):
        return bloc
    noms = {sans_accents(c) for c in bloc}
    if noms & set(regles_import()["champs"]["objectif"]):
        return bloc
    return {**bloc, "objectifs": communs, "_objectifs_communs": True}


def normaliser(brut: object, connus: list[ExerciceConnu], jour: dt.date) -> Resultat:
    """Le bloc au format exact (ou None si rien n'est utilisable), avec avertissements et erreurs."""
    resultat = _normaliser(brut, connus, jour)
    resultat.avertissements = _regrouper(resultat.avertissements)
    return resultat


def _normaliser(brut: object, connus: list[ExerciceConnu], jour: dt.date) -> Resultat:
    resultat = Resultat()
    defauts, limites = regles_import()["defauts"], regles_import()["limites"]
    if isinstance(brut, list):
        brut = {"seances": brut}
    brut = _deballer(brut)
    if not isinstance(brut, dict):
        resultat.erreurs.append(
            Probleme("bloc", "Ce JSON n'est pas un bloc.", "Il doit commencer par « { ».")
        )
        return resultat

    if isinstance(numero := brut.get("id"), int) and not isinstance(numero, bool):
        resultat.id = numero
    champs = _champs(brut, ("nom", "type", "cycles", "seances", "debut", "objectif"), "Bloc", resultat)
    seances = _seances(champs.get("seances"), connus, resultat)
    if not seances:
        resultat.erreurs.append(
            Probleme(
                "seances",
                "Aucune séance avec un exercice reconnu.",
                'Ajoute "seances": [{"nom": "A", "exercices": '
                '[{"exercice": "traction", "series": 3, "reps": 5}]}].',
            )
        )
        return resultat

    nom = _texte(champs.get("nom"))
    if not nom:
        nom = f"Bloc du {jour:%d/%m/%Y}"
        resultat.avertissements.append(f"Bloc sans nom : « {nom} ».")
    lus = _nombres(champs.get("cycles"))
    if lus:
        cycles = _borner(int(lus[0]), 1, limites["cycles"], "cycles", "Bloc", resultat)
    else:
        datees = all("date" in s for s in seances)
        cycles = int(defauts["cycles_dates" if datees else "cycles"])
        resultat.avertissements.append(f"Bloc : nombre de cycles absent, {cycles} retenus.")
    bloc: dict[str, Any] = {
        "nom": nom,
        "type": _type_de_bloc(champs.get("type"), resultat),
        "cycles": cycles,
        "seances": seances,
    }
    ecrite = next((_date(brut[c]) for c in ("fin", "date_fin", "end") if c in brut), None)
    derniere = max((s.get("date_fin") or s["date"] for s in seances if "date" in s), default=None)
    if ecrite and ecrite.isoformat() != derniere:
        resultat.avertissements.append(
            f"Bloc : fin le {ecrite:%d/%m/%Y} non retenue, le bloc s'arrête après sa dernière séance."
        )
    if champs.get("debut"):
        if debut := _date(champs["debut"]):
            bloc["debut"] = debut.isoformat()
        else:
            resultat.avertissements.append(f"Date de début « {champs['debut']} » illisible : aujourd'hui.")
    if champs.get("objectif"):
        premier = next((e["exercice"] for s in seances for e in s["exercices"]), None)
        objectifs = _objectifs(champs["objectif"], connus, premier, jour, resultat)
        if brut.get("_objectifs_communs"):
            travailles = {e["exercice"] for s in seances for e in s["exercices"]}
            objectifs = [o for o in objectifs if o["exercice"] in travailles]
        if objectifs:
            bloc["objectifs"] = objectifs
    resultat.bloc = bloc
    return resultat
