"""les paliers de force obtenus sur une estimation sont recalculés

Revision ID: b4f9e2a6d751
Revises: a3e8d1f5c640
Create Date: 2026-12-08
"""

from collections.abc import Sequence

from alembic import op

revision: str = "b4f9e2a6d751"
down_revision: str | None = "a3e8d1f5c640"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Ils pouvaient venir d'un 1RM estimé. Ils sont réattribués au prochain calcul, d'après les charges
    # réellement soulevées ; aucune séance n'est touchée.
    for famille in ("traction", "dips", "developpe", "souleve"):
        op.execute(f"DELETE FROM succesobtenu WHERE succes_id LIKE 'sl_{famille}_%'")


def downgrade() -> None:
    pass
