"""rappels : réglages et état (montré, reporté, vu)

Revision ID: a7d3e9c5b814
Revises: e1c7d9a4f352
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a7d3e9c5b814"
down_revision: str | None = "e1c7d9a4f352"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "reglagesrappels",
        sa.Column("utilisateur_id", sa.Integer(), nullable=False),
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("debut", sa.Time(), nullable=False),
        sa.Column("fin", sa.Time(), nullable=False),
        sa.Column("saisie", sa.Boolean(), nullable=False),
        sa.Column("saisie_heure", sa.Time(), nullable=False),
        sa.Column("seance", sa.Boolean(), nullable=False),
        sa.Column("seance_heure", sa.Time(), nullable=False),
        sa.Column("bilan", sa.Boolean(), nullable=False),
        sa.Column("bilan_jour", sa.Integer(), nullable=False),
        sa.Column("bilan_heure", sa.Time(), nullable=False),
        sa.Column("fenetre", sa.Boolean(), nullable=False),
        sa.CheckConstraint("bilan_jour BETWEEN 0 AND 6", name="ck_rappels_bilan_jour"),
        sa.ForeignKeyConstraint(["utilisateur_id"], ["utilisateur.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("utilisateur_id"),
    )
    op.create_index("ix_reglagesrappels_utilisateur_id", "reglagesrappels", ["utilisateur_id"])
    op.create_table(
        "etatrappel",
        sa.Column("utilisateur_id", sa.Integer(), nullable=False),
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("genre", sa.String(length=10), nullable=False),
        sa.Column("jour", sa.Date(), nullable=False),
        sa.Column("montre_le", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reporte_a", sa.DateTime(timezone=True), nullable=True),
        sa.Column("vu", sa.Boolean(), nullable=False),
        sa.CheckConstraint("genre IN ('seance', 'saisie', 'bilan')", name="ck_etatrappel_genre"),
        sa.ForeignKeyConstraint(["utilisateur_id"], ["utilisateur.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("utilisateur_id", "genre"),
    )
    op.create_index("ix_etatrappel_utilisateur_id", "etatrappel", ["utilisateur_id"])


def downgrade() -> None:
    op.drop_table("etatrappel")
    op.drop_table("reglagesrappels")
