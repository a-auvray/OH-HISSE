"""Décaler, rattraper, abandonner une séance prévue : partout où cela compte, et sans rien perdre."""

import datetime as dt
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.moteurs.rattachement import Attendue, prochaine
from tests.conftest import DIPS, TRACTION
from tests.test_planning import AUJOURD_HUI, dans, importer, planning, seance_prevue


def changer(
    client: TestClient, bloc: dict[str, Any], rang: int, code: int = 200, **corps: Any
) -> dict[str, Any]:
    reponse = client.post(f"/api/streetlifting/blocs/{bloc['id']}/seances/{rang}/changement", json=corps)
    assert reponse.status_code == code, reponse.text
    lu: dict[str, Any] = reponse.json()
    return lu


def deplacer(client: TestClient, bloc: dict[str, Any], rang: int, jours: int, **extra: Any) -> dict[str, Any]:
    return changer(client, bloc, rang, action="deplacer", au=dans(jours), **extra)


def du_jour(client: TestClient) -> dict[str, Any]:
    lu: dict[str, Any] = client.get("/api/streetlifting/seance-du-jour").json()
    return lu


def dips(date: str, **extra: Any) -> dict[str, Any]:
    ligne = {"exercice": "dips", "series": 4, "reps": 3, "charge_kg": 40}
    return seance_prevue(date) | {"exercices": [ligne]} | extra


def faire(client: TestClient, jours: int, **extra: Any) -> dict[str, Any]:
    series = [{"exercice_id": TRACTION, "reps": 3, "lest_kg": 30, "rpe": 9} for _ in range(4)]
    reponse = client.post("/api/streetlifting/seances", json={"date": dans(jours), "series": series} | extra)
    assert reponse.status_code == 201, reponse.text
    lu: dict[str, Any] = reponse.json()
    return lu


def test_une_seance_decalee_change_de_jour_sans_toucher_au_programme(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(0)), seance_prevue(dans(9)))

    assert deplacer(connecte, bloc, 0, 1) == {"applique": True, "avertissements": []}

    decalee = planning(connecte)[0]
    assert (decalee["date"], decalee["statut"], decalee["prevue_le"]) == (dans(1), "prevue", dans(0))
    [ligne] = decalee["journal"]
    assert (ligne["action"], ligne["du"], ligne["au"], ligne["annule"]) == (
        "deplacer",
        dans(0),
        dans(1),
        False,
    )
    # La séance du jour le sait : elle dit que c'est pour demain.
    assert du_jour(connecte)["prevue_le"] == dans(1)
    [lu] = connecte.get("/api/streetlifting/blocs").json()
    assert lu["seances"][0]["date"] == dans(1)
    assert lu["changements"][0]["prevue_le"] == dans(0)


def test_annuler_remet_la_seance_et_sa_plage_et_garde_la_trace(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(1), date_fin=dans(3)))
    deplacer(connecte, bloc, 0, 5)
    assert planning(connecte)[0]["date_fin"] is None

    changer(connecte, bloc, 0, action="annuler")

    [prevue] = planning(connecte)
    assert (prevue["date"], prevue["date_fin"], prevue["prevue_le"]) == (dans(1), dans(3), None)
    assert [c["annule"] for c in prevue["journal"]] == [True]
    # Plus rien à annuler : l'appli le dit.
    assert "rien à annuler" in changer(connecte, bloc, 0, 422, action="annuler")["detail"]


def test_annuler_ne_defait_que_le_dernier_changement(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(1)))
    deplacer(connecte, bloc, 0, 3)
    deplacer(connecte, bloc, 0, 5)

    changer(connecte, bloc, 0, action="annuler")

    assert planning(connecte)[0]["date"] == dans(3)


def test_une_seance_manquee_reste_visible_jusqu_a_ce_qu_on_la_traite(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(-6)), seance_prevue(dans(4)))

    manquee, suivante = planning(connecte)
    assert (manquee["date"], manquee["statut"]) == (dans(-6), "a_rattraper")
    assert suivante["statut"] == "prevue"
    [en_retard] = du_jour(connecte)["a_rattraper"]
    assert (en_retard["rang_modele"], en_retard["date"]) == (0, dans(-6))
    assert [p["rang_modele"] for p in connecte.get("/api/streetlifting/a-rattraper").json()] == [0]

    deplacer(connecte, bloc, 0, 0)

    assert du_jour(connecte)["a_rattraper"] == []
    assert du_jour(connecte)["bloc"]["rang_modele"] == 0


def test_une_seance_abandonnee_reste_montree_mais_n_est_plus_proposee(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(0)), seance_prevue(dans(4)))

    changer(connecte, bloc, 0, action="abandonner")

    assert [(p["date"], p["statut"]) for p in planning(connecte)] == [
        (dans(0), "abandonnee"),
        (dans(4), "prevue"),
    ]
    assert du_jour(connecte)["bloc"]["rang_modele"] == 1
    assert du_jour(connecte)["a_rattraper"] == []
    # Une séance faite ce jour-là n'est pas prise pour celle qu'on a abandonnée.
    assert faire(connecte, 0)["programme"] is None

    changer(connecte, bloc, 0, action="annuler")
    assert planning(connecte)[0]["rang_modele"] != 0 or planning(connecte)[0]["statut"] == "prevue"


def test_tout_abandonner_finit_le_programme_sans_erreur(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(1)))
    changer(connecte, bloc, 0, action="abandonner")

    assert du_jour(connecte)["bloc"] is None


def test_la_seance_faite_est_reconnue_a_sa_nouvelle_date(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(-9)), seance_prevue(dans(30)))
    deplacer(connecte, bloc, 0, 0)

    assert faire(connecte, 0)["programme"]["rang_modele"] == 0
    assert "déjà faite" in changer(connecte, bloc, 0, 422, action="deplacer", au=dans(2))["detail"]


def test_un_jour_deja_pris_previent_puis_laisse_faire(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(0)), dips(dans(1)))

    prevenu = deplacer(connecte, bloc, 0, 1)
    assert prevenu["applique"] is False
    assert "« Dips 4×3 » est déjà prévue ce jour-là" in prevenu["avertissements"]
    assert planning(connecte)[0]["date"] == dans(0)  # rien n'a bougé

    assert deplacer(connecte, bloc, 0, 1, confirme=True)["applique"] is True
    assert [p["date"] for p in planning(connecte)] == [dans(1), dans(1)]


def test_une_seance_deja_faite_ce_jour_la_previent(connecte: TestClient) -> None:
    bloc = importer(connecte, dips(dans(4)))
    faire(connecte, 0)

    [phrase, *_] = deplacer(connecte, bloc, 0, 0)["avertissements"]

    assert phrase.startswith("Tu as déjà fait « Traction")


def test_trop_proche_d_une_seance_lourde_previent_dans_les_deux_sens(connecte: TestClient) -> None:
    lourde = {
        "exercices": [{"exercice": "traction", "series": 5, "reps": 5, "charge_kg": 30, "rpe_cible": 9}]
    }
    bloc = importer(connecte, seance_prevue(dans(2), **lourde), seance_prevue(dans(12), **lourde))

    apres = deplacer(connecte, bloc, 1, 3)["avertissements"]
    assert any(p.startswith("Trop proche de la séance d'avant") for p in apres)

    avant = deplacer(connecte, bloc, 1, 1)["avertissements"]
    assert any(p.startswith("Trop proche de « Traction 5×5 »") for p in avant)

    # Les dips n'engagent pas les mêmes muscles : loin de tout, rien à dire.
    assert deplacer(connecte, bloc, 1, 14)["avertissements"] == []


def test_passer_apres_la_suite_du_programme_previent(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(1)), seance_prevue(dans(8)))

    assert (
        "Elle passerait après « Traction 4×3 », prévue ensuite dans ton programme"
        in deplacer(connecte, bloc, 0, 15)["avertissements"]
    )


def test_un_test_repousse_apres_l_echeance_previent(connecte: TestClient) -> None:
    corps = {"titre": "Traction +50", "exercice_id": TRACTION, "valeur_cible_kg": 50, "date_cible": dans(10)}
    objectif = connecte.post("/api/objectifs", json=corps).json()
    un = {"exercice": "traction", "series": 1, "reps": 1, "charge_kg": 47.5}
    bloc = importer(connecte, seance_prevue(dans(9), nom="TEST 1RM", exercices=[un]))
    connecte.patch(f"/api/streetlifting/blocs/{bloc['id']}", json={"objectifs_ids": [objectif["id"]]})

    assert any(
        "après l'échéance de « Traction +50 »" in p for p in deplacer(connecte, bloc, 0, 12)["avertissements"]
    )
    assert deplacer(connecte, bloc, 0, 8)["applique"] is True


def test_ce_qui_ne_se_deplace_pas_est_explique(connecte: TestClient) -> None:
    sans_date = {k: v for k, v in seance_prevue(dans(0)).items() if k != "date"}
    bloc = importer(connecte, seance_prevue(dans(2)), sans_date)

    assert "à venir" in changer(connecte, bloc, 0, 422, action="deplacer", au=dans(-1))["detail"]
    assert "à venir" in changer(connecte, bloc, 0, 422, action="deplacer")["detail"]
    assert "pas de date" in changer(connecte, bloc, 1, 422, action="deplacer", au=dans(3))["detail"]
    changer(connecte, bloc, 7, 404, action="abandonner")
    connecte.patch(f"/api/streetlifting/blocs/{bloc['id']}", json={"fin": dans(5)})
    assert "se termine" in changer(connecte, bloc, 0, 422, action="deplacer", au=dans(6))["detail"]


def test_une_seance_avancee_avant_le_debut_du_bloc_devient_celle_du_jour(connecte: TestClient) -> None:
    corps = {
        "nom": "Suite",
        "type": "force",
        "cycles": 1,
        "debut": dans(3),
        "seances": [seance_prevue(dans(3))],
    }
    bloc = connecte.post("/api/streetlifting/blocs", json=corps).json()
    assert du_jour(connecte)["bloc"] is None

    deplacer(connecte, bloc, 0, 0)

    assert du_jour(connecte)["bloc"]["rang_modele"] == 0


def test_un_bloc_clos_n_a_plus_rien_a_rattraper(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(-6)))
    connecte.patch(f"/api/streetlifting/blocs/{bloc['id']}", json={"fin": dans(-1)})

    assert connecte.get("/api/streetlifting/a-rattraper").json() == []


def test_le_journal_part_avec_l_export_et_le_programme_reste_intact(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(1)))
    deplacer(connecte, bloc, 0, 5)

    export = connecte.get("/api/compte/export").json()

    assert export["bloc"][0]["programme"][0]["date"] == dans(1)
    assert export["changementseance"][0]["au"] == dans(5)


@pytest.mark.parametrize(("decalage", "attendu"), [(0, 0), (6, 1)])
def test_la_prochaine_seance_suit_l_ordre_des_jours(decalage: int, attendu: int) -> None:
    """La première, repoussée après la deuxième, ne retient plus celle-ci."""

    def attendue(rang: int, jours: int) -> Attendue:
        jour = AUJOURD_HUI + dt.timedelta(days=jours)
        return Attendue(rang, rang, jour, jour, "traction", "force", 3)

    suite = [attendue(0, decalage), attendue(1, 2)]
    assert prochaine(suite, set(), AUJOURD_HUI) == attendu


def test_une_seance_sans_date_garde_sa_place_dans_la_suite() -> None:
    jour = AUJOURD_HUI + dt.timedelta(days=7)
    suite = [
        Attendue(0, 0, None, None, "traction", "force", 3),
        Attendue(1, 1, jour, jour, "dips", "force", 3),
    ]
    assert prochaine(suite, set(), AUJOURD_HUI) == 0


def test_deux_programmes_chacun_ses_changements(connecte: TestClient) -> None:
    un = importer(connecte, seance_prevue(dans(1)))
    deux = importer(connecte, dips(dans(2)))
    deplacer(connecte, un, 0, 9)

    assert [(p["bloc_id"], p["date"]) for p in planning(connecte)] == [
        (deux["id"], dans(2)),
        (un["id"], dans(9)),
    ]
    assert DIPS in [e["exercice_id"] for e in planning(connecte)[0]["exercices"]]


def test_le_briefing_dit_le_jour_de_la_seance_et_ce_qui_reste_a_rattraper(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(-8)), seance_prevue(dans(0)))
    deplacer(connecte, bloc, 1, 2)

    sections = connecte.get("/api/vie-courante/briefings/jour").json()["sections"]

    seance = next(s for s in sections if s["espace"] == "streetlifting")
    apres_demain = AUJOURD_HUI + dt.timedelta(days=2)
    assert seance["titre"] == "Prochaine séance"
    assert seance["lignes"][0] == f"Rien aujourd'hui : prévue le {apres_demain.day}/{apres_demain.month}"
    assert any(ligne.startswith("À rattraper : Traction 4×3") for ligne in seance["lignes"])


def test_un_bloc_clos_n_encombre_pas_la_seance_du_jour(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(-6)))
    connecte.patch(f"/api/streetlifting/blocs/{bloc['id']}", json={"fin": dans(-1)})

    assert du_jour(connecte)["a_rattraper"] == []


def test_la_veille_ou_le_lendemain_d_une_seance_lourde_se_signale_toujours(connecte: TestClient) -> None:
    legere = {"exercices": [{"exercice": "traction", "series": 1, "reps": 2, "charge_kg": 5, "rpe_cible": 6}]}
    bloc = importer(connecte, seance_prevue(dans(5)), seance_prevue(dans(20), **legere))

    veille = deplacer(connecte, bloc, 1, 4)["avertissements"]
    lendemain = deplacer(connecte, bloc, 1, 6)["avertissements"]

    assert "C'est la veille de « Traction 4×3 », sur le même mouvement" in veille
    assert any("de « Traction 4×3 »" in p or "séance d'avant" in p for p in lendemain)
    # Un autre mouvement ne gêne pas.
    autre = importer(connecte, dips(dans(20)))
    assert deplacer(connecte, autre, 0, 4)["avertissements"] == []
