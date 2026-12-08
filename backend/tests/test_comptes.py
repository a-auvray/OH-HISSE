"""Inscription sur invitation, nouveau mot de passe, export et suppression d'un compte."""

import datetime as dt
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, event
from sqlmodel import Session, SQLModel, col, select

from app.core.base_de_donnees import maintenant
from app.models import Exercice, LienAcces, Pesee, Seance, Serie, Utilisateur
from app.services.comptes import TABLES_EXCLUES, creer_lien, exporter, lien_valide, supprimer
from tests.conftest import MDP, creer_compte

ADMIN = "moi@oh-hisse.fr"
POTE = "pote@oh-hisse.fr"
NOUVEAU = "une-autre-phrase-bien-longue"


@pytest.fixture
def admin(client: TestClient, moteur: Engine) -> TestClient:
    identifiant = creer_compte(moteur, ADMIN)
    with Session(moteur) as session:
        compte = session.get(Utilisateur, identifiant)
        assert compte is not None
        compte.est_admin = True
        session.add(compte)
        session.commit()
    assert connecter(client, ADMIN) == 200
    return client


def connecter(client: TestClient, email: str, mdp: str = MDP) -> int:
    return client.post("/api/auth/connexion", json={"email": email, "mot_de_passe": mdp}).status_code


def inviter(client: TestClient) -> str:
    reponse = client.post("/api/admin/invitations")
    assert reponse.status_code == 201
    jeton: str = reponse.json()["jeton"]
    return jeton


def inscrire(client: TestClient, jeton: str, email: str = POTE, **extra: Any) -> Any:
    corps = {"jeton": jeton, "email": email, "nom_affiche": "Le pote", "mot_de_passe": MDP, **extra}
    return client.post("/api/auth/inscription", json=corps)


# --- Invitation et inscription -----------------------------------------------------------


def test_un_pote_invite_cree_son_compte_et_se_retrouve_connecte(admin: TestClient) -> None:
    jeton = inviter(admin)
    admin.cookies.clear()

    assert admin.post("/api/auth/lien", json={"jeton": jeton, "usage": "invitation"}).status_code == 204
    reponse = inscrire(admin, jeton, email="  Pote@Oh-Hisse.FR ")

    assert reponse.status_code == 201
    assert reponse.json()["nom_affiche"] == "Le pote"
    assert reponse.json()["est_admin"] is False
    assert admin.get("/api/auth/moi").status_code == 200
    admin.cookies.clear()
    assert connecter(admin, POTE) == 200  # l'e-mail est rangé en minuscules


def test_une_invitation_ne_sert_qu_une_fois(admin: TestClient) -> None:
    jeton = inviter(admin)
    assert inscrire(admin, jeton).status_code == 201

    assert inscrire(admin, jeton, email="autre@oh-hisse.fr").status_code == 404
    assert admin.post("/api/auth/lien", json={"jeton": jeton, "usage": "invitation"}).status_code == 404


def test_sans_invitation_pas_de_compte(client: TestClient) -> None:
    assert inscrire(client, "x" * 43).status_code == 404


def test_une_invitation_perimee_est_refusee(session: Session) -> None:
    jeton, lien = creer_lien(session, "invitation")
    assert lien_valide(session, jeton, "invitation") is not None

    lien.expire_le = maintenant() - dt.timedelta(minutes=1)
    session.add(lien)
    session.commit()

    assert lien_valide(session, jeton, "invitation") is None


def test_la_base_ne_garde_que_l_empreinte_du_lien(session: Session) -> None:
    jeton, lien = creer_lien(session, "invitation")

    assert jeton not in lien.empreinte
    assert len(lien.empreinte) == 64


@pytest.mark.parametrize(
    ("champ", "statut"),
    [
        ({"mot_de_passe": "trop-court"}, 422),
        ({"mot_de_passe": "é" * 40}, 422),  # 80 octets : au-delà de ce que bcrypt lit
        ({"email": "pas-un-email"}, 422),
        ({"nom_affiche": "   "}, 422),
        ({"email": ADMIN}, 409),
    ],
)
def test_une_inscription_refusee_ne_brule_pas_l_invitation(
    admin: TestClient, champ: dict[str, str], statut: int
) -> None:
    jeton = inviter(admin)

    assert inscrire(admin, jeton, **champ).status_code == statut
    assert inscrire(admin, jeton).status_code == 201


def test_seul_l_administrateur_invite(connecte: TestClient) -> None:
    assert connecte.post("/api/admin/invitations").status_code == 403
    assert connecte.get("/api/admin/comptes").status_code == 403


# --- Mot de passe ------------------------------------------------------------------------


def test_l_administrateur_debloque_un_mot_de_passe_oublie(admin: TestClient, moteur: Engine) -> None:
    pote = creer_compte(moteur, POTE)
    jeton = admin.post(f"/api/admin/comptes/{pote}/reinitialisation").json()["jeton"]
    admin.cookies.clear()

    reponse = admin.post("/api/auth/reinitialisation", json={"jeton": jeton, "mot_de_passe": NOUVEAU})

    assert reponse.status_code == 200
    admin.cookies.clear()
    assert connecter(admin, POTE, MDP) == 401
    assert connecter(admin, POTE, NOUVEAU) == 200
    assert (
        admin.post("/api/auth/reinitialisation", json={"jeton": jeton, "mot_de_passe": NOUVEAU}).status_code
        == 404
    )


def test_un_nouveau_lien_annule_le_precedent(admin: TestClient, moteur: Engine) -> None:
    pote = creer_compte(moteur, POTE)
    premier = admin.post(f"/api/admin/comptes/{pote}/reinitialisation").json()["jeton"]
    admin.post(f"/api/admin/comptes/{pote}/reinitialisation")

    corps = {"jeton": premier, "mot_de_passe": NOUVEAU}
    assert admin.post("/api/auth/reinitialisation", json=corps).status_code == 404


def test_un_lien_d_invitation_ne_change_pas_un_mot_de_passe(admin: TestClient) -> None:
    jeton = inviter(admin)

    corps = {"jeton": jeton, "mot_de_passe": NOUVEAU}
    assert admin.post("/api/auth/reinitialisation", json=corps).status_code == 404


def test_changer_de_mot_de_passe_ferme_les_autres_sessions(connecte: TestClient) -> None:
    autre_appareil = connecte.cookies.get("oh_hisse_session")
    corps = {"mot_de_passe_actuel": MDP, "nouveau": NOUVEAU}

    assert connecte.post("/api/compte/mot-de-passe", json=corps).status_code == 204

    assert connecte.get("/api/auth/moi").status_code == 200  # cette session continue
    connecte.cookies.clear()
    connecte.cookies.set("oh_hisse_session", autre_appareil or "")
    assert connecte.get("/api/auth/moi").status_code == 401


def test_changer_de_mot_de_passe_redemande_l_actuel(connecte: TestClient) -> None:
    corps = {"mot_de_passe_actuel": "pas-le-bon-du-tout", "nouveau": NOUVEAU}

    assert connecte.post("/api/compte/mot-de-passe", json=corps).status_code == 403


# --- Export et suppression ---------------------------------------------------------------


def remplir(session: Session, utilisateur_id: int, poids: float) -> None:
    perso = Exercice(slug="perso", nom="Perso", utilisateur_id=utilisateur_id)
    session.add(perso)
    session.add(Pesee(utilisateur_id=utilisateur_id, date=dt.date(2026, 12, 1), poids_kg=poids))
    seance = Seance(utilisateur_id=utilisateur_id, date=dt.date(2026, 12, 2), note=f"séance {poids}")
    session.add(seance)
    session.flush()
    assert seance.id is not None
    assert perso.id is not None
    session.add(Serie(seance_id=seance.id, exercice_id=perso.id, ordre=0, reps=5, lest_kg=poids))
    session.commit()


def test_l_export_contient_mes_donnees_et_rien_des_autres(connecte: TestClient, moteur: Engine) -> None:
    moi = connecte.get("/api/auth/moi").json()["id"]
    autre = creer_compte(moteur, POTE)
    with Session(moteur) as session:
        remplir(session, moi, 80)
        remplir(session, autre, 99)

    reponse = connecte.get("/api/compte/export")

    assert reponse.status_code == 200
    assert "attachment" in reponse.headers["Content-Disposition"]
    donnees = reponse.json()
    assert donnees["compte"]["email"] == ADMIN
    assert [p["poids_kg"] for p in donnees["pesee"]] == [80]
    assert [s["lest_kg"] for s in donnees["serie"]] == [80]
    assert [e["nom"] for e in donnees["exercice"]] == ["Perso"]  # pas les exercices communs
    texte = reponse.text
    assert "mdp_hash" not in texte
    assert "99" not in [str(p["poids_kg"]) for p in donnees["pesee"]]


def test_aucune_table_n_est_oubliee_par_l_export(session: Session) -> None:
    """Une table ajoutée demain doit être exportée, ou explicitement exclue."""
    compte = Utilisateur(email=POTE, nom_affiche="Pote")
    session.add(compte)
    session.commit()

    exportees = set(exporter(session, compte)) - {"compte"}

    attendues = {t.name for t in SQLModel.metadata.sorted_tables} - TABLES_EXCLUES - {"utilisateur"}
    assert exportees == attendues


def test_supprimer_mon_compte_efface_tout_ce_qui_est_a_moi(connecte: TestClient, moteur: Engine) -> None:
    moi = connecte.get("/api/auth/moi").json()["id"]
    autre = creer_compte(moteur, POTE)
    with Session(moteur) as session:
        remplir(session, moi, 80)
        remplir(session, autre, 99)

    reponse = connecte.post("/api/compte/suppression", json={"mot_de_passe_actuel": MDP})

    assert reponse.status_code == 204
    assert connecte.get("/api/auth/moi").status_code == 401
    with Session(moteur) as session:
        assert session.get(Utilisateur, moi) is None
        assert [p.poids_kg for p in session.exec(select(Pesee)).all()] == [99]
        assert len(session.exec(select(Serie)).all()) == 1
        assert len(session.exec(select(Exercice).where(col(Exercice.slug) == "perso")).all()) == 1


def test_l_effacement_va_des_filles_vers_les_parentes(session: Session, moteur: Engine) -> None:
    """PostgreSQL refuse d'effacer un exercice encore cité par une série ; SQLite, non. L'ordre des
    effacements est donc vérifié ici, quelle que soit la base."""
    compte = Utilisateur(email=POTE, nom_affiche="Pote")
    session.add(compte)
    session.commit()
    assert compte.id is not None
    remplir(session, compte.id, 70)
    effaces: list[str] = []

    def noter(_connexion: Any, _curseur: Any, requete: str, *_autres: Any) -> None:
        mots = requete.split()
        if mots[:2] == ["DELETE", "FROM"]:
            effaces.append(mots[2].strip('"'))

    event.listen(moteur, "before_cursor_execute", noter)
    try:
        supprimer(session, compte)
        session.commit()
    finally:
        event.remove(moteur, "before_cursor_execute", noter)

    assert effaces.index("serie") < effaces.index("seance")
    assert effaces.index("serie") < effaces.index("exercice")
    assert effaces[-2:] == ["utilisateur", "cercle"]  # le compte, puis les cercles restés vides


def test_l_administrateur_ne_peut_pas_se_supprimer(admin: TestClient) -> None:
    assert admin.post("/api/compte/suppression", json={"mot_de_passe_actuel": MDP}).status_code == 409


def test_la_demo_n_a_ni_export_ni_mot_de_passe(client: TestClient, session: Session) -> None:
    assert client.post("/api/auth/demo").status_code == 201

    assert client.get("/api/compte/export").status_code == 403
    corps = {"mot_de_passe_actuel": MDP, "nouveau": NOUVEAU}
    assert client.post("/api/compte/mot-de-passe", json=corps).status_code == 403
    assert client.get("/api/admin/comptes").status_code == 403
    assert session.exec(select(LienAcces)).all() == []
