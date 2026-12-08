"""Ce que l'API reçoit et renvoie pour les cercles et les classements."""

from typing import Literal

from pydantic import BaseModel, Field

Epoque = Literal["actuelle", "precedente"]


class NomDeCercle(BaseModel):
    nom: str = Field(min_length=1, max_length=60)


class CodeDeCercle(BaseModel):
    code: str = Field(min_length=4, max_length=40)


class Partage(BaseModel):
    streetlifting: bool
    marine: bool


class CercleLu(BaseModel):
    id: int
    nom: str
    code: str
    membres: int
    partage: Partage


class Ligne(BaseModel):
    """Une personne dans un tableau : son nom, son score, son titre. Rien d'autre."""

    rang: int
    nom: str
    titre: str
    valeur: float
    moi: bool


class MouvementCalcule(BaseModel):
    nom: str
    charge_kg: float  # lest, ou barre
    poids_kg: float  # le jour de cette charge
    seuil_elite: float  # rapport charge ÷ poids qui vaut 100 points au poids de référence
    points: float
    compte: bool


class Calcul(BaseModel):
    """Mon propre score, avec de quoi le refaire. Contient mon poids : jamais celui d'un autre."""

    exposant: float
    poids_reference_kg: float
    mouvements_comptes: int
    mouvements: list[MouvementCalcule]
    base: float | None
    seances: int
    seances_minimum: int


class Classements(BaseModel):
    saison: str
    mon_calcul: Calcul | None
    force: list[Ligne]
    progression: list[Ligne]
    semaines_en_mer: list[Ligne]
    km: list[Ligne]
