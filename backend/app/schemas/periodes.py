"""Périodes coloriées sur le calendrier."""

import datetime as dt
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Couleur = Literal["turquoise", "ocre", "rose", "lavande", "terre", "ardoise"]
JOURS_MAX = 366


class PeriodeEcrite(BaseModel):
    debut: dt.date
    fin: dt.date
    libelle: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    couleur: Couleur = "turquoise"

    @model_validator(mode="after")
    def _dates(self) -> Self:
        if self.fin < self.debut:
            raise ValueError("Le dernier jour est avant le premier.")
        if (self.fin - self.debut).days >= JOURS_MAX:
            raise ValueError("Une période dure un an au plus.")
        return self


class PeriodeLue(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(description="Identifiant de la période")
    debut: dt.date
    fin: dt.date
    libelle: str
    couleur: Couleur
