"""Batterie de cohérence : chaque formule balayée sur toute sa plage, avec des règles de bon sens.

Plutôt qu'un résultat attendu par cas, on vérifie ce qui doit être vrai partout : soulever plus lourd ne
baisse pas le max, dormir moins ne rend pas la séance plus dure… Les écarts connus, trouvés le 22/12/2026,
sont marqués `xfail(strict=True)` : le test échoue le jour où l'écart est corrigé, et la marque doit partir.
Tableau complet : docs/recherche/coherence-des-formules.md.
"""

import datetime as dt
import random
from collections.abc import Callable, Iterable
from itertools import pairwise, product

import pytest

from app.moteurs import fatigue, recuperation
from app.moteurs.autoregulation import (
    ExercicePrevu,
    Forme,
    Performance,
    Proposition,
    TypeBloc,
    charger_regles,
    kg,
    proposer,
)
from app.moteurs.fatigue import SeanceDosee, SerieDosee
from app.moteurs.poids import Pesee, poids_a_la_date
from app.moteurs.recuperation import NuitResumee, SortieResumee
from app.moteurs.rpe import (
    Serie,
    e1rm_total,
    expliquer,
    meilleur_e1rm,
    mesure_un_max,
    pourcentage_1rm,
)
from app.moteurs.sommeil import tendance

RPES = [6 + 0.5 * i for i in range(9)]
# Exercice, poids du corps compté, charges : du poids du corps au très lourd.
EXERCICES: list[tuple[str, float, list[float]]] = [
    ("traction", 77, [0, 5, 12.5, 22, 30, 45]),
    ("dips", 77, [0, 15, 40, 70]),
    ("muscle-up", 77, [0, 2.5, 5, 15]),
    ("developpe-couche", 0, [40, 85, 120]),
    ("souleve-de-terre", 0, [80, 150, 220]),
]
par_exercice = pytest.mark.parametrize(
    ("exercice", "pdc", "charges"), EXERCICES, ids=[e[0] for e in EXERCICES]
)
JOUR = dt.date(2026, 12, 22)
AVANT = dt.date(2026, 12, 19)
EPS = 1e-9


def aucun_ecart(ecarts: Iterable[str]) -> None:
    """Échoue en montrant combien de cas ne tiennent pas, et les premiers d'entre eux."""
    liste = list(ecarts)
    assert not liste, f"{len(liste)} écarts, dont : " + " | ".join(liste[:3])


# --- Max estimé, série par série ---------------------------------------------------------------------


@par_exercice
def test_le_max_suit_la_charge_les_reps_et_le_rpe(exercice: str, pdc: float, charges: list[float]) -> None:
    def total(reps: int, charge: float, rpe: float) -> float:
        valeur = e1rm_total(Serie(reps, charge, rpe), pdc, exercice)
        assert valeur is not None
        return valeur

    ecarts = []
    for reps, charge, rpe in product(range(1, 13), charges, RPES):
        ici, cas = total(reps, charge, rpe), f"{reps} × {charge} à RPE {rpe}"
        if ici < pdc + charge - EPS:
            ecarts.append(f"{cas} : max sous la charge soulevée")
        if total(reps, charge + 1.25, rpe) <= ici:
            ecarts.append(f"{cas} : plus lourd, max plus bas")
        if reps < 12 and total(reps + 1, charge, rpe) <= ici:
            ecarts.append(f"{cas} : une répétition de plus, max plus bas")
        if rpe > 6 and total(reps, charge, rpe - 0.5) <= ici:
            ecarts.append(f"{cas} : plus facile, max plus bas")
    aucun_ecart(ecarts)


@par_exercice
def test_du_max_a_la_charge_et_retour(exercice: str, pdc: float, charges: list[float]) -> None:
    for reps, charge, rpe in product(range(1, 13), charges, RPES):
        total = e1rm_total(Serie(reps, charge, rpe), pdc, exercice)
        part = pourcentage_1rm(reps, rpe, exercice)
        assert total is not None and part is not None
        assert total * part == pytest.approx(pdc + charge)


@par_exercice
def test_la_fourchette_encadre_le_max_a_5_pourcent(exercice: str, pdc: float, charges: list[float]) -> None:
    for reps, charge, rpe in product(range(1, 13), charges, RPES):
        serie = Serie(reps, charge, rpe)
        e = expliquer(serie, pdc, exercice)
        assert e is not None and e.bas_total_kg <= e.e1rm_total_kg <= e.haut_total_kg
        if mesure_un_max(serie):
            assert (e.haut_total_kg - e.bas_total_kg) / 2 <= 0.05 * e.e1rm_total_kg


@par_exercice
def test_echec_single_et_methodes(exercice: str, pdc: float, charges: list[float]) -> None:
    for charge in charges:
        assert e1rm_total(Serie(1, charge, 10), pdc, exercice) == pytest.approx(pdc + charge)
        for reps in range(1, 13):
            a_l_echec = e1rm_total(Serie(reps, charge, None, echec=True), pdc, exercice)
            assert a_l_echec == e1rm_total(Serie(reps, charge, 10), pdc, exercice)
        for methode in ("cluster", "echelle", "pause", "tempo", "negative"):
            assert meilleur_e1rm([Serie(3, charge, 9, methode=methode)], pdc, exercice) is None
        assert meilleur_e1rm([Serie(0, charge, None, echec=True)], pdc, exercice) is None
        assert meilleur_e1rm([Serie(5, charge, None)], pdc, exercice) is None


# --- Max d'une séance --------------------------------------------------------------------------------

SERIES = [Serie(r, c, p) for r in range(1, 11) for p in (7, 8, 9, 10) for c in (10, 15, 20, 25, 30)]
SERIES = [s for s in SERIES if mesure_un_max(s)]


def _ameliorer(change: Callable[[Serie], Serie]) -> list[str]:
    """Les séances de deux séries dont le max baisse quand on améliore la seconde."""
    ecarts = []
    for une, autre in product(SERIES, SERIES):
        mieux = change(autre)
        if not mesure_un_max(mieux):
            continue
        avant, apres = meilleur_e1rm([une, autre], 77), meilleur_e1rm([une, mieux], 77)
        assert avant is not None and apres is not None
        if apres < avant - EPS:
            ecarts.append(f"{une} puis {autre} : {avant - 77:.1f} ; avec {mieux} : {apres - 77:.1f}")
    return ecarts


def test_seance_une_rep_de_plus_ne_baisse_pas_le_max() -> None:
    aucun_ecart(_ameliorer(lambda s: Serie(s.reps + 1, s.lest_kg, s.rpe)))


def test_seance_un_effort_plus_facile_ne_baisse_pas_le_max() -> None:
    aucun_ecart(_ameliorer(lambda s: Serie(s.reps, s.lest_kg, (s.rpe or 0) - 0.5)))


@pytest.mark.xfail(
    strict=True, reason="écart 1 : la série la plus lourde fait foi, même si elle est moins bonne"
)
def test_seance_plus_lourd_ne_baisse_pas_le_max() -> None:
    aucun_ecart(_ameliorer(lambda s: Serie(s.reps, s.lest_kg + 1.25, s.rpe)))


def test_l_echauffement_ne_change_pas_le_max() -> None:
    for une, autre in product(SERIES, SERIES):
        assert meilleur_e1rm([Serie(5, 0, 6), une, autre], 77) == meilleur_e1rm([une, autre], 77)


def test_les_seances_reelles_de_decembre() -> None:
    """Tractions du 1er au 21/12/2026 : ce que chaque séance dit du max, et ce qu'elle ne dit pas."""
    vraies: list[tuple[list[Serie], float | None]] = [
        ([Serie(5, 22, 9), Serie(5, 22, 8), Serie(5, 22, 8)], 41.3),
        ([Serie(5, 0, 6), *[Serie(5, 0, None)] * 4], None),  # trop facile
        ([Serie(3, 30, 9, methode="cluster")] * 3, None),  # repos entre les répétitions
        ([Serie(6, 12.5, 7.5), *[Serie(6, 12.5, 8)] * 3], 38.6),
        ([Serie(3, 30, 10, True, "cluster")] * 3, None),
    ]
    for series, attendu in vraies:
        total = meilleur_e1rm(series, 77, "traction")
        assert (None if total is None else round(total - 77, 1)) == attendu


# --- Charges proposées -------------------------------------------------------------------------------


def seance(
    reps: int,
    charge: float,
    rpe: float | None,
    pdc: float = 77,
    *,
    jour: dt.date = AVANT,
    echec: bool = False,
    methode: str | None = None,
) -> Performance:
    return Performance(jour, (Serie(reps, charge, rpe, echec, methode),) * 3, pdc)


def propose(
    historique: list[Performance],
    reps: int,
    exercice: str = "traction",
    pdc: float = 77,
    *,
    bloc: TypeBloc = "force",
    rpe: float | None = None,
    forme: Forme | None = None,
) -> Proposition:
    return proposer(ExercicePrevu(exercice, 3, 5, reps, rpe), bloc, historique, pdc, forme, jour=JOUR)


@par_exercice
def test_les_charges_proposees_restent_bornees(exercice: str, pdc: float, charges: list[float]) -> None:
    ecarts = []
    for faites, charge, effort, reps in product(range(1, 13), charges, (None, *RPES), range(1, 13)):
        fait = seance(faites, charge, effort, pdc)
        p = propose([fait], reps, exercice, pdc)
        if p.lest_kg is None:
            continue
        cas = f"{faites} × {charge} à RPE {effort}, {reps} rép. → {p.lest_kg}"
        maximum = meilleur_e1rm(list(fait.series), pdc, exercice)
        if p.lest_kg % 1.25:
            ecarts.append(f"{cas} : pas un multiple de 1,25")
        if p.lest_kg and maximum and pdc + p.lest_kg > maximum + 0.63:
            ecarts.append(f"{cas} : au-dessus du max")
        if reps != faites and p.lest_kg and pdc + p.lest_kg > 1.05 * (pdc + charge) + EPS:
            ecarts.append(f"{cas} : premier essai à plus de 5 %")
        if propose([fait], reps, exercice, pdc, bloc="deload").lest_kg > p.lest_kg:  # type: ignore[operator]
            ecarts.append(f"{cas} : décharge plus lourde")
    aucun_ecart(ecarts)


@par_exercice
def test_viser_plus_dur_n_allege_pas(exercice: str, pdc: float, charges: list[float]) -> None:
    for faites, charge, effort, reps in product((1, 3, 5, 8, 12), charges, (6, 7, 8, 9, 10), range(1, 13)):
        fait = seance(faites, charge, effort, pdc)
        lests = [propose([fait], reps, exercice, pdc, rpe=r).lest_kg for r in (6, 7, 8, 9, 10)]
        if None not in lests:
            assert lests == sorted(lests)  # type: ignore[type-var]


@par_exercice
def test_apres_un_echec_jamais_plus_lourd(exercice: str, pdc: float, charges: list[float]) -> None:
    for reps, charge in product(range(2, 13), charges):
        for reussies in range(1, reps + 1):
            fait = Performance(
                AVANT, (Serie(reps, charge, 8.5), Serie(reussies, charge, None, echec=True)), pdc
            )
            lest = propose([fait], reps, exercice, pdc).lest_kg
            # Un demi-pas de tolérance : +22 kg n'est pas un multiple de 1,25, l'appli arrondit à 22,5.
            assert lest is not None and lest <= charge + 0.625


def test_perdre_du_poids_garde_la_charge_totale() -> None:
    for faites, charge, reps in product((3, 5, 8), (15, 30, 45), range(1, 9)):
        fait = seance(faites, charge, 8.5)
        avant, apres = propose([fait], reps).lest_kg, propose([fait], reps, pdc=75).lest_kg
        assert avant is not None and apres is not None
        if avant and apres:
            assert abs((75 + apres) - (77 + avant)) <= 1.25


def test_plus_de_fatigue_n_alourdit_jamais() -> None:
    fait = [seance(5, 20, 8.5)]
    for reps, sommeil in product(range(1, 13), (None, 8, 5, 3)):
        precedente: Proposition | None = None
        for heures in range(0, 121, 6):
            c = recuperation.consigne(recuperation.EtatRecuperation(heures, heures, None))
            forme = Forme(sommeil, c.rpe_baisse, c.rpe_plafond, c.series_au_minimum, c.raison)
            p = propose(fait, reps, forme=forme)
            if precedente is not None:
                assert p.rpe_cible <= precedente.rpe_cible and p.series <= precedente.series
                assert (p.lest_kg or 0) <= (precedente.lest_kg or 0)
            precedente = p


# Écarts connus : chacun est décrit, avec sa correction proposée, dans le tableau.


@pytest.mark.xfail(strict=True, reason="écart 2 : sous 4 h, l'effort visé remonte (plafond 8 sans baisse)")
def test_dormir_moins_n_augmente_jamais_l_effort_vise() -> None:
    fait = [seance(5, 20, 8.5)]
    for reps, rpe in product(range(1, 13), (None, 7, 8, 9)):
        cibles = [propose(fait, reps, rpe=rpe, forme=Forme(h)).rpe_cible for h in (8, 6, 5.9, 4, 3.9, 0)]
        assert cibles == sorted(cibles, reverse=True)


@pytest.mark.xfail(strict=True, reason="écart 3 : chaque échec de plus retire encore 10 %, jusqu'à zéro")
def test_des_echecs_repetes_ne_ramenent_pas_au_poids_du_corps() -> None:
    historique: list[Performance] = []
    charge = 30.0
    for semaine in range(5):
        jour = AVANT - dt.timedelta(days=4 * (5 - semaine))
        historique.append(seance(3, charge, None, jour=jour, echec=True))
        charge = propose(historique, 3).lest_kg or 0.0
    assert 77 + charge >= 0.85 * (77 + 30)


@pytest.mark.xfail(strict=True, reason="écart 4 : la décharge est retenue par le garde-fou de ±5 %")
def test_une_decharge_allege_vraiment() -> None:
    for reps in (3, 5, 8):
        lest = propose([seance(reps, 20, 9)], reps, bloc="deload").lest_kg
        assert lest is not None
        assert 77 + lest <= 0.92 * 97


@pytest.mark.xfail(
    strict=True, reason="écart 5 : le même format léger l'emporte sur une série plus longue et lourde"
)
def test_au_moins_la_charge_deja_faite_sur_plus_de_repetitions() -> None:
    dips = [
        Performance(dt.date(2026, 12, 8), (Serie(5, 10, 6),) * 5, 77),
        Performance(dt.date(2026, 12, 21), tuple(Serie(12, 15, r) for r in (6, 7, 8, 8)), 76.85),
    ]
    lest = propose(dips, 5, "dips", 76.85).lest_kg
    assert lest is not None and lest >= 15


@pytest.mark.xfail(strict=True, reason="écart 6 : l'arrondi peut dépasser le garde-fou de ±5 %")
def test_un_format_connu_ne_bouge_pas_de_plus_de_5_pourcent() -> None:
    ecarts = []
    for exercice, pdc, charges in EXERCICES:
        for reps, charge, effort in product(range(1, 13), charges, RPES):
            fait = seance(reps, charge, effort, pdc)
            lest = propose([fait], reps, exercice, pdc).lest_kg
            if meilleur_e1rm(list(fait.series), pdc, exercice) is None or not lest:
                continue
            variation = (pdc + lest) / (pdc + charge) - 1
            if abs(variation) > charger_regles().variation_max + EPS:
                ecarts.append(f"{exercice} {reps} × {charge} : {variation:+.1%}")
    aucun_ecart(ecarts)


@pytest.mark.xfail(strict=True, reason="écart 7 : la phrase compare à la charge, pas à l'effort réel")
def test_la_phrase_dit_vrai_sur_la_derniere_fois() -> None:
    # 5 répétitions à +22 kg, plus faciles que prévu (7,5 pour 8), puis une séance de 6 plus légère.
    historique = [
        Performance(dt.date(2026, 12, 1), (Serie(5, 22, 7.5),) * 3, 77),
        Performance(dt.date(2026, 12, 12), (Serie(6, 5, 8),) * 4, 77),
    ]
    p = propose(historique, 5)
    assert p.lest_kg is not None and p.lest_kg < 22
    assert not any("était dure" in j for j in p.justifications), kg(22 - p.lest_kg)


@pytest.mark.xfail(
    strict=True, reason="écart 8 : clusters et séries normales du même nombre de reps sont mélangés"
)
def test_un_cluster_ne_change_pas_la_charge_des_series_normales() -> None:
    normale = seance(3, 25, 8.5, jour=AVANT - dt.timedelta(days=4))
    assert propose([normale, seance(3, 35, 9, methode="cluster")], 3).lest_kg == propose([normale], 3).lest_kg


@pytest.mark.xfail(strict=True, reason="écart 9 : une coupure de plusieurs mois ne change rien à la charge")
def test_une_longue_coupure_allege_la_reprise() -> None:
    recente = propose([seance(5, 20, 8.5)], 5).lest_kg
    ancienne = propose([seance(5, 20, 8.5, jour=JOUR - dt.timedelta(weeks=26))], 5).lest_kg
    assert recente is not None and ancienne is not None and ancienne < recente


# --- Récupération ------------------------------------------------------------------------------------

FUSEAU = dt.timezone(dt.timedelta(hours=1))
SOIR = dt.datetime.combine(JOUR, dt.time(18), FUSEAU)
DOSES = [
    "traction",
    "traction-pdc",
    "dips",
    "muscle-up",
    "pompes",
    "developpe-couche",
    "souleve-de-terre",
    "squat",
    "curl",
    "extension-triceps",
]


def dose(exercice: str, reps: int, rpe: float | None, charge: float | None, echec: bool = False) -> float:
    serie = SerieDosee(exercice, reps, rpe, echec, lest_kg=charge)
    return max(fatigue.doses_serie(serie).values())


def dosee(
    nombre: int, exercice: str, reps: int, rpe: float, charge: float, jour: dt.date = JOUR, ressenti: int = 8
) -> SeanceDosee:
    return SeanceDosee(jour, (SerieDosee(exercice, reps, rpe, lest_kg=charge),) * nombre, ressenti=ressenti)


def heures(
    *seances: SeanceDosee,
    apres: float = 0,
    nuits: list[NuitResumee] | None = None,
    sorties: list[SortieResumee] | None = None,
) -> float:
    instant = SOIR + dt.timedelta(hours=apres)
    return max(m.restant_h for m in fatigue.etat(list(seances), sorties or [], nuits or [], instant).muscles)


@pytest.mark.parametrize("exercice", DOSES)
def test_la_dose_suit_l_effort_et_la_charge(exercice: str) -> None:
    for charge, reps in product((None, 0, 1.25, 10, 30, 100), range(1, 13)):
        doses = [dose(exercice, reps, rpe, charge) for rpe in RPES]
        # Un single à RPE 9,5 pèse 0,3 % de plus qu'à RPE 10 : sans effet sur les heures affichées.
        assert all(apres >= avant * 0.995 for avant, apres in pairwise(doses))
        assert dose(exercice, reps, None, charge, echec=True) == pytest.approx(doses[-1])
        assert doses[0] - EPS <= dose(exercice, reps, None, charge) <= doses[-1] + EPS
        if charge is not None:
            assert all(
                dose(exercice, reps, r, charge + 1.25) >= dose(exercice, reps, r, charge) for r in RPES
            )


@pytest.mark.parametrize("exercice", ["traction", "dips", "developpe-couche", "souleve-de-terre"])
def test_la_recuperation_va_dans_le_bon_sens(exercice: str) -> None:
    demain = JOUR + dt.timedelta(days=1)
    for nombre, reps, rpe, charge in product((1, 4, 8), (1, 3, 5, 8, 12), (6, 8, 10), (0, 20)):
        s = dosee(nombre, exercice, reps, rpe, charge)
        base, a_20_h = heures(s), heures(s, apres=20)
        assert heures(dosee(nombre + 1, exercice, reps, rpe, charge)) >= base
        assert heures(dosee(4, exercice, 8, 8, 10, JOUR - dt.timedelta(days=2)), s) >= base - 0.11
        assert heures(dosee(nombre, exercice, reps, rpe, charge, ressenti=3)) >= base
        restants = [heures(s, apres=t) for t in (0, 6, 24, 48, 96)]
        assert restants == sorted(restants, reverse=True)
        par_nuit = [heures(s, apres=20, nuits=[NuitResumee(demain, h)]) for h in (9, 6, 5.9, 4)]
        assert par_nuit == sorted(par_nuit)
        matin = SOIR + dt.timedelta(hours=15)
        assert heures(s, apres=20, sorties=[SortieResumee(matin, 15, "baignade", 15.0)]) <= a_20_h
        assert heures(s, apres=20, sorties=[SortieResumee(matin, 60, "nage", 15.0)]) >= a_20_h
        assert base <= 110


@pytest.mark.xfail(strict=True, reason="écart 10 : 1,25 kg de lest suffit à compter la série comme lourde")
def test_un_petit_lest_ne_change_pas_tout() -> None:
    au_poids_du_corps, a_peine_leste = (heures(dosee(5, "traction", 5, 8, c)) for c in (0, 1.25))
    assert a_peine_leste - au_poids_du_corps <= 6


@pytest.mark.xfail(strict=True, reason="écart 11 : la 6e répétition fait sortir la série du « lourd »")
def test_une_rep_de_plus_ne_fatigue_pas_moins() -> None:
    for exercice, reps, rpe in product(DOSES, range(1, 12), RPES):
        assert dose(exercice, reps + 1, rpe, 20) >= dose(exercice, reps, rpe, 20)


# --- Poids du corps et sommeil -----------------------------------------------------------------------


def test_le_poids_retenu_reste_entre_les_pesees() -> None:
    hasard = random.Random(1)  # noqa: S311  (tirage reproductible, sans enjeu de sécurité)
    for _ in range(1500):
        pesees = [
            Pesee(JOUR - dt.timedelta(days=hasard.randint(-10, 60)), round(hasard.uniform(70, 85), 1))
            for _ in range(hasard.randint(1, 8))
        ]
        retenu = poids_a_la_date(pesees, JOUR)
        if retenu is None:
            continue
        valeurs = [p.poids_kg for p in pesees]
        assert min(valeurs) - 0.01 <= retenu.kg <= max(valeurs) + 0.01
        if any(p.date <= JOUR for p in pesees):
            assert poids_a_la_date([*pesees, Pesee(JOUR + dt.timedelta(days=3), 60)], JOUR) == retenu


def test_une_perte_de_poids_se_voit_avec_un_leger_retard() -> None:
    pesees = [Pesee(JOUR - dt.timedelta(days=7 * n), 77 + n) for n in range(8)]
    retenu = poids_a_la_date(pesees, JOUR)
    assert retenu is not None
    assert 0 < retenu.kg - 77 <= 1  # 1 kg par semaine : 1 kg de retard


def test_la_moyenne_de_sommeil_reste_entre_les_nuits() -> None:
    hasard = random.Random(2)  # noqa: S311
    for _ in range(1000):
        nuits = [
            NuitResumee(JOUR - dt.timedelta(days=n), round(hasard.uniform(3, 10), 1))
            for n in range(10)
            if hasard.random() < 0.7
        ]
        t = tendance(nuits, JOUR)
        recentes = [n.heures for n in nuits if n.jour > JOUR - dt.timedelta(days=7)]
        assert (t.moyenne_h is None) == (not recentes)
        if t.moyenne_h is not None:
            assert min(recentes) - 0.05 <= t.moyenne_h <= max(recentes) + 0.05
        assert (t.derniere_nuit is not None) == any(n.jour == JOUR for n in nuits)
