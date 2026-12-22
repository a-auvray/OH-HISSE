"""Fatigue par muscle : cas concrets et chiffrés.

Repère : la séance de référence (4 × 8 tractions + 4 × 6 dips à RPE 7,5) laisse le grand dorsal,
son muscle le plus chargé, à 48 h (seule ancre numérique du modèle).
"""

import datetime as dt
import math

import pytest

from app.moteurs import fatigue
from app.moteurs.fatigue import RenfoDose, SeanceDosee, SerieDosee
from app.moteurs.recuperation import NuitResumee, SortieResumee

FUSEAU = dt.timezone(dt.timedelta(hours=1))
JOUR = dt.date(2026, 11, 16)
SOIR = dt.datetime(2026, 11, 16, 18, tzinfo=FUSEAU)  # l'heure d'une séance


def series(
    nombre: int, exercice: str, reps: int, rpe: float | None, **extra: object
) -> tuple[SerieDosee, ...]:
    return tuple(SerieDosee(exercice, reps, rpe, **extra) for _ in range(nombre))  # type: ignore[arg-type]


def seance(*groupes: tuple[SerieDosee, ...], jour: dt.date = JOUR, **extra: object) -> SeanceDosee:
    return SeanceDosee(jour, tuple(s for g in groupes for s in g), **extra)  # type: ignore[arg-type]


def etat(
    *seances: SeanceDosee,
    sorties: list[SortieResumee] | None = None,
    nuits: list[NuitResumee] | None = None,
    apres_h: float = 0,
) -> fatigue.EtatMusculaire:
    return fatigue.etat(list(seances), sorties or [], nuits or [], SOIR + dt.timedelta(hours=apres_h))


REFERENCE = seance(series(4, "traction", 8, 7.5), series(4, "dips", 6, 7.5))
CHIN_UPS_LOURDS = seance(series(5, "traction", 5, 8.5, prise="supination"))
TROIS_CURLS = SeanceDosee(JOUR, renfo=(RenfoDose("curl", 3),))


# --- Répartitions ---------------------------------------------------------------------------------


def test_chaque_repartition_fait_cent_pour_cent_sur_des_muscles_connus() -> None:
    regles = fatigue.regles_muscles()
    for exercice, ligne in regles["parts"].items():
        assert sum(ligne.values()) == 100, exercice
        assert set(ligne) <= set(regles["muscles"]), exercice


def test_le_moteur_principal_vaut_un() -> None:
    c = fatigue.coefficients("traction", "supination")
    assert c["dorsaux"] == 1
    assert c["flechisseurs_coude"] == pytest.approx(27 / 33)


def test_les_parts_affichees_des_dips() -> None:
    p = fatigue.parts("dips")
    assert (p["pectoraux"], p["triceps"], p["deltoide_anterieur"]) == (0.32, 0.30, 0.23)


def test_une_traction_sans_prise_precisee_compte_en_pronation() -> None:
    assert fatigue.parts("traction") == fatigue.parts("traction", "pronation")


def test_la_version_au_poids_du_corps_engage_les_memes_muscles() -> None:
    assert fatigue.parts("traction-pdc", "neutre") == fatigue.parts("traction", "neutre")
    assert fatigue.parts("squat-pdc") == fatigue.parts("squat")


def test_les_pompes_ressemblent_au_developpe_avec_plus_de_gainage() -> None:
    pompes, developpe = fatigue.parts("pompes"), fatigue.parts("developpe-couche")
    assert max(pompes, key=pompes.__getitem__) == "pectoraux"
    assert pompes["tronc"] > developpe["tronc"]


def test_un_exercice_inconnu_n_a_pas_de_repartition() -> None:
    assert fatigue.parts("planche") == {}


# --- Dose d'une série -----------------------------------------------------------------------------


def test_dose_d_une_serie_de_dips() -> None:
    # RIR 2,5, 8,5 reps jusqu'à l'échec : exp(−0,4 × 2,5) × √0,85 = 0,3392 sur le pectoral.
    (dose,) = [fatigue.doses_serie(s) for s in series(1, "dips", 6, 7.5)]
    assert dose["pectoraux"] == pytest.approx(0.3392, abs=1e-4)
    assert dose["triceps"] == pytest.approx(0.3392 * 30 / 32, abs=1e-4)


def test_l_echec_vaut_zero_rep_en_reserve() -> None:
    echec = SerieDosee("dips", 10, None, echec=True)
    assert fatigue.reserve(echec) == 0
    assert fatigue.doses_serie(echec)["pectoraux"] == pytest.approx(1.0)  # la série de référence


def test_sans_rpe_deux_reps_en_reserve() -> None:
    assert fatigue.reserve(SerieDosee("dips", 8, None)) == 2


def test_le_renfo_est_suppose_a_rpe_8_et_10_reps() -> None:
    assert fatigue.doses_renfo(RenfoDose("curl", 3)) == pytest.approx(
        {m: 3 * d for m, d in fatigue.doses_serie(SerieDosee("curl", 10, 8)).items()}
    )


# --- Calage et monotonie --------------------------------------------------------------------------


def test_la_seance_de_reference_laisse_le_dos_a_48_heures() -> None:
    e = etat(REFERENCE)
    assert e.muscle("dorsaux").restant_h == 48
    assert e.restant_h == 48
    assert e.raisons == ("Grand dorsal : séance du 16/11",)


def test_le_temps_restant_s_ecoule_heure_pour_heure() -> None:
    assert etat(REFERENCE, apres_h=24).muscle("dorsaux").restant_h == 24
    assert etat(REFERENCE, apres_h=48).recupere


@pytest.mark.parametrize("muscle", ["dorsaux", "flechisseurs_coude", "scapulaires"])
def test_plus_de_series_fatiguent_plus(muscle: str) -> None:
    doses = [fatigue.doses_seance(seance(series(n, "traction", 5, 8)))[muscle] for n in (1, 3, 5, 8)]
    assert doses == sorted(doses)
    assert len(set(doses)) == 4


def test_un_rpe_plus_eleve_fatigue_plus() -> None:
    restants = [etat(seance(series(5, "traction", 5, rpe))).restant_h for rpe in (7, 8, 9, 10)]
    assert restants == sorted(restants)
    assert restants[0] < restants[-1]


def test_doubler_la_dose_ajoute_tau_ln_2() -> None:
    quatre = etat(seance(series(4, "dips", 6, 8))).muscle("pectoraux").restant_h
    huit = etat(seance(series(8, "dips", 6, 8))).muscle("pectoraux").restant_h
    assert huit - quatre == pytest.approx(35 * math.log(2), abs=0.1)  # ≈ 24 h


def test_cinq_singles_fatiguent_moins_qu_une_seance_de_volume() -> None:
    singles = etat(seance(series(5, "traction", 1, 9))).restant_h
    volume = etat(seance(series(5, "traction", 8, 8))).restant_h
    assert singles < volume


def test_deux_seances_rapprochees_s_additionnent() -> None:
    veille = SeanceDosee(JOUR - dt.timedelta(days=1), REFERENCE.series)
    assert etat(veille, REFERENCE).restant_h > etat(REFERENCE).restant_h


# --- Prise, curl et état global -------------------------------------------------------------------


def test_la_supination_charge_plus_les_biceps_la_pronation_plus_les_trapezes() -> None:
    sup = fatigue.doses_seance(seance(series(5, "traction", 5, 8, prise="supination")))
    pro = fatigue.doses_seance(seance(series(5, "traction", 5, 8, prise="pronation")))
    assert sup["flechisseurs_coude"] > pro["flechisseurs_coude"]
    assert pro["scapulaires"] > sup["scapulaires"]


def test_trois_curls_ne_font_pas_bouger_l_etat_global() -> None:
    e = etat(TROIS_CURLS)
    assert e.restant_h == 0  # un petit muscle ne fixe pas la jauge…
    assert e.muscle("flechisseurs_coude").restant_h == pytest.approx(43.5, abs=1)
    assert e.petits_fatigues == ("Biceps et fléchisseurs du coude",)  # … mais il est signalé


def test_un_curl_pese_moins_que_des_tractions_lourdes_en_supination() -> None:
    assert etat(TROIS_CURLS).restant_h < etat(CHIN_UPS_LOURDS).restant_h
    assert etat(CHIN_UPS_LOURDS).restant_h == pytest.approx(57.7, abs=0.2)


def test_un_haut_du_corps_ne_fatigue_pas_les_jambes() -> None:
    assert etat(REFERENCE).muscle("quadriceps").recupere


def test_le_squat_de_renfo_fatigue_les_jambes() -> None:
    e = etat(SeanceDosee(JOUR, renfo=(RenfoDose("squat", 4),)))
    assert e.muscle("quadriceps").restant_h > 24
    assert e.restant_h == e.muscle("quadriceps").restant_h


# --- Habituation ----------------------------------------------------------------------------------


def historique(nombre: int) -> list[SeanceDosee]:
    """Des séances de référence entre la deuxième et la cinquième semaine passées."""
    return [SeanceDosee(JOUR - dt.timedelta(days=8 + 3 * i), REFERENCE.series) for i in range(nombre)]


def test_un_muscle_habitue_recupere_un_peu_plus_vite() -> None:
    neuf = etat(REFERENCE).muscle("dorsaux").restant_h
    habitue = etat(*historique(8), REFERENCE).muscle("dorsaux").restant_h
    assert habitue < neuf
    assert habitue >= neuf * 0.80  # effet léger : τ baisse de 15 % au plus


def test_la_constante_de_temps_ne_baisse_jamais_de_plus_de_15_pour_cent() -> None:
    enorme = [SeanceDosee(JOUR - dt.timedelta(days=10), series(60, "traction", 8, 9))]
    tau = fatigue.constantes_de_temps(enorme, JOUR)
    assert tau["dorsaux"] == pytest.approx(35 * 0.85)
    assert tau["quadriceps"] == 35


def test_la_semaine_en_cours_ne_compte_pas_pour_l_habituation() -> None:
    recent = [SeanceDosee(JOUR - dt.timedelta(days=2), series(30, "traction", 8, 9))]
    assert fatigue.constantes_de_temps(recent, JOUR)["dorsaux"] == 35


# --- Ressenti, sommeil, mer -----------------------------------------------------------------------


def test_un_ressenti_rouge_ajoute_24_heures() -> None:
    mauvais = SeanceDosee(JOUR, REFERENCE.series, ressenti=3)
    e = etat(mauvais)
    assert e.restant_h == pytest.approx(72, abs=0.1)
    assert "Ressenti 3/10 : +24 h" in e.raisons


def test_une_nuit_courte_ajoute_12_heures() -> None:
    nuits = [NuitResumee(JOUR + dt.timedelta(days=1), 5)]
    assert etat(REFERENCE, nuits=nuits, apres_h=20).restant_h == pytest.approx(48 + 12 - 20, abs=0.1)


def sortie(
    heures_apres: float, duree: int = 45, type_: str = "nage", eau: float | None = 18
) -> SortieResumee:
    return SortieResumee(SOIR + dt.timedelta(hours=heures_apres), duree, type_, eau)  # type: ignore[arg-type]


def test_une_longue_nage_ajoute_12_heures() -> None:
    e = etat(REFERENCE, sorties=[sortie(14)], apres_h=15)
    assert e.restant_h == pytest.approx(48 + 12 - 15, abs=0.1)


def test_une_longue_nage_sans_seance_fatigue_aussi() -> None:
    e = etat(sorties=[sortie(0)])
    assert e.restant_h == 12
    assert e.raisons == ("45 min de nage : +12 h",)


def test_une_baignade_courte_et_douce_enleve_12_heures() -> None:
    e = etat(REFERENCE, sorties=[sortie(14, duree=15, type_="baignade")], apres_h=15)
    assert e.restant_h == pytest.approx(48 - 12 - 15, abs=0.1)


def test_l_eau_froide_n_allonge_pas_la_fatigue() -> None:
    froide = sortie(14, duree=15, type_="baignade", eau=9)
    assert etat(REFERENCE, sorties=[froide], apres_h=15).restant_h == etat(REFERENCE, apres_h=15).restant_h


def test_l_eau_froide_juste_apres_la_seance_est_signalee() -> None:
    e = etat(REFERENCE, sorties=[sortie(2, duree=15, type_="baignade", eau=9)], apres_h=3)
    assert len(e.avertissements) == 1
    assert "freiner" in e.avertissements[0]


def test_l_eau_froide_le_lendemain_n_est_pas_signalee() -> None:
    e = etat(REFERENCE, sorties=[sortie(20, duree=15, type_="baignade", eau=9)], apres_h=21)
    assert e.avertissements == ()


# --- Consigne par exercice ------------------------------------------------------------------------


def test_un_dos_fatigue_retient_les_tractions_pas_le_squat() -> None:
    e = etat(CHIN_UPS_LOURDS)
    traction, muscle = fatigue.restant_pour(e, "traction")
    assert (traction, muscle) == (e.muscle("dorsaux").restant_h, "Grand dorsal")
    assert fatigue.restant_pour(e, "squat") == (0, None)


def test_les_curls_retiennent_un_peu_les_tractions_pas_les_dips() -> None:
    e = etat(SeanceDosee(JOUR, renfo=(RenfoDose("curl", 6),)))
    heures, muscle = fatigue.restant_pour(e, "traction")
    assert muscle == "Biceps et fléchisseurs du coude"
    assert 0 < heures < e.muscle("flechisseurs_coude").restant_h  # à hauteur de leur rôle (20 / 38)
    assert fatigue.restant_pour(e, "squat")[0] == 0


def test_un_exercice_personnel_suit_l_etat_global() -> None:
    e = etat(CHIN_UPS_LOURDS)
    assert fatigue.restant_pour(e, "planche") == (e.restant_h, None)


def test_la_longue_nage_retient_tous_les_exercices() -> None:
    e = etat(sorties=[sortie(0)])
    assert fatigue.restant_pour(e, "squat") == (12, None)


# --- Montée rapide du volume ----------------------------------------------------------------------


def semaine(il_y_a: int, nombre: int) -> SeanceDosee:
    return SeanceDosee(JOUR - dt.timedelta(days=7 * il_y_a), series(nombre, "traction", 8, 9))


def test_une_hausse_brutale_du_volume_est_signalee() -> None:
    seances = [semaine(n, 5) for n in (1, 2, 3, 4)] + [semaine(0, 16)]
    alertes = fatigue.montees_de_volume(seances, JOUR)
    assert any(a.startswith("Volume en forte hausse (grand dorsal)") for a in alertes)
    assert etat(*seances).avertissements == alertes


def test_un_volume_stable_n_est_pas_signale() -> None:
    assert fatigue.montees_de_volume([semaine(n, 12) for n in range(5)], JOUR) == ()


def test_sans_assez_d_historique_pas_d_alerte() -> None:
    assert fatigue.montees_de_volume([semaine(1, 3), semaine(0, 20)], JOUR) == ()


# --- Divers ---------------------------------------------------------------------------------------


def test_un_exercice_personnel_garde_l_ancien_minuteur() -> None:
    e = etat(seance(series(4, "planche", 8, 8)))
    assert e.restant_h == 48  # « séance de volume » de l'ancien système
    assert all(m.recupere for m in e.muscles)


def test_une_seance_a_venir_est_ignoree() -> None:
    demain = SeanceDosee(JOUR + dt.timedelta(days=1), REFERENCE.series)
    assert etat(demain).recupere


def test_sans_rien_tout_est_recupere() -> None:
    e = etat()
    assert e.recupere
    assert e.raisons == ("Aucun effort récent",)
    assert len(e.muscles) == 13


# --- La charge et les séries sans RPE (retour du 08/12/2026) ---------------------------------------


def test_un_5x5_facile_au_poids_du_corps_est_recupere_en_moins_d_un_jour() -> None:
    # Seule la première série est notée (RPE 6) : les quatre autres la suivent.
    facile = seance(series(1, "traction", 5, 6, lest_kg=0), series(4, "traction", 5, None, lest_kg=0))
    assert 0 < etat(facile).restant_h < 24


def test_lourd_fatigue_plus_que_volume_qui_fatigue_plus_que_poids_du_corps() -> None:
    force = etat(seance(series(3, "traction", 5, 8.5, lest_kg=22))).restant_h
    volume = etat(seance(series(4, "traction", 6, 7.5, lest_kg=12.5))).restant_h
    corps = etat(seance(series(5, "traction", 5, 6, lest_kg=0))).restant_h
    assert force > volume > corps
    assert force > 2 * corps


def test_un_cluster_a_prises_melees_est_la_moyenne_de_ses_repetitions() -> None:
    pro, sup = (
        fatigue.doses_serie(SerieDosee("traction", 3, 9, prise=p)) for p in ("pronation", "supination")
    )

    mele = fatigue.doses_serie(SerieDosee("traction", 3, 9, prises=("pronation", "pronation", "supination")))
    uniforme = fatigue.doses_serie(SerieDosee("traction", 3, 9, prises=("pronation",) * 3))

    assert mele == pytest.approx({m: (2 * pro[m] + sup[m]) / 3 for m in pro})
    assert uniforme == pytest.approx(pro)


def test_un_test_1rm_avec_sa_montee_se_recupere_en_un_jour_et_demi() -> None:
    """Conforme au modèle validé (36 h après des singles lourds) ; la montée non notée compte comme facile."""
    montee = [
        SerieDosee("traction", reps, None, lest_kg=kg, montee=True)
        for reps, kg in ((3, 30), (1, 37.5), (1, 42.5), (1, 45))
    ]
    tentative = SerieDosee("traction", 1, 10, lest_kg=47.5)

    assert etat(seance((*montee, tentative))).restant_h == pytest.approx(36, abs=1)
    notee = SerieDosee("traction", 3, 8, lest_kg=30, montee=True)
    assert fatigue.reserve(notee) == 2  # un RPE noté l'emporte
