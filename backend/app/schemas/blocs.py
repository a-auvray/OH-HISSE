"""Format d'un bloc importé (note 03 du CDC) et séance du jour."""

import datetime as dt
import re
from typing import Annotated, Any, Literal, Self

from pydantic import BaseModel, Field, field_validator, model_validator

from app.moteurs.seances import Methode, Prise, TypeSeance
from app.schemas.commun import champs_facultatifs
from app.schemas.streetlifting import Duree, Pause, RenfoEcrit, Repos, Rpe

TypeBloc = Literal["force", "volume", "deload", "specifique"]


class Execution(BaseModel):
    """Comment faire la ligne : la même chose dans le programme, la séance du jour et le calendrier."""

    model_config = champs_facultatifs("prise", "duree_s", "pause_s", "repos_s")

    prise: Prise | None = Field(default=None, description="Tractions : pronation, supination ou neutre")
    duree_s: Duree | None = Field(
        default=None, description="Maintien : les secondes à tenir, avec la méthode « maintien »"
    )
    pause_s: Pause | None = Field(
        default=None, description="Secondes de pause tenues à chaque répétition (en haut, ou en bas au dips)"
    )
    repos_s: Repos | None = Field(default=None, description="Secondes de repos entre deux séries")


def execution(ligne: Execution) -> dict[str, Any]:
    return {c: getattr(ligne, c) for c in Execution.model_fields}


class ExerciceDuProgramme(Execution):
    model_config = champs_facultatifs(
        "charge_kg", "methode", "echauffement", "prise", "duree_s", "pause_s", "repos_s"
    )

    exercice: str = Field(description="Identifiant de l'exercice : traction, dips, muscle-up…")
    # Un nombre fixe, ou une plage [min, max] dans laquelle l'algorithme choisit.
    series: int | Annotated[list[int], Field(min_length=2, max_length=2)]
    reps: int = Field(ge=1, le=100)
    rpe_cible: Rpe | None = None
    charge_kg: float | None = Field(
        default=None, ge=0, le=600, description="Charge prévue (lest, ou barre) ; sinon l'appli la calcule"
    )
    methode: Methode | None = Field(default=None, description="cluster, echelle, degressive… sinon vide")

    echauffement: bool = Field(
        default=False, description="Échauffement : montré avant la séance, hors du max et du volume"
    )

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


class RenfoDuProgramme(BaseModel):
    """Un exercice d'isolation : seul le nombre de séries compte, le reste est un rappel pour la séance."""

    model_config = champs_facultatifs("reps", "pause_s", "repos_s", "echauffement")

    exercice: str = Field(description="Identifiant de l'exercice : curl, extension-triceps…")
    series: int = Field(ge=1, le=20)
    reps: int | None = Field(default=None, ge=1, le=100)
    pause_s: Pause | None = None
    repos_s: Repos | None = None
    echauffement: bool = Field(default=False, description="Montré avant la séance, pas compté comme du renfo")


class SeanceDuProgramme(BaseModel):
    model_config = champs_facultatifs("date", "date_fin", "type_seance", "consigne", "titre", "renfo")

    nom: str = Field(min_length=1, max_length=120)
    exercices: list[ExerciceDuProgramme] = Field(default_factory=list, max_length=20)
    renfo: list[RenfoDuProgramme] = Field(default_factory=list, max_length=10)
    date: dt.date | None = Field(default=None, description="Jour prévu ; sinon lu dans le nom s'il y est")
    date_fin: dt.date | None = Field(default=None, description="Dernier jour possible (« 14-20 déc. »)")
    type_seance: TypeSeance | None = None
    consigne: str | None = Field(default=None, max_length=600)
    titre: str | None = Field(default=None, description="Calculé à la lecture : « Traction 4×3 »")

    @model_validator(mode="after")
    def _pas_vide(self) -> Self:
        if not self.exercices and not self.renfo:
            raise ValueError("Une séance a au moins un exercice.")
        return self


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


SEANCES_MAX = 200  # plus de six mois à sept séances par semaine


class BlocImporte(BaseModel):
    """Contenu du fichier JSON d'un bloc."""

    model_config = champs_facultatifs("objectifs", "objectif", "objectif_id")

    nom: str = Field(min_length=1, max_length=120)
    type: TypeBloc
    cycles: int = Field(ge=1, le=52)
    seances: list[SeanceDuProgramme] = Field(min_length=1, max_length=SEANCES_MAX)
    debut: dt.date | None = Field(
        default=None,
        ge=dt.date(2000, 1, 1),
        le=dt.date(2100, 12, 31),
        description="Par défaut : aujourd'hui",
    )
    objectifs: list[ObjectifDuBloc] = Field(
        default_factory=list,
        max_length=10,
        description="Objectifs visés, un par mouvement : créés à l'import, ou retrouvés s'ils existent déjà",
    )
    objectif: ObjectifDuBloc | None = Field(
        default=None, description="Ancien format, un seul objectif : rangé dans « objectifs »"
    )
    objectif_id: int | None = Field(
        default=None,
        description="Objectif déjà existant à rattacher ; il l'emporte sur celui du même mouvement",
    )

    @model_validator(mode="after")
    def _un_seul_objectif(self) -> Self:
        if self.objectif is not None and self.objectif_id is not None:
            raise ValueError(
                "Donne soit « objectif » (à créer), soit « objectif_id » (déjà existant), pas les deux."
            )
        if self.objectif is not None:
            self.objectifs = [self.objectif, *self.objectifs]
            self.objectif = None
        return self


class ImportDemande(BaseModel):
    """Ce que l'utilisateur a collé, tel quel, et ce qu'il a décidé en voyant l'aperçu."""

    texte: str = Field(max_length=1_000_000)
    choix: dict[int, Literal["ajouter", "ignorer"] | int] = Field(
        default_factory=dict,
        description="Place du bloc dans le texte → « ajouter », « ignorer », ou l'identifiant à remplacer",
    )
    objectif_id: int | None = Field(default=None, description="Objectif auquel rattacher les blocs importés")


class ProblemeImport(BaseModel):
    message: str
    champ: str | None = None
    ligne: int | None = None
    colonne: int | None = None
    correction: str | None = None


class BlocNomme(BaseModel):
    id: int
    nom: str


class BilanDuRemplacement(BaseModel):
    """Ce qui arrive à chaque séance du bloc remplacé."""

    model_config = champs_facultatifs("retirees")

    faites: int = 0  # gardées telles quelles
    inchangees: int = 0
    modifiees: int = 0
    ajoutees: int = 0
    retirees: list[str] = Field(default_factory=list)


class ApercuDUnBloc(BaseModel):
    bloc: BlocImporte | None  # None : illisible, voir les erreurs
    action: Literal["ajouter", "remplacer", "ignorer"]
    existant: BlocNomme | None  # celui qui serait remplacé, ou qui est identique
    bilan: BilanDuRemplacement | None  # seulement pour un remplacement
    avertissements: list[str]
    erreurs: list[ProblemeImport]


class ApercuImport(BaseModel):
    """Ce que l'import comprendrait du texte, avant d'enregistrer quoi que ce soit."""

    blocs: list[ApercuDUnBloc]
    inchanges: list[BlocNomme]  # en cours, absents du texte : ils restent
    existants: list[BlocNomme]  # tous ceux qu'on peut choisir de remplacer
    noms: dict[str, str]  # identifiant d'exercice -> nom à afficher
    avertissements: list[str]
    erreurs: list[ProblemeImport]


class ImportFait(BaseModel):
    ajoutes: list[str] = Field(default_factory=list)
    remplaces: list[str] = Field(default_factory=list)
    ignores: list[str] = Field(default_factory=list)
    objectifs_crees: list[str] = Field(default_factory=list)
    objectifs_retrouves: list[str] = Field(default_factory=list)


class BlocsPourIA(BaseModel):
    message: str  # à coller tel quel dans une conversation, JSON compris
    contenu: str  # le JSON seul


class LigneVoulue(Execution):
    """Un exercice d'une séance prévue, tel qu'on veut le faire ce jour-là."""

    model_config = champs_facultatifs(
        "rpe_cible", "charge_kg", "methode", "echauffement", "prise", "duree_s", "pause_s", "repos_s"
    )

    exercice_id: int
    series: int = Field(ge=1, le=20)
    reps: int = Field(ge=1, le=100)
    charge_kg: float | None = Field(default=None, ge=0, le=600, description="Vide : l'appli la calcule")
    rpe_cible: Rpe | None = None
    methode: Methode | None = None
    echauffement: bool = False


class ContenuVoulu(BaseModel):
    """Ce qu'on fera à la place du programme, pour cette séance seulement."""

    model_config = champs_facultatifs("renfo")

    exercices: list[LigneVoulue] = Field(default_factory=list, max_length=20)
    renfo: list[RenfoEcrit] = Field(default_factory=list, max_length=10)

    @model_validator(mode="after")
    def _pas_vide(self) -> Self:
        if not self.renfo and all(e.echauffement for e in self.exercices):
            raise ValueError("Garde au moins un exercice, ou supprime la séance.")
        return self


class ChangementDemande(BaseModel):
    """Décaler, modifier, abandonner ou retirer une séance prévue, ou annuler le dernier changement."""

    model_config = champs_facultatifs("contenu")

    action: Literal["deplacer", "modifier", "abandonner", "retirer", "annuler"]
    au: dt.date | None = Field(default=None, description="Le nouveau jour, pour « deplacer »")
    contenu: ContenuVoulu | None = Field(default=None, description="Ce qu'on fera, pour « modifier »")
    confirme: bool = Field(default=False, description="Vrai : les avertissements ont été lus")


class ChangementFait(BaseModel):
    applique: bool  # faux : rien n'est enregistré, il faut confirmer
    avertissements: list[str] = Field(default_factory=list)


class ChangementLu(BaseModel):
    """Une ligne du journal d'une séance prévue."""

    action: Literal["deplacer", "modifier", "abandonner", "retirer"]
    du: dt.date | None
    au: dt.date | None
    fait_le: dt.datetime
    annule: bool


class SeanceChangee(BaseModel):
    """Où en est une séance prévue qu'on a décalée, modifiée, abandonnée ou retirée."""

    model_config = champs_facultatifs("modifiee", "retiree")

    rang_modele: int
    abandonnee: bool
    retiree: bool = False  # abandonnée, et plus écrite sur le calendrier
    modifiee: bool = False  # ses exercices ne sont plus ceux du programme
    prevue_le: dt.date | None  # la date écrite dans le programme
    journal: list[ChangementLu]


class BlocModifie(BaseModel):
    nom: str | None = Field(default=None, min_length=1, max_length=120)
    objectifs_ids: list[int] | None = Field(
        default=None, max_length=10, description="Tous les objectifs visés, un par mouvement ; [] : aucun"
    )
    fin: dt.date | None = None
    rouvrir: bool = Field(default=False, description="Annule la clôture du bloc")


class SeanceFaiteDuBloc(BaseModel):
    rang_modele: int
    seance_id: int
    date: dt.date


class BlocLu(BaseModel):
    model_config = champs_facultatifs(
        "objectifs_crees",
        "objectifs_retrouves",
        "faites",
        "adaptations",
        "changements",
        "fin_prevue",
        "remplacee_le",
    )

    id: int
    nom: str
    type: TypeBloc
    cycles: int
    seances: list[SeanceDuProgramme]
    debut: dt.date
    fin: dt.date | None
    objectifs_ids: list[int]
    seances_realisees: int
    seances_total: int
    actif: bool
    faites: list[SeanceFaiteDuBloc] = Field(default_factory=list)
    changements: list[SeanceChangee] = Field(default_factory=list)
    fin_prevue: dt.date | None = None  # le jour de la dernière séance datée
    remplacee_le: dt.datetime | None = None  # un import a remplacé le bloc : on peut revenir en arrière
    # Ce qui change dans la suite du programme, une phrase par mouvement.
    adaptations: list[str] = Field(default_factory=list)
    # Renseignés seulement dans la réponse à l'import : les titres des objectifs créés, ou déjà là.
    objectifs_crees: list[str] = Field(default_factory=list)
    objectifs_retrouves: list[str] = Field(default_factory=list)


class Proposition(Execution):
    model_config = champs_facultatifs(
        "charge_externe",
        "part_poids_du_corps",
        "methode",
        "charge_ecrite_kg",
        "type_bloc",
        "type_seance",
        "prise",
        "duree_s",
        "pause_s",
        "repos_s",
    )

    exercice_id: int
    exercice: str
    series: int
    reps: int
    rpe_cible: float
    lest_kg: float | None  # lest, ou charge à la barre si `charge_externe`
    charge_externe: bool = False
    part_poids_du_corps: float = 1.0  # les pompes n'en soulèvent qu'une partie : pour compter les kilos
    methode: Methode | None = None
    charge_ecrite_kg: float | None = None  # celle du programme, si l'appli l'a adaptée
    # Seulement pour une ligne venue d'un autre bloc prévu le même jour.
    type_bloc: TypeBloc | None = None
    type_seance: TypeSeance | None = None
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


class ExercicePrevuLu(Execution):
    model_config = champs_facultatifs("methode", "charge_ecrite_kg", "prise", "duree_s", "pause_s", "repos_s")

    methode: Methode | None = None
    charge_ecrite_kg: float | None = None  # celle du programme, si l'appli l'a adaptée
    exercice_id: int
    series: int
    reps: int
    rpe_cible: float | None
    charge_kg: float | None


class RenfoPrevu(BaseModel):
    model_config = champs_facultatifs("reps", "pause_s", "repos_s")

    exercice_id: int
    exercice: str
    series: int
    reps: int | None = None
    pause_s: int | None = None
    repos_s: int | None = None


class PalierPrevu(Execution):
    """Un échauffement, à part du travail : le palier d'une montée en charge, ou du renfo léger."""

    model_config = champs_facultatifs("methode", "renfo", "prise", "duree_s", "pause_s", "repos_s")

    exercice_id: int
    exercice: str
    series: int
    reps: int | None  # None : renfo dont le programme ne dit que le nombre de séries
    methode: Methode | None = None
    renfo: bool = False  # montré seulement : il ne se note pas série par série
    charge_kg: float | None  # None : au ressenti
    charge_externe: bool


class SeancePrevue(BaseModel):
    """Une séance programmée, datée, pas encore faite."""

    model_config = champs_facultatifs(
        "renfo", "echauffement", "adaptations", "statut", "prevue_le", "journal", "modifiee"
    )

    bloc_id: int
    bloc_nom: str
    rang_modele: int
    # Le jour où la montrer. Dans le passé seulement si elle est à rattraper ou abandonnée.
    date: dt.date
    date_fin: dt.date | None
    titre: str
    type_seance: TypeSeance
    consigne: str | None
    echauffement: list[PalierPrevu] = Field(default_factory=list)
    exercices: list[ExercicePrevuLu]
    adaptations: list[str] = Field(default_factory=list)  # pourquoi les charges ne sont pas celles écrites
    renfo: list[RenfoPrevu] = Field(default_factory=list)
    statut: Literal["prevue", "a_rattraper", "abandonnee"] = "prevue"
    prevue_le: dt.date | None = None  # la date écrite dans le programme, si la séance a été décalée
    modifiee: bool = False  # ses exercices ont été changés pour ce jour-là
    journal: list[ChangementLu] = Field(default_factory=list)


class SeanceSupprimee(BaseModel):
    """Une séance qui n'est plus sur le calendrier et qu'on peut y remettre."""

    titre: str
    date: dt.date
    type_seance: TypeSeance
    supprimee_le: dt.datetime
    # Faite : sa clé. Prévue : sa place dans son programme.
    seance_id: int | None = None
    bloc_id: int | None = None
    rang_modele: int | None = None


class SeanceEnRetard(BaseModel):
    """Une séance dont le jour est passé, ni faite, ni décalée, ni abandonnée."""

    bloc_id: int
    rang_modele: int
    titre: str
    date: dt.date


class SeanceReunie(BaseModel):
    """La séance qu'un bloc prévoyait, réunie avec celle d'un autre bloc le même jour."""

    bloc: AvancementBloc
    nom: str | None


class SeanceDuJour(BaseModel):
    model_config = champs_facultatifs(
        "consigne", "type_seance", "renfo", "echauffement", "prevue_le", "a_rattraper", "reunies"
    )

    bloc: AvancementBloc | None
    nom: str | None
    consigne: str | None = None
    type_seance: TypeSeance | None = None
    poids: PoidsUtilise | None
    echauffement: list[PalierPrevu] = Field(default_factory=list)
    propositions: list[Proposition]
    renfo: list[RenfoPrevu] = Field(default_factory=list)
    message: str | None = None
    forme: FormeDuJour | None = None
    prevue_le: dt.date | None = None  # son jour, s'il n'est pas aujourd'hui
    a_rattraper: list[SeanceEnRetard] = Field(default_factory=list)
    # Deux blocs ou plus prévoient ce jour : les séances qui composent celle-ci, `bloc` en tête.
    reunies: list[SeanceReunie] = Field(default_factory=list)

    @model_validator(mode="after")
    def _coherence(self) -> Self:
        if self.bloc is None and self.propositions:
            raise ValueError("Pas de propositions sans bloc actif.")
        return self
