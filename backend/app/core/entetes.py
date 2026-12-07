"""En-têtes de sécurité posés sur toutes les réponses.

La politique de contenu (CSP) n'est posée que sur l'interface et l'API, pas sur la documentation interactive
(`/api/docs`, locale seulement) qui charge ses scripts depuis un CDN.
"""

from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request
from starlette.responses import Response

# Le fond de carte de Marine (MapLibre) : style, tuiles, polices et pictogrammes viennent d'OpenFreeMap.
FOND_DE_CARTE = "https://tiles.openfreemap.org"

POLITIQUE_DE_CONTENU = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self'",
        # React et les animations posent des attributs `style` ; sans cela, plus rien ne bouge.
        "style-src 'self' 'unsafe-inline'",
        f"img-src 'self' data: blob: {FOND_DE_CARTE}",
        "font-src 'self' data:",
        f"connect-src 'self' {FOND_DE_CARTE}",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)

ENTETES = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
}


def ajouter_entetes(application: FastAPI, *, en_production: bool) -> None:
    @application.middleware("http")
    async def entetes_de_securite(
        requete: Request, suite: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        reponse = await suite(requete)
        for nom, valeur in ENTETES.items():
            reponse.headers.setdefault(nom, valeur)
        if requete.url.path != "/api/docs":
            reponse.headers.setdefault("Content-Security-Policy", POLITIQUE_DE_CONTENU)
        if en_production:  # en local on sert en HTTP : HSTS n'aurait pas de sens
            reponse.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return reponse
