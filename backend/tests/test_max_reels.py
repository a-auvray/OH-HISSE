"""L'onglet « Max » : ce qui a vraiment été soulevé, jamais une estimation."""

from typing import Any

from fastapi.testclient import TestClient

TRACTION, DIPS, DEVELOPPE_COUCHE = 1, 2, 4


def poster(client: TestClient, date: str, *series: dict[str, Any], **extra: Any) -> int:
    reponse = client.post("/api/streetlifting/seances", json={"date": date, "series": list(series), **extra})
    assert reponse.status_code == 201, reponse.text
    return int(reponse.json()["id"])


def serie(reps: int, lest: float, exercice: int = TRACTION, **extra: Any) -> dict[str, Any]:
    return {"exercice_id": exercice, "reps": reps, "lest_kg": lest, **extra}


def lire(client: TestClient) -> dict[str, dict[str, Any]]:
    reponse = client.get("/api/streetlifting/max-reels")
    assert reponse.status_code == 200
    return {m["exercice"]: m for m in reponse.json()}


def test_sans_seance_rien(connecte: TestClient) -> None:
    assert lire(connecte) == {}


def test_un_triple_n_est_pas_un_max(connecte: TestClient) -> None:
    identifiant = poster(connecte, "2026-12-08", serie(3, 30, rpe=9), serie(5, 20, rpe=8))

    (mouvement,) = lire(connecte).values()

    assert mouvement["actuel"] is None
    assert mouvement["precedents"] == []
    assert mouvement["plus_lourde"] == {
        "charge_kg": 30,
        "reps": 3,
        "rpe": 9,
        "date": "2026-12-08",
        "seance_id": identifiant,
        "bloc": None,
    }


def test_le_max_et_ceux_qu_il_a_battus(connecte: TestClient) -> None:
    poster(connecte, "2026-10-01", serie(1, 35, rpe=9))
    poster(connecte, "2026-11-01", serie(1, 32.5, rpe=8))  # plus léger : ce n'est pas un max battu
    poster(connecte, "2026-12-01", serie(1, 40, rpe=9), serie(1, 42.5, rpe=10))

    (mouvement,) = lire(connecte).values()

    assert (mouvement["actuel"]["charge_kg"], mouvement["actuel"]["date"]) == (42.5, "2026-12-01")
    assert [m["charge_kg"] for m in mouvement["precedents"]] == [35]
    assert mouvement["plus_lourde"] is None


def test_une_tentative_ratee_ne_compte_pas_mais_le_dernier_palier_passe_compte(connecte: TestClient) -> None:
    test: dict[str, Any] = {"module": "test"}
    poster(
        connecte,
        "2027-01-02",
        serie(3, 30, type_serie="montee", **test),
        serie(1, 45, type_serie="montee", **test),
        serie(0, 47.5, echec=True, **test),
    )

    (mouvement,) = lire(connecte).values()

    assert mouvement["actuel"]["charge_kg"] == 45


def test_une_serie_plus_lourde_que_le_max_est_dite(connecte: TestClient) -> None:
    poster(connecte, "2026-11-01", serie(1, 80, DEVELOPPE_COUCHE))
    poster(connecte, "2026-12-01", serie(3, 85, DEVELOPPE_COUCHE))

    (mouvement,) = lire(connecte).values()

    assert mouvement["charge_externe"] is True
    assert (mouvement["actuel"]["charge_kg"], mouvement["plus_lourde"]["charge_kg"]) == (80, 85)


def test_le_programme_de_la_seance(connecte: TestClient) -> None:
    bloc = connecte.post(
        "/api/streetlifting/blocs",
        json={
            "nom": "Force traction",
            "type": "force",
            "debut": "2026-12-07",
            "cycles": 1,
            "seances": [
                {
                    "nom": "Singles",
                    "exercices": [{"exercice": "traction", "series": 3, "reps": 1, "rpe_cible": 8}],
                }
            ],
        },
    )
    assert bloc.status_code == 201, bloc.text
    poster(connecte, "2026-12-08", serie(1, 40), bloc_id=bloc.json()["id"])

    (mouvement,) = lire(connecte).values()

    assert mouvement["actuel"]["bloc"] == "Force traction"


def test_les_max_demandent_une_connexion(connecte: TestClient) -> None:
    poster(connecte, "2026-12-08", serie(1, 40))
    connecte.cookies.clear()

    assert connecte.get("/api/streetlifting/max-reels").status_code == 401
