"""Lire un programme enregistré : dates, types, charges et titres de ses séances."""

import datetime as dt
from typing import Any

from sqlmodel import Session, col, or_, select

from app.models import Exercice
from app.moteurs import seances as titres
from app.schemas.blocs import ExerciceDuProgramme, SeanceDuProgramme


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


def _lignes_de_titre(exercices: list[ExerciceDuProgramme], noms: dict[str, str]) -> list[titres.Ligne]:
    return [
        titres.Ligne(
            e.exercice,
            noms.get(e.exercice, e.exercice),
            e.reps,
            series=e.series_min,
            series_max=e.series_max,
            charge=e.charge_kg,
            methode=e.methode,
            montee=e.echauffement,
            duree_s=e.duree_s,
        )
        for e in exercices
    ]


def modifier(modele: SeanceDuProgramme, contenu: dict[str, Any], noms: dict[str, str]) -> SeanceDuProgramme:
    """La séance du programme avec d'autres exercices, pour ce jour-là seulement.

    Le contenu dit tout : rien n'est relu dans le nom de la séance, une charge vide reste vide.
    """
    voulue = SeanceDuProgramme.model_validate({"nom": modele.nom, **contenu})
    avant, apres = _lignes_de_titre(modele.exercices, noms), _lignes_de_titre(voulue.exercices, noms)
    renfo = [noms.get(r.exercice, r.exercice) for r in voulue.renfo if not r.echauffement]
    # Le type annoncé par le programme tient tant que le travail reste du même genre.
    type_seance = modele.type_seance
    if type_seance == "test":
        garde = any(e.reps == 1 and not e.echauffement for e in voulue.exercices)
    else:
        garde = titres.resumer(avant).type_seance == titres.resumer(apres, renfo=renfo).type_seance
    resume = titres.resumer(apres, type_impose=type_seance if garde else None, renfo=renfo)
    return modele.model_copy(
        update={
            "exercices": voulue.exercices,
            "renfo": voulue.renfo,
            "type_seance": resume.type_seance,
            "titre": resume.titre,
        }
    )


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
    # L'échauffement déclaré n'a ni la charge ni la méthode que le texte donne au travail.
    declares = [ligne for ligne in lignes if ligne.echauffement and lignes is modele.exercices]
    travail = [ligne for ligne in lignes if not any(ligne is d for d in declares)]
    rangs = {id(ligne): rang for rang, ligne in enumerate(travail)}
    # Une ligne qui porte déjà la méthode : le programme la précise, le nom de la séance ne l'étend pas.
    methode_lue = None if any(e.methode == lue.methode for e in lignes) else lue.methode
    exercices = []
    for ligne in lignes:
        rang = rangs.get(id(ligne))
        charge = ligne.charge_kg
        # Les charges de la consigne vont aux lignes dans l'ordre ; « sans lest » vaut pour toutes.
        if charge is None:
            if rang is not None and rang < len(lue.charges):
                charge = lue.charges[rang]
            elif lue.charge == 0:
                charge = 0.0
        # « 3 clusters de 3×1, puis 1 single » : la méthode écrite ne touche pas les lignes à 1 répétition.
        methode = ligne.methode or (methode_lue if ligne.reps > 1 and rang is not None else None)
        exercices.append(ligne.model_copy(update={"charge_kg": charge, "methode": methode}))
    resume = titres.resumer(
        _lignes_de_titre(exercices, noms),
        type_impose=type_seance,
        renfo=[noms.get(r.exercice, r.exercice) for r in modele.renfo if not r.echauffement],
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


def noms_par_slug(session: Session, utilisateur_id: int) -> dict[str, str]:
    requete = select(Exercice).where(
        or_(col(Exercice.utilisateur_id).is_(None), Exercice.utilisateur_id == utilisateur_id)
    )
    return {e.slug: e.nom for e in session.exec(requete).all()}
