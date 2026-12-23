"""Les scénarios du brief du 22/12/2026, à rejouer à chaque changement de l'algorithme."""

import datetime as dt

import pytest

from app.moteurs.adaptation import (
    Demande,
    Mesure,
    SeanceFaite,
    Suite,
    adapter_charge,
    capacite_cluster,
    charger_regles,
    expliquer,
    expliquer_surveillance,
    niveau_actuel,
    reviser,
    suivre,
)
from app.moteurs.autoregulation import baisse_apres_coupure
from app.moteurs.rpe import Serie

DEBUT = dt.date(2026, 12, 1)
PDC = 77.0
PREVU = Demande(5, 8, 20)


def jour(n: int) -> dt.date:
    return DEBUT + dt.timedelta(days=n)


def fait(
    n: int,
    rpe: float | None,
    lest: float = 20,
    *,
    demande: Demande = PREVU,
    pdc: float = PDC,
    echec: bool = False,
    reps: int | None = None,
    repos: int | None = 4,
) -> SeanceFaite:
    serie = Serie(reps if reps is not None else demande.reps, lest, rpe, echec)
    return SeanceFaite(jour(n), pdc, ((serie, demande),) * 3, repos)


# --- Une mauvaise séance ne fait pas une tendance ----------------------------------------


def test_une_mauvaise_seance_puis_retour_a_la_normale() -> None:
    apres_une = suivre([fait(0, 8), fait(4, 10)])
    ensuite = suivre([fait(0, 8), fait(4, 10), fait(8, 8), fait(12, 8)])

    assert (apres_une.facteur, ensuite.facteur) == (1.0, 1.0)
    assert expliquer(apres_une) is None
    assert expliquer_surveillance(apres_une) == (
        "Séance du 5/12 plus dure que prévu : une seule ne suffit pas, le programme ne change pas"
    )
    assert expliquer_surveillance(ensuite) is None


def test_plusieurs_seances_ratees_d_affilee_baissent_par_paliers() -> None:
    # La personne met toujours la charge écrite, sans suivre la baisse : elle rate à chaque fois.
    rates = [fait(4 * n, None, echec=True, reps=3) for n in range(8)]
    facteurs = [suivre(rates[: n + 1]).facteur for n in range(8)]

    assert facteurs[0] == 1.0
    assert facteurs[1] == pytest.approx(0.95)
    assert facteurs[2] == facteurs[1]  # une seule séance depuis la baisse
    assert facteurs[3] == pytest.approx(0.95**2)
    # La charge demandée a rejoint ce que la personne sait faire : inutile de descendre encore.
    assert facteurs[-1] == facteurs[3]


def test_jamais_plus_de_quinze_pour_cent_en_tout() -> None:
    tres_dures = [fait(4 * n, None, echec=True, reps=1) for n in range(12)]
    assert suivre(tres_dures).facteur == pytest.approx(0.85)


def test_apres_la_baisse_une_charge_bien_supportee_ne_bouge_plus() -> None:
    dures = [fait(0, 10), fait(4, 10)]
    suite = suivre(dures)
    allegee = adapter_charge(20, PDC, suite.facteur, 1.25)
    tenue = suivre([*dures, *(fait(8 + 4 * n, 8, allegee) for n in range(4))])

    assert allegee == 15
    assert tenue.facteur == suite.facteur
    assert (
        expliquer(tenue) == "5 % de moins que ton programme : 2 séances plus dures que prévu (1/12 et 5/12)"
    )


def test_plus_facile_que_prevu_fait_monter_moins_vite_que_ca_ne_descend() -> None:
    faciles = [fait(0, 6.5), fait(4, 6.5)]

    assert suivre(faciles[:1]).facteur == 1.0
    suite = suivre(faciles)
    assert suite.facteur == pytest.approx(1.025)
    assert "2,5 % de plus que ton programme : 2 séances plus faciles" in (expliquer(suite) or "")


def test_une_seance_dure_parmi_des_faciles_ne_fait_rien_monter() -> None:
    assert suivre([fait(0, 6.5), fait(4, 10), fait(8, 6.5)]).facteur == 1.0


def test_une_remontee_partielle_se_dit_sans_se_contredire() -> None:
    dures = [fait(0, 10), fait(4, 10)]
    remontee = suivre([*dures, fait(8, 6.5, 15), fait(12, 6.5, 15)])

    assert 0.95 < remontee.facteur < 1
    assert (expliquer(remontee) or "").startswith("La charge remonte à 2,6 % de moins que ton programme")


def test_un_retour_au_niveau_du_programme_ne_dit_plus_rien() -> None:
    faciles = [fait(0, 6.5), fait(4, 6.5)]
    # Un peu plus dur que demandé, deux fois : on revient presque exactement au programme.
    redescente = suivre([*faciles, fait(8, 9, 20), fait(12, 9, 20)])
    assert redescente.facteur < 1.025
    assert expliquer(Suite(facteur=1.0, decision=redescente.decision)) is None


def test_deux_seances_dures_trop_eloignees_ne_font_pas_une_tendance() -> None:
    assert suivre([fait(0, 10), fait(30, 10)]).facteur == 1.0


# --- Le sommeil, la récupération, le ressenti --------------------------------------------


def test_une_mauvaise_nuit_isolee_ne_change_rien() -> None:
    nuit = {jour(4): "après une nuit de 4 h"}
    suite = suivre([fait(0, 8), fait(4, 10), fait(8, 8)], attenuante=nuit.get)
    surveillee = suivre([fait(0, 8), fait(4, 10)], attenuante=nuit.get)

    assert suite.facteur == 1.0
    assert "plus dure que prévu, après une nuit de 4 h :" in (expliquer_surveillance(surveillee) or "")


def test_deux_seances_dures_apres_deux_mauvaises_nuits_ne_suffisent_pas() -> None:
    assert suivre([fait(0, 10), fait(4, 10)], attenuante=lambda _: "nuit courte").facteur == 1.0
    # Trois d'affilée : ce n'est plus seulement le sommeil.
    trois = [fait(0, 10), fait(4, 10), fait(8, 10)]
    assert suivre(trois, attenuante=lambda _: "nuit courte").facteur == pytest.approx(0.95)


def test_une_seule_nuit_courte_n_efface_pas_une_vraie_tendance() -> None:
    nuit = {jour(4): "après une nuit de 4 h"}
    assert suivre([fait(0, 10), fait(4, 10)], attenuante=nuit.get).facteur == pytest.approx(0.95)


# --- Le poids du corps -------------------------------------------------------------------


def test_perdre_puis_reprendre_du_poids_ne_change_rien_si_l_effort_est_le_bon() -> None:
    poids = [77, 75, 72, 70, 72, 75, 77]
    assert suivre([fait(4 * n, 8, pdc=p) for n, p in enumerate(poids)]).facteur == 1.0


def test_l_effort_compte_quel_que_soit_le_poids() -> None:
    assert suivre([fait(4 * n, 10, pdc=p) for n, p in enumerate((77, 74))]).facteur == pytest.approx(0.95)


# --- La coupure --------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("jours", "baisse"),
    [(None, 0), (13, 0), (14, 0.025), (27, 0.025), (28, 0.05), (56, 0.10), (181, 0.10), (182, 0.15)],
)
def test_la_reprise_est_plus_legere_apres_une_coupure(jours: int | None, baisse: float) -> None:
    assert baisse_apres_coupure(jours) == baisse


def test_deux_semaines_de_coupure_ne_comptent_que_pour_la_reprise() -> None:
    # Reprise 2,5 % plus bas, à l'effort visé : le programme reprend ensuite son cours.
    reprise = fait(18, 8, 17.5, repos=14)
    assert suivre([fait(0, 8), fait(4, 8), reprise, fait(22, 8)]).facteur == 1.0
    # Mettre tout de suite la charge écrite, à l'effort visé, est plutôt bon signe : rien ne baisse.
    assert suivre([fait(0, 8), fait(18, 8, repos=18)]).facteur == 1.0


# --- Ce qui n'apprend rien ---------------------------------------------------------------


def test_les_seances_legeres_ou_sans_rpe_ne_sont_pas_jugees() -> None:
    legere = Demande(5, 6, 15)
    assert suivre([fait(0, 6, 15, demande=legere)]).jugements == ()
    assert suivre([fait(0, None)]).jugements == ()
    # Prévue légère mais faite dure : ça, ça compte.
    assert suivre([fait(0, 9, 15, demande=legere)]).jugements[0].dure
    # Au-delà de la table (16 répétitions possibles), rien à en tirer.
    assert suivre([fait(0, 8, demande=Demande(20, 8, 5))]).jugements == ()


def test_une_charge_calculee_par_l_appli_se_compare_a_elle_meme() -> None:
    calculee = Demande(5, 8, 15, calculee=True)
    dures = [fait(0, 10), fait(4, 10)]
    assert suivre([*dures, fait(8, 8, 15, demande=calculee)]).jugements[-1].ecart == pytest.approx(0)


def test_adapter_garde_la_charge_ecrite_et_ne_descend_pas_sous_zero() -> None:
    assert adapter_charge(12.3, PDC, 1.0, 1.25) == 12.3
    assert adapter_charge(2.5, PDC, 0.85, 1.25) == 0


# --- L'historique réel, du 1er au 21 décembre --------------------------------------------


def _cluster(date: dt.date, demande: Demande, pdc: float, *series: Serie) -> SeanceFaite:
    return SeanceFaite(date, pdc, tuple((s, demande) for s in series), 4)


def _historique() -> list[SeanceFaite]:
    trois = Serie(3, 30, 9, methode="cluster")
    rate = Serie(3, 30, 10, True, "cluster")
    return [
        _cluster(dt.date(2026, 12, 8), Demande(3, 7, 30), 77, trois),
        _cluster(
            dt.date(2026, 12, 12),
            Demande(6, 7.5, 12.5),
            77,
            Serie(6, 12.5, 7.5),
            *(Serie(6, 12.5, 8),) * 3,
        ),
        _cluster(dt.date(2026, 12, 21), Demande(3, 7.5, 32.5), 76.85, rate, rate, rate),
    ]


def test_l_historique_reel_ne_bouge_qu_au_21_decembre() -> None:
    seances = _historique()

    assert suivre(seances[:1], "traction").facteur == 1.0
    assert suivre(seances[:2], "traction").facteur == 1.0
    suite = suivre(seances, "traction")
    assert [round(j.ecart, 3) for j in suite.jugements] == [-0.062, -0.011, -0.099]
    assert suite.facteur == pytest.approx(0.95)
    assert (
        expliquer(suite) == "5 % de moins que ton programme : 2 séances plus dures que prévu (8/12 et 21/12)"
    )


# --- L'objectif --------------------------------------------------------------------------

AUJOURD_HUI = dt.date(2026, 12, 22)
TEST = dt.date(2027, 1, 2)
MESURES = [Mesure(dt.date(2026, 12, 1), 120.8), Mesure(dt.date(2026, 12, 12), 114.3)]


def test_l_objectif_reel_descend_avec_la_tendance() -> None:
    dur = capacite_cluster(Serie(3, 30, 10, True, "cluster"), 76.85, "traction", charger_regles())
    assert dur == pytest.approx(115.9, abs=0.05)
    revision = reviser(
        121.85, "baisse", MESURES, [Mesure(dt.date(2026, 12, 21), dur or 0)], AUJOURD_HUI, TEST
    )

    assert revision is not None
    assert revision.niveau_total_kg == pytest.approx(115.9, abs=0.05)
    assert revision.cible_total_kg == pytest.approx(116.8, abs=0.05)


def test_le_niveau_dit_de_quoi_il_est_fait() -> None:
    cluster = Mesure(dt.date(2026, 12, 21), 115.9)
    plafonne = niveau_actuel(MESURES, [cluster], AUJOURD_HUI)
    assert plafonne is not None
    assert (plafonne.total_kg, plafonne.mesures, plafonne.plafond) == (115.9, tuple(MESURES), cluster)

    # Un cluster au-dessus de la moyenne ne plafonne rien : on ne le cite pas.
    libre = niveau_actuel(MESURES, [Mesure(cluster.date, 130)], AUJOURD_HUI)
    assert libre is not None and libre.plafond is None
    assert libre.total_kg == pytest.approx(117.55)

    seul = niveau_actuel([], [cluster], AUJOURD_HUI)
    assert seul is not None and (seul.total_kg, seul.mesures) == (115.9, ())
    assert niveau_actuel([], [], AUJOURD_HUI) is None


def test_un_cluster_ancien_ne_plafonne_pas_une_mesure_plus_recente() -> None:
    revision = reviser(121.85, "baisse", MESURES, [Mesure(dt.date(2026, 12, 8), 90)], AUJOURD_HUI, TEST)
    assert revision is not None and revision.niveau_total_kg == pytest.approx(117.55)


def test_l_objectif_reste_borne_et_ne_monte_pas_pour_rien() -> None:
    fort, faible = [Mesure(AUJOURD_HUI, 150)], [Mesure(AUJOURD_HUI, 80)]
    haut, bas = (
        reviser(120, "hausse", fort, [], AUJOURD_HUI, TEST),
        reviser(120, "baisse", faible, [], AUJOURD_HUI, TEST),
    )
    assert haut is not None and haut.cible_total_kg == pytest.approx(126)
    assert bas is not None and bas.cible_total_kg == pytest.approx(108)
    # Un kilo de mieux ne change pas un objectif ; ni une tendance contraire à ce que dit le niveau.
    assert reviser(120, "hausse", [Mesure(AUJOURD_HUI, 120.5)], [], AUJOURD_HUI, TEST) is None
    assert reviser(120, "baisse", fort, [], AUJOURD_HUI, TEST) is None
    # Rien de mesuré, ou une échéance passée : on n'invente pas.
    assert reviser(120, "baisse", [], [], AUJOURD_HUI, TEST) is None
    assert reviser(120, "baisse", faible, [], AUJOURD_HUI, dt.date(2026, 12, 1)) is None


def test_un_cluster_facile_ou_une_serie_normale_ne_plafonnent_rien() -> None:
    regles = charger_regles()
    assert capacite_cluster(Serie(3, 30, 8, methode="cluster"), PDC, "traction", regles) is None
    assert capacite_cluster(Serie(3, 30, 10), PDC, "traction", regles) is None
