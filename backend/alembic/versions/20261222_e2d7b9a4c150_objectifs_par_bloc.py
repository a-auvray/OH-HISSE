"""plusieurs objectifs par bloc

Le lien unique `bloc.objectif_id` devient une table : un bloc vise un objectif par mouvement.

Revision ID: e2d7b9a4c150
Revises: c5a1f3b7e862
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e2d7b9a4c150"
down_revision: str | None = "c5a1f3b7e862"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Alembic ne recopie pas un contrôle sans nom quand il recrée la table : on le redonne.
CONTROLES = (sa.CheckConstraint("cycles >= 1"),)
NOMS = {"fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s"}


def _verifier_cles_coupees() -> None:
    """Sur SQLite, `bloc` est recréée : clés actives, chaque séance perdrait son bloc. On refuse plutôt."""
    connexion = op.get_bind()
    if connexion.dialect.name == "sqlite" and connexion.exec_driver_sql("PRAGMA foreign_keys").scalar():
        raise RuntimeError("Clés étrangères actives : migration refusée pour ne perdre aucun lien.")


def upgrade() -> None:
    _verifier_cles_coupees()
    op.create_table(
        "blocobjectif",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("bloc_id", sa.Integer(), nullable=False),
        sa.Column("objectif_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["bloc_id"], ["bloc.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["objectif_id"], ["objectif.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("bloc_id", "objectif_id"),
    )
    op.create_index(op.f("ix_blocobjectif_bloc_id"), "blocobjectif", ["bloc_id"])
    op.create_index(op.f("ix_blocobjectif_objectif_id"), "blocobjectif", ["objectif_id"])
    op.execute(
        "INSERT INTO blocobjectif (bloc_id, objectif_id) "
        "SELECT id, objectif_id FROM bloc WHERE objectif_id IS NOT NULL ORDER BY id"
    )
    if op.get_bind().dialect.name == "sqlite":
        with op.batch_alter_table("bloc", naming_convention=NOMS, table_args=CONTROLES) as table:
            table.drop_constraint("fk_bloc_objectif_id_objectif", type_="foreignkey")
            table.drop_column("objectif_id")
    else:
        op.drop_column("bloc", "objectif_id")  # sa clé étrangère part avec elle


def downgrade() -> None:
    _verifier_cles_coupees()
    with op.batch_alter_table("bloc", naming_convention=NOMS, table_args=CONTROLES) as table:
        table.add_column(sa.Column("objectif_id", sa.Integer(), nullable=True))
        table.create_foreign_key(
            "fk_bloc_objectif_id_objectif", "objectif", ["objectif_id"], ["id"], ondelete="SET NULL"
        )
    op.execute(
        "UPDATE bloc SET objectif_id = (SELECT objectif_id FROM blocobjectif "
        "WHERE blocobjectif.bloc_id = bloc.id ORDER BY blocobjectif.id LIMIT 1)"
    )
    op.drop_table("blocobjectif")
