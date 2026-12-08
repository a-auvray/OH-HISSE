"""Ramène un bloc écrit librement à son format exact, en annonçant tout ce qui a été deviné.

Fonctions pures ; règles dans `regles/import_bloc.toml`. Le principe : ne refuser que ce qu'on ne peut
pas deviner raisonnablement. Le reste devient un avertissement, lu dans l'aperçu avant d'importer.
Un exercice inconnu n'est jamais remplacé par un autre : il est écarté, et dit.
"""

import datetime as dt
import re
import tomllib
import unicodedata
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any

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
    for normalise, original in normalises.items():
        if normalise not in pris:
            resultat.avertissements.append(f"{lieu} : champ « {original} » ignoré.")
    return trouves


def _nombres(valeur: object) -> list[float]:
    """Les nombres contenus dans une valeur : 5, "5", "8,5", "3-5", "+55 kg", [3, 5]."""
    if isinstance(valeur, bool) or valeur is None:
        return []
    if isinstance(valeur, int | float):
        return [float(valeur)]
    if isinstance(valeur, list):
        return [n for element in valeur for n in _nombres(element)]
    if isinstance(valeur, str):
        return [float(n.replace(",", ".")) for n in re.findall(r"\d+(?:[.,]\d+)?", valeur)]
    return []


def _borner(valeur: int, bas: int, haut: int, quoi: str, lieu: str, resultat: Resultat) -> int:
    bornee = min(max(valeur, bas), haut)
    if bornee != valeur:
        resultat.avertissements.append(f"{lieu} : {quoi} {valeur} hors limites, ramené à {bornee}.")
    return bornee


def _texte(valeur: object) -> str:
    return valeur.strip()[:120] if isinstance(valeur, str) else ""


def _date(valeur: object) -> dt.date | None:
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
        if isinstance(brut, str) and (m := re.search(r"(\d+)\s*[x×*]\s*(\d+)", brut)):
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


def _exercice(
    brut: object, lieu: str, connus: list[ExerciceConnu], resultat: Resultat
) -> dict[str, Any] | None:
    if isinstance(brut, str):
        # « Traction 5x3 » écrit en une ligne.
        m = re.fullmatch(r"\s*(.*?)\s*[:,-]?\s*(\d+\s*[x×*]\s*\d+)\s*(.*)", brut)
        brut = {"exercice": m[1], "series": m[2], "rpe": m[3] or None} if m else {"exercice": brut}
    if not isinstance(brut, dict):
        resultat.avertissements.append(f"{lieu} : ligne illisible, ignorée.")
        return None
    champs = _champs(
        brut, ("exercice", "series", "reps", "rpe_cible", "charge_kg", "methode"), lieu, resultat
    )
    nom = _texte(champs.get("exercice"))
    if not nom:
        resultat.avertissements.append(f"{lieu} : exercice sans nom, ignoré.")
        return None
    exercice = trouver_exercice(nom, connus)
    if exercice is None:
        principaux = ", ".join(e.nom for e in connus if e.categorie != "renfo")
        resultat.avertissements.append(f"{lieu} : « {nom} » inconnu, ignoré. Connus : {principaux}.")
        return None
    if exercice.categorie == "renfo":
        resultat.avertissements.append(
            f"{lieu} : {exercice.nom} est du renfo, il ne se programme pas dans un bloc : ignoré."
        )
        return None
    lieu = f"{lieu} ({exercice.nom})"
    if exercice.categorie != "poids_de_corps" and POIDS_DE_CORPS.search(sans_accents(nom)):
        resultat.avertissements.append(f"{lieu} : pas de version au poids du corps, charge à choisir.")
    series, reps = _series_et_reps(champs, lieu, resultat)
    propre: dict[str, Any] = {"exercice": exercice.slug, "series": series, "reps": reps}
    rpe = _rpe(champs.get("rpe_cible"), lieu, resultat)
    if rpe is not None:
        propre["rpe_cible"] = rpe
    charges = _nombres(champs.get("charge_kg"))
    if charges and 0 <= charges[0] <= 600:
        propre["charge_kg"] = charges[0]
    if ecrite := _texte(champs.get("methode")):
        if methode := _methode(ecrite):
            propre["methode"] = methode
        else:
            resultat.avertissements.append(f"{lieu} : méthode « {ecrite} » inconnue, série normale.")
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
            seance, ("nom", "exercices", "date_seance", "type_seance", "consigne"), nom_defaut, resultat
        )
        nom = _texte(champs.get("nom")) or nom_defaut
        lignes = champs.get("exercices")
        if isinstance(lignes, dict):
            lignes = [lignes]
        if not isinstance(lignes, list):
            lignes = []
        propres = [
            e
            for i, ligne in enumerate(lignes)
            if (e := _exercice(ligne, f"{nom}, ligne {i + 1}", connus, resultat)) is not None
        ]
        if not propres:
            resultat.avertissements.append(f"{nom} : aucun exercice utilisable, séance ignorée.")
            continue
        if len(propres) > limites["exercices_par_seance"]:
            resultat.avertissements.append(f"{nom} : trop d'exercices, les premiers sont gardés.")
        propre: dict[str, Any] = {"nom": nom, "exercices": propres[: limites["exercices_par_seance"]]}
        if date := _date(champs.get("date_seance")):
            propre["date"] = date.isoformat()
        type_voulu = sans_accents(str(champs.get("type_seance") or "")).replace(" ", "_")
        if type_voulu in ("force", "volume", "poids_de_corps"):
            propre["type_seance"] = type_voulu
        if isinstance(consigne := champs.get("consigne"), str) and consigne.strip():
            propre["consigne"] = consigne.strip()[:600]
        seances.append(propre)
    if len(seances) > limites["seances"]:
        resultat.avertissements.append(f"Plus de {limites['seances']} séances : les premières sont gardées.")
    return seances[: limites["seances"]]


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


def normaliser(brut: object, connus: list[ExerciceConnu], jour: dt.date) -> Resultat:
    """Le bloc au format exact (ou None si rien n'est utilisable), avec avertissements et erreurs."""
    resultat = Resultat()
    defauts, limites = regles_import()["defauts"], regles_import()["limites"]
    if isinstance(brut, list):
        brut = {"seances": brut}
    # {"bloc": {...}} ou {"programme": {...}} : on prend le contenu.
    if isinstance(brut, dict) and len(brut) == 1:
        ((cle, contenu),) = brut.items()
        if sans_accents(cle) in ("bloc", "programme", "block", "program") and isinstance(contenu, dict):
            brut = contenu
    if not isinstance(brut, dict):
        resultat.erreurs.append(
            Probleme("bloc", "Ce JSON n'est pas un bloc.", "Il doit commencer par « { ».")
        )
        return resultat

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
        cycles = int(defauts["cycles"])
        resultat.avertissements.append(f"Bloc : nombre de cycles absent, {cycles} retenus.")
    bloc: dict[str, Any] = {
        "nom": nom,
        "type": _type_de_bloc(champs.get("type"), resultat),
        "cycles": cycles,
        "seances": seances,
    }
    if champs.get("debut"):
        if debut := _date(champs["debut"]):
            bloc["debut"] = debut.isoformat()
        else:
            resultat.avertissements.append(f"Date de début « {champs['debut']} » illisible : aujourd'hui.")
    if champs.get("objectif"):
        premier = seances[0]["exercices"][0]["exercice"]
        if objectif := _objectif(champs["objectif"], connus, premier, jour, resultat):
            bloc["objectif"] = objectif
    resultat.bloc = bloc
    return resultat
