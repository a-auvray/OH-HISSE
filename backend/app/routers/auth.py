"""Connexion, inscription sur invitation, nouveau mot de passe, mode démo, déconnexion."""

from datetime import datetime

from fastapi import APIRouter, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.core.authentification import UtilisateurDep
from app.core.base_de_donnees import SessionDep, en_utc, maintenant
from app.core.config import parametres
from app.core.securite import (
    NOM_COOKIE,
    LimiteurTentatives,
    creer_jeton,
    hacher_mot_de_passe,
    verifier_mot_de_passe,
)
from app.models import LienAcces, Utilisateur
from app.services import comptes
from app.services.comptes import Usage
from app.services.demo import creer_bac_a_sable

routeur = APIRouter(prefix="/auth", tags=["authentification"])

# L'adresse du visiteur vient d'un en-tête que le proxy complète mais que le client peut précéder de ce
# qu'il veut : la limite par adresse ne freine que les maladresses. Les deux autres ne se contournent pas.
limiteur_connexion = LimiteurTentatives(maximum=5, fenetre_s=60)  # par adresse
limiteur_connexion_total = LimiteurTentatives(maximum=60, fenetre_s=60)  # tous visiteurs confondus
echecs_par_compte = LimiteurTentatives(maximum=10, fenetre_s=900)  # seuls les échecs comptent
limiteur_demo = LimiteurTentatives(maximum=10, fenetre_s=3600)  # par adresse
limiteur_demo_total = LimiteurTentatives(maximum=100, fenetre_s=3600)  # borne le remplissage de la base
limiteur_liens = LimiteurTentatives(maximum=30, fenetre_s=60)  # ouverture et usage des liens d'accès
LIMITEURS = (
    limiteur_connexion,
    limiteur_connexion_total,
    echecs_par_compte,
    limiteur_demo,
    limiteur_demo_total,
    limiteur_liens,
)

# Même message pour un email inconnu et un mauvais mot de passe.
IDENTIFIANTS_INCORRECTS = "Email ou mot de passe incorrect."


class Identifiants(BaseModel):
    email: str = Field(max_length=255)
    mot_de_passe: str = Field(max_length=256)


class UtilisateurPublic(BaseModel):
    id: int
    nom_affiche: str
    est_demo: bool
    est_admin: bool
    reperes_femmes: bool
    taille_cm: int | None = None
    expire_le: datetime | None


class Jeton(BaseModel):
    jeton: str = Field(min_length=20, max_length=128)


class LienControle(Jeton):
    usage: Usage


class Inscription(Jeton):
    email: str = Field(max_length=255, pattern=r"^\s*[^@\s]+@[^@\s]+\.[^@\s]+\s*$")
    nom_affiche: str = Field(min_length=1, max_length=40)
    mot_de_passe: str = Field(max_length=256)


class NouveauMotDePasse(Jeton):
    mot_de_passe: str = Field(max_length=256)


def public(utilisateur: Utilisateur) -> UtilisateurPublic:
    assert utilisateur.id is not None  # noqa: S101  (toujours vrai après enregistrement)
    return UtilisateurPublic(
        id=utilisateur.id,
        nom_affiche=utilisateur.nom_affiche,
        est_demo=utilisateur.est_demo,
        est_admin=utilisateur.est_admin,
        reperes_femmes=utilisateur.reperes_femmes,
        taille_cm=utilisateur.taille_cm,
        expire_le=en_utc(utilisateur.expire_le) if utilisateur.expire_le else None,
    )


def ouvrir_session(reponse: Response, utilisateur: Utilisateur) -> None:
    assert utilisateur.id is not None  # noqa: S101
    expire_le = en_utc(utilisateur.expire_le) if utilisateur.expire_le else None
    jeton, expiration = creer_jeton(utilisateur.id, expire_le, version=utilisateur.version_session)
    reponse.set_cookie(
        NOM_COOKIE,
        jeton,
        max_age=int((expiration - maintenant()).total_seconds()),
        httponly=True,  # illisible pour le JavaScript : un script injecté ne peut pas le voler
        secure=parametres().en_production,
        samesite="lax",  # pas envoyé par les formulaires d'autres sites
        path="/",
    )


def _ip(requete: Request) -> str:
    return requete.client.host if requete.client else "inconnue"


@routeur.post("/connexion", responses={401: {}, 429: {}})
def connexion(
    identifiants: Identifiants, requete: Request, reponse: Response, session: SessionDep
) -> UtilisateurPublic:
    if not (limiteur_connexion.autoriser(_ip(requete)) and limiteur_connexion_total.autoriser("tous")):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "Trop de tentatives. Réessaie dans une minute."
        )

    email = identifiants.email.strip().lower()
    # Que le compte existe ou non : le message ne doit rien révéler.
    if echecs_par_compte.depasse(email):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Trop d'essais sur ce compte. Réessaie dans un quart d'heure.",
        )
    utilisateur = session.exec(
        select(Utilisateur).where(Utilisateur.email == email, Utilisateur.est_demo == False)  # noqa: E712
    ).first()
    if not verifier_mot_de_passe(identifiants.mot_de_passe, utilisateur.mdp_hash if utilisateur else None):
        echecs_par_compte.noter(email)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, IDENTIFIANTS_INCORRECTS)
    assert utilisateur is not None  # noqa: S101  (le mot de passe a été vérifié)

    ouvrir_session(reponse, utilisateur)
    return public(utilisateur)


LIEN_REFUSE = "Ce lien n'est plus valable : il a déjà servi ou il a expiré. Demandes-en un nouveau."


def _lien(session: Session, jeton: str, usage: Usage) -> LienAcces:
    if not limiteur_liens.autoriser("tous"):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Trop de demandes. Réessaie dans une minute.")
    lien = comptes.lien_valide(session, jeton, usage)
    if lien is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, LIEN_REFUSE)
    return lien


def _mot_de_passe_acceptable(mot_de_passe: str) -> str:
    try:
        return comptes.verifier_nouveau_mot_de_passe(mot_de_passe)
    except ValueError as erreur:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(erreur)) from None


@routeur.post("/lien", status_code=status.HTTP_204_NO_CONTENT, responses={404: {}, 429: {}})
def controler_lien(lien: LienControle, session: SessionDep) -> None:
    """Le lien vaut-il encore ? Demandé avant d'afficher le formulaire (le jeton reste hors des adresses)."""
    _lien(session, lien.jeton, lien.usage)


@routeur.post(
    "/inscription", status_code=status.HTTP_201_CREATED, responses={404: {}, 409: {}, 422: {}, 429: {}}
)
def inscription(demande: Inscription, reponse: Response, session: SessionDep) -> UtilisateurPublic:
    lien = _lien(session, demande.jeton, "invitation")
    mot_de_passe = _mot_de_passe_acceptable(demande.mot_de_passe)
    email = demande.email.strip().lower()
    nom = demande.nom_affiche.strip()
    if not nom:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Choisis un nom à afficher.")
    # Seul le porteur d'une invitation peut apprendre qu'un e-mail a déjà un compte.
    if session.exec(select(Utilisateur).where(Utilisateur.email == email)).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Un compte existe déjà avec cet e-mail.")
    if not comptes.consommer(session, lien):
        raise HTTPException(status.HTTP_404_NOT_FOUND, LIEN_REFUSE)
    utilisateur = Utilisateur(email=email, nom_affiche=nom, mdp_hash=hacher_mot_de_passe(mot_de_passe))
    session.add(utilisateur)
    session.commit()
    session.refresh(utilisateur)
    ouvrir_session(reponse, utilisateur)
    return public(utilisateur)


@routeur.post("/reinitialisation", responses={404: {}, 422: {}, 429: {}})
def reinitialisation(demande: NouveauMotDePasse, reponse: Response, session: SessionDep) -> UtilisateurPublic:
    lien = _lien(session, demande.jeton, "reinitialisation")
    mot_de_passe = _mot_de_passe_acceptable(demande.mot_de_passe)
    utilisateur = session.get(Utilisateur, lien.utilisateur_id)
    if utilisateur is None or not comptes.consommer(session, lien):
        raise HTTPException(status.HTTP_404_NOT_FOUND, LIEN_REFUSE)
    comptes.changer_mot_de_passe(utilisateur, mot_de_passe)
    session.add(utilisateur)
    session.commit()
    session.refresh(utilisateur)
    echecs_par_compte.oublier(utilisateur.email)
    ouvrir_session(reponse, utilisateur)
    return public(utilisateur)


@routeur.post("/demo", status_code=status.HTTP_201_CREATED, responses={429: {}})
def demo(requete: Request, reponse: Response, session: SessionDep) -> UtilisateurPublic:
    if not (limiteur_demo.autoriser(_ip(requete)) and limiteur_demo_total.autoriser("tous")):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Trop de démos ouvertes. Réessaie plus tard.")
    utilisateur = creer_bac_a_sable(session)
    ouvrir_session(reponse, utilisateur)
    return public(utilisateur)


@routeur.get("/moi", responses={401: {}})
def moi(utilisateur: UtilisateurDep) -> UtilisateurPublic:
    return public(utilisateur)


@routeur.post("/deconnexion", status_code=status.HTTP_204_NO_CONTENT, responses={401: {}})
def deconnexion(utilisateur: UtilisateurDep, reponse: Response, session: SessionDep) -> None:
    if utilisateur.est_demo:
        # Quitter la démo efface le bac à sable tout de suite.
        comptes.supprimer(session, utilisateur)
        session.commit()
    reponse.delete_cookie(NOM_COOKIE, path="/", httponly=True, samesite="lax")
