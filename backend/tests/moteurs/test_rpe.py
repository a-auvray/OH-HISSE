import pytest

from app.moteurs.rpe import (
    Serie,
    arrondir,
    e1rm_seance,
    e1rm_total,
    en_lest,
    expliquer,
    expliquer_seance,
    mesure_un_max,
    pourcentage_1rm,
)


@pytest.mark.parametrize(
    ("reps", "rpe", "attendu"),
    [
        (1, 10, 1.0),
        (5, 8, 0.811),  # effort équivalent 7
        (7, 10, 0.811),  # même effort, même pourcentage
        (1, 9.5, 0.9775),  # demi-point : entre 100 % et 95,5 %
        (3, 8, 0.863),
        (12, 6, 0.573),  # coin de la table : effort 16
    ],
)
def test_pourcentages_de_la_table(reps: int, rpe: float, attendu: float) -> None:
    assert pourcentage_1rm(reps, rpe) == pytest.approx(attendu)


@pytest.mark.parametrize(("reps", "rpe"), [(0, 8), (13, 8), (5, 5.5), (5, 10.5), (5, 8.3)])
def test_hors_table(reps: int, rpe: float) -> None:
    assert pourcentage_1rm(reps, rpe) is None


def test_exemple_du_cahier_des_charges() -> None:
    # 75 kg, 5 reps à +20 kg, RPE 8 → 95 / 0,811 = 117,1 kg → ≈ 42 kg en lest
    total = e1rm_total(Serie(reps=5, lest_kg=20, rpe=8), poids_du_corps_kg=75)

    assert total == pytest.approx(117.14, abs=0.01)
    assert total is not None
    assert en_lest(total, 75) == pytest.approx(42.14, abs=0.01)


def test_le_lest_seul_sous_estimerait_fortement() -> None:
    # Pourquoi le CDC impose poids du corps + lest : 20 / 0,811 ≈ 24,7 kg, loin de 42 kg.
    total = e1rm_total(Serie(reps=5, lest_kg=20, rpe=8), poids_du_corps_kg=75)
    assert total is not None
    assert en_lest(total, 75) > 20 / 0.811 + 15


def test_sans_rpe_pas_d_estimation() -> None:
    assert e1rm_total(Serie(reps=5, lest_kg=20, rpe=None), 75) is None


def test_un_echec_compte_les_reps_reussies_a_rpe_10() -> None:
    echec = e1rm_total(Serie(reps=3, lest_kg=30, rpe=None, echec=True), 75)
    assert echec == pytest.approx(105 / 0.922)


def test_le_poids_du_corps_seul_compte_aussi() -> None:
    assert e1rm_total(Serie(reps=10, lest_kg=0, rpe=10), 75) == pytest.approx(75 / 0.739)


def test_le_1rm_d_une_seance_est_la_moyenne_de_ses_series() -> None:
    series = [Serie(5, 20, 7), Serie(5, 20, 8), Serie(5, 20, None)]  # la dernière, sans RPE, ne dit rien
    assert e1rm_seance(series, 75) == pytest.approx((95 / 0.786 + 95 / 0.811) / 2)
    assert e1rm_seance([Serie(5, 20, None)], 75) is None


@pytest.mark.parametrize(("kg", "attendu"), [(21.9, 22.5), (21.8, 21.25), (0.4, 0.0), (-0.7, -1.25)])
def test_arrondi_au_pas_de_lest(kg: float, attendu: float) -> None:
    assert arrondir(kg, 1.25) == attendu


def test_une_serie_trop_facile_ne_mesure_pas_le_max() -> None:
    # La séance au poids du corps à RPE 6 ne doit pas « faire baisser » le max.
    legere = [Serie(5, 0, 6.0), Serie(5, 0, None)]
    dure = [Serie(5, 22, 9.0)]

    assert e1rm_seance(legere, 77) is None
    assert e1rm_seance(legere + dure, 77) == e1rm_seance(dure, 77)


@pytest.mark.parametrize(
    ("reps", "rpe", "echec", "attendu"),
    [
        (12, 7, False, False),  # les dips du 21/12 : « valent » 15 répétitions
        (12, None, True, False),  # même à l'échec : trop long
        (10, 10, False, True),  # la limite : 10 répétitions possibles
        (8, 8, False, True),
        (8, 7.5, False, False),
        (7, 7, False, True),
        (6, 7.5, False, True),  # les tractions du 12/12
        (5, 6.5, False, False),  # assez court, mais trop loin de l'échec
    ],
)
def test_une_serie_trop_longue_ne_mesure_pas_le_max(
    reps: int, rpe: float | None, echec: bool, attendu: bool
) -> None:
    serie = Serie(reps, 15, rpe, echec)

    assert mesure_un_max(serie) is attendu
    assert (e1rm_seance([serie], 77) is not None) is attendu


def test_un_echec_compte_meme_sans_rpe() -> None:
    assert e1rm_seance([Serie(3, 20, None, echec=True)], 77) is not None


def test_le_developpe_a_sa_propre_courbe() -> None:
    # Nuzzo 2023 : environ 4 répétitions à 90 % et 8,8 à 80 %.
    assert pourcentage_1rm(4, 10, "developpe-couche") == pytest.approx(0.90)
    assert pourcentage_1rm(7, 10, "developpe-couche") == pytest.approx(0.8375)
    assert pourcentage_1rm(7, 10) == pytest.approx(0.811)  # les autres gardent la table


def test_le_max_d_une_seance_n_est_ni_la_serie_la_plus_flatteuse_ni_la_plus_lourde() -> None:
    # La séance réelle du 1er décembre : 3 × 5 à +22 kg, RPE 9 puis 8 puis 8 → 41,3, 45,1 et 45,1.
    e = expliquer_seance([Serie(5, 22, 9.0), Serie(5, 22, 8.0), Serie(5, 22, 8.0)], 77)

    assert e is not None and not e.mesure
    assert en_lest(e.e1rm_total_kg, 77) == pytest.approx(43.8, abs=0.05)
    assert [round(en_lest(s.e1rm_total_kg, 77), 1) for s in e.series] == [41.3, 45.1, 45.1]
    assert e.fiabilite == "moyenne"  # celle de la série la moins sûre


def test_un_single_a_la_limite_fait_foi_seul() -> None:
    montee = [Serie(3, 20, 7), Serie(1, 35, 9), Serie(1, 40, 10)]

    e = expliquer_seance(montee, 77)

    assert e is not None and e.mesure
    assert en_lest(e.e1rm_total_kg, 77) == 40


def test_le_max_n_est_jamais_sous_ce_qui_a_ete_souleve() -> None:
    series = [Serie(6, 0, 7), Serie(2, 40, 10)]
    assert e1rm_seance(series, 77) == pytest.approx(117)


def test_le_calcul_s_explique_etape_par_etape() -> None:
    e = expliquer(Serie(5, 22, 9.0), 77)

    assert e is not None
    assert (e.charge_soulevee_kg, e.en_reserve, e.effort) == (99, 1, 6)
    assert e.pourcentage == pytest.approx(0.837)
    assert e.e1rm_total_kg == pytest.approx(118.3, abs=0.05)
    # Un ressenti faux d'une répétition donne la fourchette.
    assert e.bas_total_kg == pytest.approx(99 / 0.863)
    assert e.haut_total_kg == pytest.approx(99 / 0.811)
    assert e.fiabilite == "bonne"


@pytest.mark.parametrize(("reps", "rpe", "attendu"), [(3, 9, "bonne"), (6, 8, "moyenne"), (10, 7, "faible")])
def test_la_fiabilite_baisse_loin_de_l_echec_et_en_longues_series(
    reps: int, rpe: float, attendu: str
) -> None:
    e = expliquer(Serie(reps, 20, rpe), 77)

    assert e is not None and e.fiabilite == attendu
