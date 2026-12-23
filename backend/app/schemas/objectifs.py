"""Ce que l'API reçoit et renvoie pour les objectifs."""

import datetime as dt
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.commun import champs_facultatifs

StatutObjectif = Literal["en_cours", "atteint", "abandonne"]


class ObjectifEcrit(BaseModel):
    model_config = champs_facultatifs("depart_kg", "charge_externe")

    titre: str = Field(min_length=1, max_length=120)
    type: Literal["max", "competition"] = "max"
    exercice_id: int
    valeur_cible_kg: float = Field(
        ge=0, le=600, description="Cible en lest, ou charge à la barre pour un exercice à charge externe"
    )
    date_cible: dt.date
    principal: bool = False
    depart_kg: float | None = Field(
        default=None, ge=0, le=600, description="Ton max actuel : la progression part de là"
    )


class ObjectifDepart(BaseModel):
    depart_kg: float | None = Field(ge=0, le=600)


class ObjectifStatut(BaseModel):
    statut: StatutObjectif


class Progression(BaseModel):
    model_config = champs_facultatifs("depart_kg", "depart_a_preciser")

    e1rm_lest_kg: float
    le: dt.date
    pourcentage: float  # 0 à 100 (plafonné), du départ à la cible
    cible_atteinte: bool
    depart_kg: float | None = None
    # Vrai : l'estimation contredit la cible, il faut indiquer son max actuel.
    depart_a_preciser: bool = False


class BlocAssocie(BaseModel):
    id: int
    nom: str


class RevisionObjectif(BaseModel):
    """Ce que tes séances disent de la cible. Celle d'origine n'est jamais modifiée."""

    cible_kg: float
    niveau_kg: float
    sens: Literal["baisse", "hausse"]
    raison: str


class MesureMax(BaseModel):
    date: dt.date
    max_kg: float  # tel qu'affiché : lest, ou charge à la barre


class CalculMax(BaseModel):
    """D'où viennent les chiffres du mouvement : l'Analyse, la progression et le niveau actuel diffèrent."""

    meilleure: MesureMax  # la meilleure séance des quatre dernières semaines : le max de l'Analyse
    compte_depuis: dt.date | None  # la progression ne regarde que les séances depuis ce jour
    niveau_kg: float | None  # sert à revoir la cible ; None : aucune mesure récente
    niveau_mesures: list[MesureMax]
    niveau_plafond: MesureMax | None  # un cluster fait à fond, plus récent, qui limite la moyenne


class ObjectifLu(ObjectifEcrit):
    model_config = champs_facultatifs("charge_externe", "depart_kg", "revision", "calcul")

    id: int
    statut: StatutObjectif
    exercice: str
    charge_externe: bool = False
    jours_restants: int
    progression: Progression | None
    revision: RevisionObjectif | None = None
    calcul: CalculMax | None = None
    blocs: list[BlocAssocie]
