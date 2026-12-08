"""Cercles d'amis : qui partage ses scores avec qui."""

import datetime as dt

from sqlalchemy import UniqueConstraint, true
from sqlmodel import Field, SQLModel

from app.core.base_de_donnees import DateHeureUTC, maintenant


class Cercle(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    nom: str = Field(max_length=60)
    # À transmettre aux amis qu'on veut dans le cercle : seul un compte existant peut s'en servir.
    code: str = Field(max_length=16, unique=True, index=True)
    cree_le: dt.datetime = Field(default_factory=maintenant, sa_type=DateHeureUTC)


class MembreCercle(SQLModel, table=True):
    """Appartenir à un cercle, c'est y montrer ses scores (jamais son poids, ses séances ni ses notes)."""

    __table_args__ = (UniqueConstraint("cercle_id", "utilisateur_id"),)

    id: int | None = Field(default=None, primary_key=True)
    cercle_id: int = Field(foreign_key="cercle.id", ondelete="CASCADE", index=True)
    utilisateur_id: int = Field(foreign_key="utilisateur.id", ondelete="CASCADE", index=True)
    partage_streetlifting: bool = Field(default=True, sa_column_kwargs={"server_default": true()})
    partage_marine: bool = Field(default=True, sa_column_kwargs={"server_default": true()})
    rejoint_le: dt.datetime = Field(default_factory=maintenant, sa_type=DateHeureUTC)
