"""repères femmes pour les rangs de force

Revision ID: e5b1c7d4a902
Revises: d8a3f6c1b259
Create Date: 2026-12-08 14:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e5b1c7d4a902'
down_revision: Union[str, Sequence[str], None] = 'd8a3f6c1b259'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # `ADD COLUMN` seulement : recréer `utilisateur` sur SQLite effacerait les données en cascade.
    op.add_column(
        'utilisateur', sa.Column('reperes_femmes', sa.Boolean(), nullable=False, server_default=sa.false())
    )


def downgrade() -> None:
    op.drop_column('utilisateur', 'reperes_femmes')
