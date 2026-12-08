"""méthode d'une série (cluster, échelle…)

Revision ID: a3e8d1f5c640
Revises: f7c2a9b4e813
Create Date: 2026-12-08
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a3e8d1f5c640"
down_revision: str | None = "f7c2a9b4e813"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Une colonne facultative : un simple ajout, sans recréer la table.
    op.add_column("serie", sa.Column("methode", sa.String(length=12), nullable=True))


def downgrade() -> None:
    op.drop_column("serie", "methode")
