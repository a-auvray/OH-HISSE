"""Périodes coloriées sur le calendrier."""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from tests.conftest import creer_compte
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


def test_les_periodes_d_un_autre_sont_invisibles(client: TestClient, moteur: Engine) -> None:
    creer_compte(moteur, "autre@example.com")
    assert client.get(ROUTE).status_code == 401
