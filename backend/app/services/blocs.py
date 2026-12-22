"""Blocs d'entraînement et séance du jour."""

import datetime as dt

from fastapi import HTTPException, status
from pydantic import ValidationError
from sqlmodel import Session, col, func, or_, select

from app.models import Bloc, BlocObjectif, Exercice, Objectif, Seance, Utilisateur
from app.moteurs import fatigue, import_bloc, lecture_json, poids, recuperation, sommeil
from app.moteurs import seances as titres
from app.moteurs.autoregulation import ExercicePrevu, Forme, charger_regles, index_prochaine_seance, proposer
from app.schemas.blocs import (
    ApercuBloc,
    AvancementBloc,
    BlocImporte,
    BlocLu,
    ExerciceDuProgramme,
    ExercicePrevuLu,
    FormeDuJour,
    ObjectifDuBloc,
    PalierPrevu,
    PoidsUtilise,
    ProblemeImport,
    Proposition,
    RenfoDuProgramme,
    RenfoPrevu,
    SeanceDuJour,
    SeanceDuProgramme,
    SeancePrevue,
)
from app.services import objectifs as service_objectifs
from app.services import streetlifting as service
from app.services import vie_courante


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


def apercu(session: Session, utilisateur: Utilisateur, texte: str, jour: dt.date) -> ApercuBloc:
    """Lit le texte collé et dit ce que l'import en ferait, sans rien enregistrer."""
    connus = [
        import_bloc.ExerciceConnu(e.slug, e.nom, e.categorie, e.charge_externe)
        for e in service.exercices_accessibles(session, utilisateur)
    ]
    noms = {e.slug: e.nom for e in connus}
    try:
        lecture = lecture_json.lire(texte)
    except lecture_json.ErreurLecture as e:
        probleme = ProblemeImport(
            message=e.message, ligne=e.ligne, colonne=e.colonne, correction=e.correction
        )
        return ApercuBloc(bloc=None, noms=noms, avertissements=[], erreurs=[probleme])
    resultat = import_bloc.normaliser(lecture.valeur, connus, jour)
    avertissements = [f"Texte réparé : {r}." for r in lecture.reparations] + resultat.avertissements
    erreurs = [
        ProblemeImport(champ=p.champ, message=p.message, correction=p.correction) for p in resultat.erreurs
    ]
    bloc = None
    if resultat.bloc is not None:
        try:
            bloc = BlocImporte.model_validate(resultat.bloc)
        except ValidationError as e:
            erreurs += [
                ProblemeImport(champ=" › ".join(str(x) for x in d["loc"]), message=d["msg"])
                for d in e.errors()
            ]
    if bloc is not None:
        # L'aperçu montre les dates et méthodes comprises, y compris celles seulement écrites dans le nom.
        for seance in bloc.seances:
            lue = enrichir(seance.model_dump(mode="json"), jour, noms)
            seance.exercices = [
                e.model_copy(update={"methode": comprise.methode})
                for e, comprise in zip(seance.exercices, lue.exercices, strict=True)
            ]
            seance.date, seance.date_fin, seance.titre = lue.date, lue.date_fin, lue.titre
    return ApercuBloc(bloc=bloc, noms=noms, avertissements=avertissements, erreurs=erreurs)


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
                isolation.append(RenfoDuProgramme(exercice=slug, series=ex.series_min))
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


def nb_realisees(session: Session, bloc: Bloc) -> int:
    requete = select(func.count()).select_from(Seance).where(Seance.bloc_id == bloc.id)
    return int(session.exec(requete).one())


def total(bloc: Bloc) -> int:
    return len(bloc.programme) * bloc.cycles


def est_actif(bloc: Bloc, realisees: int, jour: dt.date) -> bool:
    return bloc.debut <= jour and (bloc.fin is None or bloc.fin >= jour) and realisees < total(bloc)


def _separer_montee(lignes: list[ExerciceDuProgramme], texte: str) -> list[ExerciceDuProgramme]:
    """« 4–5×1, montée 30x3, 37.5, 42.5, 45, puis 47.5 / 50 » : quatre paliers, puis les tentatives.

    Seulement si le programme n'a qu'une ligne, sans charge ni palier déclarés : sinon il a déjà tout dit.
    """
    if len(lignes) != 1 or lignes[0].charge_kg is not None or lignes[0].echauffement:
        return lignes
    montee = titres.lire_montee(texte)
    if montee is None:
        return lignes
    ligne = lignes[0]
    return [
        ligne.model_copy(
            update={"series": 1, "reps": reps, "charge_kg": kg, "rpe_cible": None, "echauffement": True}
        )
        for kg, reps in montee.paliers
    ] + [
        ligne.model_copy(update={"series": 1, "reps": 1, "charge_kg": kg})
        for kg in montee.tentatives or (None,)
    ]


def _paliers(
    modele: SeanceDuProgramme, connus: dict[str, tuple[int, str]], externes: frozenset[int]
) -> list[PalierPrevu]:
    return [
        PalierPrevu(
            exercice_id=connus[e.exercice][0],
            exercice=connus[e.exercice][1],
            series=e.series_min,
            reps=e.reps,
            charge_kg=e.charge_kg,
            charge_externe=connus[e.exercice][0] in externes,
        )
        for e in modele.exercices
        if e.echauffement and e.exercice in connus
    ]


def enrichir(brut: object, debut: dt.date, noms: dict[str, str]) -> SeanceDuProgramme:
    """La séance programmée avec sa date, son type, ses charges et son titre court.

    Ce que le programme ne dit pas dans des champs est lu dans le nom de la séance (« Ven. 11 déc. |
    VOLUME : 4×6 @ 12,5 kg »). Rien n'est réécrit en base : un bloc déjà importé en profite aussi.
    """
    modele = SeanceDuProgramme.model_validate(brut)
    texte = " ".join(filter(None, [modele.nom, modele.consigne]))
    lue = titres.lire_consigne(texte, debut)
    type_seance = modele.type_seance or lue.type_seance
    # « test » écrit dans une séance sans aucun single : une séance lourde, pas une recherche de max.
    if type_seance == "test" and modele.type_seance is None and all(e.reps > 1 for e in modele.exercices):
        type_seance = "force"
    lignes = _separer_montee(modele.exercices, texte) if type_seance == "test" else modele.exercices
    exercices = []
    for rang, ligne in enumerate(lignes):
        charge = ligne.charge_kg
        # Les charges de la consigne vont aux lignes dans l'ordre ; « sans lest » vaut pour toutes.
        if charge is None:
            if rang < len(lue.charges):
                charge = lue.charges[rang]
            elif lue.charge == 0:
                charge = 0.0
        # « 3 clusters de 3×1, puis 1 single » : la méthode écrite ne touche pas les lignes à 1 répétition.
        methode = ligne.methode or (lue.methode if ligne.reps > 1 else None)
        exercices.append(ligne.model_copy(update={"charge_kg": charge, "methode": methode}))
    resume = titres.resumer(
        [
            titres.Ligne(
                e.exercice,
                noms.get(e.exercice, e.exercice),
                e.reps,
                series=e.series_min,
                series_max=e.series_max,
                charge=e.charge_kg,
                methode=e.methode,
                montee=e.echauffement,
            )
            for e in exercices
        ],
        type_impose=type_seance,
        renfo=[noms.get(r.exercice, r.exercice) for r in modele.renfo],
    )
    date = modele.date or lue.date
    return modele.model_copy(
        update={
            "exercices": exercices,
            "date": date,
            "date_fin": modele.date_fin or (lue.date_fin if modele.date is None else None),
            "type_seance": resume.type_seance,
            "titre": resume.titre,
            "consigne": modele.consigne or (modele.nom if modele.nom != resume.titre else None),
        }
    )


def _noms_par_slug(session: Session, utilisateur_id: int) -> dict[str, str]:
    requete = select(Exercice).where(
        or_(col(Exercice.utilisateur_id).is_(None), Exercice.utilisateur_id == utilisateur_id)
    )
    return {e.slug: e.nom for e in session.exec(requete).all()}


def _renfo_prevu(modele: SeanceDuProgramme, connus: dict[str, tuple[int, str]]) -> list[RenfoPrevu]:
    return [
        RenfoPrevu(exercice_id=connus[r.exercice][0], exercice=connus[r.exercice][1], series=r.series)
        for r in modele.renfo
        if r.exercice in connus
    ]


def planning(
    session: Session, utilisateur: Utilisateur, debut: dt.date, fin: dt.date, jour: dt.date
) -> list[SeancePrevue]:
    """Les séances programmées datées et pas encore faites, entre `debut` et `fin`.

    Une séance dont la date est passée disparaît : il ne reste que ce qui a été fait. Les blocs clos
    avant aujourd'hui ne programment plus rien.
    """
    connus = slugs_vers_ids(session, utilisateur)
    noms = {slug: nom for slug, (_, nom) in connus.items()}
    externes = service.exercices_externes(session, utilisateur)
    prevues: list[SeancePrevue] = []
    for bloc in blocs(session, utilisateur):
        if bloc.fin is not None and bloc.fin < jour:
            continue
        assert bloc.id is not None  # noqa: S101
        faites = set(session.exec(select(Seance.rang_modele).where(Seance.bloc_id == bloc.id)).all())
        for rang, brut in enumerate(bloc.programme):
            modele = enrichir(brut, bloc.debut, noms)
            if modele.date is None or rang in faites or (modele.date_fin or modele.date) < jour:
                continue
            quand = max(modele.date, jour)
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
                            exercice_id=connus[e.exercice][0],
                            series=e.series_min,
                            reps=e.reps,
                            rpe_cible=e.rpe_cible,
                            charge_kg=e.charge_kg,
                            methode=e.methode,
                        )
                        for e in modele.exercices
                        if e.exercice in connus and not e.echauffement
                    ],
                    echauffement=_paliers(modele, connus, externes),
                    renfo=_renfo_prevu(modele, connus),
                )
            )
    return sorted(prevues, key=lambda p: (p.date, p.bloc_id, p.rang_modele))


def vers_lecture(session: Session, bloc: Bloc, jour: dt.date) -> BlocLu:
    realisees = nb_realisees(session, bloc)
    noms = _noms_par_slug(session, bloc.utilisateur_id)
    assert bloc.id is not None  # noqa: S101
    return BlocLu(
        id=bloc.id,
        nom=bloc.nom,
        type=bloc.type,
        cycles=bloc.cycles,
        seances=[enrichir(s, bloc.debut, noms) for s in bloc.programme],
        debut=bloc.debut,
        fin=bloc.fin,
        objectifs_ids=[lien.objectif_id for lien in bloc.objectifs],
        seances_realisees=realisees,
        seances_total=total(bloc),
        actif=est_actif(bloc, realisees, jour),
    )


def blocs(session: Session, utilisateur: Utilisateur) -> list[Bloc]:
    requete = (
        select(Bloc)
        .where(Bloc.utilisateur_id == utilisateur.id)
        .order_by(col(Bloc.debut).desc(), col(Bloc.id).desc())
    )
    return list(session.exec(requete).all())


def bloc_actif(session: Session, utilisateur: Utilisateur, jour: dt.date) -> Bloc | None:
    """Le bloc en cours le plus récent (en cas de chevauchement, le dernier commencé l'emporte)."""
    return next(
        (b for b in blocs(session, utilisateur) if est_actif(b, nb_realisees(session, b), jour)), None
    )


def _recuperation_du_jour(
    session: Session, utilisateur: Utilisateur, jour: dt.date
) -> tuple[fatigue.EtatMusculaire, float | None]:
    """État de chaque muscle et sommeil de la nuit, au moment où la séance se prépare."""
    instant = vie_courante.maintenant()
    if jour != instant.date():
        instant = dt.datetime.combine(jour, dt.time(12), vie_courante.PARIS)
    donnees = vie_courante.donnees(session, utilisateur, instant)
    nuit = sommeil.tendance(donnees.nuits, jour).derniere_nuit
    return vie_courante.etat_musculaire(donnees, instant), nuit.heures if nuit else None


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


def seance_du_jour(session: Session, utilisateur: Utilisateur, jour: dt.date) -> SeanceDuJour:
    bloc = bloc_actif(session, utilisateur, jour)
    if bloc is None:
        return SeanceDuJour(
            bloc=None,
            nom=None,
            poids=None,
            propositions=[],
            message="Aucun bloc en cours : importe un bloc pour recevoir ta séance du jour.",
        )

    realisees = nb_realisees(session, bloc)
    rang = index_prochaine_seance(realisees, len(bloc.programme), bloc.cycles)
    assert rang is not None and bloc.id is not None  # noqa: S101  (le bloc est actif)
    pdc = poids.poids_a_la_date(service.pesees(session, utilisateur), jour)
    exercices = slugs_vers_ids(session, utilisateur)
    noms = {slug: nom for slug, (_, nom) in exercices.items()}
    modele = enrichir(bloc.programme[rang], bloc.debut, noms)
    regles = charger_regles()
    etat, sommeil_h = _recuperation_du_jour(session, utilisateur, jour)
    consignes: list[str] = []
    if sommeil_h is not None and sommeil_h < regles.sommeil_court_h:
        consignes.append(f"Nuit de {sommeil_h:g} h : séance adaptée")

    externes = service.exercices_externes(session, utilisateur)
    catalogue = service.exercices_par_id(session, utilisateur)
    propositions = []
    for ligne in (e for e in modele.exercices if not e.echauffement):
        exercice_id, nom = exercices[ligne.exercice]
        externe = exercice_id in externes
        base = service.poids_pris_en_compte(externe, pdc)
        prevu = ExercicePrevu(
            ligne.exercice, ligne.series_min, ligne.series_max, ligne.reps, ligne.rpe_cible, ligne.methode
        )
        forme = forme_pour(etat, ligne.exercice, sommeil_h)
        if forme.raison_recuperation:
            raison = f"{nom} — {forme.raison_recuperation}"
            if raison not in consignes:  # deux lignes du même exercice : une seule fois
                consignes.append(raison)
        if catalogue[exercice_id].categorie == "poids_de_corps":
            # Pas de charge à calculer : seuls les séries et le RPE visé s'ajustent à la forme.
            souple = proposer(prevu, bloc.type, [], 0.0, forme, regles)  # type: ignore[arg-type]
            propositions.append(
                Proposition(
                    methode=ligne.methode,
                    exercice_id=exercice_id,
                    exercice=nom,
                    series=souple.series,
                    reps=souple.reps,
                    rpe_cible=souple.rpe_cible,
                    lest_kg=0,
                    justifications=[j for j in souple.justifications if "historique" not in j],
                )
            )
            continue
        if ligne.charge_kg is not None:
            # Le programme donne la charge : c'est elle, l'appli n'en calcule pas une autre.
            propositions.append(
                Proposition(
                    methode=ligne.methode,
                    exercice_id=exercice_id,
                    exercice=nom,
                    series=ligne.series_min,
                    reps=ligne.reps,
                    rpe_cible=ligne.rpe_cible or regles.rpe_par_defaut(bloc.type, ligne.reps),  # type: ignore[arg-type]
                    lest_kg=ligne.charge_kg,
                    charge_externe=externe,
                    justifications=["C'est la charge écrite dans ton programme"]
                    + ([forme.raison_recuperation] if forme.raison_recuperation else []),
                )
            )
            continue
        if base is None:
            propositions.append(
                Proposition(
                    methode=ligne.methode,
                    exercice_id=exercice_id,
                    exercice=nom,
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
        historique = service.performances(session, utilisateur, exercice_id, avant=jour)
        resultat = proposer(prevu, bloc.type, historique, base, forme, regles, jour)  # type: ignore[arg-type]
        propositions.append(
            Proposition(
                methode=ligne.methode,
                exercice_id=exercice_id,
                exercice=nom,
                series=resultat.series,
                reps=resultat.reps,
                rpe_cible=resultat.rpe_cible,
                lest_kg=resultat.lest_kg,
                charge_externe=externe,
                justifications=list(resultat.justifications),
            )
        )

    return SeanceDuJour(
        bloc=AvancementBloc(
            id=bloc.id,
            nom=bloc.nom,
            type=bloc.type,
            numero=realisees + 1,
            total=total(bloc),
            rang_modele=rang,
        ),
        nom=modele.titre,
        consigne=modele.consigne,
        type_seance=modele.type_seance,
        poids=PoidsUtilise(kg=pdc.kg, a_jour=pdc.a_jour) if pdc else None,
        echauffement=_paliers(modele, exercices, externes),
        propositions=propositions,
        renfo=_renfo_prevu(modele, exercices),
        forme=FormeDuJour(sommeil_h=sommeil_h, recuperation_restant_h=etat.restant_h, consignes=consignes),
    )
