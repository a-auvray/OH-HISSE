"""maintien chronométré, pause, passage du menton, trois exercices de renfo

Que des ajouts : quatre colonnes vides et trois exercices communs. Aucune table n'est recréée et aucune ligne
n'est touchée : une séance déjà notée se relit telle quelle (durée, pause et menton : non précisés).

Revision ID: c9f3a7d5b208
Revises: b8e2f6c4a197
Create Date: 2027-01-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c9f3a7d5b208"
down_revision: str | None = "b8e2f6c4a197"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NOUVEAUX_EXERCICES = [
    ("curl-marteau", "Curl marteau"),
    ("rowing-elastique", "Rowing élastique"),
    ("scap-pulls", "Scap pulls"),
]
COLONNES = ("duree_s", "duree_prevue_s", "pause_s", "menton")

exercice = sa.table(
    "exercice",
    sa.column("id", sa.Integer),
    sa.column("slug", sa.String),
    sa.column("nom", sa.String),
    sa.column("categorie", sa.String),
    sa.column("charge_externe", sa.Boolean),
    sa.column("utilisateur_id", sa.Integer),
)


def _avec_contraintes() -> bool:
    """SQLite n'ajoute pas de contrainte sans reconstruire la table : le schéma de l'API vérifie."""
    return op.get_bind().dialect.name != "sqlite"


def upgrade() -> None:
    op.add_column("serie", sa.Column("duree_s", sa.Integer(), nullable=True))
    op.add_column("serie", sa.Column("duree_prevue_s", sa.Integer(), nullable=True))
    op.add_column("serie", sa.Column("pause_s", sa.Integer(), nullable=True))
    op.add_column("serie", sa.Column("menton", sa.String(length=6), nullable=True))
    if _avec_contraintes():
        # « partielle_haute » fait quinze lettres. SQLite ne limite pas la longueur d'un texte.
        op.alter_column("serie", "methode", type_=sa.String(length=16))
        op.create_check_constraint(
            "ck_serie_menton", "serie", "menton IS NULL OR menton IN ('oui', 'limite', 'non')"
        )
    deja = set(
        op.get_bind().execute(sa.select(exercice.c.slug).where(exercice.c.utilisateur_id.is_(None))).scalars()
    )
    nouveaux = [
        {"slug": slug, "nom": nom, "categorie": "renfo", "charge_externe": True}
        for slug, nom in NOUVEAUX_EXERCICES
        if slug not in deja
    ]
    if nouveaux:
        op.bulk_insert(exercice, nouveaux)


def downgrade() -> None:
    connexion = op.get_bind()
    renfo = sa.table("renfoseance", sa.column("exercice_id", sa.Integer))
    # Un exercice déjà noté dans une séance reste : revenir en arrière n'efface aucun entraînement.
    connexion.execute(
        sa.delete(exercice).where(
            exercice.c.utilisateur_id.is_(None),
            exercice.c.slug.in_([slug for slug, _ in NOUVEAUX_EXERCICES]),
            exercice.c.id.not_in(sa.select(renfo.c.exercice_id)),
        )
    )
    if _avec_contraintes():
        op.drop_constraint("ck_serie_menton", "serie", type_="check")
        connexion.execute(sa.text("UPDATE serie SET methode = 'partielle' WHERE methode = 'partielle_haute'"))
        op.alter_column("serie", "methode", type_=sa.String(length=12))
    for colonne in COLONNES:
        op.drop_column("serie", colonne)
