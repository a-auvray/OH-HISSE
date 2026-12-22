"""Titres, types et consignes, sur les séances réellement saisies et programmées."""

import datetime as dt

import pytest

from app.moteurs.seances import Ligne, Montee, lire_consigne, lire_montee, resumer

DEBUT = dt.date(2026, 12, 7)


def faites(slug: str, nom: str, series: int, reps: int, charge: float, **extra: object) -> list[Ligne]:
    return [Ligne(slug, nom, reps, charge=charge, **extra) for _ in range(series)]  # type: ignore[arg-type]


def test_une_serie_lestee_courte_est_une_seance_de_force_sans_suffixe() -> None:
    resume = resumer(faites("traction", "Traction lestée", 3, 5, 22))

    assert (resume.titre, resume.type_seance) == ("Traction 3×5", "force")


def test_sans_lest_le_titre_dit_pdc() -> None:
    resume = resumer(faites("traction", "Traction lestée", 5, 5, 0))

    assert (resume.titre, resume.type_seance) == ("Traction 5×5 PDC", "poids_de_corps")


def test_sans_lest_reste_du_poids_du_corps_meme_saisi_en_force() -> None:
    assert resumer(faites("traction", "T", 5, 5, 0, module="force")).type_seance == "poids_de_corps"


def test_six_repetitions_et_plus_a_la_charge_font_du_volume() -> None:
    resume = resumer(faites("traction", "Traction lestée", 3, 8, 12.5))

    assert (resume.titre, resume.type_seance) == ("Traction 3×8", "volume")


def test_un_seul_exercice_de_force_fait_une_seance_de_force() -> None:
    lignes = faites("dips", "Dips lestés", 4, 10, 20) + faites("traction", "Traction lestée", 3, 3, 30)

    resume = resumer(lignes)

    assert resume.type_seance == "force"
    assert resume.titre == "Traction 3×3 + Dips 4×10"


def test_des_formats_differents_s_additionnent() -> None:
    lignes = faites("traction", "T", 3, 3, 32.5) + faites("traction", "T", 1, 1, 37.5)

    assert resumer(lignes).titre == "Traction 3×3 + 1×1"


def test_le_back_off_ne_change_ni_le_format_ni_le_type() -> None:
    lignes = faites("developpe-couche", "D", 1, 3, 100) + faites(
        "developpe-couche", "D", 3, 8, 90, backoff=True
    )

    resume = resumer(lignes)

    assert (resume.titre, resume.type_seance) == ("Développé 1×3 · back-off", "force")


def test_au_dela_de_deux_exercices_le_titre_reste_court() -> None:
    lignes = (
        faites("traction-pdc", "Traction poids de corps", 5, 5, 0)
        + faites("pompes", "Pompes", 4, 12, 0)
        + faites("squat-pdc", "Squat poids de corps", 3, 15, 0)
    )

    assert resumer(lignes).titre == "Traction 5×5 PDC + Pompes 4×12 +1"


def test_une_seance_de_renfo_seul() -> None:
    assert resumer([], renfo=["Curl", "Squat"]).titre == "Renfo : Curl, Squat"


def test_une_ligne_de_programme_garde_sa_plage_de_series() -> None:
    ligne = Ligne("traction", "T", 1, series=4, series_max=5)

    assert resumer([ligne]).titre == "Traction 4–5×1"


# --- Le bloc réellement importé ------------------------------------------------------

PROGRAMME = [
    (
        "1 — Mar. 8 ou mer. 9 déc. | Salle | LOURD pronation : 4 clusters de 3×1 @ 30 kg",
        (dt.date(2026, 12, 8), dt.date(2026, 12, 9), "force", 30.0),
    ),
    (
        "2 — Ven. 11 déc. | Maison | VOLUME supination : 4×6 @ 12,5 kg, pause 1 s",
        (dt.date(2026, 12, 11), None, "volume", 12.5),
    ),
    (
        "3 — 14-20 déc. | Pologne | PDC explosif pronation : 4×3, montée rapide",
        (dt.date(2026, 12, 14), dt.date(2026, 12, 20), "poids_de_corps", 0.0),
    ),
    (
        "4 — 14-20 déc. | Pologne | VOLUME PDC supination : 3×6, sans lest",
        (dt.date(2026, 12, 14), dt.date(2026, 12, 20), "poids_de_corps", 0.0),
    ),
    (
        "7 — Lun. 28 déc. | Salle | ACTIVATION : 3 singles @ 30 kg, 15 min max",
        (dt.date(2026, 12, 28), None, "force", 30.0),
    ),
    (
        "8 — Sam. 2 janv. | Salle | TEST 1RM : montée 30x3, 37.5, 42.5, 45",
        (dt.date(2027, 1, 2), None, "test", None),
    ),
]


@pytest.mark.parametrize(("texte", "attendu"), PROGRAMME, ids=[t[:1] for t, _ in PROGRAMME])
def test_la_consigne_dit_la_date_le_type_et_la_charge(texte: str, attendu: tuple[object, ...]) -> None:
    lue = lire_consigne(texte, DEBUT)

    assert (lue.date, lue.date_fin, lue.type_seance, lue.charge) == attendu


def test_rien_n_est_devine_quand_rien_n_est_ecrit() -> None:
    lue = lire_consigne("A — Tirage", DEBUT)

    assert (lue.date, lue.date_fin, lue.type_seance, lue.charge) == (None, None, None, None)


def test_un_numero_de_seance_n_est_pas_une_date() -> None:
    assert lire_consigne("3 clusters de 3×1 @ 32,5 kg", DEBUT).date is None


def test_chaque_charge_ecrite_va_a_sa_ligne() -> None:
    texte = "5 — Lun. 21 déc. | Salle | LOURD : 3 clusters de 3×1 @ 32,5 kg, puis 1 single @ 37,5 kg"

    assert lire_consigne(texte, DEBUT).charges == (32.5, 37.5)


# --- Test 1RM --------------------------------------------------------------------------


@pytest.mark.parametrize("texte", ["TEST 1RM traction", "Test max", "Sam. 2 janv. : test", "test de max PDC"])
def test_un_test_est_un_type_a_part(texte: str) -> None:
    assert lire_consigne(texte, DEBUT).type_seance == "test"


@pytest.mark.parametrize(
    ("texte", "attendu"),
    [
        ("LOURD : 3×3 à 85 % du 1RM", "force"),
        ("Pic : singles", "force"),
        ("Test de reps au poids du corps", "poids_de_corps"),
        ("Test max reps pompes", None),
        ("Protestation", None),
    ],
)
def test_parler_du_1rm_n_est_pas_le_tester(texte: str, attendu: str | None) -> None:
    assert lire_consigne(texte, DEBUT).type_seance == attendu


@pytest.mark.parametrize(
    ("texte", "attendu"),
    [
        (
            "TEST 1RM : montée 30x3, 37.5, 42.5, 45, puis 47.5 / 50 si fluide",
            Montee(((30, 3), (37.5, 1), (42.5, 1), (45, 1)), (47.5, 50)),
        ),
        ("montée : 3×30 kg, 37,5 kg, 42,5 kg puis 47,5", Montee(((30, 3), (37.5, 1), (42.5, 1)), (47.5,))),
        (
            "échauffement en charge 20x5 → 30x3 → 40, puis 45 ou 47.5",
            Montee(((20, 5), (30, 3), (40, 1)), (45, 47.5)),
        ),
        # Le repos n'est pas une tentative, et sans charge écrite on n'en invente pas.
        ("montée 30x3, 40, puis 5 min de repos", Montee(((30, 3), (40, 1)), ())),
        ("montée 30, 40", Montee(((30, 1), (40, 1)), ())),
        ("PDC explosif : 4×3, montée rapide, descente 2 s", None),
        ("TEST 1RM à 47.5", None),
    ],
)
def test_la_montee_en_charge_se_separe_de_la_tentative(texte: str, attendu: Montee | None) -> None:
    assert lire_montee(texte) == attendu


def test_le_titre_d_un_test_dit_ce_qui_est_teste_pas_la_montee() -> None:
    paliers = [
        Ligne("traction", "T", 3, charge=30, montee=True),
        Ligne("traction", "T", 1, charge=45, montee=True),
    ]
    tentative = Ligne("traction", "T", 1, charge=47.5)

    prevu = resumer([*paliers, tentative], type_impose="test")
    sans_montee = resumer([Ligne("traction", "T", 1, series=4, series_max=5)], type_impose="test")

    assert (prevu.titre, prevu.type_seance) == ("Test 1RM Traction", "test")
    assert sans_montee.titre == "Test 1RM Traction"


def test_un_test_fait_garde_son_titre_avec_le_reste_de_la_seance() -> None:
    lignes = [
        Ligne("traction", "T", 3, charge=30, module="test", montee=True),
        Ligne("traction", "T", 1, charge=47.5, module="test"),
        *faites("dips", "Dips", 3, 8, 10),
    ]

    resume = resumer(lignes)

    assert (resume.titre, resume.type_seance) == ("Test 1RM Traction + Dips 3×8", "test")


def test_deux_mouvements_testes() -> None:
    lignes = [
        Ligne("traction", "T", 1, charge=45, module="test"),
        Ligne("dips", "D", 1, charge=60, module="test"),
    ]

    assert resumer(lignes).titre == "Test 1RM Traction + Dips"
