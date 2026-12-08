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


class NiveauLu(BaseModel):
    """Le niveau d'assiduité, et où l'on en est vers le suivant."""

    niveau: int
    titre: str
    experience: int
    debut: int
    suivant: int


class RangLu(BaseModel):
    """Le rang de force d'un mouvement ; `rang` est vide tant qu'on ne peut pas le mesurer."""

    id: str
    nom: str
    rang: str | None
    marche: int
    rapport: float | None
    prochain: str | None
    manque_kg: float | None
    meilleur_kg: float | None
    seuil: float | None  # rapport charge ÷ poids qui ouvre le rang suivant
    poids_kg: float | None


class GabaritLu(BaseModel):
    titre: str
    imc: float
    repere_oms: str
    prochain: str | None
    prochain_kg: float | None


class Vitrine(BaseModel):
    succes: list[SuccesLu]
    obtenus: int
    total: int
    niveau: NiveauLu
    rangs: list[RangLu]
    gabarit: GabaritLu | None = None  # sans taille ou sans pesée


class Vus(BaseModel):
    ids: list[str] = Field(max_length=200)
