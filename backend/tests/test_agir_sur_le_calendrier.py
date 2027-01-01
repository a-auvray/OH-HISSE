"""Modifier, déplacer, supprimer et rétablir depuis le calendrier : rien ne se perd, et tout le reste suit."""

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlmodel import Session, select

from app.models import Bloc
from tests.conftest import DIPS, MDP, TRACTION, TRACTION_PDC, creer_compte
from tests.test_changements import changer, deplacer, dips, du_jour, faire
from tests.test_planning import dans, importer, planning, seance_prevue

SEANCES = "/api/streetlifting/seances"


def lire(client: TestClient, url: str) -> Any:
    reponse = client.get(url)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def retoucher(client: TestClient, seance_id: int, code: int = 200, **corps: Any) -> Any:
    reponse = client.patch(f"{SEANCES}/{seance_id}", json=corps)
    assert reponse.status_code == code, reponse.text
    return reponse.json()


def changer_de_compte(client: TestClient, moteur: Engine) -> None:
    creer_compte(moteur, "autre@oh-hisse.fr")
    corps = {"email": "autre@oh-hisse.fr", "mot_de_passe": MDP}
    assert client.post("/api/auth/connexion", json=corps).status_code == 200


def ce_que_l_appli_en_dit(client: TestClient) -> dict[str, Any]:
    """Tout ce qui dépend des séances : les pages lisent ces adresses."""
    lu = {
        nom: lire(client, url)
        for nom, url in {
            "seances": SEANCES,
            "planning": f"/api/streetlifting/planning?debut={dans(-31)}&fin={dans(60)}",
            "retards": "/api/streetlifting/a-rattraper",
            "max": f"/api/streetlifting/max/{TRACTION}",
            "max_reels": "/api/streetlifting/max-reels",
            "evolution": f"/api/streetlifting/evolution/{TRACTION}",
            "du_jour": "/api/streetlifting/seance-du-jour",
            "blocs": "/api/streetlifting/blocs",
            "objectifs": "/api/objectifs",
            "bilan": "/api/vie-courante/briefings/semaine",
        }.items()
    }
    lu["statistiques"] = {
        s["id"]: s.get("valeur") for s in lire(client, "/api/succes")["succes"] if "valeur" in s
    }
    return lu


def une_vie(client: TestClient) -> tuple[dict[str, Any], dict[str, Any]]:
    """Un programme, un objectif qu'il vise, une pesée, et une séance entière rattachée au programme."""
    client.post("/api/vie-courante/pesees", json={"date": dans(-6), "poids_kg": 80})
    objectif = client.post(
        "/api/objectifs",
        json={
            "titre": "Traction +50",
            "exercice_id": TRACTION,
            "valeur_cible_kg": 50,
            "date_cible": dans(40),
        },
    ).json()
    bloc = importer(client, seance_prevue(dans(-3)), seance_prevue(dans(4)), dips(dans(6)))
    client.patch(f"/api/streetlifting/blocs/{bloc['id']}", json={"objectifs_ids": [objectif["id"]]})
    renfo = next(e["id"] for e in lire(client, "/api/streetlifting/exercices") if e["categorie"] == "renfo")
    corps = {
        "date": dans(-3),
        "nom": "Lourd du soir",
        "ressenti": 8,
        "note": "Prise qui glisse",
        "bloc_id": bloc["id"],
        "rang_modele": 0,
        "series": [
            {
                "exercice_id": TRACTION,
                "reps": 3,
                "lest_kg": 32.5,
                "rpe": 8.5,
                "methode": "cluster",
                "prises": ["pronation", "neutre", "supination"],
                "module": "force",
                "reps_prevues": 3,
                "lest_prevu_kg": 30,
                "rpe_cible": 8,
            },
            {"exercice_id": TRACTION, "reps": 1, "lest_kg": 45, "rpe": 9.5},
            {"exercice_id": TRACTION, "reps": 8, "lest_kg": 10, "type_serie": "backoff"},
            {"exercice_id": TRACTION, "reps": 2, "lest_kg": 45, "echec": True},
        ],
        "renfo": [{"exercice_id": renfo, "series": 4}],
    }
    seance = client.post(SEANCES, json=corps)
    assert seance.status_code == 201, seance.text
    return bloc, seance.json()


# --- Une séance faite ----------------------------------------------------------------------------


def test_supprimer_puis_annuler_rend_tout_a_l_identique(connecte: TestClient) -> None:
    _, seance = une_vie(connecte)
    avant = ce_que_l_appli_en_dit(connecte)

    retoucher(connecte, seance["id"], supprimee=True)
    sans = ce_que_l_appli_en_dit(connecte)
    retoucher(connecte, seance["id"], supprimee=False)

    # Supprimée, elle ne compte plus nulle part…
    assert sans["seances"] == [] and sans["max"] is None and sans["evolution"] == []
    assert all(m["actuel"] is None for m in sans["max_reels"])
    assert [r["rang_modele"] for r in sans["retards"]] == [0]  # sa place dans le programme se rouvre
    assert sans["blocs"][0]["seances_realisees"] == 0
    assert sans["statistiques"] != avant["statistiques"]
    # … et rétablie, tout est comme avant : séries, prises, renfo, note, ressenti, lien, et tous les calculs.
    assert ce_que_l_appli_en_dit(connecte) == avant


def test_l_ancienne_suppression_ne_perd_rien_non_plus(connecte: TestClient) -> None:
    """La page de saisie supprime par DELETE : la séance se retrouve dans la liste des supprimées."""
    _, seance = une_vie(connecte)
    avant = ce_que_l_appli_en_dit(connecte)

    assert connecte.delete(f"{SEANCES}/{seance['id']}").status_code == 204
    [supprimee] = lire(connecte, "/api/streetlifting/supprimees")
    assert (supprimee["seance_id"], supprimee["date"]) == (seance["id"], dans(-3))
    assert supprimee["titre"] == seance["titre"]

    retoucher(connecte, supprimee["seance_id"], supprimee=False)
    assert ce_que_l_appli_en_dit(connecte) == avant
    assert lire(connecte, "/api/streetlifting/supprimees") == []


def test_une_seance_supprimee_n_existe_plus_pour_le_reste(connecte: TestClient) -> None:
    seance = faire(connecte, 0)
    retoucher(connecte, seance["id"], supprimee=True)

    corps = {"date": dans(0), "series": [{"exercice_id": TRACTION, "reps": 1}]}
    assert connecte.get(f"{SEANCES}/{seance['id']}").status_code == 404
    assert connecte.put(f"{SEANCES}/{seance['id']}", json=corps).status_code == 404
    assert connecte.delete(f"{SEANCES}/{seance['id']}").status_code == 404
    retoucher(connecte, seance["id"], 404, date=dans(-1))


def test_changer_la_date_d_une_seance_faite_ne_change_que_sa_date(connecte: TestClient) -> None:
    _, seance = une_vie(connecte)
    avant = ce_que_l_appli_en_dit(connecte)

    deplacee = retoucher(connecte, seance["id"], date=dans(-1))

    assert deplacee["date"] == dans(-1)
    for champ in ("series", "renfo", "note", "ressenti", "nom", "bloc_id", "rang_modele"):
        assert deplacee[champ] == seance[champ]
    [point] = lire(connecte, f"/api/streetlifting/evolution/{TRACTION}")
    assert point["date"] == dans(-1)
    assert lire(connecte, "/api/streetlifting/max-reels")[0]["actuel"]["date"] == dans(-1)

    retoucher(connecte, seance["id"], date=dans(-3))
    assert ce_que_l_appli_en_dit(connecte) == avant


def test_une_seance_faite_ne_va_jamais_dans_le_futur(connecte: TestClient) -> None:
    seance = faire(connecte, 0)

    assert "à venir" in retoucher(connecte, seance["id"], 422, date=dans(1))["detail"]
    assert lire(connecte, SEANCES)[0]["date"] == dans(0)


def test_une_seance_reconnue_suit_sa_nouvelle_date(connecte: TestClient) -> None:
    """Reconnue par l'appli, pas rattachée : trop loin de son jour, la séance prévue attend à nouveau."""
    importer(connecte, seance_prevue(dans(-1)), seance_prevue(dans(30)))
    seance = faire(connecte, -1)
    assert seance["programme"]["rang_modele"] == 0

    assert retoucher(connecte, seance["id"], date=dans(-25))["programme"] is None
    assert planning(connecte)[0]["statut"] == "a_rattraper"
    assert retoucher(connecte, seance["id"], date=dans(-1))["programme"]["rang_modele"] == 0


def test_deux_seances_le_meme_jour_une_seule_est_supprimee(connecte: TestClient) -> None:
    une, deux = faire(connecte, 0), faire(connecte, 0, note="La deuxième")

    retoucher(connecte, une["id"], supprimee=True)

    assert [s["id"] for s in lire(connecte, SEANCES)] == [deux["id"]]
    retoucher(connecte, une["id"], supprimee=False)
    assert [s["id"] for s in lire(connecte, SEANCES)] == [une["id"], deux["id"]]


def test_on_ne_touche_pas_a_la_seance_d_un_autre(connecte: TestClient, moteur: Engine) -> None:
    seance = faire(connecte, 0)
    changer_de_compte(connecte, moteur)
    retoucher(connecte, seance["id"], 404, supprimee=True)
    retoucher(connecte, seance["id"], 404, supprimee=False)


def test_un_succes_obtenu_reste_meme_si_sa_seance_est_supprimee(connecte: TestClient) -> None:
    _, seance = une_vie(connecte)
    obtenus = {s["id"] for s in lire(connecte, "/api/succes")["succes"] if s["obtenu_le"]}
    retoucher(connecte, seance["id"], supprimee=True)

    assert {s["id"] for s in lire(connecte, "/api/succes")["succes"] if s["obtenu_le"]} == obtenus


# --- Une séance prévue ---------------------------------------------------------------------------


def test_retirer_une_seance_prevue_l_enleve_du_calendrier_et_du_programme(
    connecte: TestClient, moteur: Engine
) -> None:
    bloc = importer(connecte, seance_prevue(dans(0)), seance_prevue(dans(4)))
    avant = planning(connecte)
    with Session(moteur) as session:
        programme = session.exec(select(Bloc)).one().programme

    changer(connecte, bloc, 0, action="retirer")

    assert [p["rang_modele"] for p in planning(connecte)] == [1]
    assert du_jour(connecte)["bloc"]["rang_modele"] == 1
    with Session(moteur) as session:
        assert session.exec(select(Bloc)).one().programme == programme
    [lu] = lire(connecte, "/api/streetlifting/blocs")
    assert len(lu["seances"]) == 2
    assert (lu["changements"][0]["abandonnee"], lu["changements"][0]["retiree"]) == (True, True)
    [supprimee] = lire(connecte, "/api/streetlifting/supprimees")
    assert (supprimee["bloc_id"], supprimee["rang_modele"], supprimee["titre"]) == (
        bloc["id"],
        0,
        "Traction 4×3",
    )

    changer(connecte, bloc, 0, action="annuler")
    remise = planning(connecte)
    assert [ligne["action"] for ligne in remise[0].pop("journal")] == ["retirer"]
    avant[0].pop("journal")
    assert remise == avant


def test_une_seance_abandonnee_se_retire_puis_redevient_abandonnee(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(-2)), seance_prevue(dans(4)))
    changer(connecte, bloc, 0, action="abandonner")
    changer(connecte, bloc, 0, action="retirer")
    assert [p["rang_modele"] for p in planning(connecte)] == [1]

    changer(connecte, bloc, 0, action="annuler")
    assert (planning(connecte)[0]["statut"], planning(connecte)[0]["date"]) == ("abandonnee", dans(-2))
    # La reprendre, c'est lui donner un nouveau jour.
    deplacer(connecte, bloc, 0, 1, confirme=True)
    assert (planning(connecte)[0]["statut"], planning(connecte)[0]["date"]) == ("prevue", dans(1))


def test_une_seance_retiree_ne_compte_pas_comme_manquee(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(-3)), seance_prevue(dans(4)))
    assert len(lire(connecte, "/api/streetlifting/a-rattraper")) == 1

    changer(connecte, bloc, 0, action="retirer")

    assert lire(connecte, "/api/streetlifting/a-rattraper") == []
    assert du_jour(connecte)["a_rattraper"] == []


VOULU = {
    "exercices": [
        {"exercice_id": TRACTION, "series": 5, "reps": 2, "charge_kg": 35, "rpe_cible": 8},
        {"exercice_id": DIPS, "series": 3, "reps": 6, "charge_kg": 20},
    ]
}


def test_modifier_une_seance_prevue_pour_ce_jour_seulement(connecte: TestClient, moteur: Engine) -> None:
    bloc = importer(connecte, seance_prevue(dans(0), date_fin=dans(2)), seance_prevue(dans(4)))
    avant = planning(connecte)
    with Session(moteur) as session:
        programme = session.exec(select(Bloc)).one().programme

    changer(connecte, bloc, 0, action="modifier", contenu=VOULU)

    modifiee, autre = planning(connecte)
    assert modifiee["modifiee"] is True and modifiee["titre"] == "Traction 5×2 + Dips 3×6"
    assert (modifiee["date"], modifiee["date_fin"], modifiee["prevue_le"]) == (dans(0), dans(2), None)
    assert [(e["series"], e["reps"], e["charge_kg"]) for e in modifiee["exercices"]] == [
        (5, 2, 35),
        (3, 6, 20),
    ]
    assert modifiee["journal"][0]["action"] == "modifier"
    assert autre == avant[1]
    # La séance du jour propose bien ce qui a été choisi, sans y retoucher.
    assert [(p["series"], p["reps"], p["lest_kg"]) for p in du_jour(connecte)["propositions"]] == [
        (5, 2, 35),
        (3, 6, 20),
    ]
    with Session(moteur) as session:
        assert session.exec(select(Bloc)).one().programme == programme

    changer(connecte, bloc, 0, action="annuler")
    assert planning(connecte)[0]["exercices"] == avant[0]["exercices"]
    assert planning(connecte)[0]["titre"] == "Traction 4×3"


def test_une_seance_modifiee_puis_decalee_garde_ses_exercices(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(1)))
    changer(connecte, bloc, 0, action="modifier", contenu=VOULU)
    deplacer(connecte, bloc, 0, 3)

    [prevue] = planning(connecte)
    assert (prevue["date"], prevue["titre"]) == (dans(3), "Traction 5×2 + Dips 3×6")
    changer(connecte, bloc, 0, action="annuler")
    assert (planning(connecte)[0]["date"], planning(connecte)[0]["modifiee"]) == (dans(1), True)


def test_une_charge_choisie_n_est_pas_adaptee(connecte: TestClient) -> None:
    """Des séances trop dures font baisser les charges du programme ; celle que tu écris toi-même reste."""
    connecte.post("/api/vie-courante/pesees", json={"date": dans(-20), "poids_kg": 80})
    bloc = importer(connecte, *(seance_prevue(dans(j)) for j in (-9, -5, -2, 3)))
    for rang, jours in enumerate((-9, -5, -2)):
        series = [{"exercice_id": TRACTION, "reps": 3, "lest_kg": 30, "rpe": 10} for _ in range(4)]
        faire(connecte, jours, series=series, bloc_id=bloc["id"], rang_modele=rang)
    [ligne] = planning(connecte)[0]["exercices"]
    assert ligne["charge_kg"] < 30 and ligne["charge_ecrite_kg"] == 30

    voulu = {"exercices": [{"exercice_id": TRACTION, "series": 4, "reps": 3, "charge_kg": 31}]}
    changer(connecte, bloc, 3, action="modifier", contenu=voulu)

    [ligne] = planning(connecte)[0]["exercices"]
    assert (ligne["charge_kg"], ligne["charge_ecrite_kg"]) == (31, None)


def test_la_seance_faite_se_reconnait_a_ce_qu_on_avait_choisi(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(0)))
    pdc = {"exercices": [{"exercice_id": DIPS, "series": 3, "reps": 5, "charge_kg": 20}]}
    changer(connecte, bloc, 0, action="modifier", contenu=pdc)

    series = [{"exercice_id": DIPS, "reps": 5, "lest_kg": 20} for _ in range(3)]
    assert faire(connecte, 0, series=series)["programme"]["titre"] == "Dips 3×5"


def test_le_type_suit_ce_qu_on_en_fait(connecte: TestClient) -> None:
    un = {"exercice": "traction", "series": 1, "reps": 1, "charge_kg": 47.5}
    bloc = importer(connecte, seance_prevue(dans(1), nom="TEST 1RM", exercices=[un]))
    assert planning(connecte)[0]["type_seance"] == "test"

    pompe = {"exercices": [{"exercice_id": TRACTION_PDC, "series": 5, "reps": 8}]}
    changer(connecte, bloc, 0, action="modifier", contenu=pompe)
    assert planning(connecte)[0]["type_seance"] == "poids_de_corps"

    plus_leger = {"exercices": [{"exercice_id": TRACTION, "series": 1, "reps": 1, "charge_kg": 45}]}
    changer(connecte, bloc, 0, action="modifier", contenu=plus_leger)
    assert planning(connecte)[0]["titre"] == "Test 1RM Traction"


def test_la_montee_en_charge_du_programme_reste(connecte: TestClient) -> None:
    monte = {"exercice": "traction", "series": 1, "reps": 2, "charge_kg": 20, "echauffement": True}
    lourd = {"exercice": "traction", "series": 1, "reps": 1, "charge_kg": 47.5}
    bloc = importer(connecte, seance_prevue(dans(1), exercices=[monte, lourd]))
    leger = {"exercices": [{"exercice_id": TRACTION, "series": 1, "reps": 1, "charge_kg": 45}]}
    changer(connecte, bloc, 0, action="modifier", contenu=leger)

    [prevue] = planning(connecte)
    assert [e["charge_kg"] for e in prevue["exercices"]] == [45]
    assert 20 in [p["charge_kg"] for p in prevue["echauffement"]]


def test_une_plage_de_series_inchangee_reste_une_plage(connecte: TestClient) -> None:
    ligne = {"exercice": "traction", "series": [3, 5], "reps": 3, "charge_kg": 30}
    bloc = importer(connecte, seance_prevue(dans(1), exercices=[ligne]))
    voulu = {"exercices": [{"exercice_id": TRACTION, "series": 3, "reps": 3, "charge_kg": 32.5}]}
    changer(connecte, bloc, 0, action="modifier", contenu=voulu)

    assert planning(connecte)[0]["titre"] == "Traction 3–5×3"


def test_ce_qui_ne_se_modifie_pas_est_explique(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(0)))
    renfo = next(e["id"] for e in lire(connecte, "/api/streetlifting/exercices") if e["categorie"] == "renfo")
    faux = {"exercices": [{"exercice_id": renfo, "series": 3, "reps": 5}]}
    assert "renfo" in changer(connecte, bloc, 0, 422, action="modifier", contenu=faux)["detail"]
    changer(connecte, bloc, 0, 422, action="modifier", contenu={"exercices": []})
    assert "à la place" in changer(connecte, bloc, 0, 422, action="modifier")["detail"]

    faire(connecte, 0, bloc_id=bloc["id"], rang_modele=0)
    assert "déjà faite" in changer(connecte, bloc, 0, 422, action="modifier", contenu=VOULU)["detail"]
    assert "déjà faite" in changer(connecte, bloc, 0, 422, action="retirer")["detail"]

    corps = {"nom": "Boucle", "type": "force", "cycles": 3, "seances": [seance_prevue(dans(1))]}
    boucle = connecte.post("/api/streetlifting/blocs", json=corps).json()
    assert "se répète" in changer(connecte, boucle, 0, 422, action="modifier", contenu=VOULU)["detail"]


# --- Avec les imports et les exports -------------------------------------------------------------


def test_reimporter_l_export_garde_la_modification(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(1)), seance_prevue(dans(5)))
    changer(connecte, bloc, 0, action="modifier", contenu=VOULU)
    texte = lire(connecte, "/api/streetlifting/blocs/pour-ia")["contenu"]

    fait = connecte.post("/api/streetlifting/blocs/import", json={"texte": texte}).json()

    assert fait["ignores"] == ["Pic"]
    assert planning(connecte)[0]["titre"] == "Traction 5×2 + Dips 3×6"


def test_un_nouveau_texte_l_emporte_et_se_defait(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(1)), seance_prevue(dans(5)))
    changer(connecte, bloc, 0, action="modifier", contenu=VOULU)
    texte = lire(connecte, "/api/streetlifting/blocs/pour-ia")["contenu"]
    nouveau = texte.replace('"series": 5, "reps": 2', '"series": 6, "reps": 2')
    assert nouveau != texte

    assert connecte.post("/api/streetlifting/blocs/import", json={"texte": nouveau}).json()["remplaces"] == [
        "Pic"
    ]
    assert planning(connecte)[0]["titre"] == "Traction 6×2 + Dips 3×6"
    assert planning(connecte)[0]["modifiee"] is False

    connecte.post(f"/api/streetlifting/blocs/{bloc['id']}/revenir")
    assert planning(connecte)[0]["titre"] == "Traction 5×2 + Dips 3×6"


def test_une_restauration_remet_aussi_ce_qui_a_ete_change(connecte: TestClient, moteur: Engine) -> None:
    bloc = importer(connecte, seance_prevue(dans(1)), seance_prevue(dans(5)))
    changer(connecte, bloc, 0, action="modifier", contenu=VOULU)
    changer(connecte, bloc, 1, action="retirer")
    seance = faire(connecte, -20)
    retoucher(connecte, seance["id"], supprimee=True)
    export = lire(connecte, "/api/compte/export")

    changer_de_compte(connecte, moteur)
    assert connecte.post("/api/compte/restauration", json=export).status_code == 200

    assert [p["titre"] for p in planning(connecte)] == ["Traction 5×2 + Dips 3×6"]
    assert lire(connecte, SEANCES) == []
    assert len(lire(connecte, "/api/streetlifting/supprimees")) == 2
