"""séance « hors programme » : elle n'est pas reconnue comme une séance prévue

Revision ID: b7e3f5a9c264
Revises: a6d4e8b2f913
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b7e3f5a9c264"
down_revision: str | None = "a6d4e8b2f913"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("seance", sa.Column("hors_programme", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    op.drop_column("seance", "hors_programme")
