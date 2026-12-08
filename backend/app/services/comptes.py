"""Liens d'accès, mots de passe, export et suppression d'un compte."""

import hashlib
import secrets
from collections.abc import Iterator
from datetime import timedelta
from typing import Any, Literal

from sqlalchemy import ColumnElement, Table
from sqlmodel import Session, SQLModel, col, delete, select, update

from app.core.base_de_donnees import en_utc, maintenant
from app.core.securite import LONGUEUR_MAX_MDP_OCTETS, LONGUEUR_MIN_MDP, hacher_mot_de_passe
from app.models import Cercle, LienAcces, MembreCercle, Utilisateur

Usage = Literal["invitation", "reinitialisation"]
VALIDITE: dict[Usage, timedelta] = {"invitation": timedelta(days=7), "reinitialisation": timedelta(hours=24)}


def _empreinte(jeton: str) -> str:
    # SHA-256 suffit : le jeton est tiré au hasard sur 256 bits, il n'y a rien à deviner par dictionnaire.
    return hashlib.sha256(jeton.encode()).hexdigest()


def verifier_nouveau_mot_de_passe(mot_de_passe: str) -> str:
    """Le mot de passe s'il est acceptable ; sinon `ValueError` avec la raison."""
    if len(mot_de_passe) < LONGUEUR_MIN_MDP:
        raise ValueError(f"Au moins {LONGUEUR_MIN_MDP} caractères (une phrase marche très bien).")
    if len(mot_de_passe.encode()) > LONGUEUR_MAX_MDP_OCTETS:
        raise ValueError("Mot de passe trop long.")
    return mot_de_passe


def creer_lien(session: Session, usage: Usage, utilisateur_id: int | None = None) -> tuple[str, LienAcces]:
    """Crée un lien et renvoie son jeton, qui n'est montré que cette fois."""
    if utilisateur_id is not None:
        # Un nouveau lien de mot de passe annule les précédents.
        session.exec(
            delete(LienAcces).where(
                col(LienAcces.usage) == usage, col(LienAcces.utilisateur_id) == utilisateur_id
            )
        )
    jeton = secrets.token_urlsafe(32)
    lien = LienAcces(
        empreinte=_empreinte(jeton),
        usage=usage,
        utilisateur_id=utilisateur_id,
        expire_le=maintenant() + VALIDITE[usage],
    )
    session.add(lien)
    session.commit()
    session.refresh(lien)
    return jeton, lien


def lien_valide(session: Session, jeton: str, usage: Usage) -> LienAcces | None:
    lien = session.exec(select(LienAcces).where(LienAcces.empreinte == _empreinte(jeton))).first()
    if lien is None or lien.usage != usage or lien.utilise_le is not None:
        return None
    return lien if en_utc(lien.expire_le) > maintenant() else None


def consommer(session: Session, lien: LienAcces) -> bool:
    """Marque le lien utilisé, sans valider la transaction. Faux si quelqu'un vient de le faire."""
    resultat = session.exec(
        update(LienAcces)
        .where(col(LienAcces.id) == lien.id, col(LienAcces.utilise_le).is_(None))
        .values(utilise_le=maintenant())
    )
    return resultat.rowcount == 1


def changer_mot_de_passe(utilisateur: Utilisateur, mot_de_passe: str) -> None:
    """Nouveau mot de passe, et fermeture de toutes les sessions ouvertes."""
    utilisateur.mdp_hash = hacher_mot_de_passe(mot_de_passe)
    utilisateur.version_session += 1


# --- Export et suppression -----------------------------------------------------------------

# Jamais exportées : des secrets, ou ce qui est partagé avec d'autres (l'appartenance, elle, est exportée).
TABLES_EXCLUES = {"lienacces", "cercle"}
CHAMPS_DU_COMPTE = ("email", "nom_affiche", "cree_le", "taille_cm")


def _possessions(session: Session, utilisateur: Utilisateur) -> Iterator[tuple[Table, ColumnElement[bool]]]:
    """Chaque table qui contient des lignes de cette personne, et comment les reconnaître, parentes d'abord.

    Générique, pour qu'une table ajoutée plus tard soit prise en compte sans qu'on y pense : les tables qui
    ont un `utilisateur_id`, puis leurs filles (celles qu'une suppression en cascade emporterait).
    """
    identifiants: dict[str, list[int]] = {}
    for table in SQLModel.metadata.sorted_tables:  # les parentes avant les filles
        if table.name == "utilisateur":
            continue
        condition = _appartenance(table, utilisateur, identifiants)
        if condition is None:
            continue
        resultat = session.connection().execute(table.select().where(condition))
        identifiants[table.name] = [ligne["id"] for ligne in resultat.mappings()]
        yield table, condition


def _appartenance(
    table: Table, utilisateur: Utilisateur, identifiants: dict[str, list[int]]
) -> ColumnElement[bool] | None:
    if "utilisateur_id" in table.c:
        return table.c.utilisateur_id == utilisateur.id
    for cle in table.foreign_keys:
        if cle.ondelete == "CASCADE" and cle.column.table.name in identifiants:
            return cle.parent.in_(identifiants[cle.column.table.name])
    return None


def exporter(session: Session, utilisateur: Utilisateur) -> dict[str, Any]:
    """Tout ce que l'application sait d'une personne, table par table."""
    donnees: dict[str, Any] = {"compte": {champ: getattr(utilisateur, champ) for champ in CHAMPS_DU_COMPTE}}
    for table, condition in _possessions(session, utilisateur):
        if table.name not in TABLES_EXCLUES:
            resultat = session.connection().execute(table.select().where(condition))
            donnees[table.name] = [dict(ligne) for ligne in resultat.mappings()]
    return donnees


def supprimer(session: Session, utilisateur: Utilisateur) -> None:
    """Efface un compte et tout ce qui lui appartient, sans valider la transaction.

    Des filles vers les parentes, à la main : en s'en remettant à la seule cascade, PostgreSQL peut effacer un
    exercice personnel avant les séries qui le citent, et refuser (SQLite, lui, laisse passer).
    """
    for table, condition in reversed(list(_possessions(session, utilisateur))):
        session.connection().execute(table.delete().where(condition))
    session.delete(utilisateur)
    # Un cercle que plus personne n'occupe ne sert plus à rien.
    session.exec(delete(Cercle).where(col(Cercle.id).not_in(select(col(MembreCercle.cercle_id)))))
