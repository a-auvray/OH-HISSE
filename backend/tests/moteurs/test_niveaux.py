"""Points d'expérience, niveaux et rangs de force."""

import datetime as dt

import pytest

from app.moteurs.niveaux import (
    experience_d_activite,
    experience_des_succes,
    niveau_de,
    rangs,
    regles,
    seuil_du_niveau,
)
from app.moteurs.succes import Histoire, SeanceFaite, SerieFaite, SortieFaite, catalogue, statistiques

J = dt.date(2026, 11, 2)  # un lundi


def jour(n: int) -> dt.date:
    return J + dt.timedelta(days=n)


def serie(lest: float = 20, rpe: float | None = 7) -> SerieFaite:
    return SerieFaite("traction", False, 5, lest, rpe)


def seance(n: int, *series: SerieFaite) -> SeanceFaite:
    return SeanceFaite(jour(n), series or (serie(),), 80)


def histoire(**champs: object) -> Histoire:
    return Histoire(aujourdhui=jour(100), inscrit_le=J, **champs)  # type: ignore[arg-type]


def sortie(n: int, niveau: str) -> SortieFaite:
    return SortieFaite(jour(n), "baignade", 20, niveau)


# --- Expérience --------------------------------------------------------------------------------


def test_une_seance_et_ses_series_notees() -> None:
    quatre = histoire(seances=(seance(0, *[serie()] * 4),))
    # 40 la séance, 4 × 2 les séries notées, 20 la semaine active.
    assert experience_d_activite(quatre) == 68


def test_deux_seances_le_meme_jour_ne_comptent_qu_une_fois() -> None:
    deux = histoire(seances=(seance(0, *[serie()] * 8), seance(0, *[serie()] * 8)))
    assert experience_d_activite(deux) == 40 + 20 + 20


def test_sortir_au_noir_ne_rapporte_que_d_avoir_ete_actif() -> None:
    gain = {n: experience_d_activite(histoire(sorties=(sortie(0, n),))) for n in ("vert", "rouge", "noir")}
    assert gain == {"vert": 50, "rouge": 30, "noir": 20}
    assert experience_d_activite(histoire(sorties=(sortie(0, "vert"), sortie(0, "vert")))) == 50


def test_la_semaine_est_plafonnee() -> None:
    chargee = histoire(
        seances=tuple(seance(n, *[serie()] * 10) for n in range(7)),
        sorties=tuple(sortie(n, "vert") for n in range(7)),
        nuits=tuple((jour(n), 8.0) for n in range(7)),
    )
    assert experience_d_activite(chargee) == regles()["experience"]["plafond_semaine"]


def test_la_pesee_compte_une_fois_par_semaine() -> None:
    assert experience_d_activite(histoire(pesees=(jour(0), jour(1), jour(7)))) == 2 * (10 + 20)


def test_les_succes_secrets_ne_rapportent_rien() -> None:
    secret = [s for s in catalogue() if s.affichage == "secret"]
    assert secret
    assert experience_des_succes(secret) == 0
    assert experience_des_succes([s for s in catalogue() if s.id == "sl_traction_80"]) == 300


# --- Niveaux -----------------------------------------------------------------------------------


def test_les_seuils_montent_toujours() -> None:
    assert [seuil_du_niveau(n) for n in (1, 2, 5, 10)] == [0, 50, 528, 2095]
    assert all(seuil_du_niveau(n + 1) > seuil_du_niveau(n) for n in range(1, 60))


@pytest.mark.parametrize(
    ("points", "niveau", "titre"),
    [(0, 1, "Mousse"), (49, 1, "Mousse"), (50, 2, "Mousse"), (528, 5, "Matelot"), (2095, 10, "Gabier")],
)
def test_niveau_et_titre(points: int, niveau: int, titre: str) -> None:
    lu = niveau_de(points)
    assert (lu.niveau, lu.titre) == (niveau, titre)
    assert lu.debut <= points < lu.suivant


# --- Rangs -------------------------------------------------------------------------------------


def traction(**champs: float) -> tuple[str | None, str | None, float | None]:
    stats = {"lest_traction_kg": 20.0, "lest_traction_sur_poids": 0.25, "poids_actuel_kg": 80.0, **champs}
    rang = rangs(stats)[0]
    return rang.rang, rang.prochain, rang.manque_kg


def test_le_rang_et_ce_qui_manque_pour_le_suivant() -> None:
    # 20 kg à 80 kg de poids : 0,25, Initié ; Confirmé à 0,50 soit 40 kg.
    assert traction() == ("Initié", "Confirmé", 20.0)


def test_le_manque_est_arrondi_au_disque_au_dessus() -> None:
    assert traction(poids_actuel_kg=81.0)[2] == 21.25


def test_au_sommet_il_ne_manque_rien() -> None:
    assert traction(lest_traction_sur_poids=1.25) == ("Légende", None, None)


def test_sans_mesure_pas_de_rang() -> None:
    assert [r.rang for r in rangs({})] == [None] * 4


def test_les_reperes_femmes_abaissent_les_seuils() -> None:
    stats = {"lest_traction_sur_poids": 0.37, "lest_traction_kg": 22.0, "poids_actuel_kg": 60.0}
    assert rangs(stats)[0].rang == "Initié"
    assert rangs(stats, reperes_femmes=True)[0].rang == "Confirmé"  # 0,50 × 0,72 = 0,36


def test_chaque_mouvement_lit_des_statistiques_qui_existent() -> None:
    connues = set(statistiques(histoire()))
    for mouvement in regles()["rangs"]["mouvements"]:
        assert {f"{mouvement['stat']}_kg", f"{mouvement['stat']}_sur_poids"} <= connues
