"""Blocs d'entraînement et séance du jour."""

import datetime as dt
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal

from fastapi import HTTPException, status
from sqlmodel import Session, col, select

from app.models import Bloc, BlocObjectif, ChangementSeance, Exercice, Objectif, Utilisateur, VersionBloc
from app.moteurs import adaptation, fatigue, import_bloc, poids, recuperation
from app.moteurs.autoregulation import CHARGE_A_CHOISIR, ExercicePrevu, Forme, charger_regles, kg, proposer
from app.moteurs.rattachement import mouvement
from app.schemas.blocs import (
    AvancementBloc,
    BlocImporte,
    BlocLu,
    ChangementLu,
    ExerciceDuProgramme,
    ExercicePrevuLu,
    FormeDuJour,
    ObjectifDuBloc,
    PalierPrevu,
    PoidsUtilise,
    Proposition,
    RenfoDuProgramme,
    RenfoPrevu,
    SeanceChangee,
    SeanceDuJour,
    SeanceDuProgramme,
    SeanceEnRetard,
    SeanceFaiteDuBloc,
    SeancePrevue,
    SeanceReunie,
    SeanceSupprimee,
    execution,
)
from app.services import objectifs as service_objectifs
from app.services import streetlifting as service
from app.services import suivi, vie_courante


def slugs_vers_ids(session: Session, utilisateur: Utilisateur) -> dict[str, tuple[int, str]]:
    """slug → (identifiant, nom) des exercices accessibles."""
    return {
        e.slug: (e.id, e.nom) for e in service.exercices_accessibles(session, utilisateur) if e.id is not None
    }


def resoudre_exercice(texte: str, connus: dict[str, tuple[int, str]]) -> str | None:
    """L'identifiant (slug) désigné par `texte` : « traction », « Tractions lestées », « bench »…"""
    if texte in connus:
        return texte
    catalogue = [import_bloc.ExerciceConnu(slug, nom) for slug, (_, nom) in connus.items()]
    trouve = import_bloc.trouver_exercice(texte, catalogue)
    return trouve.slug if trouve else None


def verifier_programme(session: Session, utilisateur: Utilisateur, bloc: BlocImporte) -> BlocImporte:
    """Le bloc avec chaque exercice ramené à son identifiant ; refuse ceux qu'on ne connaît pas."""
    connus = slugs_vers_ids(session, utilisateur)
    renfo = {
        e.slug: e.nom for e in service.exercices_accessibles(session, utilisateur) if e.categorie == "renfo"
    }
    inconnus: set[str] = set()
    pas_du_renfo: set[str] = set()
    seances: list[SeanceDuProgramme] = []
    for seance in bloc.seances:
        exercices = []
        isolation = []
        for ex in seance.exercices:
            slug = resoudre_exercice(ex.exercice, connus)
            if slug is None:
                inconnus.add(ex.exercice)
            elif slug in renfo:
                # Écrit parmi les exercices : rangé avec l'isolation, en nombre de séries.
                isolation.append(
                    RenfoDuProgramme(
                        exercice=slug,
                        series=ex.series_min,
                        reps=ex.reps,
                        pause_s=ex.pause_s,
                        repos_s=ex.repos_s,
                        echauffement=ex.echauffement,
                    )
                )
            else:
                exercices.append(ex.model_copy(update={"exercice": slug}))
        for r in seance.renfo:
            slug = resoudre_exercice(r.exercice, connus)
            if slug is None:
                inconnus.add(r.exercice)
            elif slug not in renfo:
                pas_du_renfo.add(connus[slug][1])
            else:
                isolation.append(r.model_copy(update={"exercice": slug}))
        seances.append(seance.model_copy(update={"exercices": exercices, "renfo": isolation}))
    if inconnus:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Exercice inconnu dans le bloc : {', '.join(sorted(inconnus))}. "
            f"Connus : {', '.join(sorted(connus))}.",
        )
    if pas_du_renfo:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Pas de l'isolation : {', '.join(sorted(pas_du_renfo))}. À mettre dans « exercices ».",
        )
    return bloc.model_copy(update={"seances": seances})


def titre_par_defaut(kg: float, nom_exercice: str, charge_externe: bool = False) -> str:
    if charge_externe:
        return f"{nom_exercice} à {kg:g} kg"
    if kg == 0:
        return f"{nom_exercice} : au poids du corps"
    return f"{nom_exercice} : +{kg:g} kg"


def exercice_vise(session: Session, utilisateur: Utilisateur, voulu: ObjectifDuBloc) -> int:
    """L'exercice de l'objectif ; refuse celui qu'on ne connaît pas."""
    connus = slugs_vers_ids(session, utilisateur)
    slug = resoudre_exercice(voulu.exercice, connus)
    if slug is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Exercice inconnu dans l'objectif : {voulu.exercice}. Connus : {', '.join(sorted(connus))}.",
        )
    return connus[slug][0]


def objectif_du_bloc(
    session: Session, utilisateur: Utilisateur, voulu: ObjectifDuBloc
) -> tuple[Objectif, bool]:
    """L'objectif visé par le bloc : celui qui existe déjà avec la même cible, sinon un nouveau (créé ici)."""
    exercice_id = exercice_vise(session, utilisateur, voulu)
    exercice = session.get(Exercice, exercice_id)
    assert exercice is not None  # noqa: S101
    service_objectifs.verifier_cible(exercice, voulu.valeur_cible_kg)
    titre = voulu.titre or titre_par_defaut(voulu.valeur_cible_kg, exercice.nom, exercice.charge_externe)

    en_cours = session.exec(
        select(Objectif).where(Objectif.utilisateur_id == utilisateur.id, Objectif.statut == "en_cours")
    ).all()
    for existant in en_cours:
        meme_cible = (
            existant.exercice_id == exercice_id
            and existant.valeur_cible_kg == voulu.valeur_cible_kg
            and existant.date_cible == voulu.date_cible
        )
        if meme_cible or existant.titre.casefold() == titre.casefold():
            return existant, False

    principal = voulu.principal if voulu.principal is not None else not any(o.principal for o in en_cours)
    assert utilisateur.id is not None  # noqa: S101
    objectif = Objectif(
        utilisateur_id=utilisateur.id,
        titre=titre,
        type=voulu.type,
        exercice_id=exercice_id,
        valeur_cible_kg=voulu.valeur_cible_kg,
        date_cible=voulu.date_cible,
        principal=principal,
        depart_kg=voulu.depart_kg,
        depart_le=vie_courante.aujourdhui() if voulu.depart_kg is not None else None,
    )
    session.add(objectif)
    session.flush()
    service_objectifs.un_seul_principal(session, utilisateur, objectif)
    return objectif, True


def rattacher(session: Session, bloc: Bloc, objectifs: list[Objectif]) -> None:
    """Fixe les objectifs visés par le bloc (tous à la fois), un seul par mouvement."""
    par_mouvement: dict[int, Objectif] = {}
    for objectif in objectifs:
        deja = par_mouvement.setdefault(objectif.exercice_id, objectif)
        if deja.id != objectif.id:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                f"Un seul objectif par mouvement : « {deja.titre} » et « {objectif.titre} » "
                "portent sur le même.",
            )
    assert bloc.id is not None  # noqa: S101
    voulus = {o.id for o in objectifs}
    gardes = [lien for lien in bloc.objectifs if lien.objectif_id in voulus]
    presents = {lien.objectif_id for lien in gardes}
    bloc.objectifs = gardes + [
        BlocObjectif(bloc_id=bloc.id, objectif_id=o.id)
        for o in par_mouvement.values()
        if o.id is not None and o.id not in presents
    ]
    session.add(bloc)


def total(bloc: Bloc) -> int:
    return len(bloc.programme) * bloc.cycles


def est_actif(suivi_du_bloc: suivi.Suivi, jour: dt.date) -> bool:
    """Commencé, pas clos, et il reste une séance à faire."""
    bloc = suivi_du_bloc.bloc
    return (
        suivi_du_bloc.debut <= jour
        and (bloc.fin is None or bloc.fin >= jour)
        and suivi_du_bloc.prochaine is not None
    )


def _paliers(
    modele: SeanceDuProgramme,
    connus: dict[str, tuple[int, str]],
    externes: frozenset[int],
    adaptee: Callable[[ExerciceDuProgramme], suivi.ChargeAdaptee | None],
) -> list[PalierPrevu]:
    # Le renfo d'abord : scap pulls, puis la montée en charge.
    return [
        PalierPrevu(
            exercice_id=connus[r.exercice][0],
            exercice=connus[r.exercice][1],
            series=r.series,
            reps=r.reps,
            charge_kg=None,
            charge_externe=False,
            pause_s=r.pause_s,
            repos_s=r.repos_s,
            renfo=True,
        )
        for r in modele.renfo
        if r.echauffement and r.exercice in connus
    ] + [
        PalierPrevu(
            **execution(e),
            methode=e.methode,
            exercice_id=connus[e.exercice][0],
            exercice=connus[e.exercice][1],
            series=e.series_min,
            reps=e.reps,
            charge_kg=charge.kg if (charge := adaptee(e)) else None,
            charge_externe=connus[e.exercice][0] in externes,
        )
        for e in modele.exercices
        if e.echauffement and e.exercice in connus
    ]


def _renfo_prevu(modele: SeanceDuProgramme, connus: dict[str, tuple[int, str]]) -> list[RenfoPrevu]:
    return [
        RenfoPrevu(
            exercice_id=connus[r.exercice][0],
            exercice=connus[r.exercice][1],
            series=r.series,
            reps=r.reps,
            pause_s=r.pause_s,
            repos_s=r.repos_s,
        )
        for r in modele.renfo
        if r.exercice in connus and not r.echauffement
    ]


def _adaptation(
    suites: dict[str, suivi.SuiteDuMouvement],
    externes: frozenset[int],
    connus: dict[str, tuple[int, str]],
    pdc: poids.PoidsDuCorps | None,
    repris: set[str],
) -> Callable[[ExerciceDuProgramme], suivi.ChargeAdaptee | None]:
    """La charge à mettre pour chaque ligne d'une séance à venir."""

    def adaptee(ligne: ExerciceDuProgramme) -> suivi.ChargeAdaptee | None:
        externe = ligne.exercice in connus and connus[ligne.exercice][0] in externes
        base = service.poids_pris_en_compte(externe, pdc)
        return suivi.charge_adaptee(ligne, suites, base, reprise=mouvement(ligne.exercice) not in repris)

    return adaptee


def action_du(c: ChangementSeance) -> Literal["deplacer", "modifier", "abandonner", "retirer"]:
    """Ce qu'une ligne du journal a fait. En base, retirer est un abandon et modifier garde le même jour."""
    if c.action == "abandonner":
        return "retirer" if c.retiree else "abandonner"
    return "deplacer" if c.contenu is None else "modifier"


def _journal(lu: suivi.Suivi, rang: int) -> list[ChangementLu]:
    return [
        ChangementLu(
            action=action_du(c),
            du=c.du,
            au=c.au,
            fait_le=c.fait_le,
            annule=c.annule_le is not None,
        )
        for c in lu.journal.get(rang, [])
    ]


def en_retard(tous: dict[int, suivi.Suivi], jour: dt.date) -> list[SeanceEnRetard]:
    """Tout ce qui attend d'être rattrapé, décalé ou abandonné, du plus ancien au plus récent."""
    lignes = [
        SeanceEnRetard(
            bloc_id=bloc_id,
            rang_modele=rang,
            titre=lu.modeles[rang].titre or lu.modeles[rang].nom,
            date=lu.modeles[rang].date_fin or lu.modeles[rang].date,
        )
        for bloc_id, lu in tous.items()
        for rang in lu.en_retard(jour)
    ]
    return sorted(lignes, key=lambda s: (s.date, s.bloc_id, s.rang_modele))


def planning(
    session: Session, utilisateur: Utilisateur, debut: dt.date, fin: dt.date, jour: dt.date
) -> list[SeancePrevue]:
    """Les séances programmées datées et pas encore faites, entre `debut` et `fin`.

    Une séance dont le jour est passé reste à sa place, à rattraper, tant qu'on ne l'a pas décalée ou
    abandonnée. Retirée, elle n'y est plus. Les blocs clos avant aujourd'hui ne programment plus rien.
    """
    connus = slugs_vers_ids(session, utilisateur)
    externes = service.exercices_externes(session, utilisateur)
    pdc = poids.poids_a_la_date(service.pesees(session, utilisateur), jour)
    prevues: list[SeancePrevue] = []
    tous = suivi.suivis(session, utilisateur, jour)
    for bloc in blocs(session, utilisateur):
        if bloc.fin is not None and bloc.fin < jour:
            continue
        assert bloc.id is not None  # noqa: S101
        en_cours = tous[bloc.id]
        faites = en_cours.rangs_faits
        suites = suivi.adapter(session, utilisateur, en_cours, jour)
        repris: set[str] = set()  # la reprise après une coupure n'allège que la première séance
        retard, abandonnees = set(en_cours.en_retard(jour)), en_cours.abandonnees
        # Dans l'ordre des jours, et non du programme : une séance décalée change de place dans la suite.
        dates = sorted((m.date, rang) for rang, m in enumerate(en_cours.modeles) if m.date is not None)
        for date, rang in dates:
            modele = en_cours.modeles[rang]
            if rang in faites or rang in en_cours.retirees:
                continue
            quand = max(date, jour)
            if rang in retard or rang in abandonnees:
                quand = modele.date_fin or date
            adaptee = _adaptation(suivi.suites_pour(en_cours, rang, suites), externes, connus, pdc, repris)
            if rang not in retard and rang not in abandonnees:
                repris = repris | {mouvement(e.exercice) for e in modele.exercices}
            charges = [
                (e, adaptee(e)) for e in modele.exercices if e.exercice in connus and not e.echauffement
            ]
            if not debut <= quand <= fin:
                continue
            assert modele.titre is not None and modele.type_seance is not None  # noqa: S101
            prevues.append(
                SeancePrevue(
                    bloc_id=bloc.id,
                    bloc_nom=bloc.nom,
                    rang_modele=rang,
                    date=quand,
                    date_fin=modele.date_fin,
                    titre=modele.titre,
                    type_seance=modele.type_seance,
                    consigne=modele.consigne,
                    exercices=[
                        ExercicePrevuLu(
                            **execution(e),
                            exercice_id=connus[e.exercice][0],
                            series=e.series_min,
                            reps=e.reps,
                            rpe_cible=e.rpe_cible,
                            charge_kg=charge.kg if charge else None,
                            charge_ecrite_kg=charge.ecrite_kg if charge else None,
                            methode=e.methode,
                        )
                        for e, charge in charges
                    ],
                    adaptations=list(
                        dict.fromkeys(
                            r for _, c in charges if c and c.ecrite_kg is not None for r in c.raisons
                        )
                    ),
                    echauffement=_paliers(modele, connus, externes, adaptee),
                    renfo=_renfo_prevu(modele, connus),
                    statut="abandonnee"
                    if rang in abandonnees
                    else "a_rattraper"
                    if rang in retard
                    else "prevue",
                    prevue_le=ecrite if (ecrite := en_cours.dates_ecrites[rang][0]) != date else None,
                    modifiee=rang in en_cours.modifiees,
                    journal=_journal(en_cours, rang),
                )
            )
    return sorted(prevues, key=lambda p: (p.date, p.bloc_id, p.rang_modele))


def vers_lecture(
    session: Session, utilisateur: Utilisateur, bloc: Bloc, jour: dt.date, lu: suivi.Suivi | None = None
) -> BlocLu:
    """`lu` : l'avancement déjà calculé, pour ne pas le refaire à chaque bloc d'une liste."""
    assert bloc.id is not None  # noqa: S101
    lu = lu or suivi.suivis(session, utilisateur, jour)[bloc.id]
    actif = est_actif(lu, jour)
    return BlocLu(
        id=bloc.id,
        nom=bloc.nom,
        type=bloc.type,
        cycles=bloc.cycles,
        seances=lu.modeles,
        debut=bloc.debut,
        fin=bloc.fin,
        objectifs_ids=[lien.objectif_id for lien in bloc.objectifs],
        seances_realisees=len(lu.faites),
        seances_total=total(bloc),
        actif=actif,
        fin_prevue=max((m.date_fin or m.date for m in lu.modeles if m.date), default=None),
        remplacee_le=session.exec(
            select(VersionBloc.remplacee_le)
            .where(VersionBloc.bloc_id == bloc.id)
            .order_by(col(VersionBloc.id).desc())
        ).first(),
        faites=[
            SeanceFaiteDuBloc(rang_modele=position % len(lu.modeles), seance_id=s.id, date=s.date)
            for position, s in sorted(lu.faites.items())
            if s.id is not None
        ],
        adaptations=suivi.phrases(suivi.adapter(session, utilisateur, lu, jour)) if actif else [],
        changements=[
            SeanceChangee(
                rang_modele=rang,
                abandonnee=c.action == "abandonner",
                retiree=c.retiree,
                modifiee=rang in lu.modifiees,
                prevue_le=lu.dates_ecrites[rang][0],
                journal=_journal(lu, rang),
            )
            for rang, c in sorted(lu.changements.items())
        ],
    )


def blocs(session: Session, utilisateur: Utilisateur) -> list[Bloc]:
    requete = (
        select(Bloc)
        .where(Bloc.utilisateur_id == utilisateur.id)
        .order_by(col(Bloc.debut).desc(), col(Bloc.id).desc())
    )
    return list(session.exec(requete).all())


def supprimees(session: Session, utilisateur: Utilisateur, jour: dt.date) -> list[SeanceSupprimee]:
    """Ce qui a quitté le calendrier, fait ou prévu, et qu'on peut y remettre ; le plus récent d'abord."""
    catalogue = service.exercices_par_id(session, utilisateur)
    lignes = []
    for s in service.supprimees(session, utilisateur):
        assert s.supprimee_le is not None  # noqa: S101
        resume = service.resume(s, catalogue)
        lignes.append(
            SeanceSupprimee(
                titre=resume.titre,
                date=s.date,
                type_seance=resume.type_seance,
                supprimee_le=s.supprimee_le,
                seance_id=s.id,
            )
        )
    for bloc_id, lu in suivi.suivis(session, utilisateur, jour).items():
        for rang in lu.retirees - lu.rangs_faits:
            modele = lu.modeles[rang]
            if modele.date is None or modele.type_seance is None:
                continue
            lignes.append(
                SeanceSupprimee(
                    titre=modele.titre or modele.nom,
                    date=modele.date,
                    type_seance=modele.type_seance,
                    supprimee_le=lu.changements[rang].fait_le,
                    bloc_id=bloc_id,
                    rang_modele=rang,
                )
            )
    return sorted(lignes, key=lambda s: s.supprimee_le, reverse=True)


ORDRE_DANS_LA_SEANCE = {"test": 0, "force": 1}


def blocs_du_jour(tous: dict[int, suivi.Suivi], jour: dt.date) -> list[suivi.Suivi]:
    """Les blocs dont la séance est à faire maintenant : un seul d'ordinaire, plusieurs le même jour.

    Le plus récent l'emporte, sauf si un autre a une séance datée plus tôt. Deux séances prévues le même jour
    se font ensemble ; une séance sans date, ou en retard, n'est jamais ajoutée d'office à une autre (celle en
    retard est aussi dans « à rattraper »).
    """
    actifs = [s for s in tous.values() if est_actif(s, jour)]
    if not actifs:
        return []

    def quand(s: suivi.Suivi) -> dt.date | None:
        modele = s.modeles[s.rang or 0]
        return max(modele.date, jour) if modele.date else None

    def en_retard(s: suivi.Suivi) -> bool:
        modele = s.modeles[s.rang or 0]
        return (fin := modele.date_fin or modele.date) is not None and fin < jour

    dates = {id(s): quand(s) for s in actifs}
    limite = dates[id(actifs[0])] or jour
    premiere = min((d for d in dates.values() if d and d <= limite), default=None)
    if premiere is None:
        return actifs[:1]
    ce_jour = [s for s in actifs if dates[id(s)] == premiere]
    ensemble = [s for s in ce_jour if not en_retard(s)] or ce_jour[:1]
    # Le plus lourd d'abord, tant qu'on est frais.
    return sorted(
        ensemble, key=lambda s: ORDRE_DANS_LA_SEANCE.get(s.modeles[s.rang or 0].type_seance or "", 2)
    )


def _instant(jour: dt.date) -> dt.datetime:
    """Le moment où la séance se prépare : maintenant, ou midi un autre jour."""
    instant = vie_courante.maintenant()
    return instant if jour == instant.date() else dt.datetime.combine(jour, dt.time(12), vie_courante.PARIS)


def forme_pour(etat: fatigue.EtatMusculaire, exercice: str, sommeil_h: float | None) -> Forme:
    """Ce que la récupération change à **cet** exercice (mêmes seuils que l'état global)."""
    restant, muscle = fatigue.restant_pour(etat, exercice)
    c = recuperation.consigne(recuperation.EtatRecuperation(restant, restant, None))
    raison = c.raison
    if raison and muscle:
        suite = "pas d'essai de maximum" if c.rpe_plafond is not None else "on allège"
        raison = f"{muscle} pas encore remis (encore {restant:.0f} h) : {suite}"
    return Forme(
        sommeil_h=sommeil_h,
        rpe_baisse=c.rpe_baisse,
        rpe_plafond=c.rpe_plafond,
        series_au_minimum=c.series_au_minimum,
        raison_recuperation=raison,
    )


def _baisse_du_jour(forme: Forme, sommeil_court_h: float, *, test: bool) -> tuple[float, str | None]:
    """Un peu moins aujourd'hui après une nuit courte ou sans récupération ; les deux ne s'ajoutent pas."""
    if test:
        return 0.0, None  # un test garde ses charges : la forme du jour prévient déjà
    baisse = adaptation.charger_regles().baisse_du_jour
    if forme.sommeil_h is not None and forme.sommeil_h < sommeil_court_h:
        return baisse, f"{adaptation.pourcent(baisse)} de moins aujourd'hui seulement : nuit courte"
    if forme.rpe_baisse or forme.rpe_plafond is not None:
        return baisse, f"{adaptation.pourcent(baisse)} de moins aujourd'hui seulement : pas encore récupéré"
    return 0.0, None


@dataclass(frozen=True)
class _JourJ:
    """Ce qui vaut pour toute la journée, quel que soit le bloc."""

    jour: dt.date
    pdc: poids.PoidsDuCorps | None
    exercices: dict[str, tuple[int, str]]
    externes: frozenset[int]
    catalogue: dict[int, Exercice]
    etat: fatigue.EtatMusculaire
    sommeil_h: float | None


def _propositions(
    session: Session,
    utilisateur: Utilisateur,
    en_cours: suivi.Suivi,
    modele: SeanceDuProgramme,
    suites: dict[str, suivi.SuiteDuMouvement],
    jour_j: _JourJ,
    consignes: list[str],
) -> list[Proposition]:
    """Ce qu'il y a à soulever pour ce bloc. Complète `consignes` si la forme du jour change quelque chose."""
    bloc = en_cours.bloc
    regles = charger_regles()
    propositions = []
    for ligne in (e for e in modele.exercices if not e.echauffement):
        exercice_id, nom = jour_j.exercices[ligne.exercice]
        externe = exercice_id in jour_j.externes
        base = service.poids_pris_en_compte(externe, jour_j.pdc)
        prevu = ExercicePrevu(
            ligne.exercice, ligne.series_min, ligne.series_max, ligne.reps, ligne.rpe_cible, ligne.methode
        )
        commun: dict[str, Any] = {
            **execution(ligne),
            "methode": ligne.methode,
            "exercice_id": exercice_id,
            "exercice": nom,
        }
        forme = forme_pour(jour_j.etat, ligne.exercice, jour_j.sommeil_h)
        if forme.raison_recuperation:
            raison = f"{nom} — {forme.raison_recuperation}"
            if raison not in consignes:  # deux lignes du même exercice : une seule fois
                consignes.append(raison)
        if jour_j.catalogue[exercice_id].categorie == "poids_de_corps":
            # Pas de charge à calculer : seuls les séries et le RPE visé s'ajustent à la forme.
            souple = proposer(prevu, bloc.type, [], 0.0, forme, regles)  # type: ignore[arg-type]
            propositions.append(
                Proposition(
                    **commun,
                    series=souple.series,
                    reps=souple.reps,
                    rpe_cible=souple.rpe_cible,
                    lest_kg=0,
                    justifications=[j for j in souple.justifications if j != CHARGE_A_CHOISIR],
                )
            )
            continue
        baisse, raison_du_jour = _baisse_du_jour(
            forme, regles.sommeil_court_h, test=modele.type_seance == "test"
        )
        charge = suivi.charge_adaptee(
            ligne, suites, base, reprise=True, baisse_du_jour=baisse, raison_du_jour=raison_du_jour
        )
        if charge is not None:
            # Le programme donne la charge : c'est elle, adaptée si tes séances le demandent.
            origine = "C'est la charge écrite dans ton programme"
            if charge.ecrite_kg is not None:
                origine = f"Ton programme écrivait {'' if externe else '+'}{kg(charge.ecrite_kg)}"
            justifications = [*charge.raisons, origine] if charge.ecrite_kg else [origine, *charge.raisons]
            propositions.append(
                Proposition(
                    **commun,
                    series=ligne.series_min,
                    reps=ligne.reps,
                    rpe_cible=ligne.rpe_cible or regles.rpe_par_defaut(bloc.type, ligne.reps),  # type: ignore[arg-type]
                    lest_kg=charge.kg,
                    charge_externe=externe,
                    charge_ecrite_kg=charge.ecrite_kg,
                    justifications=justifications
                    + ([forme.raison_recuperation] if forme.raison_recuperation else []),
                )
            )
            continue
        if ligne.methode == service.MAINTIEN:
            # Des secondes ne se déduisent pas d'un max : on repart du dernier maintien, ou sans lest.
            dernier = service.dernier_maintien(session, utilisateur, exercice_id, jour_j.jour)
            if dernier is not None:
                raison = f"Ton dernier maintien : {dernier.duree_s} s à {kg(dernier.lest_kg)}"
            elif externe:
                raison = "Premier maintien : choisis la charge"
            else:
                raison = "Premier maintien : au poids du corps"
            propositions.append(
                Proposition(
                    **commun,
                    series=ligne.series_min,
                    reps=ligne.reps,
                    rpe_cible=ligne.rpe_cible or regles.rpe_par_defaut(bloc.type, ligne.reps),  # type: ignore[arg-type]
                    lest_kg=dernier.lest_kg if dernier else None if externe else 0,
                    charge_externe=externe,
                    justifications=[raison],
                )
            )
            continue
        if base is None:
            propositions.append(
                Proposition(
                    **commun,
                    series=ligne.series_min,
                    reps=ligne.reps,
                    rpe_cible=ligne.rpe_cible or regles.rpe_par_defaut(bloc.type, ligne.reps),  # type: ignore[arg-type]
                    lest_kg=None,
                    charge_externe=externe,
                    justifications=[
                        "Aucune pesée : enregistre ton poids pour que les charges soient calculées"
                    ],
                )
            )
            continue
        historique = service.performances(session, utilisateur, exercice_id, avant=jour_j.jour)
        resultat = proposer(prevu, bloc.type, historique, base, forme, regles, jour_j.jour)  # type: ignore[arg-type]
        propositions.append(
            Proposition(
                **commun,
                series=resultat.series,
                reps=resultat.reps,
                rpe_cible=resultat.rpe_cible,
                lest_kg=resultat.lest_kg,
                charge_externe=externe,
                justifications=list(resultat.justifications),
            )
        )
    for p in propositions:
        p.part_poids_du_corps = service.part_du_poids_du_corps(jour_j.catalogue[p.exercice_id].slug)
    return propositions


def _avancement(en_cours: suivi.Suivi) -> AvancementBloc:
    bloc, rang = en_cours.bloc, en_cours.rang
    assert rang is not None and en_cours.prochaine is not None and bloc.id is not None  # noqa: S101
    return AvancementBloc(
        id=bloc.id,
        nom=bloc.nom,
        type=bloc.type,
        numero=en_cours.prochaine + 1,
        total=total(bloc),
        rang_modele=rang,
    )


def seance_du_jour(session: Session, utilisateur: Utilisateur, jour: dt.date) -> SeanceDuJour:
    tous = suivi.suivis(session, utilisateur, jour)
    a_rattraper = en_retard(tous, jour)
    du_jour = blocs_du_jour(tous, jour)
    if not du_jour:
        return SeanceDuJour(
            bloc=None,
            nom=None,
            poids=None,
            propositions=[],
            message="Aucun bloc en cours : importe un bloc pour recevoir ta séance du jour.",
            a_rattraper=a_rattraper,
        )

    pdc = poids.poids_a_la_date(service.pesees(session, utilisateur), jour)
    etat, sommeil_h = suivi.forme_du_jour(session, utilisateur, _instant(jour))
    jour_j = _JourJ(
        jour=jour,
        pdc=pdc,
        exercices=slugs_vers_ids(session, utilisateur),
        externes=service.exercices_externes(session, utilisateur),
        catalogue=service.exercices_par_id(session, utilisateur),
        etat=etat,
        sommeil_h=sommeil_h,
    )
    consignes: list[str] = []
    if sommeil_h is not None and sommeil_h < charger_regles().sommeil_court_h:
        consignes.append(f"Nuit de {f'{sommeil_h:g}'.replace('.', ',')} h : séance adaptée")

    propositions: list[Proposition] = []
    echauffement: list[PalierPrevu] = []
    renfo: dict[int, RenfoPrevu] = {}
    modeles: list[SeanceDuProgramme] = []
    for en_cours in du_jour:
        assert en_cours.rang is not None  # noqa: S101
        modele = en_cours.modeles[en_cours.rang]
        suites = suivi.suites_pour(
            en_cours, en_cours.rang, suivi.adapter(session, utilisateur, en_cours, jour)
        )
        siennes = _propositions(session, utilisateur, en_cours, modele, suites, jour_j, consignes)
        if modeles:  # venue d'un autre bloc : la saisie doit savoir de quel genre de séance il s'agit
            for p in siennes:
                p.type_bloc = en_cours.bloc.type  # type: ignore[assignment]
                p.type_seance = modele.type_seance
        modeles.append(modele)
        propositions += siennes
        echauffement += _paliers(
            modele,
            jour_j.exercices,
            jour_j.externes,
            _adaptation(suites, jour_j.externes, jour_j.exercices, pdc, set()),
        )
        for r in _renfo_prevu(modele, jour_j.exercices):
            deja = renfo.get(r.exercice_id)
            if deja is None or deja.series < r.series:  # le même renfo dans les deux blocs : une fois suffit
                renfo[r.exercice_id] = r

    premier = modeles[0]
    return SeanceDuJour(
        bloc=_avancement(du_jour[0]),
        nom=" + ".join(dict.fromkeys(m.titre or m.nom for m in modeles)),
        prevue_le=premier.date if premier.date and premier.date > jour else None,
        a_rattraper=a_rattraper,
        reunies=[
            SeanceReunie(bloc=_avancement(s), nom=m.titre or m.nom)
            for s, m in zip(du_jour, modeles, strict=True)
        ]
        if len(du_jour) > 1
        else [],
        consigne="\n".join(m.consigne for m in modeles if m.consigne) or None,
        type_seance=premier.type_seance,
        poids=PoidsUtilise(kg=pdc.kg, a_jour=pdc.a_jour) if pdc else None,
        echauffement=echauffement,
        propositions=propositions,
        renfo=list(renfo.values()),
        forme=FormeDuJour(sommeil_h=sommeil_h, recuperation_restant_h=etat.restant_h, consignes=consignes),
    )
