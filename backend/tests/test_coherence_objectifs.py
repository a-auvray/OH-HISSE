"""Progression d'un objectif, balayée du départ à bien au-delà de la cible (suite de `test_coherence`)."""

import datetime as dt
from itertools import product

import pytest
from sqlmodel import Session

from app.models import Objectif, Utilisateur
from app.schemas.objectifs import Progression
from app.schemas.streetlifting import PointEvolution
from app.services import objectifs, streetlifting

JOUR = dt.date(2026, 12, 22)


def point(jours_avant: int, maximum: float) -> PointEvolution:
    return PointEvolution(
        seance_id=1,
        date=JOUR - dt.timedelta(days=jours_avant),
        e1rm_total_kg=77 + maximum,
        e1rm_lest_kg=maximum,
        tonnage_kg=0,
        series=1,
        reps=1,
        rpe_moyen=9,
        poids_du_corps_kg=77,
        charge_max_kg=maximum,
        charge_externe=False,
    )


def progression(
    monkeypatch: pytest.MonkeyPatch, points: list[PointEvolution], depart: float | None, cible: float
) -> Progression:
    monkeypatch.setattr(streetlifting, "evolution", lambda *_: points)
    objectif = Objectif(
        utilisateur_id=1,
        titre="Traction",
        type="force",
        exercice_id=1,
        valeur_cible_kg=cible,
        date_cible=JOUR,
        depart_kg=depart,
    )
    lue = objectifs.progression(
        Session(), Utilisateur(email="moi@oh-hisse.fr", nom_affiche="Moi"), objectif, JOUR
    )
    assert lue is not None
    return lue


def test_la_progression_monte_avec_le_max_et_reste_entre_0_et_100(monkeypatch: pytest.MonkeyPatch) -> None:
    for depart, cible in product((None, 0, 20, 40, 60), (10, 40, 50, 80)):
        lues = [
            progression(monkeypatch, [point(20, 30), point(1, m)], depart, cible) for m in range(0, 101, 5)
        ]
        parts = [p.pourcentage for p in lues]
        assert parts == sorted(parts)
        assert all(0 <= part <= 100 for part in parts)
        assert all(p.pourcentage == 100 for p in lues if p.cible_atteinte)


@pytest.mark.xfail(strict=True, reason="écart 12 : un objectif atteint ne l'est plus quatre semaines après")
def test_un_objectif_atteint_le_reste(monkeypatch: pytest.MonkeyPatch) -> None:
    assert progression(monkeypatch, [point(27, 50), point(1, 46)], 40, 50).cible_atteinte
    assert progression(monkeypatch, [point(29, 50), point(1, 46)], 40, 50).cible_atteinte
