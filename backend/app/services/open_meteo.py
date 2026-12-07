"""Client Open-Meteo (météo, marine) avec cache.

Le navigateur n'appelle jamais une API externe (note 10 du CDC) : c'est le
backend qui interroge Open-Meteo et garde les réponses en mémoire. Si le
service ne répond plus, on sert la dernière réponse connue, marquée périmée,
plutôt qu'une erreur.

Trois protections contre les erreurs passagères du premier affichage (réseau pas encore prêt au démarrage de
Windows, plusieurs écrans qui demandent la même chose en même temps) :

- une requête qui échoue pour une raison passagère (réseau, délai dépassé, 429, 5xx) est retentée une fois ;
- deux demandes identiques simultanées ne font qu'un appel : la seconde attend la première (sans cela,
  l'accueil, la carte et la page Marine, tous ouverts au démarrage, interrogeaient Open-Meteo chacun de leur
  côté) ;
- `rechauffer` remplit le cache au démarrage du serveur, avant que quiconque ne le demande.
"""

import logging
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from functools import lru_cache, partial
from threading import Lock
from typing import Any

import httpx

from app.moteurs.marees import regles_marine

journal = logging.getLogger(__name__)

URL_METEO = "https://api.open-meteo.com/v1/forecast"
URL_MARINE = "https://marine-api.open-meteo.com/v1/marine"
# Deux jours d'historique : on peut relever les conditions d'une sortie notée le lendemain.
JOURS_PASSES = 2

VARIABLES_METEO = {
    "current": "temperature_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,"
    "wind_gusts_10m,cloud_cover,weather_code",
    "hourly": "temperature_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,wind_gusts_10m,"
    "cloud_cover,weather_code,precipitation_probability",
    "daily": "sunrise,sunset",
}
VARIABLES_MARINE = {
    "hourly": "wave_height,wave_direction,wave_period,swell_wave_height,sea_surface_temperature,"
    "ocean_current_velocity,ocean_current_direction",
    "minutely_15": "sea_level_height_msl",
}


# Après un échec, pas de nouvel essai avant ce délai : les demandes en attente ont le même verdict.
ATTENTE_APRES_ECHEC_S = 5.0


class ConditionsIndisponibles(Exception):
    """Open-Meteo ne répond pas et rien n'est en cache."""


@dataclass(frozen=True)
class Reponse:
    donnees: dict[str, Any]
    perimee: bool


def _passagere(erreur: Exception) -> bool:
    """Vaut-il la peine de réessayer ? Oui pour le réseau, un délai dépassé, 429 et les erreurs du serveur."""
    if isinstance(erreur, httpx.HTTPStatusError):
        statut = erreur.response.status_code
        return statut == 429 or statut >= 500
    return isinstance(erreur, httpx.TransportError)


class OpenMeteo:
    def __init__(
        self,
        client: httpx.Client,
        horloge: Callable[[], float] = time.monotonic,
        pause: Callable[[float], None] = time.sleep,
        pause_s: float = 0.4,
    ) -> None:
        self._client = client
        self._horloge = horloge
        self._pause = pause
        self._pause_s = pause_s
        self._cache: dict[str, tuple[float, dict[str, Any]]] = {}
        self._verrou = Lock()
        self._verrous_de_cle: dict[str, Lock] = {}
        self._echecs: dict[str, tuple[float, str]] = {}

    def _telecharger(self, url: str, parametres: dict[str, Any]) -> dict[str, Any]:
        """Un appel, retenté une fois si l'échec est passager."""
        for essai in (1, 2):
            try:
                reponse = self._client.get(url, params=parametres)
                reponse.raise_for_status()
                donnees: dict[str, Any] = reponse.json()
            except (httpx.HTTPError, ValueError) as erreur:
                if essai == 2 or not (isinstance(erreur, httpx.HTTPError) and _passagere(erreur)):
                    raise
                journal.info("Open-Meteo : échec passager (%s), nouvel essai", erreur)
                self._pause(self._pause_s)
            else:
                return donnees
        raise AssertionError  # pragma: no cover  (la boucle rend ou lève toujours)

    def _obtenir(self, url: str, parametres: dict[str, Any], validite_min: float) -> Reponse:
        cle = url + "?" + "&".join(f"{k}={v}" for k, v in sorted(parametres.items()))
        with self._verrou:
            verrou_de_cle = self._verrous_de_cle.setdefault(cle, Lock())
        # Une seule demande à la fois par clé : les suivantes attendent, puis trouvent le cache rempli.
        with verrou_de_cle:
            maintenant = self._horloge()
            with self._verrou:
                en_cache = self._cache.get(cle)
            if en_cache and maintenant - en_cache[0] < validite_min * 60:
                return Reponse(en_cache[1], perimee=False)
            echec = self._echecs.get(cle)
            if echec and maintenant - echec[0] < ATTENTE_APRES_ECHEC_S:
                # Ceux qui attendaient pendant que l'appel échouait ne refont pas le même essai (deux fois
                # trois secondes de délai pour rien) : on leur rend tout de suite le même verdict.
                if en_cache:
                    return Reponse(en_cache[1], perimee=True)
                raise ConditionsIndisponibles(echec[1])
            try:
                donnees = self._telecharger(url, parametres)
            except (httpx.HTTPError, ValueError) as erreur:
                self._echecs[cle] = (self._horloge(), str(erreur))
                if en_cache:
                    return Reponse(en_cache[1], perimee=True)
                raise ConditionsIndisponibles(str(erreur)) from erreur
            self._echecs.pop(cle, None)
            with self._verrou:
                self._cache[cle] = (maintenant, donnees)
            return Reponse(donnees, perimee=False)

    def meteo(self, latitude: float, longitude: float) -> Reponse:
        parametres = {
            "latitude": round(latitude, 4),
            "longitude": round(longitude, 4),
            "timezone": _fuseau(),
            "forecast_days": 4,
            "past_days": JOURS_PASSES,
            **VARIABLES_METEO,
        }
        return self._obtenir(URL_METEO, parametres, _validite("meteo_min"))

    def marine(self, latitude: float, longitude: float) -> Reponse:
        parametres = {
            "latitude": round(latitude, 4),
            "longitude": round(longitude, 4),
            "timezone": _fuseau(),
            "forecast_days": 4,
            "past_days": JOURS_PASSES,
            "cell_selection": "sea",
            **VARIABLES_MARINE,
        }
        return self._obtenir(URL_MARINE, parametres, _validite("marine_min"))

    def niveau_brest(self) -> Reponse:
        maree = regles_marine()["maree"]
        parametres = {
            "latitude": maree["brest_latitude"],
            "longitude": maree["brest_longitude"],
            "timezone": _fuseau(),
            "forecast_days": 4,
            "past_days": JOURS_PASSES,
            "cell_selection": "sea",
            "minutely_15": "sea_level_height_msl",
        }
        return self._obtenir(URL_MARINE, parametres, _validite("brest_min"))


def rechauffer(service: OpenMeteo, spots: list[tuple[float, float]], zone: tuple[float, float]) -> None:
    """Remplit le cache pour ces plages, la maille marine de la zone et Brest, en parallèle.

    Appelé en tâche de fond au démarrage : la première page Marine ouverte trouve alors tout prêt. Une panne
    est sans conséquence (la page réessaiera), elle est seulement notée dans le journal.
    """
    taches: list[Callable[[], Reponse]] = [partial(service.meteo, *point) for point in spots]
    taches += [partial(service.marine, *zone), service.niveau_brest]
    with ThreadPoolExecutor(max_workers=len(taches)) as pool:
        for futur in [pool.submit(tache) for tache in taches]:
            try:
                futur.result()
            except ConditionsIndisponibles as erreur:
                journal.warning("Open-Meteo : réchauffement du cache impossible (%s)", erreur)


def _fuseau() -> str:
    return str(regles_marine()["zone"]["fuseau"])


def _validite(cle: str) -> float:
    return float(regles_marine()["cache"][cle])


@lru_cache
def open_meteo() -> OpenMeteo:
    """Instance partagée par toute l'application (et donc son cache)."""
    client = httpx.Client(
        timeout=httpx.Timeout(6.0, connect=3.0),
        headers={"User-Agent": "oh-hisse/0.3 (application personnelle)"},
    )
    return OpenMeteo(client)
