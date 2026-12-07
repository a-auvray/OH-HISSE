"""prise, back-off, renfo et exercices de renfo

Revision ID: a3c91e5d7b42
Revises: 99036bc319be
Create Date: 2026-12-07 10:00:00.000000

Additive : aucune colonne retirée ni renommée, les séances déjà enregistrées restent valides
(prise vide, série « de travail », exercices existants « principaux » à charge ajoutée au poids du corps).
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a3c91e5d7b42"
down_revision: Union[str, Sequence[str], None] = "99036bc319be"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# (slug, nom, catégorie) : charge externe seule pour tous (le poids du corps ne s'y ajoute pas).
NOUVEAUX_EXERCICES = [
    ("developpe-couche", "Développé couché", "principal"),
    ("souleve-de-terre", "Soulevé de terre", "principal"),
    ("curl", "Curl", "renfo"),
    ("extension-triceps", "Extension triceps", "renfo"),
    ("elevations-laterales", "Élévations latérales", "renfo"),
    ("elevations-frontales", "Élévations frontales", "renfo"),
    ("squat", "Squat", "renfo"),
]


def _avec_contraintes() -> bool:
    """SQLite ne sait pas ajouter une contrainte à une table existante sans la reconstruire.

    Or reconstruire `exercice` ou `serie` échoue dès que des lignes les référencent (clés étrangères
    actives). Sous SQLite (développement, tests), les colonnes sont donc ajoutées sans contrainte :
    les bases créées à neuf, elles, ont les contraintes du modèle. PostgreSQL (la prod) a tout.
    """
    return op.get_bind().dialect.name != "sqlite"


def upgrade() -> None:
    op.add_column(
        "exercice",
        sa.Column("categorie", sa.String(length=10), server_default="principal", nullable=False),
    )
    op.add_column(
        "exercice",
        sa.Column("charge_externe", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column("serie", sa.Column("prise", sa.String(length=12), nullable=True))
    op.add_column(
        "serie",
        sa.Column("type_serie", sa.String(length=10), server_default="travail", nullable=False),
    )
    if _avec_contraintes():
        op.create_check_constraint("ck_exercice_categorie", "exercice", "categorie IN ('principal', 'renfo')")
        op.create_check_constraint(
            "ck_serie_prise", "serie", "prise IS NULL OR prise IN ('supination', 'pronation', 'neutre')"
        )
        op.create_check_constraint("ck_serie_type_serie", "serie", "type_serie IN ('travail', 'backoff')")

    op.create_table(
        "renfoseance",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("seance_id", sa.Integer(), nullable=False),
        sa.Column("exercice_id", sa.Integer(), nullable=False),
        sa.Column("series", sa.Integer(), nullable=False),
        sa.CheckConstraint("series BETWEEN 1 AND 20", name="ck_renfoseance_series"),
        sa.ForeignKeyConstraint(["exercice_id"], ["exercice.id"]),
        sa.ForeignKeyConstraint(["seance_id"], ["seance.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("renfoseance", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_renfoseance_exercice_id"), ["exercice_id"], unique=False)
        batch_op.create_index(batch_op.f("ix_renfoseance_seance_id"), ["seance_id"], unique=False)

    # Les exercices communs ajoutés (sauf si l'un d'eux existe déjà en commun).
    exercice = sa.table(
        "exercice",
        sa.column("slug", sa.String),
        sa.column("nom", sa.String),
        sa.column("utilisateur_id", sa.Integer),
        sa.column("categorie", sa.String),
        sa.column("charge_externe", sa.Boolean),
    )
    connexion = op.get_bind()
    deja = {
        ligne[0]
        for ligne in connexion.execute(sa.select(exercice.c.slug).where(exercice.c.utilisateur_id.is_(None)))
    }
    nouveaux = [
        {"slug": slug, "nom": nom, "utilisateur_id": None, "categorie": categorie, "charge_externe": True}
        for slug, nom, categorie in NOUVEAUX_EXERCICES
        if slug not in deja
    ]
    if nouveaux:
        op.bulk_insert(exercice, nouveaux)


def downgrade() -> None:
    # Retire d'abord les séries et le renfo qui pointent vers les exercices ajoutés, puis les exercices.
    slugs = [slug for slug, _, _ in NOUVEAUX_EXERCICES]
    connexion = op.get_bind()
    exercice = sa.table(
        "exercice", sa.column("id", sa.Integer), sa.column("slug", sa.String), sa.column("utilisateur_id", sa.Integer)
    )
    identifiants = [
        ligne[0]
        for ligne in connexion.execute(
            sa.select(exercice.c.id).where(exercice.c.utilisateur_id.is_(None), exercice.c.slug.in_(slugs))
        )
    ]
    if identifiants:
        serie = sa.table("serie", sa.column("exercice_id", sa.Integer))
        objectif = sa.table("objectif", sa.column("exercice_id", sa.Integer))
        connexion.execute(sa.delete(serie).where(serie.c.exercice_id.in_(identifiants)))
        connexion.execute(sa.delete(objectif).where(objectif.c.exercice_id.in_(identifiants)))
    op.drop_table("renfoseance")  # supprime aussi ses index
    if identifiants:
        connexion.execute(sa.delete(exercice).where(exercice.c.id.in_(identifiants)))

    if _avec_contraintes():
        op.drop_constraint("ck_serie_type_serie", "serie", type_="check")
        op.drop_constraint("ck_serie_prise", "serie", type_="check")
        op.drop_constraint("ck_exercice_categorie", "exercice", type_="check")
    op.drop_column("serie", "type_serie")
    op.drop_column("serie", "prise")
    op.drop_column("exercice", "charge_externe")
    op.drop_column("exercice", "categorie")
