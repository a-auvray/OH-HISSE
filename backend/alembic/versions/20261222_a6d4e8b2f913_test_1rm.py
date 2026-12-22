"""test 1RM : module « test » et montée en charge

Revision ID: a6d4e8b2f913
Revises: f3a8c1d6e274
Create Date: 2026-12-22
"""

from collections.abc import Sequence

from alembic import op

revision: str = "a6d4e8b2f913"
down_revision: str | None = "f3a8c1d6e274"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _controles(types: str, modules: str) -> None:
    """Les valeurs permises. SQLite n'a jamais reçu ces contrôles (le schéma de l'API les fait) : rien à y changer."""
    if op.get_bind().dialect.name == "sqlite":
        return
    op.drop_constraint("ck_serie_type_serie", "serie", type_="check")
    op.create_check_constraint("ck_serie_type_serie", "serie", f"type_serie IN ({types})")
    op.drop_constraint("ck_serie_module", "serie", type_="check")
    op.create_check_constraint("ck_serie_module", "serie", f"module IS NULL OR module IN ({modules})")


def upgrade() -> None:
    _controles("'travail', 'backoff', 'montee'", "'test', 'force', 'volume', 'poids_de_corps'")


def downgrade() -> None:
    # Rien n'est effacé : un test redevient une séance de force, sa montée en charge des séries légères.
    op.execute("UPDATE serie SET type_serie = 'backoff' WHERE type_serie = 'montee'")
    op.execute("UPDATE serie SET module = 'force' WHERE module = 'test'")
    _controles("'travail', 'backoff'", "'force', 'volume', 'poids_de_corps'")
