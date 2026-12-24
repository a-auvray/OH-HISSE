"""versions d'avant d'un bloc remplacé par un import

Revision ID: d9a5b7c2e486
Revises: c8f4a6b1d375
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d9a5b7c2e486"
down_revision: str | None = "c8f4a6b1d375"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "versionbloc",
        sa.Column("utilisateur_id", sa.Integer(), nullable=False),
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("bloc_id", sa.Integer(), nullable=False),
        sa.Column("remplacee_le", sa.DateTime(timezone=True), nullable=False),
        sa.Column("instantane", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(["bloc_id"], ["bloc.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["utilisateur_id"], ["utilisateur.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_versionbloc_bloc_id", "versionbloc", ["bloc_id"])
    op.create_index("ix_versionbloc_utilisateur_id", "versionbloc", ["utilisateur_id"])


def downgrade() -> None:
    op.drop_table("versionbloc")
