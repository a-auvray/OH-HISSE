"""Tables de la base, un fichier par espace.

Chaque modèle est importé ici pour qu'Alembic les voie tous en lisant
`SQLModel.metadata`.
"""

from app.models.cercles import Cercle, MembreCercle
from app.models.marine import SortieMer, Spot
from app.models.objectifs import Objectif
from app.models.rappels import EtatRappel, ReglagesRappels
from app.models.streetlifting import (
    Bloc,
    BlocObjectif,
    ChangementSeance,
    Exercice,
    Periode,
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
    "EtatRappel",
    "Exercice",
    "LienAcces",
    "MembreCercle",
    "Nuit",
    "Objectif",
    "Periode",
    "Pesee",
    "ReglagesRappels",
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
