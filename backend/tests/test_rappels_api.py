"""Les rappels de bout en bout : ils disent la même chose que l'appli, et ne se répètent pas."""

import datetime as dt
import os
import shutil
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any
from xml.etree import ElementTree as ET

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlmodel import Session

from app.core import programme_windows
from app.core.authentification import premier_compte
from app.core.config import RACINE_DEPOT, parametres
from app.core.programme_windows import Emplacements
from app.services import rappels_windows, vie_courante
from tests.conftest import MDP, MIDI, SOUS_POSTGRESQL, creer_compte
from tests.test_changements import changer, deplacer, dips, du_jour, faire
from tests.test_planning import AUJOURD_HUI, dans, importer, seance_prevue
from tests.test_vie_courante_api import grosse_seance

Horloge = Callable[[str], dt.datetime]
DEPART = {
    "debut": "08:00:00",
    "fin": "21:00:00",
    "saisie": True,
    "saisie_heure": "08:00:00",
    "seance": True,
    "seance_heure": "08:00:00",
    "bilan": True,
    "bilan_jour": 6,
    "bilan_heure": "19:00:00",
    "fenetre": False,
}


@pytest.fixture
def horloge(monkeypatch: pytest.MonkeyPatch) -> Horloge:
    """Met l'application à une autre heure de la même journée."""

    def regler(heure: str) -> dt.datetime:
        h, m = map(int, heure.split(":"))
        instant = MIDI.replace(hour=h, minute=m)
        monkeypatch.setattr(vie_courante, "maintenant", lambda: instant)
        return instant

    return regler


def regler(client: TestClient, code: int = 200, **choix: Any) -> dict[str, Any]:
    # Le bilan dépend du jour où tourne le test : éteint, sauf si on le demande.
    reponse = client.put("/api/rappels/reglages", json=DEPART | {"bilan": False} | choix)
    assert reponse.status_code == code, reponse.text
    lu: dict[str, Any] = reponse.json()
    return lu


def en_cours(client: TestClient) -> dict[str, Any]:
    reponse = client.get("/api/rappels")
    assert reponse.status_code == 200, reponse.text
    lu: dict[str, Any] = reponse.json()
    return lu


def sections(client: TestClient) -> dict[str, dict[str, Any]]:
    return {s["genre"]: s for s in en_cours(client)["sections"]}


def noter_poids(client: TestClient, jours: int = 0) -> None:
    corps = {"date": dans(jours), "poids_kg": 78.4}
    assert client.post("/api/vie-courante/pesees", json=corps).status_code == 201


def noter_nuit(client: TestClient, jours: int = 0, heures: float = 7.5) -> None:
    assert client.put(f"/api/vie-courante/nuits/{dans(jours)}", json={"heures": heures}).status_code == 200


# --- La saisie du jour -------------------------------------------------------------------------


def test_le_rappel_de_saisie_suit_ce_qui_est_note(connecte: TestClient) -> None:
    regler(connecte)
    assert sections(connecte)["saisie"]["titre"] == "Poids et sommeil à noter"

    noter_poids(connecte)
    assert sections(connecte)["saisie"]["titre"] == "Sommeil à noter"

    noter_nuit(connecte)
    assert sections(connecte) == {}


def test_les_donnees_d_hier_ne_comptent_pas_pour_aujourd_hui(connecte: TestClient) -> None:
    regler(connecte)
    noter_poids(connecte, -1)
    noter_nuit(connecte, -1)

    assert sections(connecte)["saisie"]["titre"] == "Poids et sommeil à noter"


def test_hors_de_la_plage_rien(connecte: TestClient, horloge: Horloge) -> None:
    regler(connecte, debut="09:00", saisie_heure="09:00", seance_heure="09:00", fin="20:00")

    horloge("08:59")
    assert sections(connecte) == {}
    horloge("20:00")
    assert sections(connecte) == {}
    horloge("09:00")
    assert "saisie" in sections(connecte)


# --- Reporter, écarter -------------------------------------------------------------------------


def test_reporter_fait_disparaitre_puis_revenir(connecte: TestClient, horloge: Horloge) -> None:
    regler(connecte)
    horloge("10:00")
    assert [r["choix"] for r in en_cours(connecte)["reports"]] == ["30min", "1h", "soir"]

    fait = connecte.post("/api/rappels/reporter", json={"choix": "30min"}).json()

    assert dt.datetime.fromisoformat(fait["revient_le"]) == MIDI.replace(hour=10, minute=30)
    assert en_cours(connecte)["sections"] == []
    horloge("10:30")
    assert "saisie" in sections(connecte)


def test_un_nouveau_report_remplace_l_ancien(connecte: TestClient, horloge: Horloge) -> None:
    importer(connecte, seance_prevue(dans(0)))
    regler(connecte, seance_heure="09:00")
    horloge("08:00")
    connecte.post("/api/rappels/reporter", json={"choix": "soir"})
    horloge("09:00")
    assert list(sections(connecte)) == ["seance"]

    connecte.post("/api/rappels/reporter", json={"choix": "1h"})

    horloge("09:30")
    assert en_cours(connecte)["sections"] == []
    horloge("10:00")  # un seul retour, pour les deux
    assert list(sections(connecte)) == ["seance", "saisie"]


def test_reporter_trop_tard_dit_que_c_est_fini_pour_aujourd_hui(
    connecte: TestClient, horloge: Horloge
) -> None:
    regler(connecte)
    horloge("20:45")

    assert connecte.post("/api/rappels/reporter", json={"choix": "1h"}).json() == {"revient_le": None}
    assert en_cours(connecte)["sections"] == []


def test_reporter_sans_rappel_ne_cree_rien(connecte: TestClient) -> None:
    regler(connecte, saisie=False)

    assert connecte.post("/api/rappels/reporter", json={"choix": "1h"}).json() == {"revient_le": None}
    assert connecte.get("/api/compte/export").json()["etatrappel"] == []


def test_c_est_vu_vaut_pour_la_journee(connecte: TestClient, horloge: Horloge) -> None:
    regler(connecte)
    assert connecte.post("/api/rappels/vu").status_code == 204

    horloge("18:00")
    assert en_cours(connecte)["sections"] == []


# --- La séance prévue --------------------------------------------------------------------------


def test_la_seance_a_les_charges_de_la_seance_du_jour(connecte: TestClient) -> None:
    noter_poids(connecte)
    # Deux séances plus dures que prévu : l'appli baisse la charge écrite, le rappel aussi.
    for jours in (-8, -5):
        series = [{"exercice_id": 1, "reps": 3, "lest_kg": 30, "echec": True} for _ in range(4)]
        connecte.post("/api/streetlifting/seances", json={"date": dans(jours), "series": series})
    importer(connecte, seance_prevue(dans(-8)), seance_prevue(dans(-5)), seance_prevue(dans(0)))
    regler(connecte)

    [proposition] = du_jour(connecte)["propositions"]
    [ligne] = sections(connecte)["seance"]["lignes"]

    assert proposition["charge_ecrite_kg"] == 30
    charge = f"{proposition['lest_kg']:g}".replace(".", ",")
    assert ligne == f"Traction lestée : {proposition['series']} × {proposition['reps']} à +{charge} kg"


def test_une_recuperation_limitee_est_annoncee(connecte: TestClient) -> None:
    connecte.post("/api/streetlifting/seances", json=grosse_seance(AUJOURD_HUI - dt.timedelta(days=1)))
    importer(connecte, seance_prevue(dans(0)))
    regler(connecte)

    alerte = sections(connecte)["seance"]["alerte"]

    assert "pas encore remis" in alerte
    assert alerte == " · ".join(du_jour(connecte)["forme"]["consignes"])


def test_une_nuit_courte_est_annoncee_avec_une_virgule(connecte: TestClient) -> None:
    noter_nuit(connecte, heures=4.5)
    importer(connecte, seance_prevue(dans(0)))
    regler(connecte)

    assert sections(connecte)["seance"]["alerte"] == "Nuit de 4,5 h : séance adaptée"


def test_le_rappel_suit_une_seance_decalee(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(0)), seance_prevue(dans(9)))
    regler(connecte, saisie=False)
    assert "seance" in sections(connecte)

    deplacer(connecte, bloc, 0, 1)
    assert sections(connecte) == {}

    deplacer(connecte, bloc, 0, 0, confirme=True)
    assert "seance" in sections(connecte)


def test_une_seance_ramenee_a_aujourd_hui_est_rappelee(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(4)))
    regler(connecte, saisie=False)
    assert sections(connecte) == {}

    deplacer(connecte, bloc, 0, 0)

    assert "Traction" in sections(connecte)["seance"]["titre"]


def test_pas_de_rappel_pour_une_seance_faite_ou_abandonnee(connecte: TestClient) -> None:
    bloc = importer(connecte, seance_prevue(dans(0)), seance_prevue(dans(9)))
    regler(connecte, saisie=False)
    changer(connecte, bloc, 0, action="abandonner")
    assert sections(connecte) == {}

    changer(connecte, bloc, 0, action="annuler")
    assert "seance" in sections(connecte)
    faire(connecte, 0)
    assert sections(connecte) == {}


def test_deux_programmes_le_meme_jour_font_un_seul_rappel(connecte: TestClient) -> None:
    importer(connecte, seance_prevue(dans(0)))
    importer(connecte, dips(dans(0)))
    regler(connecte, saisie=False)

    [seance] = en_cours(connecte)["sections"]

    assert seance["titre"] == f"Séance du jour : {du_jour(connecte)['nom']}"
    assert len(seance["lignes"]) == 2


def test_un_programme_sans_dates_ne_rappelle_rien(connecte: TestClient) -> None:
    sans_date = {c: v for c, v in seance_prevue(dans(0)).items() if c != "date"}
    importer(connecte, sans_date)
    regler(connecte, saisie=False)

    assert sections(connecte) == {}


def test_une_seance_sur_plusieurs_jours_ne_prete_pas_sa_date_a_celle_du_jour(connecte: TestClient) -> None:
    importer(connecte, seance_prevue(dans(0), date_fin=dans(3)))
    regler(connecte, saisie=False)
    assert sections(connecte)["seance"]["lignes"][-1].startswith("À faire d'ici ")

    importer(connecte, dips(dans(0)))

    assert len(sections(connecte)["seance"]["lignes"]) == 2


# --- Le bilan ----------------------------------------------------------------------------------


@pytest.fixture
def lundi(monkeypatch: pytest.MonkeyPatch) -> int:
    """Dimanche, 19 h. Rend l'écart en jours entre aujourd'hui et le lundi de cette semaine."""
    dimanche = AUJOURD_HUI + dt.timedelta(days=6 - AUJOURD_HUI.weekday())
    soir = MIDI + (dimanche - AUJOURD_HUI) + dt.timedelta(hours=7)
    monkeypatch.setattr(vie_courante, "maintenant", lambda: soir)
    return (dimanche - dt.timedelta(days=6) - AUJOURD_HUI).days


def seances_du_bilan(client: TestClient) -> list[str]:
    regler(client, saisie=False, bilan=True)
    return [ligne for ligne in sections(client)["bilan"]["lignes"] if "séance" in ligne]


def test_deux_seances_sur_la_meme_plage_comptent_pour_deux(connecte: TestClient, lundi: int) -> None:
    plage = {"date_fin": dans(lundi + 6)}
    importer(connecte, seance_prevue(dans(lundi), **plage), dips(dans(lundi), **plage))
    assert seances_du_bilan(connecte) == ["0 séance faite sur 2 prévues"]

    faire(connecte, lundi + 1)
    assert seances_du_bilan(connecte) == ["1 séance faite sur 2 prévues"]


def test_deux_programmes_le_meme_jour_comptent_pour_une_seance(connecte: TestClient, lundi: int) -> None:
    importer(connecte, seance_prevue(dans(lundi)))
    importer(connecte, dips(dans(lundi)))

    assert seances_du_bilan(connecte) == ["0 séance faite sur 1 prévue"]


def test_une_seance_rattrapee_de_la_semaine_d_avant_n_est_pas_oubliee(
    connecte: TestClient, lundi: int
) -> None:
    importer(connecte, seance_prevue(dans(lundi - 1)), dips(dans(lundi + 2)))
    faire(connecte, lundi)

    assert seances_du_bilan(connecte) == ["0 séance faite sur 1 prévue", "1 autre séance faite"]


def test_le_bilan_compte_fait_prevu_et_manquant(connecte: TestClient, lundi: int) -> None:
    bloc = importer(
        connecte, seance_prevue(dans(lundi)), dips(dans(lundi + 2)), seance_prevue(dans(lundi + 4))
    )
    changer(connecte, bloc, 1, action="abandonner")
    faire(connecte, lundi)
    noter_poids(connecte, lundi)
    noter_nuit(connecte, lundi, 7)
    noter_nuit(connecte, lundi + 1, 8)
    regler(connecte, saisie=False, bilan=True)

    lu = sections(connecte)["bilan"]

    assert lu["lignes"] == [
        "1 séance faite sur 2 prévues",
        "Poids moyen : 78,4 kg (1 jour noté ; manque mar., mer., jeu., ven., sam., dim.)",
        "Sommeil moyen : 7,5 h (2 nuits notées ; manque mer., jeu., ven., sam., dim.)",
    ]
    assert lu["chemin"] == "/vie-courante/briefings"


# --- Réglages, comptes -------------------------------------------------------------------------


def test_les_reglages_se_gardent_et_ont_un_depart(connecte: TestClient) -> None:
    assert connecte.get("/api/rappels/reglages").json() == DEPART

    regler(connecte, saisie_heure="09:30", bilan=True, bilan_jour=0, bilan_heure="08:15")
    regler(connecte, saisie_heure="10:00", bilan=True, bilan_jour=0, bilan_heure="08:15")

    lu = connecte.get("/api/rappels/reglages").json()
    assert (lu["saisie_heure"], lu["bilan_jour"], lu["bilan_heure"]) == ("10:00:00", 0, "08:15:00")


def test_une_heure_hors_de_la_plage_est_refusee_sauf_si_le_rappel_est_eteint(connecte: TestClient) -> None:
    refus = regler(connecte, 422, seance_heure="07:00")["detail"][0]["msg"]
    assert "L'heure de la séance (7 h) est hors de la plage 8 h – 21 h." in refus
    regler(connecte, 422, seance_heure="21:00")
    regler(connecte, 422, debut="22:00")
    regler(connecte, 422, bilan_jour=7)
    regler(connecte, seance=False, seance_heure="07:00")


def test_l_apercu_repond_meme_sans_rien_a_rappeler(connecte: TestClient) -> None:
    noter_poids(connecte)
    noter_nuit(connecte)

    titres = [s["titre"] for s in connecte.get("/api/rappels/apercu").json()]

    assert titres[:2] == ["Poids et sommeil déjà notés", "Aucune séance prévue aujourd'hui"]
    assert titres[2].startswith("Ta semaine du")


def test_chacun_ses_rappels_et_rien_dans_la_demo(client: TestClient, moteur: Engine) -> None:
    for nom in ("un", "deux"):
        creer_compte(moteur, f"{nom}@oh-hisse.fr")
    client.post("/api/auth/connexion", json={"email": "un@oh-hisse.fr", "mot_de_passe": MDP})
    regler(client)
    client.post("/api/rappels/vu")
    client.post("/api/auth/connexion", json={"email": "deux@oh-hisse.fr", "mot_de_passe": MDP})
    assert "saisie" in sections(client)

    client.post("/api/auth/demo")
    assert client.get("/api/rappels").status_code == 403


def test_les_reglages_suivent_un_export_sans_ecraser_ceux_du_compte(
    connecte: TestClient, moteur: Engine
) -> None:
    noter_poids(connecte)
    regler(connecte, saisie_heure="09:30")
    export = connecte.get("/api/compte/export").json()

    for nom, deja, attendu in (("vide", False, "09:30:00"), ("regle", True, "11:00:00")):
        creer_compte(moteur, f"{nom}@oh-hisse.fr")
        connecte.post("/api/auth/connexion", json={"email": f"{nom}@oh-hisse.fr", "mot_de_passe": MDP})
        if deja:
            regler(connecte, saisie_heure="11:00")
        assert connecte.post("/api/compte/restauration", json=export).status_code == 200
        assert connecte.get("/api/rappels/reglages").json()["saisie_heure"] == attendu


# --- Le programme Windows ----------------------------------------------------------------------


def demander(moteur: Engine, choix: Any = None) -> dict[str, str]:
    with Session(moteur) as session:
        return rappels_windows.reponse(
            session, premier_compte(session), vie_courante.maintenant(), Path("base.db"), choix
        )


def test_la_notification_ne_se_signale_qu_une_fois(connecte: TestClient, moteur: Engine) -> None:
    regler(connecte)

    premiere, seconde = demander(moteur), demander(moteur)

    assert (premiere["signaler"], seconde["signaler"]) == ("1", "0")
    assert premiere["cle"] == seconde["cle"]
    assert premiere["fenetre"] == "0"
    regler(connecte, fenetre=True)
    assert demander(moteur)["fenetre"] == "1"


def test_vue_dans_l_appli_elle_n_est_pas_notifiee_en_plus(connecte: TestClient, moteur: Engine) -> None:
    regler(connecte)
    assert connecte.post("/api/rappels/montre").status_code == 204

    assert demander(moteur)["signaler"] == "0"


def test_la_notification_tient_sur_une_ligne_et_propose_les_reports(
    connecte: TestClient, moteur: Engine
) -> None:
    connecte.post("/api/streetlifting/seances", json=grosse_seance(AUJOURD_HUI - dt.timedelta(days=1)))
    importer(connecte, seance_prevue(dans(0), nom="Lourd <1RM> & co"))
    regler(connecte)

    reponse = demander(moteur)
    toast = ET.fromstring(reponse["xml"])  # noqa: S314  (écrit par nous)

    assert "\n" not in reponse["xml"]
    textes = [t.text or "" for t in toast.iter("text")]
    assert textes[0].startswith("Séance du jour")
    assert "pas encore remis" in textes[1]
    assert textes[2] == "Et aussi : poids et sommeil à noter"
    assert [(b.get("content"), b.get("arguments")) for b in toast.iter("action")] == [
        ("Dans 30 min", "30min"),
        ("Dans 1 h", "1h"),
        ("Ce soir", "soir"),
        ("Ouvrir", "ouvrir"),
    ]
    assert reponse["chemin"] == "/streetlifting/seance-du-jour"


def test_un_bouton_de_report_retire_la_notification(connecte: TestClient, moteur: Engine) -> None:
    regler(connecte)
    demander(moteur)

    reponse = demander(moteur, "1h")

    assert "xml" not in reponse
    assert int(reponse["prochain"]) == int((MIDI + dt.timedelta(hours=1)).timestamp())


def test_sans_compte_le_programme_ne_dit_rien(moteur: Engine) -> None:
    assert "xml" not in demander(moteur)


@pytest.mark.skipif(SOUS_POSTGRESQL, reason="Base locale en fichier SQLite")
def test_le_script_repond_et_ne_touche_pas_une_base_pas_a_jour(tmp_path: Path) -> None:
    base = tmp_path / "locale.db"
    backend = RACINE_DEPOT / "backend"
    env = {**os.environ, "OH_HISSE_URL_BASE_DE_DONNEES": f"sqlite:///{base}"}

    def lancer(*commande: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(  # noqa: S603
            [sys.executable, *commande],
            cwd=backend,
            env=env,
            check=False,
            capture_output=True,
            errors="replace",
            encoding="utf-8",
        )

    absente = lancer("scripts/rappels.py", "voir")
    assert (absente.returncode, base.exists()) == (0, False)
    assert absente.stdout.startswith("base=")

    assert lancer("-m", "alembic", "upgrade", "e1c7d9a4f352").returncode == 0
    avant = base.read_bytes()
    ancienne = lancer("scripts/rappels.py", "voir")
    assert (ancienne.returncode, base.read_bytes()) == (0, avant)

    assert lancer("-m", "alembic", "upgrade", "head").returncode == 0
    assert "prochain=" in lancer("scripts/rappels.py", "voir").stdout
    assert lancer("scripts/rappels.py", "reporter", "demain").returncode == 1


def test_en_ligne_ou_avec_connexion_le_programme_n_existe_pas(connecte: TestClient) -> None:
    assert connecte.get("/api/rappels/programme").json()["disponible"] is False
    refus = connecte.put("/api/rappels/programme", json={"action": "activer"})
    assert refus.status_code == 409


@pytest.fixture
def lieux(tmp_path: Path) -> Emplacements:
    """Tout dans un dossier jetable, sans registre et sous un autre nom."""
    outils = tmp_path / "projet" / "outils"
    shutil.copytree(RACINE_DEPOT / "outils" / "rappels", outils / "rappels")
    shutil.copytree(RACINE_DEPOT / "outils" / "lanceur", outils / "lanceur")
    (tmp_path / "Démarrage").mkdir()
    return Emplacements(
        tmp_path / "projet", tmp_path / "Démarrage", nom=f"OhHisse.Essai.{os.getpid()}", registre=False
    )


@pytest.mark.skipif(sys.platform != "win32", reason="Programme Windows")
def test_activer_puis_desactiver_ne_laisse_rien_tourner(lieux: Emplacements) -> None:
    assert not programme_windows.etat(lieux).active
    try:
        programme_windows.activer(lieux)
        etat = programme_windows.etat(lieux)
        assert (etat.active, etat.en_marche, etat.a_jour) == (True, True, True)
        # Le code a changé : la seconde activation arrête, reconstruit et relance. Toujours un seul.
        os.utime(lieux.programme, (0, 0))
        assert not programme_windows.etat(lieux).a_jour
        programme_windows.activer(lieux)
        assert programme_windows.etat(lieux).a_jour
        assert programme_windows.etat(lieux).en_marche
    finally:
        programme_windows.desactiver(lieux)

    etat = programme_windows.etat(lieux)
    assert (etat.active, etat.en_marche) == (False, False)
    assert list(lieux.demarrage.iterdir()) == []
    programme_windows.desactiver(lieux)  # déjà retiré : sans erreur


@pytest.mark.skipif(sys.platform != "win32", reason="Programme Windows")
def test_un_echec_ne_laisse_pas_une_installation_a_moitie(
    lieux: Emplacements, monkeypatch: pytest.MonkeyPatch
) -> None:
    lieux.source.write_text("ceci n'est pas du C#", encoding="utf-8")
    with pytest.raises(programme_windows.ProgrammeImpossible):
        programme_windows.activer(lieux)
    assert not programme_windows.etat(lieux).active


def test_les_reglages_montrent_l_etat_et_les_erreurs_du_programme(
    connecte: TestClient, lieux: Emplacements, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(programme_windows, "disponible", lambda: True)
    monkeypatch.setattr(programme_windows, "emplacements", lambda: lieux)
    assert connecte.get("/api/rappels/programme").json()["active"] is False

    lieux.raccourci.write_bytes(b"")
    lieux.journal.write_text("24/12/2026 08:00 : Windows bloque\nsuite", encoding="utf-8-sig")

    lu = connecte.get("/api/rappels/programme").json()
    assert (lu["active"], lu["en_marche"]) == (True, False)
    assert lu["probleme"] == "24/12/2026 08:00 : Windows bloque"


@pytest.mark.parametrize(("sans_connexion", "attendu"), [("1", sys.platform == "win32"), ("0", False)])
def test_disponible_seulement_en_local_sans_connexion(
    monkeypatch: pytest.MonkeyPatch, sans_connexion: str, attendu: bool
) -> None:
    monkeypatch.setenv("OH_HISSE_SANS_CONNEXION", sans_connexion)
    monkeypatch.setenv("OH_HISSE_URL_BASE_DE_DONNEES", "sqlite:///locale.db")
    parametres.cache_clear()
    try:
        assert programme_windows.disponible() is attendu
    finally:
        monkeypatch.undo()
        parametres.cache_clear()
