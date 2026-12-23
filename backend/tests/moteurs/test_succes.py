"""Les conditions des succès, une limite à la fois."""

import datetime as dt
from collections import Counter

import pytest

from app.moteurs.succes import (
    Histoire,
    SeanceFaite,
    SerieFaite,
    SortieFaite,
    catalogue,
    force_prouvee,
    nouveaux,
    statistiques,
)

J = dt.date(2026, 11, 2)  # un lundi


def jour(n: int) -> dt.date:
    return J + dt.timedelta(days=n)


def serie(
    slug: str = "traction", reps: int = 5, lest: float = 20, rpe: float | None = 8, **autre: object
) -> SerieFaite:
    externe = slug in ("developpe-couche", "souleve-de-terre")
    return SerieFaite(slug, externe, reps, lest, rpe, **autre)  # type: ignore[arg-type]


def seance(n: int, *series: SerieFaite, poids: float | None = 80) -> SeanceFaite:
    return SeanceFaite(jour(n), series or (serie(),), poids)


def sortie(n: int, **champs: object) -> SortieFaite:
    base: dict[str, object] = {"type": "nage", "duree_min": 20, "niveau": "vert", "eau_c": 16.0}
    return SortieFaite(jour(n), **{**base, **champs})  # type: ignore[arg-type]


def stats(**champs: object) -> dict[str, float]:
    return statistiques(Histoire(aujourdhui=jour(100), inscrit_le=J, **champs))  # type: ignore[arg-type]


def obtenus(statistiques_: dict[str, float]) -> set[str]:
    return {s.id for s in nouveaux(catalogue(), statistiques_, set())}


# --- Le catalogue ------------------------------------------------------------------------------


def test_le_catalogue_est_coherent() -> None:
    ids = [s.id for s in catalogue()]
    assert len(ids) == len(set(ids)) >= 50
    # Une faute de frappe dans `stat` rendrait un succès impossible à obtenir, sans erreur.
    assert {s.stat for s in catalogue()} <= set(stats())


def test_chaque_categorie_a_ses_succes() -> None:
    par_categorie = Counter(s.categorie for s in catalogue())
    assert min(par_categorie[c] for c in ("streetlifting", "marine", "vie_courante", "objectifs")) >= 4


def test_un_succes_obtenu_ne_l_est_pas_deux_fois() -> None:
    premiere = {"seances": 1.0}
    assert [s.id for s in nouveaux(catalogue(), premiere, set())] == ["sl_premiere"]
    assert nouveaux(catalogue(), premiere, {"sl_premiere"}) == []


def test_rien_en_mer_ne_recompense_le_danger() -> None:
    """Au rouge ou au noir, aucune sortie ne débloque autre chose que le fait d'être sorti."""
    dangereuses = tuple(
        sortie(n, niveau=niveau, vent_kmh=25, vagues_m=0.7, eau_c=11, distance_m=5000, duree_min=5)
        for n, niveau in enumerate(["rouge", "noir"])
    )
    gagnes = {i for i in obtenus(stats(sorties=dangereuses)) if i.startswith("ma_")}
    assert gagnes == {"ma_premiere"}


# --- Force -------------------------------------------------------------------------------------


@pytest.mark.parametrize(("lest", "attendu"), [(64.75, False), (65, True)])
def test_soixante_cinq_kilos_de_lest_souleves(lest: float, attendu: bool) -> None:
    faits = stats(seances=(seance(0, serie(reps=1, lest=lest, rpe=None)),))
    assert ("sl_traction_65" in obtenus(faits)) is attendu


def test_une_negative_ne_prouve_aucune_force_mais_un_cluster_en_prouve_une() -> None:
    assert force_prouvee(serie("traction", 3, 60, 9, methode="negative"), 77) is None
    assert force_prouvee(serie("traction", 3, 30, 9, methode="cluster"), 77) == 30


def test_un_1rm_estime_ne_valide_aucun_palier() -> None:
    # 80 kg de corps + 40 kg, 5 reps à RPE 8 : 1RM estimé +68 kg, mais seuls 40 kg ont été soulevés.
    faits = stats(seances=(seance(0, serie(reps=5, lest=40, rpe=8)),))

    assert faits["lest_traction_kg"] == 40
    assert "sl_traction_35" in obtenus(faits)
    assert "sl_traction_50" not in obtenus(faits)


@pytest.mark.parametrize(
    ("champs", "obtenu"),
    [
        ({"eau_c": 7.5, "niveau": "rouge", "duree_min": 5, "conseille_min": 5}, True),
        ({"eau_c": 7.5, "niveau": "rouge", "duree_min": 6, "conseille_min": 5}, False),  # trop long
        ({"eau_c": 7.5, "niveau": "rouge", "duree_min": 5, "conseille_min": 5, "vent_kmh": 35}, False),
        ({"eau_c": 4.5, "niveau": "noir", "duree_min": 1, "conseille_min": 1}, False),
        ({"eau_c": 7.5, "niveau": "noir", "duree_min": 5, "conseille_min": 5}, False),
    ],
)
def test_sous_les_8_degres_seulement_dans_le_temps_conseille(champs: dict[str, object], obtenu: bool) -> None:
    assert ("ma_sous_8" in obtenus(stats(sorties=(sortie(0, **champs),)))) is obtenu


def test_une_serie_de_back_off_ne_donne_pas_de_1rm() -> None:
    faits = stats(seances=(seance(0, serie(reps=5, lest=40, rpe=9, type_serie="backoff")),))
    assert faits["lest_traction_kg"] == 40


def test_sans_pesee_seul_ce_qui_est_souleve_compte() -> None:
    faits = stats(seances=(seance(0, serie(reps=5, lest=40, rpe=9), poids=None),))
    assert faits["lest_traction_kg"] == 40


def test_la_charge_externe_n_a_pas_besoin_de_pesee() -> None:
    faits = stats(seances=(seance(0, serie("developpe-couche", reps=1, lest=100, rpe=10), poids=None),))
    assert faits["developpe_kg"] == 100
    assert "sl_developpe_100" in obtenus(faits)
    assert "sl_developpe_poids" not in obtenus(faits)  # le rapport au poids, lui, en a besoin


def test_une_serie_ratee_a_zero_repetition_ne_prouve_rien() -> None:
    faits = stats(seances=(seance(0, serie(reps=0, lest=200, rpe=None, echec=True)),))
    assert faits.get("lest_traction_kg", 0) == 0


def test_un_record_suppose_une_seance_precedente() -> None:
    premier = stats(seances=(seance(0, serie(lest=20)),))
    mieux = stats(seances=(seance(0, serie(lest=20)), seance(7, serie(lest=25))))

    assert premier["records"] == 0
    assert mieux["records"] == 1


# --- Régularité --------------------------------------------------------------------------------


def test_quatre_semaines_a_deux_seances() -> None:
    quatre = tuple(seance(7 * s + d) for s in range(4) for d in (0, 3))
    trouee = quatre[:2] + quatre[4:]  # la deuxième semaine manque

    assert stats(seances=quatre)["semaines_assidues"] == 4
    assert stats(seances=trouee)["semaines_assidues"] == 2


def test_le_retour_apres_quatre_semaines() -> None:
    assert stats(seances=(seance(0), seance(27)))["retours"] == 0
    assert stats(seances=(seance(0), seance(28)))["retours"] == 1


def test_dans_le_mille_demande_quatre_series_prevues_et_tenues() -> None:
    tenue = serie(rpe=8, reps=5, reps_prevues=5, rpe_cible=8)
    assert stats(seances=(seance(0, *[tenue] * 4),))["seances_dans_le_mille"] == 1
    assert stats(seances=(seance(0, *[tenue] * 3),))["seances_dans_le_mille"] == 0
    ratee = serie(rpe=9, reps=5, reps_prevues=5, rpe_cible=8)
    assert stats(seances=(seance(0, *[tenue] * 3, ratee),))["seances_dans_le_mille"] == 0


# --- Mer, vie courante, ancienneté -------------------------------------------------------------


def test_eau_fraiche_sans_depasser_le_temps_conseille() -> None:
    a_l_heure = stats(sorties=(sortie(0, eau_c=12, duree_min=25, conseille_min=25),))
    trop_longue = stats(sorties=(sortie(0, eau_c=12, duree_min=26, conseille_min=25),))
    glacee = stats(sorties=(sortie(0, eau_c=9.9, duree_min=5, conseille_min=10),))

    assert a_l_heure["sorties_eau_fraiche"] == 1
    assert trop_longue["sorties_eau_fraiche"] == 0
    assert glacee["sorties_eau_fraiche"] == 0


def test_la_tempete_est_comptee_a_part_et_secrete() -> None:
    faits = stats(sorties=(sortie(0, niveau="noir", tempete=True),))

    assert "tr_tempete" in obtenus(faits)
    secret = next(s for s in catalogue() if s.id == "tr_tempete")
    assert secret.affichage == "secret"


def test_nuits_et_semaine_complete() -> None:
    nuits = tuple((jour(n), 7.0) for n in range(7))
    complete = stats(nuits=nuits, pesees=(jour(0),), seances=(seance(1), seance(3)), sorties=(sortie(5),))

    assert complete["bonnes_nuits_de_suite"] == 7
    assert complete["semaines_completes"] == 1
    assert complete["jours_terre_et_mer"] == 0


@pytest.mark.parametrize(("rang", "attendu"), [(1, 1), (20, 1), (21, 0), (None, 0)])
def test_pionnier(rang: int | None, attendu: int) -> None:
    assert stats(rang_inscription=rang)["pionnier"] == attendu
