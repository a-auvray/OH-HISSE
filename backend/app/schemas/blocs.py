"""Format d'un bloc importé (note 03 du CDC) et séance du jour."""

import datetime as dt
import re
from typing import Annotated, Literal, Self

from pydantic import BaseModel, Field, field_validator, model_validator

from app.moteurs.seances import Methode, TypeSeance
from app.schemas.commun import champs_facultatifs
from app.schemas.streetlifting import Rpe

TypeBloc = Literal["force", "volume", "deload", "specifique"]


class ExerciceDuProgramme(BaseModel):
    model_config = champs_facultatifs("charge_kg", "methode")

    exercice: str = Field(description="Identifiant de l'exercice : traction, dips, muscle-up…")
    # Un nombre fixe, ou une plage [min, max] dans laquelle l'algorithme choisit.
    series: int | Annotated[list[int], Field(min_length=2, max_length=2)]
    reps: int = Field(ge=1, le=12, description="De 1 à 12 : la limite de la table RPE")
    rpe_cible: Rpe | None = None
    charge_kg: float | None = Field(
        default=None, ge=0, le=600, description="Charge prévue (lest, ou barre) ; sinon l'appli la calcule"
    )
    methode: Methode | None = Field(default=None, description="cluster, echelle, degressive… sinon vide")

    @field_validator("series", mode="before")
    @classmethod
    def _series_ecrites_en_texte(cls, valeur: object) -> object:
        """Accepte « 4 », « 3-5 » ou « 3 à 5 », comme on les écrit à la main."""
        if isinstance(valeur, str):
            nombres = [int(n) for n in re.findall(r"\d+", valeur)]
            if len(nombres) == 1:
                return nombres[0]
            if len(nombres) == 2:
                return nombres
        return valeur

    @field_validator("series")
    @classmethod
    def _series_valides(cls, valeur: int | list[int]) -> int | list[int]:
        bas, haut = (valeur, valeur) if isinstance(valeur, int) else (valeur[0], valeur[1])
        if not 1 <= bas <= haut <= 20:
            raise ValueError("Séries : un nombre de 1 à 20, ou une plage [min, max] croissante.")
        return valeur

    @property
    def series_min(self) -> int:
        return self.series if isinstance(self.series, int) else self.series[0]

    @property
    def series_max(self) -> int:
        return self.series if isinstance(self.series, int) else self.series[1]


class SeanceDuProgramme(BaseModel):
    model_config = champs_facultatifs("date", "date_fin", "type_seance", "consigne", "titre")

    nom: str = Field(min_length=1, max_length=120)
    exercices: list[ExerciceDuProgramme] = Field(min_length=1, max_length=20)
    date: dt.date | None = Field(default=None, description="Jour prévu ; sinon lu dans le nom s'il y est")
    date_fin: dt.date | None = Field(default=None, description="Dernier jour possible (« 14-20 déc. »)")
    type_seance: TypeSeance | None = None
    consigne: str | None = Field(default=None, max_length=600)
    titre: str | None = Field(default=None, description="Calculé à la lecture : « Traction 4×3 »")


class ObjectifDuBloc(BaseModel):
    """L'objectif que vise le bloc : créé à l'import s'il n'existe pas déjà, puis rattaché au bloc."""

    titre: str | None = Field(
        default=None, min_length=1, max_length=120, description="Par défaut : « Traction lestée : +55 kg »"
    )
    exercice: str = Field(description="Identifiant ou nom de l'exercice : traction, dips, muscle-up…")
    valeur_cible_kg: float = Field(
        ge=0,
        le=600,
        description="Cible en lest (0 : poids du corps) ; charge à la barre pour développé couché et soulevé",
    )
    date_cible: dt.date
    type: Literal["max", "competition"] = "max"
    depart_kg: float | None = Field(default=None, ge=0, le=600, description="Ton max actuel")
    principal: bool | None = Field(
        default=None, description="Par défaut : principal s'il n'y a pas déjà d'objectif principal en cours"
    )


class BlocImporte(BaseModel):
    """Contenu du fichier JSON d'un bloc."""

    nom: str = Field(min_length=1, max_length=120)
    type: TypeBloc
    cycles: int = Field(ge=1, le=52)
    seances: list[SeanceDuProgramme] = Field(min_length=1, max_length=14)
    debut: dt.date | None = Field(default=None, description="Par défaut : aujourd'hui")
    objectif_id: int | None = None
    objectif: ObjectifDuBloc | None = Field(
        default=None, description="Objectif visé, à créer (ou retrouver s'il existe déjà) à l'import"
    )

    @model_validator(mode="after")
    def _un_seul_objectif(self) -> Self:
        if self.objectif is not None and self.objectif_id is not None:
            raise ValueError(
                "Donne soit « objectif » (à créer), soit « objectif_id » (déjà existant), pas les deux."
            )
        return self


class TexteDeBloc(BaseModel):
    """Ce que l'utilisateur a collé, tel quel."""

    texte: str = Field(max_length=200_000)


class ProblemeImport(BaseModel):
    message: str
    champ: str | None = None
    ligne: int | None = None
    colonne: int | None = None
    correction: str | None = None


class ApercuBloc(BaseModel):
    """Ce que l'import comprendrait du texte, avant d'enregistrer quoi que ce soit."""

    bloc: BlocImporte | None
    noms: dict[str, str]  # identifiant d'exercice -> nom à afficher
    avertissements: list[str]
    erreurs: list[ProblemeImport]


class BlocModifie(BaseModel):
    nom: str | None = Field(default=None, min_length=1, max_length=120)
    objectif_id: int | None = None
    fin: dt.date | None = None
    detacher_objectif: bool = False
    rouvrir: bool = Field(default=False, description="Annule la clôture du bloc")


class BlocLu(BaseModel):
    id: int
    nom: str
    type: TypeBloc
    cycles: int
    seances: list[SeanceDuProgramme]
    debut: dt.date
    fin: dt.date | None
    objectif_id: int | None
    seances_realisees: int
    seances_total: int
    actif: bool
    # Renseignés seulement dans la réponse à l'import : ce que l'import a fait de l'objectif.
    objectif_cree: bool = False
    objectif_titre: str | None = None


class Proposition(BaseModel):
    model_config = champs_facultatifs("charge_externe", "methode")

    exercice_id: int
    exercice: str
    series: int
    reps: int
    rpe_cible: float
    lest_kg: float | None  # lest, ou charge à la barre si `charge_externe`
    charge_externe: bool = False
    methode: Methode | None = None
    justifications: list[str]


class AvancementBloc(BaseModel):
    id: int
    nom: str
    type: TypeBloc
    numero: int  # numéro de la séance à faire (1 = la première)
    total: int
    rang_modele: int


class PoidsUtilise(BaseModel):
    kg: float
    a_jour: bool


class FormeDuJour(BaseModel):
    """Ce que Vie courante transmet à la séance du jour (note 08 : croisements)."""

    sommeil_h: float | None
    recuperation_restant_h: float
    consignes: list[str]


class ExercicePrevuLu(BaseModel):
    model_config = champs_facultatifs("methode")

    methode: Methode | None = None
    exercice_id: int
    series: int
    reps: int
    rpe_cible: float | None
    charge_kg: float | None


class SeancePrevue(BaseModel):
    """Une séance programmée, datée, pas encore faite."""

    bloc_id: int
    bloc_nom: str
    rang_modele: int
    date: dt.date  # le jour où la montrer : jamais dans le passé
    date_fin: dt.date | None
    titre: str
    type_seance: TypeSeance
    consigne: str | None
    exercices: list[ExercicePrevuLu]


class SeanceDuJour(BaseModel):
    model_config = champs_facultatifs("consigne", "type_seance")

    bloc: AvancementBloc | None
    nom: str | None
    consigne: str | None = None
    type_seance: TypeSeance | None = None
    poids: PoidsUtilise | None
    propositions: list[Proposition]
    message: str | None = None
    forme: FormeDuJour | None = None

    @model_validator(mode="after")
    def _coherence(self) -> Self:
        if self.bloc is None and self.propositions:
            raise ValueError("Pas de propositions sans bloc actif.")
        return self
