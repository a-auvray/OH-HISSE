"""journal des séances prévues déplacées ou abandonnées

Revision ID: c8f4a6b1d375
Revises: b7e3f5a9c264
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c8f4a6b1d375"
down_revision: str | None = "b7e3f5a9c264"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Une table à part : le programme importé et les séances faites ne sont pas touchés.
    op.create_table(
        "changementseance",
        sa.Column("utilisateur_id", sa.Integer(), nullable=False),
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("bloc_id", sa.Integer(), nullable=False),
        sa.Column("rang", sa.Integer(), nullable=False),
        sa.Column("action", sa.String(length=12), nullable=False),
        sa.Column("du", sa.Date(), nullable=True),
        sa.Column("au", sa.Date(), nullable=True),
        sa.Column("fait_le", sa.DateTime(timezone=True), nullable=False),
        sa.Column("annule_le", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("action IN ('deplacer', 'abandonner')", name="ck_changementseance_action"),
        sa.ForeignKeyConstraint(["bloc_id"], ["bloc.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["utilisateur_id"], ["utilisateur.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_changementseance_bloc_id", "changementseance", ["bloc_id"])
    op.create_index("ix_changementseance_utilisateur_id", "changementseance", ["utilisateur_id"])


def downgrade() -> None:
    op.drop_table("changementseance")
