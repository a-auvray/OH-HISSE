"""Les comptes (le mien, ceux des potes, les bacs à sable démo) et les liens d'accès à usage unique."""

from datetime import datetime

from sqlalchemy import CheckConstraint, false
from sqlmodel import Field, SQLModel

from app.core.base_de_donnees import DateHeureUTC, maintenant


class Utilisateur(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    email: str = Field(unique=True, index=True, max_length=255)
    nom_affiche: str = Field(max_length=80)
    # Absent pour un compte démo : on y entre sans mot de passe.
    mdp_hash: str | None = Field(default=None, max_length=255)
    est_demo: bool = Field(default=False, index=True)
    cree_le: datetime = Field(default_factory=maintenant, sa_type=DateHeureUTC)
    # Un bac à sable démo est effacé (avec toutes ses données) après cette date.
    expire_le: datetime | None = Field(default=None, sa_type=DateHeureUTC, index=True)
    # Peut inviter et débloquer un mot de passe (le premier compte personnel).
    est_admin: bool = Field(default=False, sa_column_kwargs={"server_default": false()})
    # Portée par le jeton de session : l'augmenter ferme toutes les sessions ouvertes du compte.
    version_session: int = Field(default=0, sa_column_kwargs={"server_default": "0"})
    # Réglage facultatif : les rangs de force suivent alors des repères femmes.
    reperes_femmes: bool = Field(default=False, sa_column_kwargs={"server_default": false()})
    taille_cm: int | None = None  # facultative : sert au titre de gabarit


class LienAcces(SQLModel, table=True):
    """Lien à usage unique : invitation à créer un compte, ou nouveau mot de passe.

    Seule l'empreinte du jeton est gardée : la base ne permet pas de reconstituer un lien.
    """

    __table_args__ = (CheckConstraint("usage IN ('invitation', 'reinitialisation')"),)

    id: int | None = Field(default=None, primary_key=True)
    empreinte: str = Field(max_length=64, unique=True, index=True)
    usage: str = Field(max_length=20)
    # Compte visé par une réinitialisation ; NULL pour une invitation.
    utilisateur_id: int | None = Field(
        default=None, foreign_key="utilisateur.id", ondelete="CASCADE", index=True
    )
    cree_le: datetime = Field(default_factory=maintenant, sa_type=DateHeureUTC)
    expire_le: datetime = Field(sa_type=DateHeureUTC)
    utilise_le: datetime | None = Field(default=None, sa_type=DateHeureUTC)
