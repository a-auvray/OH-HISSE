"""Les tableaux d'un cercle, à partir des statistiques que les succès tiennent déjà à jour."""

from sqlmodel import Session, col, select

from app.models import MembreCercle, SuccesObtenu, Utilisateur
from app.moteurs import classements as moteur
from app.moteurs import niveaux
from app.moteurs import succes as moteur_succes
from app.schemas.classements import Calcul, Classements, Epoque, Ligne, MouvementCalcule
from app.services import succes, vie_courante


def _titre(session: Session, utilisateur: Utilisateur, statistiques: dict[str, float]) -> str:
    acquis = set(
        session.exec(
            select(SuccesObtenu.succes_id).where(SuccesObtenu.utilisateur_id == utilisateur.id)
        ).all()
    )
    experience = int(statistiques.get("xp_activite", 0)) + niveaux.experience_des_succes(
        s for s in moteur_succes.catalogue() if s.id in acquis
    )
    niveau = niveaux.niveau_de(experience)
    return f"{niveau.titre} · niveau {niveau.niveau}"


def _tableau(entrees: list[tuple[str, str, float, bool]]) -> list[Ligne]:
    """Du meilleur au moins bon ; à score égal, même rang."""
    lignes: list[Ligne] = []
    for position, (nom, titre, valeur, moi) in enumerate(
        sorted(entrees, key=lambda e: (-e[2], e[0].lower())), 1
    ):
        rang = lignes[-1].rang if lignes and lignes[-1].valeur == valeur else position
        lignes.append(Ligne(rang=rang, nom=nom, titre=titre, valeur=valeur, moi=moi))
    return lignes


def _calcul(scores: moteur.Scores, *, reperes_femmes: bool) -> Calcul:
    """De quoi refaire son propre score à la main. Jamais montré aux autres : il contient le poids."""
    force = moteur.regles()["force"]
    rangs = niveaux.regles()["rangs"]
    facteur = rangs["facteur_femmes"] if reperes_femmes else 1.0
    mouvements = {m["id"]: m for m in rangs["mouvements"]}
    reference = force["poids_reference_femmes_kg" if reperes_femmes else "poids_reference_kg"]
    return Calcul(
        exposant=force["exposant"],
        poids_reference_kg=reference,
        mouvements_comptes=force["mouvements_comptes"],
        mouvements=[
            MouvementCalcule(
                nom=mouvements[d.mouvement]["nom"],
                charge_kg=round(d.charge_kg, 2),
                poids_kg=round(d.poids_kg, 2),
                seuil_elite=round(mouvements[d.mouvement]["seuils"][moteur.ELITE] * facteur, 3),
                points=d.points,
                compte=d.compte,
            )
            for d in scores.detail
        ],
        base=scores.base,
        seances=scores.seances,
        seances_minimum=moteur.regles()["progression"]["seances_minimum"],
    )


def classements(session: Session, moi: Utilisateur, cercle_id: int, epoque: Epoque) -> Classements:
    saison = moteur.saison_de(vie_courante.aujourdhui())
    if epoque == "precedente":
        saison = moteur.saison_precedente(saison)
    membres = session.exec(
        select(MembreCercle).where(MembreCercle.cercle_id == cercle_id).order_by(col(MembreCercle.id))
    ).all()
    moi_id = moi.id
    mon_calcul: Calcul | None = None
    entrees: dict[str, list[tuple[str, str, float, bool]]] = {
        "force": [],
        "progression": [],
        "semaines_en_mer": [],
        "km": [],
    }
    for membre in membres:
        # `actualiser` valide la transaction : on relit chaque personne à chaque tour.
        compte = session.get(Utilisateur, membre.utilisateur_id)
        if compte is None or compte.est_demo:
            continue
        partage_force, partage_mer = membre.partage_streetlifting, membre.partage_marine
        statistiques = succes.actualiser(session, compte)
        scores = moteur.scores(statistiques, saison.nom, reperes_femmes=compte.reperes_femmes)
        if compte.id == moi_id:
            mon_calcul = _calcul(scores, reperes_femmes=compte.reperes_femmes)
        titre = _titre(session, compte, statistiques)
        for cle, partage in (
            ("force", partage_force),
            ("progression", partage_force),
            ("semaines_en_mer", partage_mer),
            ("km", partage_mer),
        ):
            valeur = getattr(scores, cle)
            if partage and valeur is not None:
                entrees[cle].append((compte.nom_affiche, titre, float(valeur), compte.id == moi_id))
    return Classements(
        saison=saison.nom, mon_calcul=mon_calcul, **{cle: _tableau(e) for cle, e in entrees.items()}
    )
