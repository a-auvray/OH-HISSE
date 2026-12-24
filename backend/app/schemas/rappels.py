"""Rappels : réglages, rappel en cours, programme Windows."""

import datetime as dt
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, BaseModel, Field, model_validator

from app.moteurs.rappels import Choix, Genre


def _a_la_minute(heure: dt.time) -> dt.time:
    return dt.time(heure.hour, heure.minute)


Heure = Annotated[dt.time, AfterValidator(_a_la_minute)]


def _texte(heure: dt.time) -> str:
    return f"{heure.hour} h {heure.minute:02d}" if heure.minute else f"{heure.hour} h"


class Reglages(BaseModel):
    debut: Heure = Field(description="Aucun rappel avant cette heure")
    fin: Heure = Field(description="Aucun rappel à partir de cette heure")
    saisie: bool
    saisie_heure: Heure
    seance: bool
    seance_heure: Heure
    bilan: bool
    bilan_jour: int = Field(ge=0, le=6, description="0 : lundi, 6 : dimanche")
    bilan_heure: Heure
    fenetre: bool = Field(description="Une petite fenêtre au lieu d'une notification de Windows")

    @model_validator(mode="after")
    def _dans_la_plage(self) -> Self:
        if self.debut >= self.fin:
            raise ValueError("La plage horaire doit commencer avant de finir.")
        for nom, actif, heure in (
            ("du poids et du sommeil", self.saisie, self.saisie_heure),
            ("de la séance", self.seance, self.seance_heure),
            ("du bilan", self.bilan, self.bilan_heure),
        ):
            if actif and not self.debut <= heure < self.fin:
                raise ValueError(
                    f"L'heure {nom} ({_texte(heure)}) est hors de la plage "
                    f"{_texte(self.debut)} – {_texte(self.fin)}."
                )
        return self


class SectionRappel(BaseModel):
    genre: Genre
    titre: str
    lignes: list[str]
    alerte: str | None  # récupération limitée, nuit courte
    chemin: str


class ReportPossible(BaseModel):
    choix: Choix
    moment: dt.datetime


class RappelEnCours(BaseModel):
    sections: list[SectionRappel]  # vide : rien à rappeler maintenant
    reports: list[ReportPossible]
    prochain: dt.datetime  # quand redemander


class ReportDemande(BaseModel):
    choix: Choix


class ReportFait(BaseModel):
    revient_le: dt.datetime | None  # None : la plage horaire se termine avant


class ProgrammeWindows(BaseModel):
    """Le petit programme qui prévient quand l'appli est fermée."""

    disponible: bool  # faux : pas sur cet ordinateur (version en ligne, autre système)
    active: bool  # il démarre avec Windows
    en_marche: bool
    a_jour: bool
    notifications_bloquees: bool  # coupées dans les paramètres de Windows : rien ne s'afficherait
    probleme: str | None  # la dernière erreur qu'il a notée
    raccourci: str | None  # le fichier ajouté au dossier Démarrage


class ProgrammeVoulu(BaseModel):
    action: Literal["activer", "desactiver"]
