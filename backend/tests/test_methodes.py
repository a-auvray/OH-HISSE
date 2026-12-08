"""Clusters et autres méthodes : lus, titrés, et tenus hors du max estimé."""

import datetime as dt

from app.moteurs import rpe
from app.moteurs.import_bloc import ExerciceConnu, normaliser
from app.moteurs.seances import lire_consigne
from app.services.blocs import enrichir

JOUR = dt.date(2026, 12, 8)
NOMS = {"traction": "Traction lestée"}


def test_un_bloc_deja_importe_montre_ses_clusters_sans_etre_reecrit() -> None:
    seance = enrichir(
        {
            "nom": "5 — Lun. 21 déc. | LOURD : 3 clusters de 3×1 @ 32,5 kg, puis 1 single @ 37,5 kg",
            "exercices": [
                {"exercice": "traction", "series": 3, "reps": 3},
                {"exercice": "traction", "series": 1, "reps": 1},
            ],
        },
        JOUR,
        NOMS,
    )

    assert seance.titre == "Traction 3×3 cluster + 1×1"
    assert [e.methode for e in seance.exercices] == ["cluster", None]


def test_un_detail_d_execution_n_est_pas_une_methode() -> None:
    assert lire_consigne("4×6 @ 12,5 kg, pause 1 s, descente 2 s", JOUR).methode is None


def test_la_methode_declaree_dans_le_json_est_gardee() -> None:
    connus = [ExerciceConnu("traction", "Traction lestée")]
    ligne = {"exercice": "traction", "series": 4, "reps": 3, "technique": "Drop set"}
    resultat = normaliser({"seances": [[ligne]]}, connus, JOUR)

    assert resultat.bloc is not None
    assert resultat.bloc["seances"][0]["exercices"][0]["methode"] == "degressive"


def test_un_cluster_ne_mesure_pas_le_max() -> None:
    cluster = rpe.Serie(3, 30, 8, methode="cluster")
    assert rpe.e1rm_total(cluster, 77) is None
    normale = rpe.Serie(5, 22, 9)
    assert rpe.serie_de_reference([cluster, normale], 77) == (normale, rpe.e1rm_total(normale, 77))
