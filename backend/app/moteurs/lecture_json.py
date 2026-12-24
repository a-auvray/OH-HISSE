"""Lecture indulgente d'un JSON collé à la main, depuis une conversation ou un traitement de texte.

Fonction pure. `json.loads` refuse ce qu'un copier-coller glisse sans qu'on le voie (espaces insécables,
guillemets et apostrophes courbes, virgule en trop, commentaires, balises ```), avec une erreur illisible.
Ce lecteur accepte tout cela, dit ce qu'il a réparé, et quand il ne peut pas deviner, indique la ligne,
la colonne et la correction à faire. Il ne ferme jamais à ta place un texte coupé : un bloc tronqué
importé en silence serait pire qu'un refus.
"""

import re
from dataclasses import dataclass

# Caractères invisibles qu'un copier-coller ajoute et que `str.isspace` ne reconnaît pas.
INVISIBLES = "​‌‍⁠﻿"
# Ouverture d'une chaîne -> les caractères qui peuvent la fermer.
GUILLEMETS = {
    '"': '"',
    "'": "'",
    "“": '”"“',
    "”": '”"',
    "„": '“”"',
    "‘": "’'",
    "’": "’'",
    "«": "»",
}
MOTS = {
    "true": True,
    "True": True,
    "vrai": True,
    "false": False,
    "False": False,
    "faux": False,
    "null": None,
    "None": None,
    "undefined": None,
    "NaN": None,
}
NOMBRE = re.compile(r"[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?")
MOT = re.compile(r"[^\W\d][\w\-]*")
PROFONDEUR_MAX = 12


class ErreurLecture(Exception):
    def __init__(self, message: str, ligne: int, colonne: int, correction: str) -> None:
        super().__init__(message)
        self.message = message
        self.ligne = ligne
        self.colonne = colonne
        self.correction = correction


@dataclass(frozen=True)
class Lecture:
    valeur: object
    # Ce qui a été réparé en route, en clair (sans doublon).
    reparations: tuple[str, ...]


class _Lecteur:
    def __init__(self, texte: str, debut: int, fin: int) -> None:
        self.texte = texte
        self.i = debut
        self.fin = fin
        self.reparations: dict[str, None] = {}

    # --- Outils ---

    def erreur(self, message: str, correction: str, position: int | None = None) -> ErreurLecture:
        p = min(self.i if position is None else position, len(self.texte))
        avant = self.texte[:p]
        return ErreurLecture(message, avant.count("\n") + 1, p - avant.rfind("\n"), correction)

    def noter(self, reparation: str) -> None:
        self.reparations[reparation] = None

    def regarder(self) -> str:
        return self.texte[self.i] if self.i < self.fin else ""

    def sauter_blancs(self) -> None:
        while self.i < self.fin:
            c = self.texte[self.i]
            if c in " \t\r\n":
                self.i += 1
            elif c.isspace() or c in INVISIBLES:
                self.noter("espaces invisibles du copier-coller retirés")
                self.i += 1
            elif self.texte.startswith("//", self.i):
                self.noter("commentaires retirés")
                suite = self.texte.find("\n", self.i)
                self.i = self.fin if suite == -1 else suite
            elif self.texte.startswith("/*", self.i):
                self.noter("commentaires retirés")
                suite = self.texte.find("*/", self.i + 2)
                self.i = self.fin if suite == -1 else suite + 2
            else:
                return

    def coupe(self, manque: str) -> ErreurLecture:
        return self.erreur(
            "Le texte s'arrête avant la fin du bloc.",
            f"Recopie le JSON en entier : il manque au moins « {manque} ».",
            self.fin,
        )

    # --- Valeurs ---

    def valeur(self, profondeur: int) -> object:
        if profondeur > PROFONDEUR_MAX:
            raise self.erreur("Trop d'accolades imbriquées.", "Vérifie les « { » et les « [ ».")
        self.sauter_blancs()
        c = self.regarder()
        if not c:
            raise self.coupe("}")
        if c == "{":
            return self.objet(profondeur)
        if c == "[":
            return self.liste(profondeur)
        if c in GUILLEMETS:
            return self.chaine()
        nombre = NOMBRE.match(self.texte, self.i, self.fin)
        if nombre:
            self.i = nombre.end()
            brut = nombre.group()
            return float(brut) if any(x in brut for x in ".eE") else int(brut)
        mot = MOT.match(self.texte, self.i, self.fin)
        if mot:
            self.i = mot.end()
            if mot.group() in MOTS:
                return MOTS[mot.group()]
            self.noter("guillemets ajoutés autour d'un mot")
            return mot.group()
        if c in ".…":
            raise self.erreur(
                "Le JSON est abrégé par « … ».",
                "L'IA a coupé une partie du programme : demande-lui le JSON complet, sans rien résumer.",
            )
        raise self.erreur(
            f"Caractère inattendu « {c} ».", "Une valeur est attendue ici (texte, nombre, { ou [)."
        )

    def chaine(self) -> str:
        ouverture = self.texte[self.i]
        fermetures = GUILLEMETS[ouverture]
        debut = self.i
        if ouverture != '"':
            self.noter("guillemets ou apostrophes courbes redressés")
        self.i += 1
        morceaux: list[str] = []
        while self.i < self.fin:
            c = self.texte[self.i]
            if c == "\\" and self.i + 1 < self.fin:
                suivant = self.texte[self.i + 1]
                if suivant == "u" and re.fullmatch(r"[0-9a-fA-F]{4}", self.texte[self.i + 2 : self.i + 6]):
                    morceaux.append(chr(int(self.texte[self.i + 2 : self.i + 6], 16)))
                    self.i += 6
                    continue
                morceaux.append({"n": "\n", "t": "\t", "r": "\r", "b": "\b", "f": "\f"}.get(suivant, suivant))
                self.i += 2
                continue
            if c in fermetures:
                self.i += 1
                return "".join(morceaux)
            if c == "\n":
                break
            morceaux.append(c)
            self.i += 1
        raise self.erreur(
            "Un texte entre guillemets n'est pas fermé.",
            "Ajoute le guillemet fermant à la fin du texte.",
            debut,
        )

    def cle(self) -> str:
        c = self.regarder()
        if c in GUILLEMETS:
            return self.chaine()
        mot = MOT.match(self.texte, self.i, self.fin)
        if mot:
            self.noter("guillemets ajoutés autour d'un nom de champ")
            self.i = mot.end()
            return mot.group()
        if c in ".…":
            raise self.erreur(
                "Le JSON est abrégé par « … ».",
                "L'IA a coupé une partie du programme : demande-lui le JSON complet, sans rien résumer.",
            )
        raise self.erreur(
            f"Nom de champ attendu, « {c} » trouvé.", 'Écris le champ entre guillemets, comme "nom".'
        )

    def objet(self, profondeur: int) -> dict[str, object]:
        resultat: dict[str, object] = {}
        self.i += 1
        while True:
            self.sauter_blancs()
            c = self.regarder()
            if not c:
                raise self.coupe("}")
            if c == "}":
                self.i += 1
                return resultat
            if c == ",":
                self.noter("virgules en trop retirées")
                self.i += 1
                continue
            cle = self.cle()
            self.sauter_blancs()
            if self.regarder() not in (":", "="):
                if not self.regarder():
                    raise self.coupe("}")
                raise self.erreur(f"Il manque « : » après « {cle} ».", f'Écris "{cle}": suivi de sa valeur.')
            self.i += 1
            valeur = self.valeur(profondeur + 1)
            # « 7,5 » écrit sans guillemets : une virgule collée à un chiffre n'annonce pas un champ.
            decimales = re.compile(r",(\d+)(?=\s*[,}\]])").match(self.texte, self.i, self.fin)
            if isinstance(valeur, int) and not isinstance(valeur, bool) and decimales:
                self.noter("virgule décimale remplacée par un point")
                valeur = float(f"{valeur}.{decimales.group(1)}")
                self.i = decimales.end()
            resultat[cle] = valeur
            self.separateur("}")

    def liste(self, profondeur: int) -> list[object]:
        resultat: list[object] = []
        self.i += 1
        while True:
            self.sauter_blancs()
            c = self.regarder()
            if not c:
                raise self.coupe("]")
            if c == "]":
                self.i += 1
                return resultat
            if c == ",":
                self.noter("virgules en trop retirées")
                self.i += 1
                continue
            resultat.append(self.valeur(profondeur + 1))
            self.separateur("]")

    def separateur(self, fermeture: str) -> None:
        """Après une valeur : une virgule (consommée), la fermeture, ou une virgule oubliée."""
        self.sauter_blancs()
        c = self.regarder()
        if c == ",":
            self.i += 1
            self.sauter_blancs()
            if self.regarder() == fermeture:
                self.noter("virgules en trop retirées")
        elif c == fermeture:
            return
        elif not c:
            raise self.coupe(fermeture)
        elif c in GUILLEMETS or c in "{[":
            self.noter("virgules manquantes ajoutées")
        else:
            attendu = f"« , » ou « {fermeture} » attendu, « {c} » trouvé."
            raise self.erreur(attendu, "Sépare les éléments par une virgule.")


# Un « { » ou un « [ » qui ouvre vraiment du JSON, et non une parenthèse dans une phrase : « [le programme] ».
BLANC = rf"[\s{INVISIBLES}]*"
DEBUT_JSON = re.compile(
    rf"\{{(?={BLANC}(?:[\"'“”„‘’«}}]|//|/\*|[^\W\d][\w\- ]*[\"'”’»]?\s*[:=]))"
    rf"|\[(?={BLANC}(?:[{{\[\"“«\]]|//|/\*))"
)
CLOTURE = re.compile(r"```[\w-]*[ \t]*\r?\n?(.*?)```", re.DOTALL)
ECHAPPE = re.compile(r"[{\[](?:\s|\\[nrt])*\\\"")
CITATION = re.compile(r"^[ \t]*>[ \t]?", re.MULTILINE)


def _ouverture(texte: str, debut: int, fin: int) -> int | None:
    """Où commence le prochain JSON. Une accolade douteuse mais jamais refermée reste le vrai début : lire
    seulement l'intérieur perdrait le nom du bloc sans le dire."""
    trouve = DEBUT_JSON.search(texte, debut, fin)
    if trouve is None:
        return None
    ouvertes: list[int] = []
    for i in range(debut, trouve.start()):
        if texte[i] in "{[":
            ouvertes.append(i)
        elif texte[i] in "}]" and ouvertes:
            ouvertes.pop()
    return ouvertes[0] if ouvertes else trouve.start()


@dataclass(frozen=True)
class Morceaux:
    """Tout le JSON d'un texte : une IA donne parfois un bloc par encadré, ou deux à la suite."""

    valeurs: tuple[object, ...]
    reparations: tuple[str, ...]
    # Un morceau illisible n'empêche pas de lire les autres, mais il est toujours signalé.
    erreurs: tuple[ErreurLecture, ...] = ()


def _preparer(texte: str) -> tuple[str, list[str]]:
    """Défait ce qu'une copie ajoute autour du JSON : guillemets échappés, citation, début perdu."""
    notes = []
    if '"' not in texte and "&quot;" in texte:
        texte = texte.replace("&quot;", '"').replace("&amp;", "&")
        notes.append("guillemets du web remis en forme")
    if ECHAPPE.search(texte):
        for echappe, vrai in (("\\r", ""), ("\\n", "\n"), ("\\t", " "), ('\\"', '"'), ("\\\\", "\\")):
            texte = texte.replace(echappe, vrai)
        notes.append("barres obliques en trop retirées")
    lignes = [ligne for ligne in texte.splitlines() if ligne.strip()]
    if len(lignes) > 1 and all(ligne.lstrip().startswith(">") for ligne in lignes):
        texte = CITATION.sub("", texte)
        notes.append("marques de citation retirées")
    # « "nom": "Force", "seances": [ … ] } » : la première accolade est restée dans la conversation.
    if re.match(r"\s*[\"“][^\"”\n]{1,40}[\"”]\s*:", texte):
        texte = "{" + texte
        notes.append("accolade du début ajoutée")
    return texte, notes


def lire_tout(texte: str) -> Morceaux:
    """Toutes les valeurs JSON du texte, dans l'ordre, avec ce qui a été réparé et ce qui reste illisible."""
    if not texte.strip(" \t\r\n" + INVISIBLES):
        raise ErreurLecture("Rien à lire.", 1, 1, "Colle le JSON du bloc.")
    texte, notes = _preparer(texte)
    reparations = dict.fromkeys(notes)
    zones = [m.span(1) for m in CLOTURE.finditer(texte) if DEBUT_JSON.search(m.group(1))]
    valeurs: list[object] = []
    erreurs: list[ErreurLecture] = []
    for debut, fin in zones or [(0, len(texte))]:
        position = debut
        while (ouverture := _ouverture(texte, position, fin)) is not None:
            lecteur = _Lecteur(texte, ouverture, fin)
            try:
                valeurs.append(lecteur.valeur(0))
            except ErreurLecture as e:
                # Rien après : la suite est à l'intérieur du morceau cassé, la lire tromperait.
                erreurs.append(e)
                break
            reparations.update(lecteur.reparations)
            position = lecteur.i
    if not valeurs and not erreurs:
        raise ErreurLecture(
            "Aucun JSON dans ce texte.",
            1,
            1,
            "Le bloc commence par « { ». Pour un programme écrit en phrases, demande à une IA de le mettre "
            "au bon format : « Copier le message pour l'IA » prépare la demande.",
        )
    if not valeurs:
        raise erreurs[0]
    return Morceaux(tuple(valeurs), tuple(reparations), tuple(erreurs))


def lire(texte: str) -> Lecture:
    """La première valeur JSON (objet ou liste) du texte, avec la liste de ce qui a été réparé."""
    lus = lire_tout(texte)
    return Lecture(lus.valeurs[0], lus.reparations)
