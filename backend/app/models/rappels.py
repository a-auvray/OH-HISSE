"""Rappels : les réglages, et ce qui est déjà arrivé à chacun."""

import datetime as dt

from sqlalchemy import CheckConstraint, UniqueConstraint
from sqlmodel import Field

from app.core.base_de_donnees import DateHeureUTC
from app.models.commun import Personnel
from app.moteurs.rappels import Reglages

DEFAUT = Reglages()


class ReglagesRappels(Personnel, table=True):
    """Une ligne par personne ; absente tant que rien n'a été réglé."""

    __table_args__ = (
        UniqueConstraint("utilisateur_id"),
        CheckConstraint("bilan_jour BETWEEN 0 AND 6", name="ck_rappels_bilan_jour"),
    )

    id: int | None = Field(default=None, primary_key=True)
    debut: dt.time = DEFAUT.debut
    fin: dt.time = DEFAUT.fin
    saisie: bool = DEFAUT.saisie
    saisie_heure: dt.time = DEFAUT.saisie_heure
    seance: bool = DEFAUT.seance
    seance_heure: dt.time = DEFAUT.seance_heure
    bilan: bool = DEFAUT.bilan
    bilan_jour: int = DEFAUT.bilan_jour  # 0 : lundi
    bilan_heure: dt.time = DEFAUT.bilan_heure
    # Le programme Windows montre sa propre petite fenêtre, au lieu d'une notification de Windows.
    fenetre: bool = False


class EtatRappel(Personnel, table=True):
    """Le dernier rappel de chaque genre : montré, reporté, vu. Trois lignes au plus par personne."""

    __table_args__ = (
        UniqueConstraint("utilisateur_id", "genre"),
        CheckConstraint("genre IN ('seance', 'saisie', 'bilan')", name="ck_etatrappel_genre"),
    )

    id: int | None = Field(default=None, primary_key=True)
    genre: str = Field(max_length=10)
    jour: dt.date  # le jour concerné : un autre jour, la ligne ne vaut plus rien
    montre_le: dt.datetime | None = Field(default=None, sa_type=DateHeureUTC)
    reporte_a: dt.datetime | None = Field(default=None, sa_type=DateHeureUTC)
    vu: bool = False
