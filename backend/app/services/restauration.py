"""Remettre un export (« Mes données ») dans un compte vide.

On n'écrase jamais rien : la restauration est refusée dès qu'il y a une séance, une pesée, une nuit, une
sortie, un objectif ou un bloc. Les identifiants sont redonnés par la base ; les liens entre lignes suivent.
"""

import datetime as dt
from typing import Any

from sqlalchemy import Date, DateTime, Table, Time, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.types import TypeDecorator
from sqlmodel import Session, SQLModel

from app.models import Exercice, Utilisateur
from app.schemas.blocs import SeanceDuProgramme

# Les parentes d'abord. Les cercles d'amis et le suivi des succès (recalculé) ne se restaurent pas.
TABLES = (
    "exercice",
    "spot",
    "objectif",
    "bloc",
    "blocobjectif",
    "changementseance",
    "seance",
    "serie",
    "renfoseance",
    "versionbloc",
    "periode",
    "sortiemer",
    "pesee",
    "nuit",
    "cheatmeal",
    "succesobtenu",
    "reglagesrappels",
)
DOIVENT_ETRE_VIDES = ("seance", "pesee", "nuit", "sortiemer", "objectif", "bloc")
LIENS = {
    "spot_id": "spot",
    "objectif_id": "objectif",
    "bloc_id": "bloc",
    "seance_id": "seance",
    "exercice_id": "exercice",
}
LIGNES_MAX = 100_000


class RestaurationImpossible(ValueError):
    pass


def _table(nom: str) -> Table:
    return SQLModel.metadata.tables[nom]


def exercices_communs(session: Session) -> dict[str, str]:
    """Identifiant → nom court des exercices communs : les numéros peuvent différer d'une base à l'autre."""
    table = _table("exercice")
    lignes = session.connection().execute(
        select(table.c.id, table.c.slug).where(table.c.utilisateur_id.is_(None))
    )
    return {str(identifiant): slug for identifiant, slug in lignes}


def _valeur(colonne: Any, valeur: Any) -> Any:
    genre = colonne.type.impl if isinstance(colonne.type, TypeDecorator) else colonne.type
    if isinstance(valeur, str) and (isinstance(genre, DateTime) or genre is DateTime):
        return dt.datetime.fromisoformat(valeur)
    if isinstance(valeur, str) and (isinstance(genre, Date) or genre is Date):
        return dt.date.fromisoformat(valeur)
    if isinstance(valeur, str) and isinstance(genre, Time):
        return dt.time.fromisoformat(valeur)
    return valeur


def restaurer(session: Session, utilisateur: Utilisateur, donnees: dict[str, Any]) -> dict[str, int]:
    """Le nombre de lignes remises, par table. Tout passe, ou rien."""
    assert utilisateur.id is not None  # noqa: S101
    for nom in DOIVENT_ETRE_VIDES:
        table = _table(nom)
        requete = select(func.count()).select_from(table).where(table.c.utilisateur_id == utilisateur.id)
        if session.connection().execute(requete).scalar_one():
            raise RestaurationImpossible(
                "Ce compte contient déjà des données : la restauration n'écrase rien, "
                "elle se fait sur un compte vide."
            )
    if not any(isinstance(donnees.get(nom), list) for nom in DOIVENT_ETRE_VIDES):
        raise RestaurationImpossible("Ce fichier n'est pas un export « Mes données » d'Oh Hisse.")
    if sum(len(v) for v in donnees.values() if isinstance(v, list)) > LIGNES_MAX:
        raise RestaurationImpossible("Fichier trop gros.")
    try:
        remis = _inserer(session, utilisateur.id, donnees)
        taille = (donnees.get("compte") or {}).get("taille_cm")
        if isinstance(taille, int) and 100 <= taille <= 250:
            utilisateur.taille_cm = taille
            session.add(utilisateur)
        session.commit()
    except (SQLAlchemyError, ValueError, TypeError, KeyError, AttributeError) as erreur:
        session.rollback()
        raise RestaurationImpossible("Fichier abîmé ou modifié : rien n'a été restauré.") from erreur
    return remis


def _inserer(session: Session, utilisateur_id: int, donnees: dict[str, Any]) -> dict[str, int]:
    communs = {slug: int(i) for i, slug in exercices_communs(session).items()}
    # Ancien identifiant → nouveau, par table.
    nouveaux: dict[str, dict[int, int]] = {nom: {} for nom in TABLES}
    for ancien, slug in (donnees.get("exercices_communs") or {}).items():
        if slug in communs:
            nouveaux["exercice"][int(ancien)] = communs[slug]
    if not nouveaux["exercice"]:  # export d'avant la restauration : mêmes numéros
        nouveaux["exercice"] = {i: i for i in communs.values()}

    spots = _spots(session, utilisateur_id)
    remis: dict[str, int] = {}
    donnees = {**donnees, "blocobjectif": _liens_des_blocs(donnees)}
    for nom in TABLES:
        table = _table(nom)
        for ligne in donnees.get(nom) or []:
            champs = {c.name: _valeur(c, ligne[c.name]) for c in table.columns if c.name in ligne}
            ancien = champs.pop("id")
            if "utilisateur_id" in table.c:
                champs["utilisateur_id"] = utilisateur_id
            for champ, parente in LIENS.items():
                # Un lien qui ne mène à rien dans le fichier n'est jamais gardé tel quel : il pourrait
                # désigner la ligne de quelqu'un d'autre.
                if champs.get(champ) is not None:
                    champs[champ] = nouveaux[parente][champs[champ]]
            if nom == "bloc":
                for seance in champs["programme"]:
                    SeanceDuProgramme.model_validate(seance)
            if nom == "reglagesrappels" and _deja_regle(session, utilisateur_id):
                continue  # ce compte a déjà ses réglages : on les garde
            if nom == "exercice" and (existant := _deja_la(session, utilisateur_id, champs["slug"])):
                nouveaux[nom][ancien] = existant
                continue
            if nom == "spot" and (existant := spots.get(champs["nom"])):
                nouveaux[nom][ancien] = existant  # les spots par défaut naissent à la première visite
                continue
            if nom == "versionbloc":
                champs["instantane"] = _instantane_traduit(champs["instantane"], nouveaux)
            if nom == "blocobjectif" and None in (champs.get("bloc_id"), champs.get("objectif_id")):
                raise ValueError("lien de bloc incomplet")
            resultat = session.connection().execute(table.insert().values(**champs))
            cle = resultat.inserted_primary_key
            assert cle is not None  # noqa: S101
            nouveaux[nom][ancien] = cle[0]
            remis[nom] = remis.get(nom, 0) + 1
    return remis


def _instantane_traduit(avant: dict[str, Any], nouveaux: dict[str, dict[int, int]]) -> dict[str, Any]:
    """La version d'avant d'un bloc désigne ses séances et ses objectifs par leur numéro : ils ont changé."""
    for seance in avant["bloc"]["programme"]:
        SeanceDuProgramme.model_validate(seance)
    seances, objectifs = nouveaux["seance"], nouveaux["objectif"]
    return {
        **avant,
        "objectifs": [objectifs[i] for i in avant["objectifs"] if i in objectifs],
        "seances": {str(seances[int(i)]): r for i, r in avant["seances"].items() if int(i) in seances},
    }


def _liens_des_blocs(donnees: dict[str, Any]) -> list[dict[str, Any]]:
    """Les objectifs de chaque bloc ; un export d'avant n'en avait qu'un, écrit dans le bloc."""
    if isinstance(liens := donnees.get("blocobjectif"), list):
        return liens
    return [
        {"id": i, "bloc_id": bloc["id"], "objectif_id": bloc["objectif_id"]}
        for i, bloc in enumerate(donnees.get("bloc") or [], start=1)
        if bloc.get("objectif_id") is not None
    ]


def _deja_regle(session: Session, utilisateur_id: int) -> bool:
    table = _table("reglagesrappels")
    requete = select(table.c.id).where(table.c.utilisateur_id == utilisateur_id)
    return session.connection().execute(requete).first() is not None


def _spots(session: Session, utilisateur_id: int) -> dict[str, int]:
    table = _table("spot")
    requete = select(table.c.nom, table.c.id).where(table.c.utilisateur_id == utilisateur_id)
    return {nom: identifiant for nom, identifiant in session.connection().execute(requete)}


def _deja_la(session: Session, utilisateur_id: int, slug: str) -> int | None:
    table = _table(Exercice.__tablename__)  # type: ignore[arg-type]
    requete = select(table.c.id).where(table.c.utilisateur_id == utilisateur_id, table.c.slug == slug)
    return session.connection().execute(requete).scalar()
