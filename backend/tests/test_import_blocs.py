"""Importer plusieurs blocs d'un coup : ajouter, remplacer sans rien perdre, ignorer, revenir en arrière."""

import json
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, select

from app.models import VersionBloc
from app.services import export_ia
from tests.conftest import DIPS, TRACTION
from tests.test_changements import changer, deplacer, dips, du_jour, faire
from tests.test_planning import dans, planning, seance_prevue

DOCS = Path(__file__).parents[2] / "docs"
IMPORT = "/api/streetlifting/blocs/import"


def bloc(nom: str, *seances: dict[str, Any], **extra: Any) -> dict[str, Any]:
    return {"nom": nom, "type": "force", "cycles": 1, "debut": dans(-10), "seances": list(seances)} | extra


def texte(*blocs: dict[str, Any]) -> str:
    return json.dumps({"blocs": list(blocs)}, ensure_ascii=False)


def apercu(client: TestClient, contenu: str, **extra: Any) -> dict[str, Any]:
    reponse = client.post(f"{IMPORT}/apercu", json={"texte": contenu} | extra)
    assert reponse.status_code == 200, reponse.text
    lu: dict[str, Any] = reponse.json()
    return lu


def importer(client: TestClient, contenu: str, code: int = 201, **extra: Any) -> dict[str, Any]:
    reponse = client.post(IMPORT, json={"texte": contenu} | extra)
    assert reponse.status_code == code, reponse.text
    lu: dict[str, Any] = reponse.json()
    return lu


def blocs(client: TestClient) -> dict[str, dict[str, Any]]:
    return {b["nom"]: b for b in client.get("/api/streetlifting/blocs").json()}


def exporter(client: TestClient) -> dict[str, Any]:
    lu: dict[str, Any] = json.loads(client.get("/api/streetlifting/blocs/pour-ia").json()["contenu"])
    return lu


def actions(lu: dict[str, Any]) -> list[str]:
    return [b["action"] for b in lu["blocs"]]


FORCE = bloc("Force", seance_prevue(dans(1)), seance_prevue(dans(8)))
DIPS_LOURDS = bloc("Dips", dips(dans(2)), dips(dans(30)), type="specifique")


# --- Lire plusieurs blocs, quelle que soit la façon de les écrire ----------------------------------


@pytest.mark.parametrize(
    "ecrit",
    [
        texte(FORCE, DIPS_LOURDS),
        json.dumps([FORCE, DIPS_LOURDS]),
        json.dumps(FORCE) + "\n\n" + json.dumps(DIPS_LOURDS),
        f"Un :\n```json\n{json.dumps(FORCE)}\n```\nDeux :\n```json\n{json.dumps(DIPS_LOURDS)}\n```\n",
        json.dumps({"programmes": {"Force": FORCE, "Dips": DIPS_LOURDS}}),
        json.dumps([{"bloc": FORCE}, {"bloc": DIPS_LOURDS}]),
        json.dumps(texte(FORCE, DIPS_LOURDS)),
        "Voici [tes deux blocs] :\n" + texte(FORCE, DIPS_LOURDS),
        json.dumps([FORCE, DIPS_LOURDS]).replace('"', "&quot;"),
        texte(FORCE, DIPS_LOURDS).lstrip("{ "),
        "\n".join("> " + ligne for ligne in json.dumps([FORCE, DIPS_LOURDS], indent=1).splitlines()),
    ],
    ids=[
        "blocs",
        "liste",
        "a-la-suite",
        "deux-encadres",
        "par-nom",
        "emballes",
        "echappe",
        "crochets-avant",
        "guillemets-du-web",
        "premiere-accolade-perdue",
        "citation",
    ],
)
def test_plusieurs_blocs_se_lisent_ensemble(connecte: TestClient, ecrit: str) -> None:
    lu = apercu(connecte, ecrit)

    assert [b["bloc"]["nom"] for b in lu["blocs"]] == ["Force", "Dips"]
    assert (actions(lu), lu["erreurs"]) == (["ajouter", "ajouter"], [])
    assert blocs(connecte) == {}  # l'aperçu n'enregistre rien

    assert importer(connecte, ecrit)["ajoutes"] == ["Force", "Dips"]
    assert {n: b["fin_prevue"] for n, b in blocs(connecte).items()} == {"Force": dans(8), "Dips": dans(30)}


def test_un_bloc_illisible_est_signale_sans_perdre_les_autres(connecte: TestClient) -> None:
    ecrit = f'```json\n{json.dumps(FORCE)}\n```\n```json\n{{"nom": "Dips", "seances": [\n```'

    lu = apercu(connecte, ecrit)

    assert [b["bloc"]["nom"] for b in lu["blocs"]] == ["Force"]
    assert len(lu["erreurs"]) == 1


def test_un_bloc_sans_seance_est_montre_avec_son_erreur(connecte: TestClient) -> None:
    lu = apercu(connecte, texte(FORCE, bloc("Vide")))

    assert (lu["blocs"][1]["bloc"], lu["blocs"][1]["action"]) == (None, "ignorer")
    assert lu["blocs"][1]["erreurs"]


@pytest.mark.parametrize("ecrit", ["Rien du tout ici.", "", "{ pas fini", '{"nom": "x", "seances": [...]}'])
def test_un_texte_sans_bloc_dit_pourquoi_et_ne_cree_rien(connecte: TestClient, ecrit: str) -> None:
    lu = apercu(connecte, ecrit)

    assert lu["blocs"] == []
    assert lu["erreurs"][0]["message"]
    assert importer(connecte, ecrit, 422)["detail"]
    assert blocs(connecte) == {}


def test_le_meme_bloc_ecrit_deux_fois_ne_compte_qu_une_fois(connecte: TestClient) -> None:
    assert actions(apercu(connecte, texte(FORCE, FORCE))) == ["ajouter", "ignorer"]
    assert importer(connecte, texte(FORCE, FORCE))["ajoutes"] == ["Force"]


def test_des_objectifs_communs_vont_au_bloc_qui_travaille_le_mouvement(connecte: TestClient) -> None:
    buts = [
        {"exercice": "traction", "valeur_cible_kg": 60, "date_cible": dans(90)},
        {"exercice": "dips", "valeur_cible_kg": 80, "date_cible": dans(90)},
    ]

    lu = apercu(connecte, json.dumps({"blocs": [FORCE, DIPS_LOURDS], "objectifs": buts}))

    assert [[o["exercice"] for o in b["bloc"]["objectifs"]] for b in lu["blocs"]] == [["traction"], ["dips"]]


# --- Remplacer sans perdre --------------------------------------------------------------------------


def test_reimporter_ce_que_l_appli_exporte_ne_change_rien(connecte: TestClient) -> None:
    importer(connecte, texte(FORCE, DIPS_LOURDS))
    faire(connecte, 1)
    deplacer(connecte, blocs(connecte)["Dips"], 0, 4)
    avant = blocs(connecte)

    export = exporter(connecte)
    lu = apercu(connecte, json.dumps(export))

    assert (actions(lu), lu["inchanges"]) == (["ignorer", "ignorer"], [])
    assert [b["avertissements"] for b in lu["blocs"]] == [[], []]
    fait = next(s for b in export["blocs"] for s in b["seances"] if "faite_le" in s)
    assert (fait["faite_le"], fait["fait"]) == (dans(1), "Traction lestée 4×3 à 30 kg, RPE 9")
    importer(connecte, json.dumps(export))
    assert blocs(connecte) == avant


def test_l_exemple_du_brief_un_bloc_finit_le_suivant_arrive(connecte: TestClient) -> None:
    """Le bloc de force se termine, celui de dips continue : l'IA rend les deux et un troisième."""
    importer(connecte, texte(FORCE, DIPS_LOURDS))
    seance = faire(connecte, 1)
    export = exporter(connecte)
    export["blocs"].append(bloc("Volume", seance_prevue(dans(15)), seance_prevue(dans(40)), type="volume"))

    lu = apercu(connecte, json.dumps(export))
    importer(connecte, json.dumps(export))

    assert sorted(actions(lu)) == ["ajouter", "ignorer", "ignorer"]
    apres = blocs(connecte)
    assert set(apres) == {"Force", "Dips", "Volume"}
    assert [f["seance_id"] for f in apres["Force"]["faites"]] == [seance["id"]]
    assert [p["date"] for p in planning(connecte)] == [dans(j) for j in (2, 8, 15, 30, 40)]


def test_remplacer_garde_les_seances_faites_meme_absentes_du_texte(connecte: TestClient) -> None:
    importer(connecte, texte(bloc("Force", *(seance_prevue(dans(j)) for j in (-3, 1, 8)))))
    seance = faire(connecte, -3)
    neuf = bloc("force", seance_prevue(dans(1)), seance_prevue(dans(8)) | {"nom": "Autre"}, dips(dans(12)))

    lu = apercu(connecte, texte(neuf))

    [b] = lu["blocs"]
    assert (b["action"], b["existant"]["nom"]) == ("remplacer", "Force")
    bilan = b["bilan"]
    assert (bilan["faites"], bilan["ajoutees"], bilan["retirees"]) == (1, 1, [])
    assert bilan["inchangees"] + bilan["modifiees"] == 2

    assert importer(connecte, texte(neuf))["remplaces"] == ["force"]
    [apres] = blocs(connecte).values()
    assert [s["date"] for s in apres["seances"]] == [dans(-3), dans(1), dans(8), dans(12)]
    assert [f["seance_id"] for f in apres["faites"]] == [seance["id"]]
    assert apres["remplacee_le"] is not None


def test_une_seance_retiree_est_annoncee_et_un_decalage_suit_sa_seance(connecte: TestClient) -> None:
    importer(connecte, texte(bloc("Force", *(seance_prevue(dans(j)) for j in (1, 5, 9)))))
    deplacer(connecte, blocs(connecte)["Force"], 2, 11)
    # Le texte ne connaît pas le décalage : il donne encore l'ancien jour.
    neuf = bloc("Force", seance_prevue(dans(5)), seance_prevue(dans(9)), dips(dans(20)))

    bilan = apercu(connecte, texte(neuf))["blocs"][0]["bilan"]
    importer(connecte, texte(neuf))

    assert (len(bilan["retirees"]), bilan["inchangees"], bilan["ajoutees"]) == (1, 2, 1)
    [apres] = blocs(connecte).values()
    assert [s["date"] for s in apres["seances"]] == [dans(5), dans(11), dans(20)]
    assert [(c["rang_modele"], c["prevue_le"]) for c in apres["changements"]] == [(1, dans(9))]


def test_l_apercu_tient_compte_des_seances_decalees(connecte: TestClient) -> None:
    importer(connecte, texte(bloc("Force", seance_prevue(dans(1)), seance_prevue(dans(9)))))
    deplacer(connecte, blocs(connecte)["Force"], 0, 4)
    export = exporter(connecte)
    export["blocs"][0]["seances"].append(seance_prevue(dans(20)))
    export["blocs"].append(bloc("Dips", dips(dans(4))))

    lu = apercu(connecte, json.dumps(export))

    assert actions(lu) == ["remplacer", "ajouter"]
    assert len(lu["avertissements"]) == 1  # le jour du décalage, pas l'ancien


def test_des_seances_deja_passees_previennent(connecte: TestClient) -> None:
    lu = apercu(connecte, texte(bloc("Force", *(seance_prevue(dans(j)) for j in (-6, -4, 2)))))

    assert any("2 séances sont déjà passées" in a for a in lu["blocs"][0]["avertissements"])


def test_une_seance_choisie_a_la_main_suit_sa_place(connecte: TestClient) -> None:
    importer(connecte, texte(bloc("Force", seance_prevue(dans(1)), seance_prevue(dans(8)))))
    avant = blocs(connecte)["Force"]
    faire(connecte, 0, bloc_id=avant["id"], rang_modele=1)

    importer(connecte, texte(bloc("Force", dips(dans(3)), seance_prevue(dans(1)), seance_prevue(dans(8)))))

    [apres] = blocs(connecte).values()
    assert [s["date"] for s in apres["seances"]] == [dans(1), dans(3), dans(8)]
    assert [f["rang_modele"] for f in apres["faites"]] == [2]


def test_un_bloc_fini_du_meme_nom_n_est_pas_ecrase(connecte: TestClient) -> None:
    importer(connecte, texte(bloc("Force", seance_prevue(dans(-3)))))
    faire(connecte, -3)

    lu = apercu(connecte, texte(bloc("Force", seance_prevue(dans(4)))))

    assert actions(lu) == ["ajouter"]
    assert "à côté" in lu["blocs"][0]["avertissements"][0]


def test_un_bloc_fini_qu_on_prolonge_reprend_sans_doublon(connecte: TestClient) -> None:
    importer(connecte, texte(bloc("Force", seance_prevue(dans(-3)))))
    faire(connecte, -3)
    export = exporter(connecte)
    export["blocs"][0]["seances"].append(seance_prevue(dans(4)))

    assert actions(apercu(connecte, json.dumps(export))) == ["remplacer"]
    importer(connecte, json.dumps(export))

    [apres] = blocs(connecte).values()
    assert (len(apres["seances"]), len(apres["faites"]), apres["actif"]) == (2, 1, True)


def test_un_bloc_clos_qu_on_remplace_reprend(connecte: TestClient) -> None:
    importer(connecte, texte(FORCE))
    numero = blocs(connecte)["Force"]["id"]
    connecte.patch(f"/api/streetlifting/blocs/{numero}", json={"fin": dans(-1)})
    neuf = texte(bloc("Force", seance_prevue(dans(1)), dips(dans(6))))

    importer(connecte, neuf, choix={"0": numero})

    [apres] = blocs(connecte).values()
    assert (apres["id"], apres["fin"], apres["actif"]) == (numero, None, True)


def test_une_seance_abandonnee_le_reste_apres_un_aller_retour(connecte: TestClient) -> None:
    importer(connecte, texte(FORCE))
    changer(connecte, blocs(connecte)["Force"], 0, action="abandonner")
    export = exporter(connecte)
    assert export["blocs"][0]["seances"][0]["abandonnee"] is True
    export["blocs"][0]["seances"].append(dips(dans(12)))

    importer(connecte, json.dumps(export))

    [apres] = blocs(connecte).values()
    assert [(c["rang_modele"], c["abandonnee"]) for c in apres["changements"]] == [(0, True)]


def test_un_programme_qui_se_repete_se_remplace_en_entier(connecte: TestClient) -> None:
    def cycle(*reps: int) -> dict[str, Any]:
        lignes = [{"exercices": [{"exercice": "traction", "series": 3, "reps": r}]} for r in reps]
        return bloc("Cycle", *({"nom": f"S{i}"} | s for i, s in enumerate(lignes)), cycles=4)

    importer(connecte, texte(cycle(5, 3)))

    bilan = apercu(connecte, texte(cycle(5, 4, 6)))["blocs"][0]["bilan"]
    importer(connecte, texte(cycle(5, 4, 6)))

    assert (bilan["inchangees"], bilan["modifiees"], bilan["ajoutees"]) == (1, 1, 1)
    assert blocs(connecte)["Cycle"]["seances_total"] == 12


def test_on_choisit_bloc_par_bloc(connecte: TestClient) -> None:
    importer(connecte, texte(FORCE, DIPS_LOURDS))
    ids = {n: b["id"] for n, b in blocs(connecte).items()}
    neuf = texte(bloc("Suite", seance_prevue(dans(9))), bloc("Force", seance_prevue(dans(8))), DIPS_LOURDS)
    choix = {"0": ids["Dips"], "1": "ajouter", "2": "ignorer"}

    fait = importer(connecte, neuf, choix=choix)

    assert (fait["remplaces"], fait["ajoutes"], fait["ignores"]) == (["Suite"], ["Force"], ["Dips"])
    noms = [b["nom"] for b in connecte.get("/api/streetlifting/blocs").json()]
    assert sorted(noms) == ["Force", "Force", "Suite"]


def test_on_ne_remplace_pas_le_bloc_d_un_autre(connecte: TestClient) -> None:
    assert importer(connecte, texte(FORCE), 404, choix={"0": 999})
    assert blocs(connecte) == {}


def test_tout_ou_rien(connecte: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    from fastapi import HTTPException

    from app.services import blocs as service

    vrai = service.verifier_programme

    def refuse(session: Any, utilisateur: Any, donnees: Any) -> Any:
        if donnees.nom == "Dips":
            raise HTTPException(422, "non")
        return vrai(session, utilisateur, donnees)

    monkeypatch.setattr(service, "verifier_programme", refuse)

    importer(connecte, texte(FORCE, DIPS_LOURDS), 422)

    assert blocs(connecte) == {}


def test_l_objectif_de_depart_est_rattache_et_les_anciens_restent(connecte: TestClient) -> None:
    but = {"exercice": "traction", "valeur_cible_kg": 60, "date_cible": dans(90)}
    importer(connecte, texte(FORCE | {"objectifs": [but]}))
    autre = {"titre": "Dips 80", "exercice_id": DIPS, "valeur_cible_kg": 80, "date_cible": dans(90)}
    choisi = connecte.post("/api/objectifs", json=autre).json()["id"]

    importer(connecte, texte(bloc("Force", seance_prevue(dans(1)), dips(dans(6)))), objectif_id=choisi)

    assert len(blocs(connecte)["Force"]["objectifs_ids"]) == 2


def test_un_objectif_change_dans_le_texte_n_ecrase_pas_le_tien(connecte: TestClient) -> None:
    but = {"titre": "Cap", "exercice": "traction", "valeur_cible_kg": 60, "date_cible": dans(90)}
    importer(connecte, texte(FORCE | {"objectifs": [but]}))

    lu = apercu(connecte, texte(FORCE | {"objectifs": [but | {"valeur_cible_kg": 70}]}))

    assert any("« Cap » existe déjà" in a for a in lu["blocs"][0]["avertissements"])


# --- Revenir en arrière -----------------------------------------------------------------------------


def test_revenir_remet_tout_comme_avant(connecte: TestClient, session: Session) -> None:
    but = {"exercice": "traction", "valeur_cible_kg": 60, "date_cible": dans(90)}
    importer(connecte, texte(bloc("Force", *(seance_prevue(dans(j)) for j in (1, 5, 9)), objectifs=[but])))
    lu = blocs(connecte)["Force"]
    faire(connecte, 0, bloc_id=lu["id"], rang_modele=1)
    deplacer(connecte, lu, 0, 2)
    avant = blocs(connecte)["Force"]
    importer(connecte, texte(bloc("Force", dips(dans(3)), type="volume")))
    assert blocs(connecte)["Force"]["type"] == "volume"

    revenu = connecte.post(f"/api/streetlifting/blocs/{lu['id']}/revenir")

    assert revenu.status_code == 200
    apres = revenu.json()
    for journal in (avant, apres):
        for c in journal["changements"]:
            for ligne in c["journal"]:
                del ligne["fait_le"]
    assert apres == avant
    assert session.exec(select(VersionBloc)).all() == []
    assert connecte.post(f"/api/streetlifting/blocs/{lu['id']}/revenir").status_code == 422


def test_revenir_garde_une_seance_faite_depuis(connecte: TestClient) -> None:
    importer(connecte, texte(bloc("Force", seance_prevue(dans(0)))))
    importer(connecte, texte(bloc("Force", seance_prevue(dans(0)), dips(dans(4)))))
    lu = blocs(connecte)["Force"]
    seance = faire(connecte, 0, bloc_id=lu["id"], rang_modele=0)

    apres = connecte.post(f"/api/streetlifting/blocs/{lu['id']}/revenir").json()

    assert [f["seance_id"] for f in apres["faites"]] == [seance["id"]]
    assert len(connecte.get("/api/streetlifting/seances").json()) == 1


# --- Deux blocs le même jour ------------------------------------------------------------------------


def test_deux_blocs_le_meme_jour_font_une_seule_seance(connecte: TestClient) -> None:
    lu = apercu(connecte, texte(bloc("Force", seance_prevue(dans(0))), bloc("Dips", dips(dans(0)))))
    assert any("deux blocs prévoient une séance" in a for a in lu["avertissements"])
    importer(connecte, texte(bloc("Force", seance_prevue(dans(0))), bloc("Dips", dips(dans(0)))))

    seance = du_jour(connecte)

    assert {p["exercice_id"] for p in seance["propositions"]} == {TRACTION, DIPS}
    assert {s["bloc"]["nom"] for s in seance["reunies"]} == {"Force", "Dips"}
    assert " + " in seance["nom"]

    series = [
        {"exercice_id": e, "reps": 3, "lest_kg": 30, "rpe": 9} for e in (TRACTION, DIPS) for _ in range(4)
    ]
    corps = {
        "date": dans(0),
        "series": series,
        "bloc_id": seance["bloc"]["id"],
        "rang_modele": seance["bloc"]["rang_modele"],
    }
    assert connecte.post("/api/streetlifting/seances", json=corps).status_code == 201
    # Faite une fois, elle compte pour les deux blocs, et ne revient ni au planning ni à rattraper.
    assert [len(b["faites"]) for b in blocs(connecte).values()] == [1, 1]
    assert planning(connecte) == []


def test_le_plus_lourd_passe_en_premier(connecte: TestClient) -> None:
    volume = dips(dans(0), type_seance="volume")
    lourd = seance_prevue(dans(0), type_seance="force")
    importer(connecte, texte(bloc("Force", lourd), bloc("Volume", volume, debut=dans(-1))))

    assert [p["exercice_id"] for p in du_jour(connecte)["propositions"]] == [TRACTION, DIPS]


def test_deux_blocs_du_meme_mouvement_se_reconnaissent_a_leurs_repetitions(connecte: TestClient) -> None:
    volume = seance_prevue(dans(0)) | {"exercices": [{"exercice": "traction", "series": 3, "reps": 10}]}
    importer(connecte, texte(bloc("Force", seance_prevue(dans(0))), bloc("Volume", volume)))
    series = [{"exercice_id": TRACTION, "reps": r, "lest_kg": 10, "rpe": 8} for r in (3, 3, 3, 3, 10, 10, 10)]

    assert connecte.post("/api/streetlifting/seances", json={"date": dans(0), "series": series}).is_success

    assert [len(b["faites"]) for b in blocs(connecte).values()] == [1, 1]


def test_le_meme_mouvement_deux_fois_le_meme_jour_previent(connecte: TestClient) -> None:
    lu = apercu(connecte, texte(bloc("A", seance_prevue(dans(3))), bloc("B", seance_prevue(dans(3)))))

    assert any("le même mouvement" in a for a in lu["avertissements"])


def test_l_autre_bloc_passe_devant_si_sa_seance_vient_plus_tot(connecte: TestClient) -> None:
    importer(
        connecte, texte(bloc("Ancien", dips(dans(0)), debut=dans(-20)), bloc("Neuf", seance_prevue(dans(3))))
    )

    seance = du_jour(connecte)

    assert (seance["bloc"]["nom"], seance.get("prevue_le"), seance.get("reunies", [])) == ("Ancien", None, [])


def test_une_seance_d_hier_n_est_pas_ajoutee_a_celle_du_jour(connecte: TestClient) -> None:
    importer(connecte, texte(bloc("Hier", dips(dans(-1))), bloc("Jour", seance_prevue(dans(0)))))

    seance = du_jour(connecte)

    assert (seance["bloc"]["nom"], seance.get("reunies", [])) == ("Jour", [])
    assert [s["date"] for s in seance["a_rattraper"]] == [dans(-1)]


# --- Le message pour l'IA et le schéma --------------------------------------------------------------


def test_le_message_pour_l_ia_contient_tout(connecte: TestClient) -> None:
    importer(connecte, texte(FORCE))

    lu = connecte.get("/api/streetlifting/blocs/pour-ia").json()

    assert lu["contenu"] in lu["message"]
    assert "{{" not in lu["message"]
    assert "traction" in lu["message"]


def test_l_exemple_a_plusieurs_blocs_s_importe_sans_remarque(connecte: TestClient) -> None:
    ecrit = (DOCS / "exemples" / "plusieurs-blocs.json").read_text(encoding="utf-8")

    lu = apercu(connecte, ecrit)

    assert (actions(lu), lu["erreurs"]) == (["ajouter"] * 3, [])
    assert [b["avertissements"] for b in lu["blocs"]] == [[], [], []]


def test_le_schema_publie_est_a_jour() -> None:
    publie = json.loads((DOCS / "import" / "schema-blocs.json").read_text(encoding="utf-8"))

    assert publie == export_ia.schema()
