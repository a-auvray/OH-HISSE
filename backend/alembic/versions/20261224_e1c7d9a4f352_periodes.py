"""périodes coloriées sur le calendrier (déplacement, maladie, vacances)

Revision ID: e1c7d9a4f352
Revises: d9a5b7c2e486
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e1c7d9a4f352"
down_revision: str | None = "d9a5b7c2e486"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "periode",
        sa.Column("utilisateur_id", sa.Integer(), nullable=False),
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("debut", sa.Date(), nullable=False),
        sa.Column("fin", sa.Date(), nullable=False),
        sa.Column("libelle", sa.String(length=120), nullable=False),
        sa.Column("couleur", sa.String(length=12), nullable=False),
        sa.CheckConstraint("fin >= debut", name="ck_periode_dates"),
        sa.ForeignKeyConstraint(["utilisateur_id"], ["utilisateur.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_periode_utilisateur_id", "periode", ["utilisateur_id"])


def downgrade() -> None:
    op.drop_table("periode")
