"""Lecture des données du Streetlifting et passage vers les moteurs.

Les moteurs ne connaissent pas la base : ce module traduit les lignes en
données simples (`Serie`, `Performance`, `Pesee` des moteurs) et inversement.
"""

import datetime as dt
from collections import defaultdict
from statistics import mean
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy.orm import selectinload
from sqlmodel import Session, col, or_, select

from app.core.base_de_donnees import maintenant
from app.models import Exercice, Pesee, Seance, Serie, Utilisateur
from app.moteurs import fatigue, poids, rpe
from app.moteurs import seances as titres
from app.moteurs.autoregulation import METHODES_ENCHAINEES, Performance
from app.moteurs.fatigue import RenfoDose, SeanceDosee, SerieDosee
from app.schemas.streetlifting import (
    ChargeFaite,
    ChargeSoulevee,
    ImpactMuscle,
    MaintienFait,
    MaxExplique,
    MaxReel,
    MentonDeSeance,
    PointEvolution,
    PointNature,
    Record,
    RenfoLu,
    SansMax,
    SeanceEcrite,
    SeanceLue,
    SeanceReconnue,
    SerieDuMax,
    SerieLue,
    SuiviTechnique,
)

TRAVAIL = "travail"
BACKOFF = "backoff"
MONTEE = "montee"  # échauffement : jamais dans le max ni le volume
MAINTIEN = "maintien"
MODULE_TEST = "test"
# Exercices dont la prise (supination, pronation, neutre) a un sens.
EXERCICES_AVEC_PRISE = titres.TRACTIONS


def exercices_accessibles(session: Session, utilisateur: Utilisateur) -> list[Exercice]:
    """Les exercices communs, plus ceux que l'utilisateur a ajoutés."""
    requete = (
        select(Exercice)
        .where(or_(col(Exercice.utilisateur_id).is_(None), Exercice.utilisateur_id == utilisateur.id))
        .order_by(col(Exercice.id))
    )
    return list(session.exec(requete).all())


def verifier_exercices(session: Session, utilisateur: Utilisateur, identifiants: set[int]) -> None:
    connus = {e.id for e in exercices_accessibles(session, utilisateur)}
    if inconnus := identifiants - connus:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Exercice inconnu : {sorted(inconnus)}")


def verifier_seance(session: Session, utilisateur: Utilisateur, donnees: SeanceEcrite) -> None:
    """Exercices connus, séries sur des exercices principaux, renfo sur du renfo, prise cohérente."""
    exercices = {e.id: e for e in exercices_accessibles(session, utilisateur)}
    verifier_exercices(
        session, utilisateur, {s.exercice_id for s in donnees.series} | {r.exercice_id for r in donnees.renfo}
    )
    for serie in donnees.series:
        exercice = exercices[serie.exercice_id]
        if exercice.categorie == "renfo":
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                f"« {exercice.nom} » est un exercice de renfo : saisis seulement son nombre de séries.",
            )
        if (serie.prise or serie.prises) and exercice.slug not in EXERCICES_AVEC_PRISE:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, f"La prise ne se précise pas pour « {exercice.nom} »."
            )
        if serie.menton and exercice.slug not in EXERCICES_AVEC_PRISE:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                f"Le passage du menton ne se note pas pour « {exercice.nom} ».",
            )
    for renfo in donnees.renfo:
        exercice = exercices[renfo.exercice_id]
        if exercice.categorie != "renfo":
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                f"« {exercice.nom} » n'est pas un exercice de renfo : saisis ses séries une à une.",
            )


def pesees(session: Session, utilisateur: Utilisateur) -> list[poids.Pesee]:
    lignes = session.exec(select(Pesee).where(Pesee.utilisateur_id == utilisateur.id)).all()
    return [poids.Pesee(p.date, p.poids_kg) for p in lignes]


def seances(
    session: Session,
    utilisateur: Utilisateur,
    debut: dt.date | None = None,
    fin: dt.date | None = None,
) -> list[Seance]:
    """Séances de l'utilisateur (séries chargées), de la plus ancienne à la plus récente.

    Tout ce qui compte les séances passe par ici : une séance supprimée ne compte donc plus nulle part.
    """
    requete = (
        select(Seance)
        .where(Seance.utilisateur_id == utilisateur.id, col(Seance.supprimee_le).is_(None))
        .options(selectinload(Seance.series), selectinload(Seance.renfo))  # type: ignore[arg-type]
        .order_by(col(Seance.date), col(Seance.id))
    )
    if debut:
        requete = requete.where(Seance.date >= debut)
    if fin:
        requete = requete.where(Seance.date <= fin)
    return list(session.exec(requete).all())


def supprimer(seance: Seance) -> None:
    """Rien n'est effacé : la séance cesse seulement de compter, et se rétablit à l'identique."""
    seance.supprimee_le = seance.supprimee_le or maintenant()


def supprimees(session: Session, utilisateur: Utilisateur) -> list[Seance]:
    """Les séances supprimées, la dernière supprimée d'abord."""
    requete = (
        select(Seance)
        .where(Seance.utilisateur_id == utilisateur.id, col(Seance.supprimee_le).is_not(None))
        .options(selectinload(Seance.series), selectinload(Seance.renfo))  # type: ignore[arg-type]
        .order_by(col(Seance.supprimee_le).desc(), col(Seance.id).desc())
    )
    return list(session.exec(requete).all())


def verifier_jour_fait(date: dt.date, jour: dt.date) -> None:
    if date > jour:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Cette séance est faite : elle ne peut pas être à venir."
        )


def serie_moteur(s: Serie) -> rpe.Serie:
    return rpe.Serie(s.reps, s.lest_kg, s.rpe, s.echec, s.methode, s.menton)


def simple_echauffement(s: Serie) -> bool:
    """Un échauffement ordinaire. Le dernier palier d'un test, lui, est une charge vraiment tentée."""
    return s.type_serie == MONTEE and s.module != MODULE_TEST


def _series_moteur(series: list[Serie]) -> list[rpe.Serie]:
    return [serie_moteur(s) for s in series]


def _par_exercice(seance: Seance) -> dict[int, list[Serie]]:
    """Séries de travail d'une séance, par exercice.

    Les séries de back-off n'y figurent jamais : elles ne doivent compter ni dans le 1RM estimé,
    ni dans les records, ni dans l'auto-régulation, ni dans les courbes d'évolution.
    """
    groupes: defaultdict[int, list[Serie]] = defaultdict(list)
    for serie in seance.series:
        if serie.type_serie == TRAVAIL:
            groupes[serie.exercice_id].append(serie)
    return groupes


def exercices_externes(session: Session, utilisateur: Utilisateur) -> frozenset[int]:
    """Identifiants des exercices dont la charge est externe seule (développé couché, soulevé de terre…)."""
    return frozenset(e.id for e in exercices_accessibles(session, utilisateur) if e.charge_externe and e.id)


def exercices_par_id(session: Session, utilisateur: Utilisateur) -> dict[int, Exercice]:
    return {e.id: e for e in exercices_accessibles(session, utilisateur) if e.id is not None}


def serie_dosee(serie: Serie, slug: str) -> SerieDosee:
    """La série telle que le moteur de fatigue la lit."""
    return SerieDosee(
        slug,
        serie.reps,
        serie.rpe,
        serie.echec,
        serie.prise,
        serie.lest_kg,
        tuple(serie.prises or ()),
        montee=serie.type_serie == MONTEE,
        duree_s=serie.duree_s,
    )


def impact(seance: Seance, catalogue: dict[int, Exercice]) -> list[ImpactMuscle]:
    """Séries-équivalentes reçues par chaque muscle pendant la séance (travail, back-off et renfo)."""
    dosee = SeanceDosee(
        seance.date,
        tuple(serie_dosee(s, catalogue[s.exercice_id].slug) for s in seance.series),
        tuple(RenfoDose(catalogue[r.exercice_id].slug, r.series) for r in seance.renfo),
    )
    muscles = fatigue.regles_muscles()["muscles"]
    doses = sorted(fatigue.doses_seance(dosee).items(), key=lambda d: -d[1])
    return [
        ImpactMuscle(code=code, nom=muscles[code]["nom"], series_equivalentes=round(dose, 2))
        for code, dose in doses
        if round(dose, 2) > 0
    ]


def _ligne_de_titre(serie: Serie, exercice: Exercice) -> titres.Ligne:
    return titres.Ligne(
        exercice.slug,
        exercice.nom,
        serie.reps,
        charge=serie.lest_kg,
        module=serie.module,
        backoff=serie.type_serie == BACKOFF,
        montee=serie.type_serie == MONTEE,
        methode=serie.methode,
        duree_s=serie.duree_s,
    )


def resume(seance: Seance, catalogue: dict[int, Exercice]) -> titres.Resume:
    """Titre court et type de la séance, d'après ce qui a été fait."""
    lignes = [_ligne_de_titre(s, catalogue[s.exercice_id]) for s in seance.series]
    return titres.resumer(lignes, renfo=[catalogue[r.exercice_id].nom for r in seance.renfo])


def part_du_poids_du_corps(slug: str) -> float:
    """Fraction du poids du corps réellement soulevée (les pompes ou le squat n'en lèvent qu'une partie)."""
    return float(fatigue.regles_muscles()["part_pdc"].get(slug, 1.0))


def poids_pris_en_compte(externe: bool, pdc: poids.PoidsDuCorps | None, part: float = 1.0) -> float | None:
    """Poids du corps à ajouter à la charge : aucun pour une charge externe seule, sans pesée requise."""
    if externe:
        return 0.0
    return pdc.kg * part if pdc else None


def vers_lecture(
    seance: Seance,
    toutes_pesees: list[poids.Pesee],
    catalogue: dict[int, Exercice],
    reconnue: SeanceReconnue | None = None,
) -> SeanceLue:
    """Séance telle que l'API la renvoie, avec le poids du jour et les 1RM estimés."""
    pdc = poids.poids_a_la_date(toutes_pesees, seance.date)
    records = []
    for exercice_id, series in _par_exercice(seance).items():
        if catalogue[exercice_id].categorie != "principal":
            continue  # pas de 1RM sur le poids du corps seul
        externe = catalogue[exercice_id].charge_externe
        base = poids_pris_en_compte(externe, pdc)
        if base is None:
            continue
        total = rpe.e1rm_seance(_series_moteur(series), base, exercice=catalogue[exercice_id].slug)
        if total is not None:
            records.append(
                Record(
                    exercice_id=exercice_id,
                    e1rm_total_kg=round(total, 1),
                    e1rm_lest_kg=round(rpe.en_lest(total, base), 1),
                    charge_externe=externe,
                )
            )
    assert seance.id is not None  # noqa: S101
    return SeanceLue(
        id=seance.id,
        date=seance.date,
        nom=seance.nom,
        ressenti=seance.ressenti,
        note=seance.note,
        bloc_id=seance.bloc_id,
        rang_modele=seance.rang_modele,
        hors_programme=seance.hors_programme,
        programme=reconnue,
        series=[SerieLue.model_validate(s, from_attributes=True) for s in seance.series],
        renfo=[RenfoLu.model_validate(r, from_attributes=True) for r in seance.renfo],
        poids_du_corps_kg=pdc.kg if pdc else None,
        poids_a_jour=pdc.a_jour if pdc else False,
        records=records,
        titre=resume(seance, catalogue).titre,
        type_seance=resume(seance, catalogue).type_seance,
        impact=impact(seance, catalogue),
    )


def performances(
    session: Session, utilisateur: Utilisateur, exercice_id: int, avant: dt.date | None = None
) -> list[Performance]:
    """Historique d'un exercice pour l'auto-régulation.

    Une séance compte si son poids du corps est connu, sauf pour une charge externe seule,
    où aucune pesée n'est nécessaire.
    """
    toutes_pesees = pesees(session, utilisateur)
    cible = exercices_par_id(session, utilisateur)[exercice_id]
    externe, part = cible.charge_externe, part_du_poids_du_corps(cible.slug)
    resultat = []
    for seance in seances(session, utilisateur, fin=avant):
        series = _par_exercice(seance).get(exercice_id)
        base = poids_pris_en_compte(externe, poids.poids_a_la_date(toutes_pesees, seance.date), part)
        if series and base is not None:
            resultat.append(Performance(seance.date, tuple(_series_moteur(series)), base))
    return resultat


def _rpe_moyen(series: list[Serie]) -> float | None:
    rpes = [10.0 if s.echec else s.rpe for s in series if s.echec or s.rpe is not None]
    return round(mean(r for r in rpes if r is not None), 1) if rpes else None


def _charge_max(series: list[Serie]) -> float | None:
    return max((s.lest_kg for s in series if s.reps >= 1 or s.methode == MAINTIEN), default=None)


def _par_nature(series: list[Serie], exercice: Exercice) -> list[PointNature]:
    """La séance découpée en ce qui se compare : un cluster ne se compare pas à du volume."""
    groupes: defaultdict[titres.NatureSerie, list[Serie]] = defaultdict(list)
    for serie in series:
        groupes[titres.nature(_ligne_de_titre(serie, exercice))].append(serie)
    return [
        PointNature(
            nature=nature,
            format=titres.format_series([_ligne_de_titre(s, exercice) for s in groupe]),
            charge_max_kg=_charge_max(groupe),
            rpe_moyen=_rpe_moyen(groupe),
        )
        for nature, groupe in groupes.items()
    ]


def evolution(session: Session, utilisateur: Utilisateur, exercice_id: int) -> list[PointEvolution]:
    toutes_pesees = pesees(session, utilisateur)
    cible = exercices_par_id(session, utilisateur)[exercice_id]
    externe, part = cible.charge_externe, part_du_poids_du_corps(cible.slug)
    points = []
    for seance in seances(session, utilisateur):
        series = _par_exercice(seance).get(exercice_id)
        if not series:
            continue
        base = poids_pris_en_compte(externe, poids.poids_a_la_date(toutes_pesees, seance.date), part)
        total = (
            rpe.e1rm_seance(_series_moteur(series), base, exercice=cible.slug) if base is not None else None
        )
        assert seance.id is not None  # noqa: S101
        points.append(
            PointEvolution(
                seance_id=seance.id,
                date=seance.date,
                e1rm_total_kg=round(total, 1) if total else None,
                e1rm_lest_kg=round(rpe.en_lest(total, base), 1) if total and base is not None else None,
                tonnage_kg=round(sum(s.reps * ((base or 0) + s.lest_kg) for s in series), 1),
                series=len(series),
                reps=sum(s.reps for s in series),
                rpe_moyen=_rpe_moyen(series),
                poids_du_corps_kg=base if base else None,
                charge_max_kg=_charge_max([s for s in series if _soulevee(s)]),
                charge_externe=externe,
                natures=_par_nature(series, cible),
            )
        )
    return points


def dernier_maintien(
    session: Session, utilisateur: Utilisateur, exercice_id: int, avant: dt.date
) -> Serie | None:
    """Le maintien le plus long de la dernière séance qui en contient, jour même exclu."""
    for seance in reversed(seances(session, utilisateur, fin=avant - dt.timedelta(days=1))):
        tenus = [s for s in _par_exercice(seance).get(exercice_id, []) if s.methode == MAINTIEN and s.duree_s]
        if tenus:
            return max(tenus, key=lambda s: s.duree_s or 0)
    return None


def technique(session: Session, utilisateur: Utilisateur, exercice_id: int) -> SuiviTechnique:
    """Les maintiens, prise par prise, et le passage du menton, séance après séance.

    Lestées ou au poids du corps, les tractions se lisent ensemble : c'est le même geste.
    """
    exercice = session.get(Exercice, exercice_id)
    vus = {exercice_id}
    if exercice and exercice.slug in EXERCICES_AVEC_PRISE:
        tractions = session.exec(select(Exercice).where(col(Exercice.slug).in_(EXERCICES_AVEC_PRISE)))
        vus |= {e.id for e in tractions if e.id is not None}
    maintiens, mentons = [], []
    for seance in seances(session, utilisateur):
        assert seance.id is not None  # noqa: S101
        series = [s for s in seance.series if s.exercice_id in vus and s.type_serie != MONTEE]
        maintiens += [
            MaintienFait(
                seance_id=seance.id,
                date=seance.date,
                duree_s=s.duree_s,
                duree_prevue_s=s.duree_prevue_s,
                lest_kg=s.lest_kg,
                prise=s.prise,
                rpe=10.0 if s.echec else s.rpe,
            )
            for s in series
            if s.methode == MAINTIEN and s.duree_s
        ]
        notes = [s for s in series if s.menton]
        if notes:
            mentons.append(
                MentonDeSeance(
                    seance_id=seance.id,
                    date=seance.date,
                    oui=sum(s.menton == "oui" for s in notes),
                    limite=sum(s.menton == "limite" for s in notes),
                    non=sum(s.menton == "non" for s in notes),
                    charge_passee_kg=max((s.lest_kg for s in notes if s.menton == "oui"), default=None),
                )
            )
    return SuiviTechnique(maintiens=maintiens, mentons=mentons)


def plus_lourdes[C: ChargeFaite](faites: list[C]) -> tuple[C | None, C | None]:
    """La série classique la plus lourde, et celle à pauses (cluster…) qui la dépasse, s'il y en a une.

    Trois répétitions coupées par des pauses sont plus faciles que trois répétitions d'affilée : les donner
    pour « le plus lourd soulevé » sans le dire fausserait la comparaison. À charge égale, le plus de
    répétitions.
    """

    def lourde(charges: list[C]) -> C | None:
        return max(charges, key=lambda c: (c.charge_kg, c.reps), default=None)

    classique = lourde([c for c in faites if c.methode in METHODES_ENCHAINEES])
    coupee = lourde([c for c in faites if c.methode not in METHODES_ENCHAINEES])
    if classique and coupee and coupee.charge_kg <= classique.charge_kg:
        coupee = None
    return classique, coupee


def _soulevee(serie: Serie) -> bool:
    """Au moins une répétition entière, faite pour de vrai : ni négative, ni maintien, ni échauffement."""
    return rpe.complete(serie_moteur(serie)) and not simple_echauffement(serie)


def max_reels(session: Session, utilisateur: Utilisateur, blocs: dict[int, str]) -> list[MaxReel]:
    """Les charges vraiment soulevées, par mouvement. Aucun calcul : seul un single fait est un max.

    La montée en charge d'un test compte : si la tentative rate, le dernier palier passé est le vrai max.
    Un menton « limite » ne fait pas un max : on l'attend franchement au-dessus de la barre.
    """
    levees: defaultdict[int, list[ChargeSoulevee]] = defaultdict(list)
    for seance in seances(session, utilisateur):  # de la plus ancienne à la plus récente
        assert seance.id is not None  # noqa: S101
        for serie in seance.series:
            if _soulevee(serie) and serie.menton != "limite":
                levees[serie.exercice_id].append(
                    ChargeSoulevee(
                        charge_kg=serie.lest_kg,
                        reps=serie.reps,
                        rpe=10.0 if serie.echec else serie.rpe,
                        date=seance.date,
                        methode=serie.methode,
                        seance_id=seance.id,
                        bloc=blocs.get(seance.id),
                    )
                )
    resultat = []
    for exercice in exercices_accessibles(session, utilisateur):
        faites = levees.get(exercice.id or 0)
        if exercice.categorie != "principal" or not faites:
            continue
        maxis: list[ChargeSoulevee] = []
        for levee in faites:
            if levee.reps == 1 and (not maxis or levee.charge_kg > maxis[-1].charge_kg):
                # Deux paliers le même jour : seul le plus lourd reste.
                if maxis and maxis[-1].seance_id == levee.seance_id:
                    maxis.pop()
                maxis.append(levee)
        actuel = maxis[-1] if maxis else None
        battre = actuel.charge_kg if actuel else float("-inf")
        lourde, coupee = plus_lourdes([f for f in faites if f.charge_kg > battre])
        assert exercice.id is not None  # noqa: S101
        resultat.append(
            MaxReel(
                exercice_id=exercice.id,
                exercice=exercice.nom,
                charge_externe=exercice.charge_externe,
                actuel=actuel,
                precedents=maxis[-2::-1],
                plus_lourde=lourde,
                plus_lourde_coupee=coupee,
            )
        )
    return resultat


def max_explique(
    session: Session, utilisateur: Utilisateur, exercice_id: int, jour: dt.date
) -> MaxExplique | SansMax | None:
    """Le max affiché par l'analyse (le meilleur des quatre dernières semaines), et son calcul."""
    cible = exercices_par_id(session, utilisateur)[exercice_id]
    mesures = []
    for performance in performances(session, utilisateur, exercice_id):
        explication = rpe.expliquer_seance(
            list(performance.series), performance.poids_du_corps_kg, exercice=cible.slug
        )
        if explication:
            mesures.append((performance, explication))
    faites = [
        ChargeFaite(
            charge_kg=s.lest_kg,
            reps=s.reps,
            rpe=10.0 if s.echec else s.rpe,
            date=seance.date,
            methode=s.methode,
        )
        for seance in seances(session, utilisateur)
        for s in seance.series
        if s.exercice_id == exercice_id and _soulevee(s)
    ]
    classique, coupee = plus_lourdes(faites)
    lourde = classique or coupee
    if lourde is None:
        return None
    reel: dict[str, Any] = {
        "reel_kg": lourde.charge_kg,
        "reel_reps": lourde.reps,
        "reel_date": lourde.date,
        "reel_methode": None if classique else lourde.methode,
        "reel_coupee": coupee if classique else None,
    }
    if not mesures:
        return SansMax(
            **reel,
            charge_externe=cible.charge_externe,
            effort_max=int(rpe.EFFORT_MAX_ESTIMATION),
            rpe_min=rpe.RPE_MIN_ESTIMATION,
        )
    recentes = [m for m in mesures if m[0].date > jour - dt.timedelta(weeks=4)] or [mesures[-1]]
    performance, e = max(recentes, key=lambda m: m[1].e1rm_total_kg - m[0].poids_du_corps_kg)
    base = performance.poids_du_corps_kg
    return MaxExplique(
        **reel,
        seances_mesurees=len(mesures),
        single_kg=max((f.charge_kg for f in faites if f.reps == 1), default=None),
        date=performance.date,
        charge_externe=cible.charge_externe,
        poids_du_corps_kg=None if cible.charge_externe else round(base, 1),
        series=[
            SerieDuMax(
                reps=x.reps,
                lest_kg=x.lest_kg,
                rpe=x.rpe,
                en_reserve=x.en_reserve,
                effort=x.effort,
                charge_soulevee_kg=round(x.charge_soulevee_kg, 1),
                pourcentage=round(x.pourcentage * 100, 1),
                total_kg=round(x.e1rm_total_kg, 1),
                max_kg=round(rpe.en_lest(x.e1rm_total_kg, base), 1),
            )
            for x in e.series
        ],
        mesure=e.mesure,
        max_kg=round(rpe.en_lest(e.e1rm_total_kg, base), 1),
        bas_kg=round(rpe.en_lest(e.bas_total_kg, base), 1),
        haut_kg=round(rpe.en_lest(e.haut_total_kg, base), 1),
        fiabilite=e.fiabilite,
        courbe="developpe" if cible.slug == rpe.EXERCICE_DEVELOPPE else "generale",
        sous_estime=cible.slug == "souleve-de-terre",
    )
