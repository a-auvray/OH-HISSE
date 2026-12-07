"""succès obtenus et suivi du calcul

Revision ID: d8a3f6c1b259
Revises: b7e4d2a91c10
Create Date: 2026-12-08 10:00:00

Deux tables neuves : rien d'existant n'est modifié.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel


revision: str = 'd8a3f6c1b259'
down_revision: Union[str, Sequence[str], None] = 'b7e4d2a91c10'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'succesobtenu',
        sa.Column('utilisateur_id', sa.Integer(), nullable=False),
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('succes_id', sqlmodel.sql.sqltypes.AutoString(length=40), nullable=False),
        sa.Column('obtenu_le', sa.DateTime(timezone=True), nullable=False),
        sa.Column('vu', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.ForeignKeyConstraint(['utilisateur_id'], ['utilisateur.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('utilisateur_id', 'succes_id'),
    )
    op.create_index(op.f('ix_succesobtenu_utilisateur_id'), 'succesobtenu', ['utilisateur_id'])
    op.create_table(
        'suivisucces',
        sa.Column('utilisateur_id', sa.Integer(), nullable=False),
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('a_recalculer', sa.Boolean(), nullable=False),
        sa.Column('jour', sa.Date(), nullable=False),
        sa.Column('version_catalogue', sa.Integer(), nullable=False),
        sa.Column('statistiques', sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(['utilisateur_id'], ['utilisateur.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('utilisateur_id'),
    )
    op.create_index(op.f('ix_suivisucces_utilisateur_id'), 'suivisucces', ['utilisateur_id'])


def downgrade() -> None:
    op.drop_table('suivisucces')
    op.drop_table('succesobtenu')
