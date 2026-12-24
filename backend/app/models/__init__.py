"""Tables de la base, un fichier par espace.

Chaque modèle est importé ici pour qu'Alembic les voie tous en lisant
`SQLModel.metadata`.
"""

from app.models.cercles import Cercle, MembreCercle
from app.models.marine import SortieMer, Spot
from app.models.objectifs import Objectif
from app.models.streetlifting import (
    Bloc,
    BlocObjectif,
    ChangementSeance,
    Exercice,
    RenfoSeance,
    Seance,
    Serie,
    VersionBloc,
)
from app.models.succes import SuccesObtenu, SuiviSucces
from app.models.utilisateur import LienAcces, Utilisateur
from app.models.vie_courante import CheatMeal, Nuit, Pesee

__all__ = [
    "Bloc",
    "BlocObjectif",
    "Cercle",
    "ChangementSeance",
    "CheatMeal",
    "Exercice",
    "LienAcces",
    "MembreCercle",
    "Nuit",
    "Objectif",
    "Pesee",
    "RenfoSeance",
    "Seance",
    "Serie",
    "SortieMer",
    "Spot",
    "SuccesObtenu",
    "SuiviSucces",
    "Utilisateur",
    "VersionBloc",
]
