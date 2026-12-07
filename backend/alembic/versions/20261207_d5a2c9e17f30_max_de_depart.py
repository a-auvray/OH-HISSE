"""max de départ d'un objectif

Revision ID: d5a2c9e17f30
Revises: b7e4d2a91c10
Create Date: 2026-12-07 23:30:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd5a2c9e17f30'
down_revision: Union[str, Sequence[str], None] = 'b7e4d2a91c10'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Deux colonnes facultatives : les objectifs existants gardent leur départ calculé.
    op.add_column('objectif', sa.Column('depart_kg', sa.Float(), nullable=True))
    op.add_column('objectif', sa.Column('depart_le', sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column('objectif', 'depart_le')
    op.drop_column('objectif', 'depart_kg')
