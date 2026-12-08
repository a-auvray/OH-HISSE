"""Tables des succès : ceux obtenus, et le dernier calcul des statistiques de chacun."""

import datetime as dt

from sqlalchemy import JSON, Column, UniqueConstraint, false
from sqlmodel import Field

from app.core.base_de_donnees import DateHeureUTC, maintenant
from app.models.commun import Personnel


class SuccesObtenu(Personnel, table=True):
    """Un succès obtenu. Jamais retiré, même si la séance qui l'a débloqué est effacée."""

    __table_args__ = (UniqueConstraint("utilisateur_id", "succes_id"),)

    id: int | None = Field(default=None, primary_key=True)
    succes_id: str = Field(max_length=40)
    obtenu_le: dt.datetime = Field(default_factory=maintenant, sa_type=DateHeureUTC)
    vu: bool = Field(default=False, sa_column_kwargs={"server_default": false()})


class SuiviSucces(Personnel, table=True):
    """Le dernier calcul, gardé pour ne pas relire tout l'historique à chaque affichage."""

    __table_args__ = (UniqueConstraint("utilisateur_id"),)

    id: int | None = Field(default=None, primary_key=True)
    # Passé à vrai dès qu'une donnée de la personne change (voir app/services/succes.py).
    a_recalculer: bool = False
    jour: dt.date  # les succès liés à la durée changent avec le jour
    version_catalogue: int  # un succès ajouté au catalogue fait recalculer
    statistiques: dict[str, float] = Field(sa_column=Column(JSON, nullable=False))
