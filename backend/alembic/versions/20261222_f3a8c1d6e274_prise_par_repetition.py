"""prise de chaque répétition d'un cluster

Revision ID: f3a8c1d6e274
Revises: e2d7b9a4c150
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f3a8c1d6e274"
down_revision: str | None = "e2d7b9a4c150"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("serie", sa.Column("prises", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("serie", "prises")
