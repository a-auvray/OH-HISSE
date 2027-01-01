"""Lecture et normalisation de blocs volontairement imparfaits."""

import datetime as dt
from typing import Any

import pytest

from app.moteurs.import_bloc import ExerciceConnu, Resultat, normaliser, trouver_exercice
from app.moteurs.lecture_json import ErreurLecture, lire

JOUR = dt.date(2026, 12, 7)
CONNUS = [
    ExerciceConnu("traction", "Tractions"),
    ExerciceConnu("dips", "Dips"),
    ExerciceConnu("muscle-up", "Muscle-up"),
    ExerciceConnu("developpe-couche", "Développé couché", charge_externe=True),
    ExerciceConnu("souleve-de-terre", "Soulevé de terre", charge_externe=True),
    ExerciceConnu("curl", "Curl", "renfo", True),
    ExerciceConnu("squat", "Squat", "renfo", True),
]

PROPRE = (
    '{"nom": "Force", "type": "force", "cycles": 4, "seances": '
    '[{"nom": "A", "exercices": [{"exercice": "traction", "series": 3, "reps": 5}]}]}'
)


def passer(texte: str) -> Resultat:
    return normaliser(lire(texte).valeur, CONNUS, JOUR)


def bloc_de(texte: str) -> dict[str, Any]:
    resultat = passer(texte)
    assert resultat.bloc is not None, resultat.erreurs
    return resultat.bloc


def premier(texte: str) -> dict[str, Any]:
    ligne: dict[str, Any] = bloc_de(texte)["seances"][0]["exercices"][0]
    return ligne


# --- Lecture du texte ----------------------------------------------------------------


def test_un_json_propre_ne_signale_aucune_reparation() -> None:
    lecture = lire(PROPRE)

    assert lecture.reparations == ()
    assert passer(PROPRE).avertissements == []


@pytest.mark.parametrize(
    "invisible",
    [" ", " ", " ", "​", "﻿", "　"],
    ids=["insecable", "fine-insecable", "fine", "largeur-nulle", "bom", "ideographique"],
)
def test_les_espaces_invisibles_du_copier_coller_passent(invisible: str) -> None:
    texte = PROPRE.replace(" ", invisible).replace("{", "{" + invisible)

    assert bloc_de(texte)["nom"] == "Force"


@pytest.mark.parametrize(
    "texte",
    [
        "{ “nom”: “Force” }",
        "{ „nom“: „Force“ }",
        "{ ‘nom’: ‘Force’ }",
        "{ 'nom': 'Force' }",
        "{ « nom »: « Force » }",
        "{ nom: 'Force' }",
        '{ "nom": Force }',
        '{ "nom" = "Force" }',
    ],
)
def test_toutes_les_sortes_de_guillemets(texte: str) -> None:
    valeur = lire(texte).valeur

    assert isinstance(valeur, dict)
    assert [str(v).strip() for v in valeur.values()] == ["Force"]


def test_une_apostrophe_courbe_reste_dans_un_titre() -> None:
    assert lire('{"nom": "L’été d’Antoine « lourd »"}').valeur == {"nom": "L’été d’Antoine « lourd »"}


def test_balises_de_conversation_phrases_commentaires_et_virgules() -> None:
    texte = """Voici ton bloc (3 séances) :
```json
{
  // le nom
  "nom": "Force", /* en novembre */
  "liste": [1, 2, 3,],
}
```
Bonne séance !"""

    lecture = lire(texte)

    assert lecture.valeur == {"nom": "Force", "liste": [1, 2, 3]}
    assert "commentaires retirés" in lecture.reparations
    assert "virgules en trop retirées" in lecture.reparations


def test_une_virgule_oubliee_et_une_virgule_decimale() -> None:
    lecture = lire('{"a": "x"\n "rpe": 7,5, "b": [3,5]}')

    assert lecture.valeur == {"a": "x", "rpe": 7.5, "b": [3, 5]}


def test_les_mots_de_python_sont_compris() -> None:
    assert lire('{"a": True, "b": None, "c": False}').valeur == {"a": True, "b": None, "c": False}


@pytest.mark.parametrize(
    ("texte", "ligne", "extrait"),
    [
        ('{\n  "nom": "Force",\n  "type" "force"\n}', 3, "Il manque « : »"),
        ('{\n  "nom": "Force\n}', 2, "pas fermé"),
        ('{\n  "seances": [\n    {"nom": "A"}', 3, "s'arrête avant la fin"),
        ("Traction 5x3 lundi", 1, "Aucun JSON"),
        ("   ", 1, "Rien à lire"),
    ],
)
def test_une_erreur_dit_ou_et_comment_corriger(texte: str, ligne: int, extrait: str) -> None:
    with pytest.raises(ErreurLecture) as erreur:
        lire(texte)

    assert erreur.value.ligne == ligne
    assert extrait in erreur.value.message
    assert erreur.value.correction


def test_un_texte_coupe_n_est_jamais_referme_a_la_place() -> None:
    with pytest.raises(ErreurLecture):
        lire(PROPRE[:-12])


# --- Noms d'exercices ----------------------------------------------------------------


@pytest.mark.parametrize(
    ("ecrit", "slug"),
    [
        ("traction", "traction"),
        ("Tractions", "traction"),
        ("Traction lestée", "traction"),
        ("Tractions lestées strictes", "traction"),
        ("Traction poids de corps", "traction"),
        ("Pull-ups", "traction"),
        ("Dips lestés", "dips"),
        ("Muscle-up lesté", "muscle-up"),
        ("muscle ups", "muscle-up"),
        ("Développé couché", "developpe-couche"),
        ("developpe couche barre", "developpe-couche"),
        ("Dév. couché", "developpe-couche"),
        ("Bench press", "developpe-couche"),
        ("Soulevé de terre", "souleve-de-terre"),
        ("Deadlift", "souleve-de-terre"),
        ("SDT", "souleve-de-terre"),
        ("Rowing barre", None),
    ],
)
def test_les_variantes_de_nom(ecrit: str, slug: str | None) -> None:
    trouve = trouver_exercice(ecrit, CONNUS)

    assert (trouve.slug if trouve else None) == slug


# --- Normalisation -------------------------------------------------------------------


def test_les_champs_manquants_prennent_des_valeurs_raisonnables() -> None:
    resultat = passer('{"seances": [{"exercices": [{"exercice": "dips"}]}]}')

    assert resultat.bloc == {
        "nom": "Bloc du 07/12/2026",
        "type": "force",
        "cycles": 4,
        "seances": [{"nom": "Séance A", "exercices": [{"exercice": "dips", "series": 3, "reps": 5}]}],
    }
    assert len(resultat.avertissements) == 5


def test_les_nombres_ecrits_en_texte() -> None:
    texte = (
        '{"nom": "x", "type": "Hypertrophie", "cycles": "6 semaines", "seances": [{"nom": "A", "exercices": '
        '[{"exercice": "traction", "series": "3 à 5", "reps": "5 reps", "rpe": "RPE 8,5"}]}]}'
    )

    bloc = bloc_de(texte)

    assert bloc["type"] == "volume"
    assert bloc["cycles"] == 6
    assert premier(texte) == {"exercice": "traction", "series": [3, 5], "reps": 5, "rpe_cible": 8.5}


def test_les_noms_de_champs_en_francais_ou_en_anglais() -> None:
    texte = (
        '{"titre": "x", "semaines": 3, "sessions": [{"name": "Lundi", "mouvements": '
        '[{"exo": "bench", "sets": 4, "répétitions": 6}]}]}'
    )

    bloc = bloc_de(texte)

    assert (bloc["nom"], bloc["cycles"], bloc["seances"][0]["nom"]) == ("x", 3, "Lundi")
    assert premier(texte) == {"exercice": "developpe-couche", "series": 4, "reps": 6}


@pytest.mark.parametrize(
    ("ligne", "attendu"),
    [
        ('"Traction 5x3"', {"exercice": "traction", "series": 5, "reps": 3}),
        ('"Dips : 4 x 8 RPE 7"', {"exercice": "dips", "series": 4, "reps": 8, "rpe_cible": 7.0}),
        ('{"exercice": "dips", "series": "4x8"}', {"exercice": "dips", "series": 4, "reps": 8}),
        ('{"exercice": "dips", "series": 3, "reps": "8-10"}', {"exercice": "dips", "series": 3, "reps": 8}),
        ('{"exercice": "dips", "series": 30, "reps": 200}', {"exercice": "dips", "series": 20, "reps": 100}),
        (
            '{"exercice": "dips", "series": 3, "reps": 5, "rpe": "RIR 2"}',
            {"exercice": "dips", "series": 3, "reps": 5, "rpe_cible": 8.0},
        ),
        (
            '{"exercice": "dips", "series": 3, "reps": 5, "rpe": 11}',
            {"exercice": "dips", "series": 3, "reps": 5, "rpe_cible": 10.0},
        ),
    ],
)
def test_series_reps_et_rpe_de_toutes_les_facons(ligne: str, attendu: dict[str, Any]) -> None:
    texte = (
        f'{{"nom": "x", "type": "force", "cycles": 1, "seances": [{{"nom": "A", "exercices": [{ligne}]}}]}}'
    )

    assert premier(texte) == attendu


def test_un_exercice_inconnu_est_ecarte_et_l_isolation_comptee_en_series() -> None:
    texte = (
        '{"nom": "x", "type": "force", "cycles": 1, "seances": [{"nom": "A", "exercices": '
        '["Rowing 4x8", "Curl 3x10", "Traction 3x5"]}, {"nom": "B", "exercices": ["Rowing 3x8"]}]}'
    )

    resultat = passer(texte)

    assert resultat.bloc is not None
    assert [s["nom"] for s in resultat.bloc["seances"]] == ["A"]
    assert [e["exercice"] for e in resultat.bloc["seances"][0]["exercices"]] == ["traction"]
    assert resultat.bloc["seances"][0]["renfo"] == [{"exercice": "curl", "series": 3, "reps": 10}]
    texte_des_avertissements = " ".join(resultat.avertissements)
    assert "« Rowing » inconnu" in texte_des_avertissements
    assert "Curl" not in texte_des_avertissements.split("Connus")[0]
    assert "B : aucun exercice utilisable" in texte_des_avertissements


def test_sans_aucune_seance_utilisable_c_est_une_erreur_avec_sa_correction() -> None:
    resultat = passer('{"nom": "x"}')

    assert resultat.bloc is None
    assert resultat.erreurs[0].champ == "seances"
    assert "exercices" in resultat.erreurs[0].correction


@pytest.mark.parametrize(
    "enveloppe",
    ['{{"bloc": {0}}}', '{{"programme": {0}}}'],
)
def test_un_bloc_range_dans_une_enveloppe(enveloppe: str) -> None:
    assert bloc_de(enveloppe.format(PROPRE))["nom"] == "Force"


def test_une_liste_de_seances_seule() -> None:
    bloc = bloc_de('[{"nom": "A", "exercices": ["dips 3x5"]}]')

    assert bloc["seances"][0]["nom"] == "A"


def test_des_seances_rangees_par_nom() -> None:
    bloc = bloc_de('{"nom": "x", "seances": {"Lundi": ["dips 3x5"], "Jeudi": ["traction 5x3"]}}')

    assert [s["nom"] for s in bloc["seances"]] == ["Lundi", "Jeudi"]


# --- Objectif ------------------------------------------------------------------------


def avec_objectif(objectif: str) -> Resultat:
    return passer(PROPRE[:-1] + f', "objectif": {objectif}}}')


def test_un_objectif_ecrit_en_phrase() -> None:
    resultat = avec_objectif('"55 kg de lest aux tractions"')

    assert resultat.bloc is not None
    assert resultat.bloc["objectifs"] == [
        {
            "exercice": "traction",
            "valeur_cible_kg": 55.0,
            "date_cible": "2027-03-01",
            "titre": "55 kg de lest aux tractions",
        }
    ]


def test_un_objectif_avec_date_a_la_francaise_et_charge_en_texte() -> None:
    resultat = avec_objectif('{"exercice": "Développé couché", "cible": "140 kg", "date": "15/04/2027"}')

    assert resultat.bloc is not None
    assert resultat.bloc["objectifs"] == [
        {"exercice": "developpe-couche", "valeur_cible_kg": 140.0, "date_cible": "2027-04-15"}
    ]


def test_un_objectif_sans_charge_est_ecarte_sans_bloquer_le_bloc() -> None:
    resultat = avec_objectif('{"exercice": "traction"}')

    assert resultat.bloc is not None
    assert "objectifs" not in resultat.bloc
    assert any("objectif ignoré" in a for a in resultat.avertissements)


def test_une_charge_nulle_n_a_pas_de_sens_a_la_barre() -> None:
    resultat = avec_objectif('{"exercice": "deadlift", "valeur_cible_kg": 0}')

    assert resultat.bloc is not None
    assert "objectifs" not in resultat.bloc


def test_plusieurs_objectifs_un_seul_par_mouvement() -> None:
    resultat = passer(
        PROPRE[:-1] + ', "objectifs": ["55 kg de lest aux tractions", "Développé couché à 105 kg", '
        '"60 kg de lest aux tractions"]}'
    )

    assert resultat.bloc is not None
    vises = [(o["exercice"], o["valeur_cible_kg"]) for o in resultat.bloc["objectifs"]]
    assert vises == [("traction", 55.0), ("developpe-couche", 105.0)]
    assert any("un seul par mouvement" in a for a in resultat.avertissements)


# --- Programme de plusieurs mois -----------------------------------------------------


def test_un_programme_date_de_cent_seances_passe_en_entier_et_ne_se_repete_pas() -> None:
    lignes = ", ".join(
        f'{{"nom": "S{i}", "date": "{JOUR + dt.timedelta(days=2 * i)}", "exercices": ["dips 3x5"]}}'
        for i in range(100)
    )

    bloc = bloc_de(f'{{"nom": "Long", "type": "force", "seances": [{lignes}]}}')

    assert (len(bloc["seances"]), bloc["cycles"]) == (100, 1)


def test_l_isolation_seule_ou_a_part_est_gardee() -> None:
    bloc = bloc_de(
        '{"nom": "x", "type": "force", "cycles": 1, "seances": ['
        '{"nom": "A", "exercices": ["traction 3x5"], "renfo": [{"exercice": "curl", "series": 4}]},'
        '{"nom": "B", "exercices": [{"exercice": "curl", "series": 2}]}]}'
    )

    assert [s.get("renfo") for s in bloc["seances"]] == [
        [{"exercice": "curl", "series": 4}],
        [{"exercice": "curl", "series": 2}],
    ]
    assert bloc["seances"][1]["exercices"] == []


def test_une_remarque_repetee_a_chaque_seance_n_est_ecrite_qu_une_fois() -> None:
    seances = ", ".join(f'{{"nom": "S{i}", "exercices": ["dips 3x5", "Rowing 3x5"]}}' for i in range(50))

    resultat = passer(f'{{"nom": "x", "type": "force", "cycles": 1, "seances": [{seances}]}}')

    [remarque] = resultat.avertissements
    assert remarque.startswith("S0, ligne 2, et 49 autres fois : « Rowing » inconnu")
