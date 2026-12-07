"""Briques communes aux schémas de l'API."""

from collections.abc import Callable
from typing import Any

from pydantic import ConfigDict


def champs_facultatifs(*champs: str) -> ConfigDict:
    """Garde des champs (ajoutés après coup, avec une valeur par défaut) facultatifs dans les types générés.

    FastAPI les déclare sinon obligatoires dans le schéma de sortie, et openapi-typescript les rend
    obligatoires dès qu'ils ont une valeur par défaut : tout client déjà écrit, et ses données de test
    typées, cesserait de compiler à chaque champ ajouté.
    """

    def retirer(schema: dict[str, Any]) -> None:
        schema["required"] = [c for c in schema.get("required", []) if c not in champs]
        for champ in champs:
            schema.get("properties", {}).get(champ, {}).pop("default", None)

    fonction: Callable[[dict[str, Any]], None] = retirer
    return ConfigDict(json_schema_extra=fonction)
