"""Quand rappeler, quand se taire. Instants donnés à l'heure de Paris."""

import datetime as dt

import pytest

from app.moteurs.rappels import (
    PARIS,
    Choix,
    Decision,
    Etat,
    Exercice,
    Faits,
    FaitsBilan,
    FaitsSeance,
    Genre,
    Occurrence,
    Reglages,
    evaluer,
    heure_du_soir,
    quand,
    report,
    reports_possibles,
    semaine_du_bilan,
    texte_bilan,
    texte_saisie,
    texte_seance,
)

JEUDI = dt.date(2026, 12, 24)
DIMANCHE = dt.date(2026, 12, 20)
TOUT = Faits(manque=("poids", "sommeil"))
RIEN = Faits()
SAISIE_SEULE = Reglages(seance=False, bilan=False)
BILAN_SEUL = Reglages(seance=False, saisie=False)


def a(heure: str, jour: dt.date = JEUDI) -> dt.datetime:
    return dt.datetime.combine(jour, dt.time.fromisoformat(heure), PARIS)


def genres(d: Decision) -> list[str]:
    return [o.genre for o in d.dus]


def decider(
    instant: dt.datetime,
    faits: Faits = TOUT,
    reglages: Reglages | None = None,
    etats: dict[Genre, Etat] | None = None,
) -> Decision:
    return evaluer(reglages or SAISIE_SEULE, faits, etats or {}, instant)


# --- La plage horaire --------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("heure", "attendu"),
    [
        ("00:10", []),
        ("07:59", []),
        ("08:00", ["saisie"]),
        ("20:59", ["saisie"]),
        ("21:00", []),
        ("23:59", []),
    ],
)
def test_jamais_hors_de_la_plage(heure: str, attendu: list[str]) -> None:
    assert genres(decider(a(heure))) == attendu


def test_avant_l_heure_du_rappel_on_se_tait_meme_dans_la_plage() -> None:
    reglages = Reglages(saisie_heure=dt.time(10), seance=False, bilan=False)

    d = decider(a("09:00"), reglages=reglages)

    assert (d.dus, d.prochain) == ((), a("10:00"))


def test_tout_est_note_pas_de_rappel() -> None:
    d = decider(a("10:00"), faits=RIEN)

    assert (d.dus, d.a_signaler, d.prochain) == ((), False, a("08:00", dt.date(2026, 12, 25)))


def test_ordinateur_allume_tard_le_rappel_manque_passe_une_fois() -> None:
    d = decider(a("17:30"))
    assert (genres(d), d.a_signaler) == (["saisie"], True)

    montre: dict[Genre, Etat] = {"saisie": Etat(JEUDI, montre_le=a("17:30"))}
    ensuite = decider(a("17:40"), etats=montre)
    assert (genres(ensuite), ensuite.a_signaler) == (["saisie"], False)


def test_le_lendemain_c_est_un_nouveau_rappel() -> None:
    hier: dict[Genre, Etat] = {"saisie": Etat(JEUDI, montre_le=a("08:00"), vu=True)}

    d = decider(a("08:00", dt.date(2026, 12, 25)), etats=hier)

    assert (genres(d), d.a_signaler) == (["saisie"], True)


def test_une_heure_repoussee_apres_coup_se_signale_de_nouveau() -> None:
    """Montré à 8 h, puis l'heure est mise à 15 h : c'est un nouveau rendez-vous."""
    reglages = Reglages(saisie_heure=dt.time(15), seance=False, bilan=False)
    etats: dict[Genre, Etat] = {"saisie": Etat(JEUDI, montre_le=a("08:00"))}

    assert decider(a("14:00"), reglages=reglages, etats=etats).prochain == a("15:00")
    assert decider(a("15:00"), reglages=reglages, etats=etats).a_signaler
    etats = {"saisie": Etat(JEUDI, montre_le=a("15:00"))}
    assert not decider(a("15:10"), reglages=reglages, etats=etats).a_signaler


def test_c_est_vu_fait_taire_pour_la_journee() -> None:
    assert decider(a("12:00"), etats={"saisie": Etat(JEUDI, vu=True)}).dus == ()


def test_un_rappel_affiche_se_retire_a_la_fin_de_la_plage() -> None:
    assert decider(a("20:00")).prochain == a("21:00")


def test_tout_est_eteint() -> None:
    reglages = Reglages(saisie=False, seance=False, bilan=False)
    assert decider(a("12:00", DIMANCHE), reglages=reglages).dus == ()


# --- Reporter ----------------------------------------------------------------------------------


@pytest.mark.parametrize(("choix", "retour"), [("30min", "10:30"), ("1h", "11:00"), ("soir", "19:00")])
def test_reporter_revient_au_bon_moment_et_se_signale_de_nouveau(choix: Choix, retour: str) -> None:
    moment = report(choix, SAISIE_SEULE, a("10:00"))
    etats: dict[Genre, Etat] = {"saisie": Etat(JEUDI, montre_le=a("10:00"), reporte_a=moment)}

    pendant = decider(a("10:10"), etats=etats)
    revenu = decider(a(retour), etats=etats)

    assert moment == a(retour)
    assert (pendant.dus, pendant.prochain) == ((), a(retour))
    assert (genres(revenu), revenu.a_signaler) == (["saisie"], True)


def test_ce_soir_quand_c_est_deja_le_soir_veut_dire_dans_une_heure() -> None:
    assert report("soir", SAISIE_SEULE, a("19:00")) == a("20:00")
    assert report("soir", SAISIE_SEULE, a("19:40")) == a("20:40")


def test_le_soir_reste_dans_une_plage_qui_finit_tot() -> None:
    assert heure_du_soir(Reglages(fin=dt.time(18))) == dt.time(17)
    assert heure_du_soir(Reglages(debut=dt.time(8), fin=dt.time(8, 30))) == dt.time(8)
    assert heure_du_soir(Reglages(debut=dt.time(0), fin=dt.time(0, 30))) == dt.time(0)


def test_un_report_au_dela_de_la_plage_ne_revient_pas_aujourd_hui() -> None:
    etats: dict[Genre, Etat] = {
        "saisie": Etat(JEUDI, montre_le=a("20:45"), reporte_a=report("30min", SAISIE_SEULE, a("20:45")))
    }

    assert decider(a("20:59"), etats=etats).dus == ()
    assert decider(a("21:15"), etats=etats).dus == ()
    assert quand(Occurrence("saisie", JEUDI, JEUDI), SAISIE_SEULE, etats["saisie"], a("20:45")) is None


def test_le_bilan_reporte_trop_tard_revient_le_lendemain_matin() -> None:
    lundi = DIMANCHE + dt.timedelta(days=1)
    etats: dict[Genre, Etat] = {
        "bilan": Etat(DIMANCHE, montre_le=a("20:45", DIMANCHE), reporte_a=a("21:15", DIMANCHE))
    }

    d = decider(a("08:00", lundi), RIEN, BILAN_SEUL, etats)

    assert (genres(d), d.a_signaler) == (["bilan"], True)


def test_on_ne_propose_que_les_reports_tenables() -> None:
    def proposes(heure: str) -> list[str]:
        d = decider(a(heure))
        return [c for c, _ in reports_possibles(d.dus, SAISIE_SEULE, a(heure))]

    assert proposes("08:00") == ["30min", "1h", "soir"]
    assert proposes("19:10") == ["30min", "1h"]  # c'est déjà le soir
    assert proposes("20:00") == ["30min"]  # 21 h : trop tard
    assert proposes("20:45") == []


# --- Une seule notification --------------------------------------------------------------------


def test_plusieurs_rappels_dus_font_une_seule_decision() -> None:
    reglages = Reglages(bilan_heure=dt.time(8))
    faits = Faits(("poids",), seances=((DIMANCHE, DIMANCHE),))

    d = decider(a("09:00", DIMANCHE), faits, reglages)

    assert genres(d) == ["seance", "saisie", "bilan"]


def test_un_rappel_reporte_ne_retient_pas_le_suivant() -> None:
    reglages = Reglages(seance_heure=dt.time(9), bilan=False)
    etats: dict[Genre, Etat] = {"saisie": Etat(JEUDI, montre_le=a("08:00"), reporte_a=a("19:00"))}

    d = decider(a("09:00"), Faits(("poids",), ((JEUDI, JEUDI),)), reglages, etats)

    assert genres(d) == ["seance"]


# --- La séance ---------------------------------------------------------------------------------


def test_la_seance_ne_se_rappelle_que_son_jour() -> None:
    reglages = Reglages(saisie=False, bilan=False)
    demain = JEUDI + dt.timedelta(days=1)

    assert genres(decider(a("09:00"), Faits(seances=((JEUDI, JEUDI),)), reglages)) == ["seance"]
    assert decider(a("09:00"), Faits(seances=((demain, demain),)), reglages).dus == ()
    # Deux programmes le même jour : un seul rappel.
    deux = Faits(seances=((JEUDI, JEUDI), (JEUDI, JEUDI)))
    assert genres(decider(a("09:00"), deux, reglages)) == ["seance"]


def test_une_seance_sur_plusieurs_jours_se_rappelle_le_premier_et_le_dernier() -> None:
    reglages = Reglages(saisie=False, bilan=False)
    plage = Faits(seances=((dt.date(2026, 12, 14), dt.date(2026, 12, 20)),))

    rappeles = [j for j in range(14, 21) if decider(a("09:00", dt.date(2026, 12, j)), plage, reglages).dus]

    assert rappeles == [14, 20]


# --- Le bilan ----------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("jour", "heure", "du"),
    [
        (19, "19:00", False),  # samedi
        (20, "18:59", False),
        (20, "19:00", True),
        (21, "08:00", True),  # manqué dimanche : encore là le lundi…
        (21, "21:00", False),
        (22, "10:00", False),  # … mais pas le mardi
    ],
)
def test_le_bilan_vient_le_dimanche_soir_et_attend_un_jour(jour: int, heure: str, du: bool) -> None:
    d = decider(a(heure, dt.date(2026, 12, jour)), RIEN, BILAN_SEUL)
    assert genres(d) == (["bilan"] if du else [])


@pytest.mark.parametrize(
    ("jour", "lundi"),
    [
        (dt.date(2026, 12, 20), dt.date(2026, 12, 14)),  # dimanche : la semaine qui se termine
        (dt.date(2026, 12, 21), dt.date(2026, 12, 14)),  # lundi : la même
        (dt.date(2026, 12, 26), dt.date(2026, 12, 14)),  # samedi : la dernière semaine finie
        (dt.date(2027, 1, 3), dt.date(2026, 12, 28)),  # à cheval sur deux années
    ],
)
def test_la_semaine_resumee_va_du_lundi_au_dimanche(jour: dt.date, lundi: dt.date) -> None:
    assert semaine_du_bilan(jour) == lundi


# --- Changement d'heure ------------------------------------------------------------------------


def test_reporter_a_travers_le_changement_d_heure_compte_de_vraies_minutes() -> None:
    nuit = Reglages(debut=dt.time(0), fin=dt.time(23), saisie_heure=dt.time(0), seance=False, bilan=False)
    ete = dt.date(2027, 3, 28)  # à 2 h il est 3 h
    assert report("30min", nuit, a("01:45", ete)) == a("03:15", ete)
    hiver = dt.date(2026, 10, 25)  # à 3 h il est 2 h : 2 h 30 existe deux fois
    premier = dt.datetime(2026, 10, 25, 2, 30, tzinfo=PARIS)
    assert report("1h", nuit, premier) - premier.astimezone(dt.UTC) == dt.timedelta(hours=1)
    assert genres(decider(a("08:00", hiver))) == ["saisie"]


def test_la_plage_suit_l_heure_de_paris_apres_un_changement() -> None:
    samedi, dimanche = dt.date(2027, 3, 27), dt.date(2027, 3, 28)

    d = decider(a("22:00", samedi))

    assert d.prochain == dt.datetime(2027, 3, 28, 6, tzinfo=dt.UTC)  # 8 h, heure d'été
    assert genres(decider(a("08:00", dimanche))) == ["saisie"]


def test_une_heure_de_debut_qui_n_existe_pas_ne_bloque_rien() -> None:
    reglages = Reglages(debut=dt.time(2, 30), saisie_heure=dt.time(2, 30), seance=False, bilan=False)
    ete = dt.date(2027, 3, 28)

    assert genres(decider(a("04:00", ete), reglages=reglages)) == ["saisie"]


# --- Les textes --------------------------------------------------------------------------------


def test_la_saisie_ne_reclame_que_ce_qui_manque() -> None:
    assert texte_saisie(("poids", "sommeil")).titre == "Poids et sommeil à noter"
    assert texte_saisie(("poids",)).titre == "Poids à noter"
    assert texte_saisie(("sommeil",)).lignes == ("Ton poids est déjà noté.",)


def test_la_seance_donne_les_charges_et_previent() -> None:
    s = texte_seance(
        FaitsSeance(
            "Traction 4×3",
            (
                Exercice("Traction lestée", 4, 3, 28.75),
                Exercice("Développé couché", 3, 5, 80, charge_externe=True),
                Exercice("Pompes", 3, 20, 0),
                Exercice("Dips lestés", 3, 5, None),
            ),
            ("Grand dorsal pas encore remis",),
        ),
        JEUDI,
    )
    assert s.lignes == (
        "Traction lestée : 4 × 3 à +28,75 kg",
        "Développé couché : 3 × 5 à 80 kg",
        "Pompes : 3 × 20 au poids du corps",
        "Dips lestés : 3 × 5 charge à choisir",
    )
    assert s.alerte == "Grand dorsal pas encore remis"


def test_une_seance_sur_plusieurs_jours_dit_jusqu_a_quand() -> None:
    f = FaitsSeance("Tractions", (), dernier_jour=DIMANCHE)
    assert texte_seance(f, dt.date(2026, 12, 14)).lignes == ("À faire d'ici dimanche 20",)
    assert texte_seance(f, DIMANCHE).lignes == ("Dernier jour pour la faire",)


def bilan(**faits: object) -> tuple[str, ...]:
    base: dict[str, object] = {
        "lundi": dt.date(2026, 12, 14),
        "jusqu_a": DIMANCHE,
        "prevues": 0,
        "faites": 0,
        "autres": 0,
        "poids": {},
        "nuits": {},
    }
    return texte_bilan(FaitsBilan(**(base | faits))).lignes  # type: ignore[arg-type]


def test_le_bilan_compte_les_seances_les_moyennes_et_les_jours_manquants() -> None:
    jours = [dt.date(2026, 12, 14) + dt.timedelta(days=n) for n in range(7)]

    lignes = bilan(
        prevues=3,
        faites=2,
        autres=1,
        poids={j: 78.0 + n / 10 for n, j in enumerate(jours[:5])},
        nuits=dict.fromkeys(jours, 7.5),
    )

    assert lignes == (
        "2 séances faites sur 3 prévues",
        "1 autre séance faite",
        "Poids moyen : 78,2 kg (5 jours notés ; manque sam., dim.)",
        "Sommeil moyen : 7,5 h (7 nuits notées)",
    )


def test_le_bilan_sans_aucune_donnee_le_dit_sans_moyenne() -> None:
    assert bilan() == ("Aucune séance faite ni prévue", "Poids : rien de noté", "Sommeil : rien de noté")
    assert bilan(autres=2)[0] == "2 séances faites, rien n'était prévu au calendrier"


def test_une_semaine_en_cours_ne_reproche_pas_les_jours_a_venir() -> None:
    lignes = bilan(jusqu_a=dt.date(2026, 12, 15), poids={dt.date(2026, 12, 14): 78.0})
    assert lignes[1] == "Poids moyen : 78 kg (1 jour noté ; manque mar.)"


def test_le_titre_du_bilan_change_de_mois() -> None:
    f = FaitsBilan(dt.date(2026, 11, 30), dt.date(2026, 12, 6), 0, 0, 0, {}, {})
    assert texte_bilan(f).titre == "Ta semaine du 30 novembre au 6 décembre"
