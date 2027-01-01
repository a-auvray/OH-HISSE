"""calendrier : supprimer une séance sans la perdre, retirer ou modifier une séance prévue

Trois colonnes de plus, rien d'autre : aucune table n'est recréée et aucune ligne n'est touchée. En revenant en
arrière, une séance supprimée réapparaît et une séance retirée redevient simplement abandonnée.

Revision ID: b8e2f6c4a197
Revises: a7d3e9c5b814
Create Date: 2026-12-27
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b8e2f6c4a197"
down_revision: str | None = "a7d3e9c5b814"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("seance", sa.Column("supprimee_le", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "changementseance",
        sa.Column("retiree", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column("changementseance", sa.Column("contenu", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("changementseance", "contenu")
    op.drop_column("changementseance", "retiree")
    op.drop_column("seance", "supprimee_le")
