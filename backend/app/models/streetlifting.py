"""Tables du Streetlifting : exercices, blocs, séances et séries."""

import datetime as dt
from typing import Any

from sqlalchemy import JSON, CheckConstraint, Column, UniqueConstraint, false
from sqlmodel import Field, Relationship, SQLModel

from app.core.base_de_donnees import DateHeureUTC, maintenant
from app.models.commun import Personnel


class Exercice(SQLModel, table=True):
    """Liste commune (tractions, dips, développé couché…), ou exercice ajouté par un utilisateur."""

    __table_args__ = (
        UniqueConstraint("utilisateur_id", "slug"),
        CheckConstraint(
            "categorie IN ('principal', 'renfo', 'poids_de_corps')", name="ck_exercice_categorie"
        ),
    )

    id: int | None = Field(default=None, primary_key=True)
    slug: str = Field(max_length=60, index=True)
    nom: str = Field(max_length=80)
    # « principal » : séries saisies une à une (reps, charge, RPE) ;
    # « poids_de_corps » : séries saisies de même, sans charge ni 1RM ;
    # « renfo » : seul le nombre de séries est saisi.
    categorie: str = Field(default="principal")
    # Vrai si la charge soulevée est la seule charge externe (développé couché, soulevé de terre…),
    # faux si le poids du corps s'y ajoute (tractions, dips, muscle-up).
    charge_externe: bool = False
    # NULL : exercice commun à tous ; sinon, exercice personnel.
    utilisateur_id: int | None = Field(default=None, foreign_key="utilisateur.id", ondelete="CASCADE")


class Bloc(Personnel, table=True):
    """Bloc d'entraînement importé d'un fichier JSON : une suite ordonnée de séances types."""

    __table_args__ = (CheckConstraint("cycles >= 1"),)

    id: int | None = Field(default=None, primary_key=True)
    nom: str = Field(max_length=120)
    type: str = Field(max_length=20)  # force, volume, deload, specifique
    cycles: int
    # Les séances types, telles que validées à l'import (cf. app.schemas.blocs).
    programme: list[dict[str, Any]] = Field(sa_column=Column(JSON, nullable=False))
    debut: dt.date
    fin: dt.date | None = None

    # Les objectifs visés, un par mouvement, dans l'ordre où on les a donnés.
    objectifs: list["BlocObjectif"] = Relationship(  # noqa: UP037
        sa_relationship_kwargs={"cascade": "all, delete-orphan", "order_by": "BlocObjectif.id"},
    )


class BlocObjectif(SQLModel, table=True):
    """Un objectif visé par un bloc."""

    __table_args__ = (UniqueConstraint("bloc_id", "objectif_id"),)

    id: int | None = Field(default=None, primary_key=True)
    bloc_id: int = Field(foreign_key="bloc.id", ondelete="CASCADE", index=True)
    objectif_id: int = Field(foreign_key="objectif.id", ondelete="CASCADE", index=True)


class ChangementSeance(Personnel, table=True):
    """Une séance prévue qu'on a décalée, modifiée, abandonnée ou retirée. Le bloc, lui, n'est jamais réécrit.

    C'est un journal : on n'efface rien. Le dernier changement non annulé d'un rang dit où en est la séance.
    """

    __table_args__ = (
        CheckConstraint("action IN ('deplacer', 'abandonner')", name="ck_changementseance_action"),
    )

    id: int | None = Field(default=None, primary_key=True)
    bloc_id: int = Field(foreign_key="bloc.id", ondelete="CASCADE", index=True)
    rang: int  # place de la séance dans le programme
    action: str = Field(max_length=12)
    du: dt.date | None = None  # où elle était
    au: dt.date | None = None  # où elle va ; NULL : abandonnée
    # Abandonnée et retirée du calendrier : elle n'y est plus écrite, même barrée.
    retiree: bool = Field(default=False, sa_column_kwargs={"server_default": false()})
    # Ce qu'on fera ce jour-là seulement : mêmes `exercices` et `renfo` qu'une séance du programme.
    contenu: dict[str, Any] | None = Field(default=None, sa_column=Column(JSON(none_as_null=True)))
    fait_le: dt.datetime = Field(default_factory=maintenant, sa_type=DateHeureUTC)
    annule_le: dt.datetime | None = Field(default=None, sa_type=DateHeureUTC)


class Periode(Personnel, table=True):
    """Des jours coloriés sur le calendrier, avec un mot : déplacement, maladie, vacances.

    C'est une explication pour toi, rien d'autre : aucune séance ni aucun calcul n'en dépend.
    """

    __table_args__ = (CheckConstraint("fin >= debut", name="ck_periode_dates"),)

    id: int | None = Field(default=None, primary_key=True)
    debut: dt.date
    fin: dt.date
    libelle: str = Field(max_length=120)
    couleur: str = Field(max_length=12)


class VersionBloc(Personnel, table=True):
    """Un bloc tel qu'il était avant qu'un import le remplace : de quoi revenir en arrière."""

    id: int | None = Field(default=None, primary_key=True)
    bloc_id: int = Field(foreign_key="bloc.id", ondelete="CASCADE", index=True)
    remplacee_le: dt.datetime = Field(default_factory=maintenant, sa_type=DateHeureUTC)
    # Le bloc, ses objectifs, la place de ses séances faites et ses décalages.
    instantane: dict[str, Any] = Field(sa_column=Column(JSON, nullable=False))


class Seance(Personnel, table=True):
    __table_args__ = (CheckConstraint("ressenti IS NULL OR ressenti BETWEEN 1 AND 10"),)

    id: int | None = Field(default=None, primary_key=True)
    date: dt.date = Field(index=True)
    nom: str | None = Field(default=None, max_length=120)
    ressenti: int | None = None
    note: str | None = Field(default=None, max_length=2000)
    bloc_id: int | None = Field(default=None, foreign_key="bloc.id", ondelete="SET NULL", index=True)
    # Rang de la séance type dans le programme du bloc, si elle en vient.
    rang_modele: int | None = None
    # Choix de l'utilisateur : ne pas la reconnaître comme une séance prévue.
    hors_programme: bool = Field(default=False, sa_column_kwargs={"server_default": false()})
    # Supprimée : gardée entière pour pouvoir revenir, mais plus rien ne la compte (services/streetlifting).
    supprimee_le: dt.datetime | None = Field(default=None, sa_type=DateHeureUTC)

    series: list["Serie"] = Relationship(  # noqa: UP037  (Serie est déclarée plus bas)
        sa_relationship_kwargs={"cascade": "all, delete-orphan", "order_by": "Serie.ordre"},
    )
    renfo: list["RenfoSeance"] = Relationship(  # noqa: UP037
        sa_relationship_kwargs={"cascade": "all, delete-orphan", "order_by": "RenfoSeance.id"},
    )


class Serie(SQLModel, table=True):
    __table_args__ = (
        CheckConstraint("reps >= 0"),
        CheckConstraint("rpe IS NULL OR (rpe >= 1 AND rpe <= 10)"),
        CheckConstraint(
            "prise IS NULL OR prise IN ('supination', 'pronation', 'neutre')", name="ck_serie_prise"
        ),
        CheckConstraint("type_serie IN ('travail', 'backoff', 'montee')", name="ck_serie_type_serie"),
        CheckConstraint(
            "module IS NULL OR module IN ('test', 'force', 'volume', 'poids_de_corps')",
            name="ck_serie_module",
        ),
        CheckConstraint("menton IS NULL OR menton IN ('oui', 'limite', 'non')", name="ck_serie_menton"),
    )

    id: int | None = Field(default=None, primary_key=True)
    seance_id: int = Field(foreign_key="seance.id", ondelete="CASCADE", index=True)
    exercice_id: int = Field(foreign_key="exercice.id", index=True)
    ordre: int
    # Réalisé
    reps: int
    lest_kg: float = 0.0
    rpe: float | None = None
    echec: bool = False
    # Prise des tractions (NULL : non précisée, ou exercice sans prise).
    prise: str | None = Field(default=None, max_length=12)
    # Cluster de tractions à prises mêlées : une prise par répétition, dans l'ordre (`prise` est alors vide).
    prises: list[str | None] | None = Field(default=None, sa_column=Column(JSON(none_as_null=True)))
    # « backoff » : série plus légère, placée où l'on veut dans la séance. Elle compte dans la fatigue,
    # jamais dans le 1RM estimé, les records ni l'auto-régulation.
    # « montee » : un échauffement, dans n'importe quelle séance. Mêmes règles que « backoff », et il ne
    # compte pas non plus dans le volume.
    type_serie: str = Field(default="travail", max_length=10)
    # Cluster, échelle… (NULL : série normale). Validée par le schéma, sans contrainte en base.
    methode: str | None = Field(default=None, max_length=16)
    # Maintien chronométré (`methode` « maintien ») : les secondes tenues. `reps` vaut alors 0.
    duree_s: int | None = None
    duree_prevue_s: int | None = None
    # Pause tenue à chaque répétition, telle que le programme la demandait.
    pause_s: int | None = None
    # Tractions : le menton passe-t-il la barre ? « oui », « limite » ou « non » (NULL : pas regardé).
    menton: str | None = Field(default=None, max_length=6)
    # Module de saisie d'où vient la série (NULL : séance libre ou antérieure).
    module: str | None = Field(default=None, max_length=16)
    # Prévu par l'auto-régulation (pour afficher prévu / réalisé)
    reps_prevues: int | None = None
    lest_prevu_kg: float | None = None
    rpe_cible: float | None = None


class RenfoSeance(SQLModel, table=True):
    """Renfo d'une séance : un exercice et son nombre de séries, toutes supposées proches de l'échec."""

    __table_args__ = (CheckConstraint("series BETWEEN 1 AND 20", name="ck_renfoseance_series"),)

    id: int | None = Field(default=None, primary_key=True)
    seance_id: int = Field(foreign_key="seance.id", ondelete="CASCADE", index=True)
    exercice_id: int = Field(foreign_key="exercice.id", index=True)
    series: int
