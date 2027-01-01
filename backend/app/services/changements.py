"""Décaler, modifier, abandonner ou retirer une séance prévue, et annuler.

Le programme importé n'est jamais réécrit : chaque changement s'ajoute à un journal, et le dernier qui n'a
pas été annulé dit où en est la séance (appliqué dans `suivi.suivis`, d'où tout le reste se calcule).
"""

import datetime as dt
from typing import Any

from fastapi import HTTPException, status
from sqlmodel import Session

from app.models import ChangementSeance, Objectif, Utilisateur
from app.moteurs.autoregulation import charger_regles
from app.moteurs.fatigue import RenfoDose, SeanceDosee, SerieDosee, etat, restant_pour
from app.moteurs.rattachement import mouvement
from app.moteurs.recuperation import EtatRecuperation, consigne, regles_vie_courante
from app.schemas.blocs import (
    ChangementDemande,
    ChangementFait,
    ContenuVoulu,
    ExerciceDuProgramme,
    RenfoDuProgramme,
    SeanceDuProgramme,
    execution,
)
from app.services import streetlifting, suivi, vie_courante
from app.services.suivi import Suivi

HORIZON_JOURS = 7  # au-delà, une séance ne gêne plus la suivante


def _jour(date: dt.date) -> str:
    return f"{date.day}/{date.month}"


def _dose(modele: SeanceDuProgramme, date: dt.date, type_bloc: str) -> SeanceDosee:
    """La fatigue qu'une séance prévue laisserait, si elle est faite comme écrite."""
    regles = charger_regles()
    return SeanceDosee(
        date,
        tuple(
            SerieDosee(
                e.exercice,
                e.reps,
                e.rpe_cible if e.echauffement else e.rpe_cible or regles.rpe_par_defaut(type_bloc, e.reps),  # type: ignore[arg-type]
                lest_kg=e.charge_kg,
                montee=e.echauffement,
                prise=e.prise,
                duree_s=e.duree_s if e.methode == "maintien" else None,
            )
            for e in modele.exercices
            for _ in range(e.series_min)
        ),
        tuple(RenfoDose(r.exercice, r.series) for r in modele.renfo if not r.echauffement),
    )


def _pas_remis(
    modele: SeanceDuProgramme, donnees: vie_courante.Donnees, avant: list[SeanceDosee], date: dt.date
) -> tuple[float, str | None] | None:
    """Ce qui ne serait pas remis au début de la séance, `avant` une fois fait ; None : tout va bien."""
    recup = regles_vie_courante()["recuperation"]
    debut = dt.datetime.combine(date, dt.time(int(recup["heure_seance"])), vie_courante.PARIS)
    forme = etat([*donnees.dosees, *avant], donnees.sorties, donnees.nuits, debut - dt.timedelta(minutes=1))
    slugs = dict.fromkeys(e.exercice for e in modele.exercices if not e.echauffement)
    heures, muscle = max((restant_pour(forme, s) for s in slugs), key=lambda r: r[0], default=(0.0, None))
    return (heures, muscle) if consigne(EtatRecuperation(heures, heures, None)).raison else None


def _mouvements(modele: SeanceDuProgramme) -> set[str]:
    return {mouvement(e.exercice) for e in modele.exercices}


def _retard(pas_remis: tuple[float, str | None]) -> str:
    heures, muscle = pas_remis
    return f"{muscle.lower() if muscle else 'récupération'} : encore {heures:.0f} h"


def avertissements(
    session: Session, utilisateur: Utilisateur, tous: dict[int, Suivi], lu: Suivi, rang: int, au: dt.date
) -> list[str]:
    """Ce qu'il faut savoir avant de poser cette séance ce jour-là. Rien n'est interdit."""
    phrases = []
    modele = lu.modeles[rang]
    jour = vie_courante.aujourdhui()
    faites = streetlifting.seances(session, utilisateur, debut=au, fin=au)
    catalogue = streetlifting.exercices_par_id(session, utilisateur)
    phrases += [f"Tu as déjà fait « {streetlifting.resume(s, catalogue).titre} » ce jour-là" for s in faites]

    autres = [
        (m.date, s, r, m)
        for s in tous.values()
        if s.bloc.fin is None or s.bloc.fin >= jour
        for r, m in enumerate(s.modeles)
        if m.date is not None and m.date >= jour and (s is not lu or r != rang)
        if r not in s.rangs_faits and r not in s.abandonnees
    ]
    phrases += [f"« {m.titre} » est déjà prévue ce jour-là" for date, _, _, m in autres if date == au]

    donnees = vie_courante.donnees(session, utilisateur, vie_courante.maintenant())
    doses = [(date, _dose(m, date, s.bloc.type)) for date, s, _, m in autres]
    trop_tot = _pas_remis(modele, donnees, [d for date, d in doses if date < au], au)
    if trop_tot:
        phrases.append(f"Trop proche de la séance d'avant ({_retard(trop_tot)}) : elle serait allégée")
    deplacee = _dose(modele, au, lu.bloc.type)
    signalees = set()
    for date, _, _, m in sorted(autres, key=lambda a: a[0]):
        if not au < date <= au + dt.timedelta(days=HORIZON_JOURS):
            continue
        precedentes = [d for quand, d in doses if quand < date]
        apres = _pas_remis(m, donnees, [*precedentes, deplacee], date)
        if apres and not _pas_remis(m, donnees, precedentes, date):
            phrases.append(f"Trop proche de « {m.titre} » du {_jour(date)} ({_retard(apres)})")
            signalees.add(id(m))
    # Même quand le calcul ne voit pas de fatigue : coller une séance à une séance lourde se signale.
    for date, _, _, m in autres:
        if (
            abs((date - au).days) == 1
            and {"test", "force"} & {m.type_seance, modele.type_seance}
            and _mouvements(m) & _mouvements(modele)
            and id(m) not in signalees
        ):
            quand = "la veille" if date > au else "le lendemain"
            phrases.append(f"C'est {quand} de « {m.titre} », sur le même mouvement")

    # Dans son propre programme, l'ordre des séances a un sens.
    depuis = modele.date
    if depuis is not None and au > depuis:
        sautees = [
            m
            for date, s, _, m in autres
            if s is lu and depuis < date < au and m.type_seance in ("test", modele.type_seance)
        ]
        phrases += [f"Elle passerait après « {m.titre} », prévue ensuite dans ton programme" for m in sautees]
    if modele.type_seance == "test":
        for lien in lu.bloc.objectifs:
            objectif = session.get(Objectif, lien.objectif_id)
            if objectif and objectif.statut == "en_cours" and au > objectif.date_cible:
                phrases.append(
                    f"C'est après l'échéance de « {objectif.titre} » ({_jour(objectif.date_cible)})"
                )
    return list(dict.fromkeys(phrases))


def _contenu(
    session: Session, utilisateur: Utilisateur, voulu: ContenuVoulu | None, modele: SeanceDuProgramme
) -> dict[str, Any]:
    """Ce qu'on fera à la place, écrit comme une séance du programme."""
    if voulu is None:
        raise _refus("Dis ce que tu veux faire à la place.")
    catalogue = streetlifting.exercices_par_id(session, utilisateur)
    streetlifting.verifier_exercices(
        session,
        utilisateur,
        {e.exercice_id for e in voulu.exercices} | {r.exercice_id for r in voulu.renfo},
    )
    if any(catalogue[e.exercice_id].categorie == "renfo" for e in voulu.exercices):
        raise _refus("Un exercice de renfo se note en nombre de séries.")
    if any(catalogue[r.exercice_id].categorie != "renfo" for r in voulu.renfo):
        raise _refus("Cet exercice n'est pas du renfo : note ses séries et ses répétitions.")
    lignes = []
    for e in voulu.exercices:
        slug = catalogue[e.exercice_id].slug
        # Une ligne au nombre de séries inchangé garde la plage du programme (« 3 à 5 »).
        avant = next(
            (m for m in modele.exercices if (m.exercice, m.reps, m.series_min) == (slug, e.reps, e.series)),
            None,
        )
        lignes.append(
            ExerciceDuProgramme(
                **execution(e),
                exercice=slug,
                series=avant.series if avant else e.series,
                reps=e.reps,
                rpe_cible=e.rpe_cible,
                charge_kg=e.charge_kg,
                methode=e.methode,
                echauffement=e.echauffement,
            ).model_dump(mode="json")
        )
    if not any(e.echauffement for e in voulu.exercices):
        # L'échauffement du programme reste, sauf celui d'un mouvement travaillé qu'on vient de retirer.
        gardes = {ligne["exercice"] for ligne in lignes}
        retires = {m.exercice for m in modele.exercices if not m.echauffement} - gardes
        montee = [m for m in modele.exercices if m.echauffement and m.exercice not in retires]
        lignes = [m.model_dump(mode="json") for m in montee] + lignes
    # L'isolation garde les rappels du programme (répétitions, pause, repos), et son échauffement reste.
    ecrits = {r.exercice: r for r in modele.renfo if not r.echauffement}
    renfo = [r.model_dump(mode="json") for r in modele.renfo if r.echauffement]
    for voulue in voulu.renfo:
        slug = catalogue[voulue.exercice_id].slug
        ecrite = ecrits.get(slug) or RenfoDuProgramme(exercice=slug, series=voulue.series)
        renfo.append(ecrite.model_copy(update={"series": voulue.series}).model_dump(mode="json"))
    return {"exercices": lignes, "renfo": renfo}


def _refus(message: str) -> HTTPException:
    return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, message)


def changer(
    session: Session, utilisateur: Utilisateur, bloc_id: int, rang: int, demande: ChangementDemande
) -> ChangementFait:
    """Applique le changement, sauf s'il y a de quoi prévenir et que rien n'a encore été confirmé."""
    jour = vie_courante.aujourdhui()
    tous = suivi.suivis(session, utilisateur, jour)
    lu = tous[bloc_id]
    if not 0 <= rang < len(lu.modeles):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Séance introuvable dans ce programme.")
    modele = lu.modeles[rang]
    if demande.action == "annuler":
        dernier = lu.changements.get(rang)
        if dernier is None:
            raise _refus("Il n'y a rien à annuler pour cette séance.")
        dernier.annule_le = vie_courante.maintenant()
        session.add(dernier)
        session.commit()
        return ChangementFait(applique=True)

    if rang in lu.rangs_faits:
        raise _refus("Cette séance est déjà faite : change la séance faite, pas celle du programme.")
    if modele.date is None:
        raise _refus("Cette séance n'a pas de date : elle vient à son tour, rien à déplacer.")
    contenu = None
    au = demande.au if demande.action == "deplacer" else None
    if demande.action == "modifier":
        if lu.bloc.cycles > 1:
            raise _refus("Ce programme se répète : la changer ici la changerait à chaque tour.")
        contenu = _contenu(session, utilisateur, demande.contenu, modele)
        au = modele.date  # elle garde son jour
    if demande.action == "deplacer":
        if au is None or au < jour:
            raise _refus("Choisis aujourd'hui ou un jour à venir.")
        if lu.bloc.fin is not None and au > lu.bloc.fin:
            raise _refus(f"Ce programme se termine le {_jour(lu.bloc.fin)} : rouvre-le pour aller plus loin.")
        alertes = avertissements(session, utilisateur, tous, lu, rang, au)
        if alertes and not demande.confirme:
            return ChangementFait(applique=False, avertissements=alertes)
    assert utilisateur.id is not None  # noqa: S101
    session.add(
        ChangementSeance(
            utilisateur_id=utilisateur.id,
            bloc_id=bloc_id,
            rang=rang,
            # La base ne connaît que deux actions ; `retiree` et `contenu` disent le reste (blocs.action_du).
            action="abandonner" if au is None else "deplacer",
            du=modele.date,
            au=au,
            retiree=demande.action == "retirer",
            contenu=contenu,
        )
    )
    session.commit()
    return ChangementFait(applique=True)
