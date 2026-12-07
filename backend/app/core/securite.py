"""Mots de passe, jetons de session et limitation des tentatives."""

import time
from collections import deque
from datetime import datetime, timedelta
from functools import cache
from threading import Lock

import bcrypt
import jwt

from app.core.base_de_donnees import maintenant
from app.core.config import parametres

ALGORITHME = "HS256"
NOM_COOKIE = "oh_hisse_session"
# bcrypt ne lit que les 72 premiers octets : au-delà, on refuse plutôt que de tronquer en silence.
LONGUEUR_MAX_MDP_OCTETS = 72
LONGUEUR_MIN_MDP = 12


# --- Mots de passe -------------------------------------------------------------


def hacher_mot_de_passe(mot_de_passe: str) -> str:
    octets = mot_de_passe.encode()
    if len(octets) > LONGUEUR_MAX_MDP_OCTETS:
        raise ValueError(f"Mot de passe trop long (maximum {LONGUEUR_MAX_MDP_OCTETS} octets).")
    return bcrypt.hashpw(octets, bcrypt.gensalt()).decode()


@cache
def _hash_factice() -> str:
    """Hash vérifié quand l'email est inconnu, pour que la réponse prenne le même temps qu'avec un vrai compte
    (sinon le délai trahirait les emails existants).

    Calculé à la première connexion et non à l'import : le hachage (≈ 0,2 s) retardait chaque démarrage
    du serveur et chaque lancement des tests.
    """
    return bcrypt.hashpw(b"oh-hisse-factice", bcrypt.gensalt()).decode()


def verifier_mot_de_passe(mot_de_passe: str, mdp_hash: str | None) -> bool:
    octets = mot_de_passe.encode()
    if len(octets) > LONGUEUR_MAX_MDP_OCTETS:
        octets = octets[:LONGUEUR_MAX_MDP_OCTETS]  # comparaison à coût constant, toujours fausse ensuite
        mdp_hash = None
    valide = bcrypt.checkpw(octets, (mdp_hash or _hash_factice()).encode())
    return valide and mdp_hash is not None


# --- Jetons de session ---------------------------------------------------------


def creer_jeton(
    utilisateur_id: int, expire_le: datetime | None = None, *, version: int = 0
) -> tuple[str, datetime]:
    """Jeton signé et sa date d'expiration (celle du bac à sable si elle est plus proche)."""
    config = parametres()
    expiration = maintenant() + timedelta(minutes=config.duree_jeton_minutes)
    if expire_le is not None:
        expiration = min(expiration, expire_le)
    contenu = {"sub": str(utilisateur_id), "v": version, "iat": maintenant(), "exp": expiration}
    return jwt.encode(contenu, config.cle_secrete, algorithm=ALGORITHME), expiration


def lire_jeton(jeton: str) -> tuple[int, int] | None:
    """(utilisateur, version de session), ou None si le jeton est absent, falsifié ou expiré.

    Un jeton émis avant les versions de session vaut la version 0 : la mise à jour ne déconnecte personne.
    """
    try:
        contenu = jwt.decode(
            jeton, parametres().cle_secrete, algorithms=[ALGORITHME], options={"require": ["sub", "exp"]}
        )
        return int(contenu["sub"]), int(contenu.get("v", 0))
    except jwt.InvalidTokenError, ValueError, TypeError:
        return None


# --- Limitation des tentatives -------------------------------------------------


class LimiteurTentatives:
    """Fenêtre glissante en mémoire : au plus `maximum` essais par clé sur `fenetre_s`.

    Suffisant pour une instance unique ; à remplacer par un stockage partagé si l'API passe
    un jour sur plusieurs serveurs. Le nombre de clés est borné : une clé venue de la requête
    (adresse, e-mail) ne doit pas pouvoir remplir la mémoire.
    """

    CLES_MAX = 10_000

    def __init__(self, maximum: int, fenetre_s: float) -> None:
        self.maximum = maximum
        self.fenetre_s = fenetre_s
        self._essais: dict[str, deque[float]] = {}
        self._verrou = Lock()

    def autoriser(self, cle: str) -> bool:
        """Compte un essai, sauf si la limite est déjà atteinte."""
        with self._verrou:
            essais = self._recents(cle, time.monotonic())
            if len(essais) >= self.maximum:
                return False
            self._ajouter(cle, essais)
            return True

    def depasse(self, cle: str) -> bool:
        """La limite est-elle atteinte ? Ne compte rien (voir `noter`)."""
        with self._verrou:
            return len(self._recents(cle, time.monotonic())) >= self.maximum

    def noter(self, cle: str) -> None:
        """Compte un essai (par exemple un échec, quand seuls les échecs comptent)."""
        with self._verrou:
            self._ajouter(cle, self._recents(cle, time.monotonic()))

    def oublier(self, cle: str) -> None:
        with self._verrou:
            self._essais.pop(cle, None)

    def reinitialiser(self) -> None:
        with self._verrou:
            self._essais.clear()

    def _recents(self, cle: str, instant: float) -> deque[float]:
        essais = self._essais.get(cle, deque())
        while essais and instant - essais[0] > self.fenetre_s:
            essais.popleft()
        return essais

    def _ajouter(self, cle: str, essais: deque[float]) -> None:
        instant = time.monotonic()
        if cle not in self._essais and len(self._essais) >= self.CLES_MAX:
            for autre in [c for c, e in self._essais.items() if not e or instant - e[-1] > self.fenetre_s]:
                del self._essais[autre]
            while len(self._essais) >= self.CLES_MAX:
                del self._essais[next(iter(self._essais))]  # la plus ancienne clé enregistrée
        essais.append(instant)
        self._essais[cle] = essais
