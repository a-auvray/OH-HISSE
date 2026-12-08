"""taille, pour le titre de gabarit

Revision ID: c5a1f3b7e862
Revises: b4f9e2a6d751
Create Date: 2026-12-08
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c5a1f3b7e862"
down_revision: str | None = "b4f9e2a6d751"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("utilisateur", sa.Column("taille_cm", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("utilisateur", "taille_cm")
