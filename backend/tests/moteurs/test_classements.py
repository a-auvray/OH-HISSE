"""Saisons et scores : équité entre gabarits, progression, et rien pour le danger en mer."""

import datetime as dt

import pytest

from app.moteurs.classements import (
    points,
    saison_de,
    saison_precedente,
    scores,
    statistiques_de_saison,
)
from app.moteurs.succes import Histoire, SeanceFaite, SerieFaite, SortieFaite

T4 = saison_de(dt.date(2026, 12, 8))


def seance(jour: dt.date, lest: float = 20, poids: float = 75, slug: str = "traction") -> SeanceFaite:
    return SeanceFaite(jour, (SerieFaite(slug, False, 1, lest, 10),), poids)


def _trois_semaines(lests: list[float]) -> tuple[SeanceFaite, ...]:
    return tuple(seance(T4.debut + dt.timedelta(days=7 * i), lest=lest) for i, lest in enumerate(lests))


def stats(**champs: object) -> dict[str, float]:
    histoire = Histoire(aujourdhui=T4.fin, inscrit_le=dt.date(2026, 1, 1), **champs)  # type: ignore[arg-type]
    return statistiques_de_saison(histoire, T4)


@pytest.mark.parametrize(
    ("jour", "nom", "debut", "fin"),
    [
        (dt.date(2026, 1, 1), "2026-T1", dt.date(2026, 1, 1), dt.date(2026, 3, 31)),
        (dt.date(2026, 6, 30), "2026-T2", dt.date(2026, 4, 1), dt.date(2026, 6, 30)),
        (dt.date(2026, 12, 31), "2026-T4", dt.date(2026, 10, 1), dt.date(2026, 12, 31)),
    ],
)
def test_une_saison_est_un_trimestre(jour: dt.date, nom: str, debut: dt.date, fin: dt.date) -> None:
    saison = saison_de(jour)
    assert (saison.nom, saison.debut, saison.fin) == (nom, debut, fin)


def test_la_saison_precedente_traverse_l_annee() -> None:
    assert saison_precedente(saison_de(dt.date(2027, 1, 15))).nom == "2026-T4"


def test_cent_points_au_seuil_elite_du_poids_de_reference() -> None:
    # Élite aux tractions : +0,75 × 75 kg = 56,25 kg.
    faits = stats(seances=(seance(T4.debut, lest=56.25),))
    assert scores(faits, T4.nom).force == pytest.approx(100, abs=0.1)


def test_a_rapport_egal_le_plus_lourd_a_un_peu_plus_de_points() -> None:
    leger = scores(stats(seances=(seance(T4.debut, lest=0.5 * 65, poids=65),)), T4.nom).force
    lourd = scores(stats(seances=(seance(T4.debut, lest=0.5 * 95, poids=95),)), T4.nom).force
    assert leger is not None and lourd is not None
    assert leger < lourd < leger * 1.2


def test_la_force_additionne_les_deux_meilleurs_mouvements() -> None:
    jour = T4.debut
    une = scores(stats(seances=(seance(jour, lest=30),)), T4.nom).force
    trois = stats(
        seances=(seance(jour, lest=30), seance(jour, lest=30, slug="dips"), seance(jour, lest=2, slug="dips"))
    )
    assert une is not None
    assert scores(trois, T4.nom).force == pytest.approx(
        une + points(30 / 75**0.67, "dips", reperes_femmes=False), abs=0.1
    )


def test_la_progression_part_des_trois_mois_precedents() -> None:
    avant = seance(T4.debut - dt.timedelta(days=10), lest=40)
    pendant = tuple(seance(T4.debut + dt.timedelta(days=7 * i), lest=44) for i in range(3))

    assert scores(stats(seances=(avant, *pendant)), T4.nom).progression == pytest.approx(10, abs=0.1)
    assert scores(stats(seances=(avant, *pendant[:2])), T4.nom).progression is None  # trop peu de séances


def test_un_nouveau_venu_progresse_depuis_sa_premiere_seance() -> None:
    saison = tuple(
        seance(T4.debut + dt.timedelta(days=7 * i), lest=lest) for i, lest in enumerate([20, 22, 24])
    )
    assert scores(stats(seances=saison), T4.nom).progression == pytest.approx(20, abs=0.1)


def test_un_gain_invraisemblable_est_plafonne() -> None:
    saison = tuple(
        seance(T4.debut + dt.timedelta(days=7 * i), lest=lest) for i, lest in enumerate([2, 20, 40])
    )
    assert scores(stats(seances=saison), T4.nom).progression == 50


def test_en_mer_seules_les_sorties_au_vert_et_dans_les_temps_comptent() -> None:
    def nage(jours: int, niveau: str = "vert", duree: int = 20) -> SortieFaite:
        return SortieFaite(
            T4.debut + dt.timedelta(days=jours),
            "nage",
            duree,
            niveau,
            distance_m=1000,
            eau_c=12,
            conseille_min=25,
        )

    faits = stats(
        sorties=(nage(0), nage(7), nage(14, niveau="rouge"), nage(21, niveau="noir"), nage(28, duree=60))
    )
    lus = scores(faits, T4.nom)

    assert lus.semaines_en_mer == 3  # le rouge et le noir n'ouvrent pas de semaine
    assert lus.km == 2  # ni la sortie trop longue ne donne de distance


def test_le_score_se_refait_a_la_main() -> None:
    lu = scores(stats(seances=(seance(T4.debut, lest=40, poids=80),)), T4.nom)

    detail = lu.detail[0]
    assert (detail.mouvement, detail.charge_kg, detail.poids_kg, detail.compte) == ("traction", 40, 80, True)
    # 100 × (40 ÷ 80^0,67) ÷ (0,75 × 75^0,33)
    a_la_main = 100 * (40 / 80**0.67) / (0.75 * 75**0.33)
    assert detail.points == pytest.approx(a_la_main, abs=0.05)
    assert lu.force == pytest.approx(a_la_main, abs=0.05)


def test_rien_a_classer() -> None:
    assert scores({}, T4.nom) == scores(stats(), T4.nom)
    assert scores({}, T4.nom).force is None
