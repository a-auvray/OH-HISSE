"""cercles d'amis

Revision ID: f7c2a9b4e813
Revises: e5b1c7d4a902
Create Date: 2026-12-08 18:00:00

Deux tables neuves : rien d'existant n'est modifié.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel


revision: str = 'f7c2a9b4e813'
down_revision: Union[str, Sequence[str], None] = 'e5b1c7d4a902'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'cercle',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('nom', sqlmodel.sql.sqltypes.AutoString(length=60), nullable=False),
        sa.Column('code', sqlmodel.sql.sqltypes.AutoString(length=16), nullable=False),
        sa.Column('cree_le', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_cercle_code'), 'cercle', ['code'], unique=True)
    op.create_table(
        'membrecercle',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('cercle_id', sa.Integer(), nullable=False),
        sa.Column('utilisateur_id', sa.Integer(), nullable=False),
        sa.Column('partage_streetlifting', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('partage_marine', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('rejoint_le', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['cercle_id'], ['cercle.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['utilisateur_id'], ['utilisateur.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('cercle_id', 'utilisateur_id'),
    )
    op.create_index(op.f('ix_membrecercle_cercle_id'), 'membrecercle', ['cercle_id'])
    op.create_index(op.f('ix_membrecercle_utilisateur_id'), 'membrecercle', ['utilisateur_id'])


def downgrade() -> None:
    op.drop_table('membrecercle')
    op.drop_table('cercle')
