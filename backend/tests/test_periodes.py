"""Périodes coloriées sur le calendrier."""

import datetime as dt
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlmodel import Session

from app.models import Periode, Utilisateur
from tests.test_planning import dans, importer, planning, seance_prevue

ROUTE = "/api/streetlifting/periodes"
POLOGNE = {
    "debut": "2026-12-12",
    "fin": "2026-12-20",
    "libelle": "Pologne : pas de salle",
    "couleur": "turquoise",
}


def creer(client: TestClient, **extra: Any) -> dict[str, Any]:
    reponse = client.post(ROUTE, json=POLOGNE | extra)
    assert reponse.status_code == 201, reponse.text
    lu: dict[str, Any] = reponse.json()
    return lu


def test_une_periode_se_cree_se_modifie_et_se_supprime(connecte: TestClient) -> None:
    periode = creer(connecte)
    assert connecte.get(ROUTE).json() == [POLOGNE | {"id": periode["id"]}]

    change = POLOGNE | {"libelle": "  Pologne  ", "couleur": "rose", "fin": "2026-12-21"}
    lu = connecte.put(f"{ROUTE}/{periode['id']}", json=change).json()
    assert (lu["libelle"], lu["couleur"], lu["fin"]) == ("Pologne", "rose", "2026-12-21")

    assert connecte.delete(f"{ROUTE}/{periode['id']}").status_code == 204
    assert connecte.get(ROUTE).json() == []


@pytest.mark.parametrize(
    "faux",
    [
        {"fin": "2026-12-11"},
        {"fin": "2027-12-31"},
        {"libelle": "   "},
        {"libelle": "x" * 121},
        {"couleur": "fluo"},
        {"debut": "pas une date"},
    ],
)
def test_une_periode_mal_ecrite_est_refusee(connecte: TestClient, faux: dict[str, Any]) -> None:
    assert connecte.post(ROUTE, json=POLOGNE | faux).status_code == 422
    assert connecte.get(ROUTE).json() == []


def test_un_seul_jour_et_deux_periodes_qui_se_croisent_sont_permis(connecte: TestClient) -> None:
    creer(connecte)
    creer(connecte, debut="2026-12-15", fin="2026-12-15", libelle="Malade")

    assert [p["libelle"] for p in connecte.get(ROUTE).json()] == ["Pologne : pas de salle", "Malade"]


def test_une_periode_ne_touche_a_aucune_seance(connecte: TestClient) -> None:
    importer(connecte, seance_prevue(dans(1)), seance_prevue(dans(3)))
    avant = planning(connecte)

    creer(connecte, debut=dans(0), fin=dans(5))

    assert planning(connecte) == avant


def test_les_periodes_d_un_autre_sont_invisibles(connecte: TestClient, moteur: Engine) -> None:
    with Session(moteur) as session:
        autre = Utilisateur(nom_affiche="Autre", email="autre@example.com")
        session.add(autre)
        session.flush()
        assert autre.id is not None
        secrete = Periode(
            utilisateur_id=autre.id,
            debut=dt.date(2026, 12, 1),
            fin=dt.date(2026, 12, 2),
            libelle="Secret",
            couleur="rose",
        )
        session.add(secrete)
        session.commit()
        numero = secrete.id

    assert connecte.get(ROUTE).json() == []
    assert connecte.put(f"{ROUTE}/{numero}", json=POLOGNE).status_code == 404
    assert connecte.delete(f"{ROUTE}/{numero}").status_code == 404


def test_le_message_pour_l_ia_dit_les_periodes_recentes_ou_a_venir(connecte: TestClient) -> None:
    importer(connecte, seance_prevue(dans(1)))
    message = connecte.get("/api/streetlifting/blocs/pour-ia").json()["message"]
    assert "PARTICULIÈRES À RESPECTER\nAucune." in message

    creer(connecte, debut=dans(-200), fin=dans(-190), libelle="Vieux voyage")
    creer(connecte, debut=dans(2), fin=dans(4), libelle="Pas de salle")
    message = connecte.get("/api/streetlifting/blocs/pour-ia").json()["message"]
    assert ": Pas de salle\n" in message
    assert "Vieux voyage" not in message
