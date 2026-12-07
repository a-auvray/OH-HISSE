"""invitations, réinitialisation de mot de passe, administrateur

Revision ID: b7e4d2a91c10
Revises: c4f1a8d36e57
Create Date: 2026-12-07 17:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel


revision: str = 'b7e4d2a91c10'
down_revision: Union[str, Sequence[str], None] = 'c4f1a8d36e57'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Pas de `batch_alter_table` ici : sur SQLite il recrée la table, et supprimer l'ancienne `utilisateur`
    # effacerait en cascade toutes les données. `ADD COLUMN` suffit.
    op.add_column('utilisateur', sa.Column('est_admin', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column('utilisateur', sa.Column('version_session', sa.Integer(), nullable=False, server_default='0'))

    # Le premier compte personnel (le mien) devient administrateur.
    utilisateur = sa.table(
        'utilisateur',
        sa.column('id', sa.Integer),
        sa.column('est_demo', sa.Boolean),
        sa.column('est_admin', sa.Boolean),
    )
    premier = (
        sa.select(sa.func.min(utilisateur.c.id)).where(utilisateur.c.est_demo == sa.false()).scalar_subquery()
    )
    op.execute(utilisateur.update().where(utilisateur.c.id == premier).values(est_admin=sa.true()))

    op.create_table(
        'lienacces',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('empreinte', sqlmodel.sql.sqltypes.AutoString(length=64), nullable=False),
        sa.Column('usage', sqlmodel.sql.sqltypes.AutoString(length=20), nullable=False),
        sa.Column('utilisateur_id', sa.Integer(), nullable=True),
        sa.Column('cree_le', sa.DateTime(timezone=True), nullable=False),
        sa.Column('expire_le', sa.DateTime(timezone=True), nullable=False),
        sa.Column('utilise_le', sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("usage IN ('invitation', 'reinitialisation')"),
        sa.ForeignKeyConstraint(['utilisateur_id'], ['utilisateur.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('lienacces', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_lienacces_empreinte'), ['empreinte'], unique=True)
        batch_op.create_index(batch_op.f('ix_lienacces_utilisateur_id'), ['utilisateur_id'], unique=False)


def downgrade() -> None:
    op.drop_table('lienacces')
    op.drop_column('utilisateur', 'version_session')  # sans recréer la table (voir `upgrade`)
    op.drop_column('utilisateur', 'est_admin')
