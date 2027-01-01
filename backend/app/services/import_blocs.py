"""Importer plusieurs blocs d'un coup : ajouter, remplacer sans perdre ce qui est fait, ou ignorer.

Trois temps : `lire` (comprendre le texte), `apercu` (dire bloc par bloc ce qui se passerait), `importer`
(refaire exactement la même lecture, puis enregistrer). Un bloc remplacé garde ses séances faites telles
quelles, et sa version d'avant est conservée entière : `revenir` la remet.
"""

import datetime as dt
from collections import Counter
from dataclasses import dataclass, field
from typing import Any, Literal

from fastapi import HTTPException, status
from pydantic import ValidationError
from sqlmodel import Session, col, select

from app.models import Bloc, ChangementSeance, Exercice, Objectif, Seance, Utilisateur, VersionBloc
from app.moteurs import import_bloc, lecture_json
from app.moteurs.rattachement import mouvement
from app.schemas.blocs import (
    ApercuDUnBloc,
    ApercuImport,
    BilanDuRemplacement,
    BlocImporte,
    BlocNomme,
    ImportDemande,
    ImportFait,
    ProblemeImport,
    SeanceDuProgramme,
)
from app.services import blocs as service_blocs
from app.services import streetlifting, suivi, vie_courante
from app.services.programme import enrichir
from app.services.suivi import Suivi

Action = Literal["ajouter", "remplacer", "ignorer"]
CITEES = 3  # au-delà, on compte au lieu de citer


@dataclass
class Fusion:
    """Le programme après remplacement, et où va chaque ancienne séance."""

    programme: list[dict[str, Any]]
    places: dict[int, int]  # ancien rang → nouveau ; absent : la séance n'existe plus
    bilan: BilanDuRemplacement
    reconnues: int  # combien des anciennes séances sont dans le nouveau texte


@dataclass
class Lu:
    """Un bloc du texte, et ce que l'import en ferait."""

    bloc: BlocImporte | None
    action: Action
    existant: Suivi | None = None
    fusion: Fusion | None = None
    avertissements: list[str] = field(default_factory=list)
    erreurs: list[ProblemeImport] = field(default_factory=list)


@dataclass
class Lecture:
    lus: list[Lu]
    tous: dict[int, Suivi]
    noms: dict[str, str]
    avertissements: list[str]
    erreurs: list[ProblemeImport]


# --- Remplacer sans perdre ce qui est fait -------------------------------------------------------


def _mouvements(s: SeanceDuProgramme) -> set[str]:
    return {mouvement(e.exercice) for e in s.exercices} | {r.exercice for r in s.renfo}


def _contenu(s: SeanceDuProgramme) -> dict[str, Any]:
    return s.model_dump(mode="json", exclude={"titre"})


def _place(
    ancienne: SeanceDuProgramme, dates: set[dt.date], libres: dict[int, SeanceDuProgramme]
) -> int | None:
    """La nouvelle version de cette séance : le même jour, avec un mouvement commun."""
    memes = [
        (n.titre != ancienne.titre, rang)
        for rang, n in libres.items()
        if n.date in dates and _mouvements(n) & _mouvements(ancienne)
    ]
    return min(memes)[1] if memes else None


def fusionner(lu: Suivi, nouveau: BlocImporte, noms: dict[str, str], jour: dt.date) -> Fusion:
    """Le nouveau programme, où les séances déjà faites restent exactement comme elles étaient."""
    debut = nouveau.debut or lu.bloc.debut
    bruts = [s.model_dump(mode="json") for s in nouveau.seances]
    lues = [enrichir(b, debut, noms) for b in bruts]
    date = any(m.date for m in lu.modeles) and any(m.date for m in lues)
    if not date or lu.bloc.cycles != 1 or nouveau.cycles != 1:
        # Un programme qui se répète se suit par la place de ses séances : on le remplace en entier.
        places = {r: r for r in range(min(len(lu.modeles), len(bruts)))}
        identiques = [r for r in places if _contenu(lues[r]) == _contenu(lu.modeles[r])]
        programme = [lu.bloc.programme[r] if r in identiques else b for r, b in enumerate(bruts)]
        bilan = BilanDuRemplacement(
            faites=len(lu.faites),
            inchangees=len(identiques),
            modifiees=len(places) - len(identiques),
            ajoutees=len(bruts) - len(places),
            retirees=[m.titre or m.nom for m in lu.modeles[len(bruts) :]],
        )
        return Fusion(programme, places, bilan, len(identiques))

    libres = dict(enumerate(lues))
    entrees: list[tuple[dt.date | None, dict[str, Any], int | None]] = []  # (jour, séance, ancien rang)
    bilan = BilanDuRemplacement()
    reconnues = 0
    for rang in [*sorted(lu.rangs_faits), *(r for r in range(len(lu.modeles)) if r not in lu.rangs_faits)]:
        ancienne, brut = lu.modeles[rang], lu.bloc.programme[rang]
        dates = {d for d in (ancienne.date, lu.dates_ecrites[rang][0]) if d}
        faite = rang in lu.rangs_faits
        if faite:
            dates |= {s.date for p, s in lu.faites.items() if p % len(lu.modeles) == rang}
        place = _place(ancienne, dates, libres)
        neuve = libres.pop(place) if place is not None else None
        reconnues += neuve is not None
        ecrite = lu.dates_ecrites[rang]
        if neuve is not None and place is not None and ecrite[0] and ecrite[0] != ancienne.date:
            # Séance décalée : ton décalage reste, que le texte donne l'ancien jour ou le nouveau.
            neuve = neuve.model_copy(update={"date": ancienne.date, "date_fin": ancienne.date_fin})
            bruts[place] |= {"date": ecrite[0].isoformat(), "date_fin": ecrite[1] and ecrite[1].isoformat()}
        if faite:
            bilan.faites += 1
            entrees.append((ancienne.date, brut, rang))
        elif neuve is None or place is None:
            bilan.retirees.append(ancienne.titre or ancienne.nom)
        elif _contenu(neuve) == _contenu(ancienne):
            bilan.inchangees += 1
            entrees.append((ancienne.date, brut, rang))
        else:
            bilan.modifiees += 1
            entrees.append((neuve.date, bruts[place], rang))
    bilan.ajoutees = len(libres)
    entrees += [(s.date, bruts[r], None) for r, s in libres.items()]
    if all(quand for quand, _, _ in entrees):
        entrees.sort(key=lambda e: e[0] or jour)
    places = {ancien: n for n, (_, _, ancien) in enumerate(entrees) if ancien is not None}
    return Fusion([b for _, b, _ in entrees], places, bilan, reconnues)


# --- Comprendre le texte -------------------------------------------------------------------------


def _cle(nom: str) -> str:
    return "".join(c for c in import_bloc.sans_accents(nom) if c.isalnum())


def _finis(lu: Suivi, jour: dt.date) -> bool:
    return lu.prochaine is None or (lu.bloc.fin is not None and lu.bloc.fin < jour)


def _existant(
    resultat: import_bloc.Resultat, bloc: BlocImporte, tous: dict[int, Suivi], pris: set[int]
) -> tuple[Suivi | None, bool]:
    """Le bloc que celui-ci remplacerait, et s'il a été désigné par son numéro."""
    if resultat.id in tous and resultat.id not in pris:
        return tous[resultat.id], True
    memes = [s for i, s in tous.items() if i not in pris and _cle(s.bloc.nom) == _cle(bloc.nom)]
    return (memes[0] if memes else None), False


def _identique(
    lu: Suivi, bloc: BlocImporte, fusion: Fusion, objectifs: set[tuple[str, float, dt.date]]
) -> bool:
    memes_objectifs = {(o.exercice, o.valeur_cible_kg, o.date_cible) for o in bloc.objectifs} <= objectifs
    return (
        fusion.programme == lu.bloc.programme
        and (bloc.nom, bloc.type, bloc.cycles) == (lu.bloc.nom, lu.bloc.type, lu.bloc.cycles)
        and memes_objectifs
    )


def _valider(resultat: import_bloc.Resultat) -> tuple[BlocImporte | None, list[ProblemeImport]]:
    erreurs = [
        ProblemeImport(champ=p.champ, message=p.message, correction=p.correction) for p in resultat.erreurs
    ]
    if resultat.bloc is None:
        return None, erreurs
    try:
        return BlocImporte.model_validate(resultat.bloc), erreurs
    except ValidationError as e:
        return None, erreurs + [
            ProblemeImport(champ=" › ".join(str(x) for x in d["loc"]), message=d["msg"]) for d in e.errors()
        ]


def _objectifs_par_bloc(session: Session, utilisateur: Utilisateur) -> dict[int, Objectif]:
    lignes = session.exec(select(Objectif).where(Objectif.utilisateur_id == utilisateur.id)).all()
    return {o.id: o for o in lignes if o.id is not None}


def _prevenir_des_objectifs(
    bloc: BlocImporte, objectifs: dict[int, Objectif], catalogue: dict[int, Exercice]
) -> list[str]:
    """Un objectif du même titre existe avec une autre cible : le tien est gardé, il faut le dire."""
    phrases = []
    for voulu in bloc.objectifs:
        exercice = next((e for e in catalogue.values() if e.slug == voulu.exercice), None)
        if exercice is None:
            continue
        titre = voulu.titre or service_blocs.titre_par_defaut(
            voulu.valeur_cible_kg, exercice.nom, exercice.charge_externe
        )
        for o in objectifs.values():
            if (
                o.statut == "en_cours"
                and o.titre.casefold() == titre.casefold()
                and (o.valeur_cible_kg, o.date_cible) != (voulu.valeur_cible_kg, voulu.date_cible)
            ):
                phrases.append(
                    f"L'objectif « {o.titre} » existe déjà ({o.valeur_cible_kg:g} kg pour le "
                    f"{o.date_cible:%d/%m/%Y}) : le tien est gardé, change-le dans Objectifs si besoin."
                )
    return phrases


def lire(session: Session, utilisateur: Utilisateur, demande: ImportDemande) -> Lecture:
    """Comprend le texte et décide, bloc par bloc, sans rien enregistrer."""
    jour = vie_courante.aujourdhui()
    tous = suivi.suivis(session, utilisateur, jour)
    connus = [
        import_bloc.ExerciceConnu(e.slug, e.nom, e.categorie, e.charge_externe)
        for e in streetlifting.exercices_accessibles(session, utilisateur)
    ]
    noms = {e.slug: e.nom for e in connus}
    try:
        morceaux = lecture_json.lire_tout(demande.texte)
    except lecture_json.ErreurLecture as e:
        return Lecture([], tous, noms, [], [_probleme(e)])

    catalogue = streetlifting.exercices_par_id(session, utilisateur)
    objectifs = _objectifs_par_bloc(session, utilisateur)
    lus: list[Lu] = []
    pris: set[int] = set()
    deja_lus: list[BlocImporte] = []
    for rang, brut in enumerate(import_bloc.separer(morceaux.valeurs)):
        resultat = import_bloc.normaliser(brut, connus, jour)
        bloc, erreurs = _valider(resultat)
        if bloc is None:
            lus.append(Lu(None, "ignorer", avertissements=resultat.avertissements, erreurs=erreurs))
            continue
        avertissements = resultat.avertissements
        if bloc in deja_lus:
            avertissements = ["Ce bloc est écrit deux fois dans le texte : il n'est importé qu'une fois."]
            lus.append(Lu(bloc, "ignorer", avertissements=avertissements))
            continue
        deja_lus.append(bloc.model_copy(deep=True))

        choix = demande.choix.get(rang)
        existant, par_numero = _existant(resultat, bloc, tous, pris)
        if isinstance(choix, int):
            existant, par_numero = tous.get(choix) if choix not in pris else None, True
            if existant is None:
                raise HTTPException(status.HTTP_404_NOT_FOUND, "Le bloc à remplacer n'existe plus.")
        fusion = fusionner(existant, bloc, noms, jour) if existant else None
        action: Action = "remplacer" if existant else "ajouter"
        if existant and fusion and choix is None:
            sans_rapport = fusion.reconnues == 0 and (
                _finis(existant, jour) or (par_numero and _cle(existant.bloc.nom) != _cle(bloc.nom))
            )
            liens = {lien.objectif_id for lien in existant.bloc.objectifs}
            vises = {
                (catalogue[o.exercice_id].slug, o.valeur_cible_kg, o.date_cible)
                for i, o in objectifs.items()
                if i in liens
            }
            if _identique(existant, bloc, fusion, vises):
                action = "ignorer"
            elif sans_rapport:
                # Même nom ou même numéro, mais un autre programme : l'ancien reste, avec son histoire.
                action = "ajouter"
                avertissements.append(
                    f"« {existant.bloc.nom} » existe déjà avec d'autres séances : celui-ci est ajouté à côté."
                )
        elif choix == "ajouter":
            action = "ajouter"
        elif choix == "ignorer":
            action = "ignorer"
        if action != "ajouter" and existant and existant.bloc.id is not None:
            pris.add(existant.bloc.id)
        if action != "ignorer":
            avertissements += _prevenir_des_objectifs(bloc, objectifs, catalogue)
        lu = Lu(bloc, action, existant, fusion, avertissements, erreurs)
        if action != "ignorer":
            lu.avertissements += _prevenir_du_passe(_a_faire(lu, noms, jour), jour)
        lus.append(lu)
    return Lecture(
        lus,
        tous,
        noms,
        [f"Texte réparé : {r}." for r in morceaux.reparations] + _chevauchements(lus, tous, noms, jour),
        [_probleme(e) for e in morceaux.erreurs],
    )


def _probleme(e: lecture_json.ErreurLecture) -> ProblemeImport:
    return ProblemeImport(message=e.message, ligne=e.ligne, colonne=e.colonne, correction=e.correction)


def _a_faire(lu: Lu, noms: dict[str, str], jour: dt.date) -> list[SeanceDuProgramme]:
    """Les séances qu'il resterait à faire après l'import, décalages compris."""
    assert lu.bloc is not None  # noqa: S101
    debut = lu.bloc.debut or jour
    if lu.action != "remplacer" or lu.fusion is None or lu.existant is None:
        return [enrichir(s.model_dump(mode="json"), debut, noms) for s in lu.bloc.seances]
    places, ancien = lu.fusion.places, lu.existant
    seances = {r: enrichir(b, debut, noms) for r, b in enumerate(lu.fusion.programme)}
    for rang, c in ancien.changements.items():
        if rang in places and c.au is not None:
            seances[places[rang]] = seances[places[rang]].model_copy(update={"date": c.au, "date_fin": None})
    finies = {places[r] for r in ancien.rangs_faits | ancien.abandonnees if r in places}
    return [s for r, s in seances.items() if r not in finies]


def _prevenir_du_passe(seances: list[SeanceDuProgramme], jour: dt.date) -> list[str]:
    passees = sum(1 for s in seances if (quand := s.date_fin or s.date) and quand < jour)
    if not passees:
        return []
    quoi = "Une séance est déjà passée" if passees == 1 else f"{passees} séances sont déjà passées"
    return [f"{quoi} : à rattraper, sauf si l'une de tes séances faites y correspond."]


def _chevauchements(lus: list[Lu], tous: dict[int, Suivi], noms: dict[str, str], jour: dt.date) -> list[str]:
    """Deux blocs le même jour ne s'écrasent pas : la séance du jour les réunit. Encore faut-il le savoir."""
    par_jour: dict[dt.date, list[tuple[str, set[str]]]] = {}
    remplaces = {lu.existant.bloc.id for lu in lus if lu.action == "remplacer" and lu.existant}
    programmes = [(lu.bloc.nom, _a_faire(lu, noms, jour)) for lu in lus if lu.bloc and lu.action != "ignorer"]
    programmes += [
        (
            s.bloc.nom,
            [m for r, m in enumerate(s.modeles) if r not in s.rangs_faits and r not in s.abandonnees],
        )
        for i, s in tous.items()
        if i not in remplaces and not _finis(s, jour)
    ]
    for nom, seances in programmes:
        for s in seances:
            if s.date and s.date >= jour:
                par_jour.setdefault(s.date, []).append((nom, _mouvements(s)))
    communs = {d: v for d, v in sorted(par_jour.items()) if len({nom for nom, _ in v}) > 1}
    if not communs:
        return []
    phrases = [f"{_jours(list(communs))} : deux blocs prévoient une séance. L'appli les réunit en une seule."]
    doubles = [d for d, v in communs.items() if max(Counter(m for _, ms in v for m in ms).values()) > 1]
    if doubles:
        phrases.append(
            f"{_jours(doubles)} : le même mouvement est travaillé par les deux blocs. Vérifie le total."
        )
    return phrases


def _jours(dates: list[dt.date]) -> str:
    cites = ", ".join(f"{d:%d/%m}" for d in dates[:CITEES])
    reste = len(dates) - CITEES
    return f"Le {cites}" + (
        f" et {reste} autre{'s' if reste > 1 else ''} jour{'s' if reste > 1 else ''}" if reste > 0 else ""
    )


def apercu(session: Session, utilisateur: Utilisateur, demande: ImportDemande) -> ApercuImport:
    lecture = lire(session, utilisateur, demande)
    jour = vie_courante.aujourdhui()
    touches = {lu.existant.bloc.id for lu in lecture.lus if lu.existant and lu.action != "ajouter"}
    return ApercuImport(
        blocs=[_vers_apercu(lu, lecture.noms, jour) for lu in lecture.lus],
        inchanges=[_nomme(s) for i, s in lecture.tous.items() if i not in touches and not _finis(s, jour)],
        existants=[_nomme(s) for s in lecture.tous.values()],
        noms=lecture.noms,
        avertissements=lecture.avertissements,
        erreurs=lecture.erreurs,
    )


def _nomme(s: Suivi) -> BlocNomme:
    assert s.bloc.id is not None  # noqa: S101
    return BlocNomme(id=s.bloc.id, nom=s.bloc.nom)


def _vers_apercu(lu: Lu, noms: dict[str, str], jour: dt.date) -> ApercuDUnBloc:
    bloc = lu.bloc
    if bloc is not None:
        # Les dates et les méthodes comprises, y compris celles seulement écrites dans le nom.
        bloc = bloc.model_copy(deep=True)
        for seance in bloc.seances:
            lue = enrichir(seance.model_dump(mode="json"), bloc.debut or jour, noms)
            seance.exercices = [
                e.model_copy(update={"methode": comprise.methode})
                for e, comprise in zip(seance.exercices, lue.exercices, strict=False)
            ]
            seance.date, seance.date_fin, seance.titre = lue.date, lue.date_fin, lue.titre
    return ApercuDUnBloc(
        bloc=bloc,
        action=lu.action,
        existant=_nomme(lu.existant) if lu.existant else None,
        bilan=lu.fusion.bilan if lu.fusion and lu.action == "remplacer" else None,
        avertissements=lu.avertissements,
        erreurs=lu.erreurs,
    )


# --- Enregistrer ---------------------------------------------------------------------------------


def importer(
    session: Session, utilisateur: Utilisateur, demande: ImportDemande, choisi: Objectif | None
) -> ImportFait:
    """Tout ou rien : si un bloc ne passe pas, aucun n'est enregistré."""
    lecture = lire(session, utilisateur, demande)
    a_faire = [lu for lu in lecture.lus if lu.action != "ignorer"]
    if not lecture.lus:
        message = lecture.erreurs[0].message if lecture.erreurs else "Aucun bloc dans ce texte."
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, message)
    fait = ImportFait(ignores=[lu.bloc.nom for lu in lecture.lus if lu.action == "ignorer" and lu.bloc])
    for lu in a_faire:
        assert lu.bloc is not None  # noqa: S101
        donnees = service_blocs.verifier_programme(session, utilisateur, lu.bloc)
        objectifs = _objectifs(session, utilisateur, donnees, choisi, fait)
        if lu.action == "remplacer" and lu.existant and lu.fusion:
            bloc = _remplacer(session, utilisateur, lu.existant, lu.fusion, donnees)
            vises = {o.exercice_id for o in objectifs}
            anciens = [session.get(Objectif, lien.objectif_id) for lien in bloc.objectifs]
            objectifs += [o for o in anciens if o is not None and o.exercice_id not in vises]
            fait.remplaces.append(bloc.nom)
        else:
            bloc = _nouveau(utilisateur, donnees)
            session.add(bloc)
            session.flush()
            fait.ajoutes.append(bloc.nom)
        service_blocs.rattacher(session, bloc, objectifs)
    session.commit()
    return fait


def _objectifs(
    session: Session,
    utilisateur: Utilisateur,
    donnees: BlocImporte,
    choisi: Objectif | None,
    fait: ImportFait,
) -> list[Objectif]:
    """Les objectifs du bloc, créés ou retrouvés ; celui choisi à l'écran l'emporte sur son mouvement."""
    objectifs = [choisi] if choisi else []
    for voulu in donnees.objectifs:
        if choisi and service_blocs.exercice_vise(session, utilisateur, voulu) == choisi.exercice_id:
            continue
        objectif, cree = service_blocs.objectif_du_bloc(session, utilisateur, voulu)
        objectifs.append(objectif)
        liste = fait.objectifs_crees if cree else fait.objectifs_retrouves
        if objectif.titre not in (*fait.objectifs_crees, *fait.objectifs_retrouves):
            liste.append(objectif.titre)
    return objectifs


def _nouveau(utilisateur: Utilisateur, donnees: BlocImporte) -> Bloc:
    assert utilisateur.id is not None  # noqa: S101
    return Bloc(
        utilisateur_id=utilisateur.id,
        nom=donnees.nom,
        type=donnees.type,
        cycles=donnees.cycles,
        programme=[s.model_dump(mode="json") for s in donnees.seances],
        debut=donnees.debut or vie_courante.aujourdhui(),
    )


def _liees(session: Session, bloc: Bloc) -> list[Seance]:
    return list(session.exec(select(Seance).where(Seance.bloc_id == bloc.id)).all())


def _changements(session: Session, bloc: Bloc) -> list[ChangementSeance]:
    requete = (
        select(ChangementSeance).where(ChangementSeance.bloc_id == bloc.id).order_by(col(ChangementSeance.id))
    )
    return list(session.exec(requete).all())


def _instantane(session: Session, bloc: Bloc) -> dict[str, Any]:
    """Tout ce qu'un remplacement peut toucher, pour pouvoir le remettre."""
    return {
        "bloc": bloc.model_dump(mode="json", include={"nom", "type", "cycles", "programme", "debut", "fin"}),
        "objectifs": [lien.objectif_id for lien in bloc.objectifs],
        "seances": {str(s.id): s.rang_modele for s in _liees(session, bloc)},
        "changements": [
            c.model_dump(mode="json", exclude={"id", "utilisateur_id", "bloc_id"})
            for c in _changements(session, bloc)
        ],
    }


def _remplacer(
    session: Session, utilisateur: Utilisateur, lu: Suivi, fusion: Fusion, donnees: BlocImporte
) -> Bloc:
    bloc = lu.bloc
    assert bloc.id is not None and utilisateur.id is not None  # noqa: S101
    session.add(
        VersionBloc(utilisateur_id=utilisateur.id, bloc_id=bloc.id, instantane=_instantane(session, bloc))
    )
    for seance in _liees(session, bloc):
        if seance.rang_modele is not None:
            seance.rang_modele = fusion.places.get(seance.rang_modele)
            session.add(seance)
    for changement in _changements(session, bloc):
        if changement.rang in fusion.places:
            avant, changement.rang = changement.rang, fusion.places[changement.rang]
            if changement.contenu is not None and fusion.programme[changement.rang] != bloc.programme[avant]:
                # Le nouveau texte écrit autre chose pour ce jour : il l'emporte. Le jour choisi reste.
                changement.contenu = None
                if changement.du == changement.au:
                    session.delete(changement)
                    continue
            session.add(changement)
        else:
            session.delete(changement)  # sa séance n'existe plus ; la version d'avant le garde
    if donnees.debut is not None:
        # Avec des séances faites, le début ne peut que reculer : elles doivent rester dans le programme.
        bloc.debut = min(bloc.debut, donnees.debut) if lu.faites else donnees.debut
    if bloc.fin is not None and bloc.fin < vie_courante.aujourdhui():
        bloc.fin = None  # un bloc clos qu'on complète reprend
    bloc.nom, bloc.type, bloc.cycles = donnees.nom, donnees.type, donnees.cycles
    bloc.programme = fusion.programme
    session.add(bloc)
    return bloc


def derniere_version(session: Session, bloc: Bloc) -> VersionBloc | None:
    requete = select(VersionBloc).where(VersionBloc.bloc_id == bloc.id).order_by(col(VersionBloc.id).desc())
    return session.exec(requete).first()


def revenir(session: Session, utilisateur: Utilisateur, bloc: Bloc) -> None:
    """Remet le bloc comme avant son dernier remplacement. Les séances faites depuis restent."""
    version = derniere_version(session, bloc)
    if version is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Ce bloc n'a pas été remplacé : rien à remettre."
        )
    avant = version.instantane
    champs = avant["bloc"]
    bloc.nom, bloc.type, bloc.cycles = champs["nom"], champs["type"], champs["cycles"]
    bloc.programme = champs["programme"]
    bloc.debut = dt.date.fromisoformat(champs["debut"])
    bloc.fin = dt.date.fromisoformat(champs["fin"]) if champs["fin"] else None
    for seance in _liees(session, bloc):
        if str(seance.id) in avant["seances"]:
            seance.rang_modele = avant["seances"][str(seance.id)]
        else:
            # Faite depuis, sur le programme remplacé : l'appli la reconnaîtra d'après son contenu.
            seance.bloc_id = seance.rang_modele = None
        session.add(seance)
    for changement in _changements(session, bloc):
        session.delete(changement)
    session.flush()
    assert bloc.id is not None and utilisateur.id is not None  # noqa: S101
    for c in avant["changements"]:
        session.add(
            ChangementSeance.model_validate({**c, "utilisateur_id": utilisateur.id, "bloc_id": bloc.id})
        )
    gardes = [session.get(Objectif, i) for i in avant["objectifs"]]
    service_blocs.rattacher(session, bloc, [o for o in gardes if o is not None])
    session.delete(version)
    session.add(bloc)
    session.commit()
