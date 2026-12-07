"""exercices au poids du corps, noms explicites et module des séries

Revision ID: c4f1a8d36e57
Revises: b7e4d2a91c10
Create Date: 2026-12-07 14:00:00.000000

Additive. Les séries déjà enregistrées gardent leur exercice (devenu « lesté ») et un module vide.
Aucun `batch_alter_table` : reconstruire une table parente sous SQLite effacerait ses lignes liées.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "c4f1a8d36e57"
down_revision: Union[str, Sequence[str], None] = "a3c91e5d7b42"  # PROVISOIRE
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NOUVEAUX_NOMS = {
    "traction": ("Tractions", "Traction lestée"),
    "dips": ("Dips", "Dips lestés"),
    "muscle-up": ("Muscle-up", "Muscle-up lesté"),
}
NOUVEAUX_EXERCICES = [
    ("traction-pdc", "Traction poids de corps"),
    ("dips-pdc", "Dips poids de corps"),
    ("muscle-up-pdc", "Muscle-up poids de corps"),
    ("pompes", "Pompes"),
    ("squat-pdc", "Squat poids de corps"),
]

exercice = sa.table(
    "exercice",
    sa.column("id", sa.Integer),
    sa.column("slug", sa.String),
    sa.column("nom", sa.String),
    sa.column("utilisateur_id", sa.Integer),
    sa.column("categorie", sa.String),
    sa.column("charge_externe", sa.Boolean),
)


def _avec_contraintes() -> bool:
    return op.get_bind().dialect.name != "sqlite"


def _renommer(position: int) -> None:
    for slug, noms in NOUVEAUX_NOMS.items():
        op.execute(
            sa.update(exercice)
            .where(exercice.c.slug == slug, exercice.c.utilisateur_id.is_(None))
            .values(nom=noms[position])
        )


def upgrade() -> None:
    op.add_column("serie", sa.Column("module", sa.String(length=16), nullable=True))
    if _avec_contraintes():
        op.create_check_constraint(
            "ck_serie_module", "serie", "module IS NULL OR module IN ('force', 'volume', 'poids_de_corps')"
        )
        # « poids_de_corps » ne tient pas dans les 10 caractères d'origine (SQLite ignore la longueur).
        op.drop_constraint("ck_exercice_categorie", "exercice", type_="check")
        op.alter_column("exercice", "categorie", type_=sa.String())
        op.create_check_constraint(
            "ck_exercice_categorie", "exercice", "categorie IN ('principal', 'renfo', 'poids_de_corps')"
        )

    _renommer(1)
    connexion = op.get_bind()
    deja = {
        ligne[0]
        for ligne in connexion.execute(sa.select(exercice.c.slug).where(exercice.c.utilisateur_id.is_(None)))
    }
    nouveaux = [
        {"slug": s, "nom": n, "utilisateur_id": None, "categorie": "poids_de_corps", "charge_externe": False}
        for s, n in NOUVEAUX_EXERCICES
        if s not in deja
    ]
    if nouveaux:
        op.bulk_insert(exercice, nouveaux)


def downgrade() -> None:
    connexion = op.get_bind()
    slugs = [slug for slug, _ in NOUVEAUX_EXERCICES]
    identifiants = [
        ligne[0]
        for ligne in connexion.execute(
            sa.select(exercice.c.id).where(exercice.c.utilisateur_id.is_(None), exercice.c.slug.in_(slugs))
        )
    ]
    if identifiants:
        serie = sa.table("serie", sa.column("exercice_id", sa.Integer))
        connexion.execute(sa.delete(serie).where(serie.c.exercice_id.in_(identifiants)))
        connexion.execute(sa.delete(exercice).where(exercice.c.id.in_(identifiants)))
    _renommer(0)
    if _avec_contraintes():
        op.drop_constraint("ck_exercice_categorie", "exercice", type_="check")
        op.alter_column("exercice", "categorie", type_=sa.String(length=10))
        op.create_check_constraint("ck_exercice_categorie", "exercice", "categorie IN ('principal', 'renfo')")
        op.drop_constraint("ck_serie_module", "serie", type_="check")
    op.drop_column("serie", "module")
