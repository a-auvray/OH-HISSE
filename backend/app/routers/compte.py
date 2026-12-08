"""Mon compte : changer de mot de passe, emporter mes données, supprimer le compte."""

from typing import Any

from fastapi import APIRouter, HTTPException, Response, status
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.core.authentification import CompteDep
from app.core.base_de_donnees import SessionDep
from app.core.securite import NOM_COOKIE, verifier_mot_de_passe
from app.routers.auth import echecs_par_compte, ouvrir_session
from app.services import comptes, restauration

routeur = APIRouter(prefix="/compte", tags=["compte"])


class Confirmation(BaseModel):
    mot_de_passe_actuel: str = Field(max_length=256)


class Changement(Confirmation):
    nouveau: str = Field(max_length=256)


class Preferences(BaseModel):
    reperes_femmes: bool
    taille_cm: int | None = Field(default=None, ge=100, le=250)  # absente : inchangée


def _confirmer(utilisateur: CompteDep, mot_de_passe: str) -> None:
    """Redemande le mot de passe : une session laissée ouverte ne suffit pas pour prendre le compte."""
    if echecs_par_compte.depasse(utilisateur.email):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "Trop d'essais. Réessaie dans un quart d'heure."
        )
    if not verifier_mot_de_passe(mot_de_passe, utilisateur.mdp_hash):
        echecs_par_compte.noter(utilisateur.email)
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Mot de passe actuel incorrect.")


@routeur.post("/mot-de-passe", status_code=status.HTTP_204_NO_CONTENT, responses={403: {}, 422: {}, 429: {}})
def changer_mot_de_passe(
    demande: Changement, utilisateur: CompteDep, reponse: Response, session: SessionDep
) -> None:
    _confirmer(utilisateur, demande.mot_de_passe_actuel)
    try:
        nouveau = comptes.verifier_nouveau_mot_de_passe(demande.nouveau)
    except ValueError as erreur:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(erreur)) from None
    comptes.changer_mot_de_passe(utilisateur, nouveau)
    session.add(utilisateur)
    session.commit()
    session.refresh(utilisateur)
    ouvrir_session(reponse, utilisateur)  # cette session-ci continue, les autres sont fermées


@routeur.put("/preferences", status_code=status.HTTP_204_NO_CONTENT, responses={403: {}})
def regler(preferences: Preferences, utilisateur: CompteDep, session: SessionDep) -> None:
    utilisateur.reperes_femmes = preferences.reperes_femmes
    if preferences.taille_cm is not None:
        utilisateur.taille_cm = preferences.taille_cm
    session.add(utilisateur)
    session.commit()


@routeur.get("/export", responses={403: {}})
def exporter(utilisateur: CompteDep, session: SessionDep) -> JSONResponse:
    donnees = comptes.exporter(session, utilisateur)
    donnees["exercices_communs"] = restauration.exercices_communs(session)
    return JSONResponse(
        jsonable_encoder(donnees),
        headers={"Content-Disposition": 'attachment; filename="oh-hisse-mes-donnees.json"'},
    )


@routeur.post("/restauration", responses={403: {}, 409: {}})
def restaurer(donnees: dict[str, Any], utilisateur: CompteDep, session: SessionDep) -> dict[str, int]:
    """Remet un fichier « Mes données » dans un compte vide."""
    try:
        return restauration.restaurer(session, utilisateur, donnees)
    except restauration.RestaurationImpossible as erreur:
        raise HTTPException(status.HTTP_409_CONFLICT, str(erreur)) from erreur


@routeur.post("/suppression", status_code=status.HTTP_204_NO_CONTENT, responses={403: {}, 409: {}, 429: {}})
def supprimer(demande: Confirmation, utilisateur: CompteDep, reponse: Response, session: SessionDep) -> None:
    if utilisateur.est_admin:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Le compte administrateur ne se supprime pas depuis l'application."
        )
    _confirmer(utilisateur, demande.mot_de_passe_actuel)
    comptes.supprimer(session, utilisateur)
    session.commit()
    reponse.delete_cookie(NOM_COOKIE, path="/", httponly=True, samesite="lax")
