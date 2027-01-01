"""Environnement Alembic : la base et les tables viennent de l'application."""

from logging.config import fileConfig

import sqlalchemy as sa
from sqlmodel import SQLModel
from sqlmodel.sql.sqltypes import AutoString

import app.models  # noqa: F401  (enregistre toutes les tables dans SQLModel.metadata)
from alembic import context
from app.core.base_de_donnees import moteur
from app.core.config import parametres

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

URL = parametres().url_base_de_donnees
METADATA = SQLModel.metadata
# SQLite ne sait pas modifier une colonne en place : Alembic recrée alors la table.
EN_LOT = URL.startswith("sqlite")


def type_change(contexte, colonne, colonne_modele, type_en_base, type_du_modele) -> bool | None:
    """SQLite ne limite pas la longueur d'un texte : aucune table à recréer quand elle change."""
    if EN_LOT and isinstance(type_en_base, sa.String) and isinstance(type_du_modele, AutoString | sa.String):
        return False
    return None


def migrer_hors_ligne() -> None:
    context.configure(
        url=URL,
        target_metadata=METADATA,
        literal_binds=True,
        render_as_batch=EN_LOT,
        compare_type=type_change,
    )
    with context.begin_transaction():
        context.run_migrations()


def migrer_en_ligne() -> None:
    with moteur.connect() as connexion:
        if EN_LOT:
            # Sur SQLite, modifier une table la recrée : avec les clés étrangères actives, supprimer
            # l'ancienne effacerait en cascade les lignes qui y renvoient. On les coupe le temps de la
            # migration (sans effet à l'intérieur d'une transaction, d'où la validation immédiate).
            connexion.exec_driver_sql("PRAGMA foreign_keys=OFF")
            connexion.commit()
        try:
            context.configure(
                connection=connexion,
                target_metadata=METADATA,
                render_as_batch=EN_LOT,
                compare_type=type_change,
            )
            with context.begin_transaction():
                context.run_migrations()
        finally:
            if EN_LOT:
                # La connexion retourne dans la réserve de l'application, qui compte sur les cascades.
                connexion.rollback()
                connexion.exec_driver_sql("PRAGMA foreign_keys=ON")
                connexion.commit()


if context.is_offline_mode():
    migrer_hors_ligne()
else:
    migrer_en_ligne()
