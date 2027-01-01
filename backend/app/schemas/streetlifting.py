"""Ce que l'API reçoit et renvoie pour le Streetlifting."""

import datetime as dt
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, BaseModel, Field, model_validator

from app.moteurs.seances import Menton, Methode, NatureSerie, Prise, TypeSeance
from app.schemas.commun import champs_facultatifs


def _demi_point(rpe: float | None) -> float | None:
    if rpe is not None and (rpe * 2) % 1:
        raise ValueError("Le RPE se note par demi-points (7, 7,5, 8…).")
    return rpe


Rpe = Annotated[float, Field(ge=6, le=10), AfterValidator(_demi_point)]


# Un maintien, une pause et un repos : des secondes entières, dans des bornes larges.
Duree = Annotated[int, Field(ge=1, le=600)]
Pause = Annotated[int, Field(ge=0, le=60)]
Repos = Annotated[int, Field(ge=0, le=1800)]
TypeSerie = Literal["travail", "backoff", "montee"]
Categorie = Literal["principal", "renfo", "poids_de_corps"]
Module = Literal["test", "force", "volume", "poids_de_corps"]


class ExerciceLu(BaseModel):
    model_config = champs_facultatifs("part_poids_du_corps")

    id: int
    slug: str
    nom: str
    categorie: Categorie = "principal"
    charge_externe: bool = False
    part_poids_du_corps: float = 1.0  # les pompes n'en soulèvent qu'une partie : pour compter les kilos


class SerieEcrite(BaseModel):
    model_config = champs_facultatifs("prises", "duree_s", "duree_prevue_s", "pause_s", "menton")

    exercice_id: int
    reps: int = Field(ge=0, le=100)
    lest_kg: float = Field(default=0, ge=0, le=600)  # lest, ou charge à la barre
    rpe: Rpe | None = None
    echec: bool = False
    prise: Prise | None = None
    prises: list[Prise | None] | None = Field(
        default=None, description="Cluster : la prise de chaque répétition, dans l'ordre"
    )
    type_serie: TypeSerie = "travail"
    module: Module | None = None  # module de saisie ; vide : séance libre ou antérieure
    methode: Methode | None = None  # cluster, échelle… ; vide : série normale
    duree_s: Duree | None = Field(default=None, description="Maintien : les secondes tenues")
    duree_prevue_s: Duree | None = None
    pause_s: Pause | None = Field(default=None, description="Pause tenue à chaque répétition, en secondes")
    menton: Menton | None = Field(default=None, description="Tractions : le menton passe-t-il la barre ?")
    reps_prevues: int | None = Field(default=None, ge=0, le=100)
    lest_prevu_kg: float | None = Field(default=None, ge=0, le=600)
    rpe_cible: Rpe | None = None

    @model_validator(mode="after")
    def _maintien_en_secondes(self) -> Self:
        """Un maintien se compte en secondes, tout le reste en répétitions : jamais les deux."""
        if self.methode == "maintien":
            if self.duree_s is None:
                raise ValueError("Un maintien se note en secondes tenues.")
            self.reps, self.reps_prevues = 0, None
        else:
            self.duree_s = self.duree_prevue_s = None
        return self

    @model_validator(mode="after")
    def _une_prise_par_repetition(self) -> Self:
        if self.prises is None:
            return self
        if self.methode != "cluster":
            raise ValueError("La prise se précise répétition par répétition dans un cluster seulement.")
        if len(self.prises) != self.reps:
            raise ValueError(f"{len(self.prises)} prises pour {self.reps} répétitions.")
        # Une seule prise pour tout le cluster : elle s'écrit comme pour une série normale.
        if len(set(self.prises)) <= 1:
            self.prise = self.prises[0] if self.prises else self.prise
            self.prises = None
        else:
            self.prise = None
        return self


class RenfoEcrit(BaseModel):
    """Un exercice de renfo : seul le nombre de séries est saisi."""

    exercice_id: int
    series: int = Field(ge=1, le=20)


class RenfoLu(RenfoEcrit):
    id: int


class SeanceEcrite(BaseModel):
    model_config = champs_facultatifs("hors_programme")

    date: dt.date
    nom: str | None = Field(default=None, max_length=120)
    ressenti: int | None = Field(default=None, ge=1, le=10)
    note: str | None = Field(default=None, max_length=2000)
    bloc_id: int | None = None
    rang_modele: int | None = Field(default=None, ge=0)
    hors_programme: bool = Field(
        default=False, description="Vrai : l'appli ne la reconnaît pas comme une séance prévue"
    )
    series: list[SerieEcrite] = Field(default_factory=list, max_length=80)
    renfo: list[RenfoEcrit] = Field(default_factory=list, max_length=10)

    @model_validator(mode="after")
    def _au_moins_un_travail(self) -> Self:
        if not self.series and not self.renfo:
            raise ValueError("Une séance contient au moins une série ou un exercice de renfo.")
        if self.hors_programme and self.bloc_id is not None:
            raise ValueError("Une séance est rattachée au programme, ou hors programme, pas les deux.")
        return self


class SeanceRetouchee(BaseModel):
    """Changer la date d'une séance faite, la supprimer ou la rétablir, sans toucher à ce qui y est noté."""

    date: dt.date | None = None
    supprimee: bool | None = Field(default=None, description="Vrai : la supprimer ; faux : la rétablir")


class SerieLue(SerieEcrite):
    id: int
    ordre: int

    @model_validator(mode="after")
    def _maintien_en_secondes(self) -> Self:
        """Ce qui est en base se relit toujours, même un maintien dont les secondes manquent."""
        return self


class Record(BaseModel):
    """1RM estimé d'un exercice sur une séance."""

    model_config = champs_facultatifs("charge_externe")

    exercice_id: int
    e1rm_lest_kg: float
    e1rm_total_kg: float
    # Vrai : la charge est la barre seule (« lest » = total, sans poids du corps).
    charge_externe: bool = False


class ImpactMuscle(BaseModel):
    """Ce que la séance a coûté à un muscle, en séries-équivalentes (1 = une série à l'échec de 10 reps)."""

    code: str
    nom: str
    series_equivalentes: float


class SeanceReconnue(BaseModel):
    """La séance du programme à laquelle correspond une séance faite."""

    bloc_id: int
    bloc: str
    rang_modele: int
    titre: str
    date: dt.date | None  # le jour prévu
    date_fin: dt.date | None
    automatique: bool  # reconnue par l'appli, sinon choisie par l'utilisateur


class SeanceLue(BaseModel):
    model_config = champs_facultatifs("impact", "titre", "type_seance", "hors_programme", "programme")

    id: int
    date: dt.date
    nom: str | None
    ressenti: int | None
    note: str | None
    bloc_id: int | None
    rang_modele: int | None
    hors_programme: bool = False
    programme: SeanceReconnue | None = None
    series: list[SerieLue]
    renfo: list[RenfoLu]
    poids_du_corps_kg: float | None
    poids_a_jour: bool
    records: list[Record]
    titre: str = "Séance"  # calculé : « Traction 5×5 PDC »
    type_seance: TypeSeance = "volume"
    impact: list[ImpactMuscle] = Field(default_factory=list)  # du muscle le plus sollicité au moins sollicité


class PointNature(BaseModel):
    """La part d'une séance faite dans une même nature de travail : la seule qui se compare à une autre."""

    nature: NatureSerie
    format: str  # « 3×5 », « 3×3 cluster »
    charge_max_kg: float | None  # la plus lourde réellement soulevée ; None : tout a été raté
    rpe_moyen: float | None


class PointEvolution(BaseModel):
    """Une séance vue par un exercice, pour les graphiques d'évolution."""

    model_config = champs_facultatifs("charge_externe", "charge_max_kg", "natures")

    seance_id: int
    date: dt.date
    e1rm_lest_kg: float | None
    e1rm_total_kg: float | None
    tonnage_kg: float
    series: int
    reps: int
    rpe_moyen: float | None
    poids_du_corps_kg: float | None
    charge_max_kg: float | None = None  # la plus lourde réellement soulevée (lest, ou barre)
    charge_externe: bool = False
    # Une séance peut mêler un cluster et du volume : chaque nature a sa charge et son RPE.
    natures: list[PointNature] = []


class MaintienFait(BaseModel):
    """Un maintien chronométré : pour comparer les prises entre elles, à charge lisible."""

    model_config = champs_facultatifs("duree_prevue_s")

    seance_id: int
    date: dt.date
    duree_s: int
    duree_prevue_s: int | None = None
    lest_kg: float
    prise: Prise | None
    rpe: float | None


class MentonDeSeance(BaseModel):
    """Le passage du menton sur les séries d'une séance où il a été noté."""

    seance_id: int
    date: dt.date
    oui: int
    limite: int
    non: int
    charge_passee_kg: float | None  # la plus lourde où le menton est passé franchement


class SuiviTechnique(BaseModel):
    maintiens: list[MaintienFait]  # du plus ancien au plus récent
    mentons: list[MentonDeSeance]


class ChargeFaite(BaseModel):
    """Une charge vraiment soulevée : rien d'estimé ici."""

    model_config = champs_facultatifs("methode")

    charge_kg: float  # lest, ou charge à la barre
    reps: int
    rpe: float | None
    date: dt.date
    # Cluster, échelle… : les répétitions n'ont pas été enchaînées. Vide : série classique.
    methode: Methode | None = None


class ChargeSoulevee(ChargeFaite):
    seance_id: int
    bloc: str | None  # le programme de la séance ; None : hors programme


class MaxReel(BaseModel):
    """Les max d'un mouvement faits sur une vraie répétition unique, jamais calculés."""

    model_config = champs_facultatifs("plus_lourde_coupee")

    exercice_id: int
    exercice: str
    charge_externe: bool
    actuel: ChargeSoulevee | None  # None : jamais une répétition unique
    precedents: list[ChargeSoulevee]  # les max battus depuis, du plus récent au plus ancien
    plus_lourde: ChargeSoulevee | None  # une série classique (répétitions enchaînées), plus lourde que le max
    # Plus lourd encore, mais avec des pauses (cluster…) : montré à part, avec sa méthode.
    plus_lourde_coupee: ChargeSoulevee | None = None


class ReelSouleve(BaseModel):
    """Le plus lourd soulevé, montré à côté du calcul : la série classique, et le cluster à part."""

    model_config = champs_facultatifs("reel_methode", "reel_coupee")

    reel_methode: Methode | None = None  # rempli seulement si aucune série classique n'existe
    reel_coupee: ChargeFaite | None = None  # plus lourd, mais avec des pauses entre les répétitions


class SansMax(ReelSouleve):
    """Des séries existent, mais aucune ne mesure un max : seul le réel est montré, sans estimation."""

    charge_externe: bool
    reel_kg: float  # la charge la plus lourde réellement soulevée
    reel_reps: int
    reel_date: dt.date
    effort_max: int  # au-delà (répétitions faites + en réserve), une série ne mesure plus un max
    rpe_min: float


class SerieDuMax(BaseModel):
    """Le calcul du max sur une série."""

    reps: int
    lest_kg: float  # lest accroché, ou charge sur la barre
    rpe: float
    en_reserve: float
    effort: float
    charge_soulevee_kg: float
    pourcentage: float  # 0 à 100
    total_kg: float  # 1RM sur la charge soulevée
    max_kg: float  # le même, tel qu'affiché


class MaxExplique(ReelSouleve):
    """Le max estimé actuel d'un exercice, avec le calcul qui y mène."""

    date: dt.date
    charge_externe: bool  # vrai : barre seule ; faux : poids du corps + lest
    poids_du_corps_kg: float | None
    series: list[SerieDuMax]  # celles dont le max est la moyenne
    mesure: bool  # vrai : une répétition à la limite, donc un max réel et non une estimation
    max_kg: float  # tel qu'affiché : lest, ou barre
    bas_kg: float
    haut_kg: float
    fiabilite: Literal["bonne", "moyenne", "faible"]
    courbe: Literal["developpe", "generale"]
    # Vrai pour le soulevé de terre : les formules à répétitions le sous-estiment en général.
    sous_estime: bool
    # Ce qui a réellement été fait, à côté de l'estimation.
    seances_mesurees: int  # séances qui ont permis une estimation
    reel_kg: float  # la charge la plus lourde réellement soulevée
    reel_reps: int
    reel_date: dt.date
    single_kg: float | None  # meilleure répétition unique, la seule vraie mesure d'un max
