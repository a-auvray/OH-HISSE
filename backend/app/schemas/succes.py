"""Ce que l'API reçoit et renvoie pour les succès."""

from datetime import datetime

from pydantic import BaseModel, Field

from app.moteurs.succes import Affichage, Categorie, Rarete


class SuccesLu(BaseModel):
    """Un succès tel qu'on a le droit de le voir : un succès masqué non obtenu ne dit rien de lui."""

    id: str
    nom: str
    description: str
    categorie: Categorie
    rarete: Rarete
    affichage: Affichage
    marque: str
    obtenu_le: datetime | None
    nouveau: bool  # obtenu et pas encore annoncé
    valeur: float | None = None  # progression d'un succès visible non obtenu
    seuil: float | None = None


class Vitrine(BaseModel):
    succes: list[SuccesLu]
    obtenus: int
    total: int


class Vus(BaseModel):
    ids: list[str] = Field(max_length=200)
