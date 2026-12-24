"""Reconnaît, parmi les séances faites, celles que le programme avait prévues.

Fonctions pures. Règles et raisons : docs/recherche/adaptation-du-programme.md, seuils dans
`regles/adaptation.toml`. Ce que l'utilisateur a choisi lui-même l'emporte toujours.
"""

import datetime as dt
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, replace

from app.moteurs.adaptation import Regles, charger_regles
from app.moteurs.autoregulation import METHODES_ENCHAINEES
from app.moteurs.seances import Ligne, au_poids_du_corps


def mouvement(slug: str) -> str:
    """Une traction reste une traction, rangée au lest ou au poids du corps."""
    return slug.removesuffix("-pdc")


def genre(ligne: Ligne) -> str:
    """Ce qui se compare : un cluster, du poids du corps, des séries lestées."""
    if ligne.methode not in METHODES_ENCHAINEES:
        return str(ligne.methode)
    return "poids_de_corps" if au_poids_du_corps(ligne) else "charge"


@dataclass(frozen=True)
class Attendue:
    """Une séance du programme, à sa place dans la suite (0 = la première)."""

    position: int
    rang: int
    debut: dt.date | None = None
    fin: dt.date | None = None
    # Son mouvement principal ; None : que de l'isolation, elle ne se reconnaît pas toute seule.
    mouvement: str | None = None
    genre: str | None = None
    reps: int = 0
    # On y a renoncé : ni à faire, ni reconnue toute seule (mais on peut encore la choisir à la main).
    abandonnee: bool = False


@dataclass(frozen=True)
class Faite:
    cle: int
    date: dt.date
    series: tuple[tuple[str, str, int], ...]  # (mouvement, genre, répétitions)


def _ecart_reps(attendue: Attendue, faite: Faite, regles: Regles) -> int | None:
    """L'écart de répétitions si la séance correspond, sinon None."""
    ecarts = [
        abs(reps - attendue.reps)
        for m, g, reps in faite.series
        if (m, g) == (attendue.mouvement, attendue.genre)
    ]
    ecart = min(ecarts, default=None)
    return ecart if ecart is not None and ecart <= regles.ecart_reps else None


def _jours_d_ecart(attendue: Attendue, date: dt.date) -> int:
    assert attendue.debut is not None  # noqa: S101
    fin = attendue.fin or attendue.debut
    return max(0, (attendue.debut - date).days, (date - fin).days)


def attribuer(
    attendues: Sequence[Attendue],
    choisies: Mapping[int, int | None],
    faites: Iterable[Faite],
    regles: Regles | None = None,
) -> dict[int, int]:
    """Clé de séance → position dans le programme.

    `choisies` : les séances rattachées à la main (clé → rang, None si le rang est inconnu), dans l'ordre.
    `faites` : les autres, à reconnaître.
    """
    regles = regles or charger_regles()
    prises: dict[int, int] = {}
    libres = {a.position: a for a in attendues}

    def prendre(cle: int, position: int) -> None:
        prises[cle] = position
        del libres[position]

    for cle, rang in choisies.items():
        place = next((a.position for a in attendues if a.position in libres and a.rang == rang), None)
        if place is None:  # rang inconnu ou déjà fait : la séance compte quand même pour une
            place = next((p for p, a in libres.items() if not a.abandonnee), None)
        if place is not None:
            prendre(cle, place)

    faites = sorted(faites, key=lambda f: (f.date, f.cle))
    paires = sorted(
        (_jours_d_ecart(a, f.date), ecart, a.position, f.cle)
        for f in faites
        for a in libres.values()
        if a.debut is not None and not a.abandonnee and (ecart := _ecart_reps(a, f, regles)) is not None
    )
    for jours, _, position, cle in paires:
        if jours <= regles.tolerance_jours and position in libres and cle not in prises:
            prendre(cle, position)

    # Sans date, seule la séance suivante de la liste peut être reconnue.
    for faite in faites:
        suivante = next((a for a in libres.values() if a.debut is None and not a.abandonnee), None)
        if faite.cle not in prises and suivante and _ecart_reps(suivante, faite, regles) is not None:
            prendre(faite.cle, suivante.position)
    return prises


def reste(faite: Faite, prise: Attendue, regles: Regles | None = None) -> Faite:
    """La séance sans les séries déjà comptées pour `prise` : une série ne sert pas à deux programmes."""
    regles = regles or charger_regles()
    return replace(
        faite,
        series=tuple(
            (m, g, reps)
            for m, g, reps in faite.series
            if (m, g) != (prise.mouvement, prise.genre) or abs(reps - prise.reps) > regles.ecart_reps
        ),
    )


def communes(
    attendues: Sequence[Attendue],
    prises: Iterable[int],
    ailleurs: Iterable[Faite],
    regles: Regles | None = None,
) -> dict[int, int]:
    """Clé de séance → position, pour les séances déjà comptées par un autre programme.

    Deux programmes le même jour se font en une seule séance : elle compte pour les deux, mais seulement si
    elle tombe exactement le jour prévu. `ailleurs` : ce qu'il reste de ces séances (voir `reste`).
    """
    regles = replace(regles or charger_regles(), tolerance_jours=0)
    faites = set(prises)
    restantes = [a for a in attendues if a.position not in faites and a.debut is not None]
    return attribuer(restantes, {}, ailleurs, regles)


def prochaine(
    attendues: Sequence[Attendue], prises: Iterable[int], jour: dt.date, regles: Regles | None = None
) -> int | None:
    """La position de la séance à faire, ou None si le programme est fini.

    Une séance datée reste proposée `tolerance_jours`, sauf si une séance suivante est déjà faite : elle
    attend ensuite dans « à rattraper », sans retenir la suite. Une séance décalée prend sa nouvelle place.
    """
    regles = regles or charger_regles()
    faites = set(prises)
    # Les séances datées se suivent dans l'ordre des jours ; celles sans date gardent leur place.
    datees = iter(sorted((a for a in attendues if a.debut is not None), key=lambda a: (a.debut, a.position)))
    ordre = [a if a.debut is None else next(datees) for a in attendues]
    derniere = max((n for n, a in enumerate(ordre) if a.position in faites), default=-1)
    possibles = []
    for n, a in enumerate(ordre):
        if a.position in faites or a.abandonnee:
            continue
        if a.debut is not None:
            retard = (jour - (a.fin or a.debut)).days
            if retard > regles.tolerance_jours or (retard > 0 and derniere > n):
                continue
            if a.debut <= jour and retard <= 0:
                return a.position
        possibles.append(a.position)
    return possibles[0] if possibles else None
