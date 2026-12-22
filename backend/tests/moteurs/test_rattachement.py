import datetime as dt

from app.moteurs.rattachement import Attendue, Faite, attribuer, genre, mouvement, prochaine
from app.moteurs.seances import Ligne


def le(jour: int) -> dt.date:
    return dt.date(2026, 12, jour)


CLUSTER = ("traction", "cluster", 3)
VOLUME = ("traction", "charge", 6)
# Le vrai bloc « Pic avant max », jusqu'au 23 décembre.
PIC = [
    Attendue(0, 0, le(8), le(9), "traction", "cluster", 3),
    Attendue(1, 1, le(11), None, "traction", "charge", 6),
    Attendue(2, 2, le(14), le(20), "traction", "poids_de_corps", 3),
    Attendue(3, 3, le(14), le(20), "traction", "poids_de_corps", 6),
    Attendue(4, 4, le(21), None, "traction", "cluster", 3),
    Attendue(5, 5, le(23), None, "traction", "charge", 5),
]
REEL = [
    Faite(2, le(7), (("traction", "poids_de_corps", 5),) * 5),
    Faite(3, le(8), (CLUSTER,) * 3 + (("dips", "charge", 5),) * 5),
    Faite(4, le(12), (("developpe-couche", "charge", 3), *(VOLUME,) * 4)),
    Faite(5, le(14), (("pompes", "poids_de_corps", 30),) * 3),
    Faite(7, le(21), (CLUSTER,) * 3 + (("dips", "charge", 12),) * 4),
]


def test_l_historique_reel_retrouve_ses_trois_seances() -> None:
    prises = attribuer(PIC, {}, REEL)

    assert prises == {3: 0, 4: 1, 7: 4}
    # Le 22, les séances au poids du corps du 14-20 sont passées : on va à celle du 23.
    assert prochaine(PIC, prises.values(), le(22)) == 5


def test_le_choix_a_la_main_l_emporte() -> None:
    # La séance du 21 est rattachée au volume du 11 : celle du 12 n'a plus sa place.
    assert attribuer(PIC, {7: 1}, REEL[:4]) == {7: 1, 3: 0}


def test_un_rang_inconnu_ou_deja_pris_avance_quand_meme_le_programme() -> None:
    sans_date = [Attendue(n, n % 2, mouvement="traction", genre="charge", reps=5) for n in range(4)]
    assert attribuer(sans_date, {1: 0, 2: 0, 3: None, 4: 0, 5: 0}, []) == {1: 0, 2: 2, 3: 1, 4: 3}


def test_trop_loin_en_date_ou_trop_differente_n_est_pas_reconnue() -> None:
    assert attribuer(PIC, {}, [Faite(1, le(12), (CLUSTER,))]) == {}
    assert attribuer(PIC, {}, [Faite(1, le(11), (("traction", "charge", 8),))]) == {}
    assert attribuer(PIC, {}, [Faite(1, le(13), (VOLUME,))]) == {1: 1}
    assert attribuer(PIC, {}, [Faite(1, le(5), (CLUSTER,))]) == {}


def test_sans_date_seule_la_suivante_est_reconnue() -> None:
    suite = [
        Attendue(0, 0, mouvement="traction", genre="charge", reps=5),
        Attendue(1, 1, mouvement="dips", genre="charge", reps=8),
    ]
    dips, traction = Faite(1, le(1), (("dips", "charge", 8),)), Faite(2, le(3), (("traction", "charge", 5),))
    # Les dips du 1er ne sont pas la séance attendue ; la traction du 3, si.
    assert attribuer(suite, {}, [dips, traction]) == {2: 0}


def test_une_seance_en_retard_se_rattrape_deux_jours() -> None:
    assert prochaine(PIC, [0], le(13)) == 1
    assert prochaine(PIC, [0], le(14)) == 2  # une autre a commencé
    assert prochaine(PIC, [0, 1, 4], le(22)) == 5
    assert prochaine(PIC, [], le(31)) is None
    assert prochaine(PIC, [0], le(10)) == 1


def test_le_genre_separe_ce_qui_ne_se_compare_pas() -> None:
    assert genre(Ligne("traction", "", 3, charge=30, methode="cluster")) == "cluster"
    assert genre(Ligne("traction", "", 3, charge=30, methode="pause")) == "charge"
    assert genre(Ligne("traction", "", 5, charge=0)) == "poids_de_corps"
    assert mouvement("traction-pdc") == "traction"
