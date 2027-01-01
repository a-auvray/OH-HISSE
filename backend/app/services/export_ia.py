"""Les blocs en cours au format d'import, et le message qui les confie à une IA.

Le JSON se relit tel quel : importé sans changement, tous ses blocs sont reconnus « identiques ».
"""

import datetime as dt
import json
from collections import Counter
from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import BaseModel, ConfigDict, Field
from sqlmodel import Session, col, select

from app import moteurs
from app.models import Objectif, Periode, Seance, Serie, Utilisateur
from app.moteurs.autoregulation import kg
from app.schemas.blocs import BlocImporte, BlocsPourIA, SeanceDuProgramme
from app.services import streetlifting, suivi
from app.services.suivi import Suivi

FICHIER_MESSAGE = Path(moteurs.__file__).parent / "regles" / "message_ia.md"
RECENT_JOURS = 60  # un bloc fini depuis peu aide à construire le suivant


class BlocDuFichier(BlocImporte):
    id: int | None = Field(
        default=None, description="Le numéro donné par l'application ; absent d'un bloc neuf"
    )


class FichierDeBlocs(BaseModel):
    """Le fichier que l'application exporte et relit : tous les blocs à la fois."""

    model_config = ConfigDict(title="Blocs d'entraînement Oh Hisse !")

    blocs: list[BlocDuFichier] = Field(min_length=1)


def schema() -> dict[str, Any]:
    """Le schéma JSON du fichier (publié dans docs/import/schema-blocs.json)."""
    return {"$schema": "https://json-schema.org/draft/2020-12/schema", **FichierDeBlocs.model_json_schema()}


@lru_cache
def _modele_du_message() -> str:
    return FICHIER_MESSAGE.read_text(encoding="utf-8")


def _sans_vide(valeurs: dict[str, Any]) -> dict[str, Any]:
    return {c: v for c, v in valeurs.items() if v is not None and v != [] and v is not False}


def _fait(seance: Seance, noms: dict[int, str]) -> str:
    """« Traction lestée 3×3 à 30 kg (pronation, cluster), RPE 9, menton 2 oui 1 limite » : ce que l'IA doit
    savoir de la séance faite. Un maintien s'y lit en secondes : « 1×17 s à 15 kg (pronation, maintien) »."""
    groupes: dict[tuple[int, str, float, str], list[Serie]] = {}
    for s in seance.series:
        if s.type_serie == streetlifting.TRAVAIL:
            quoi = f"{s.duree_s} s" if s.methode == streetlifting.MAINTIEN else str(s.reps)
            pause = f"{s.methode or 'pause'} {s.pause_s} s" if s.pause_s else s.methode
            details = ", ".join(d for d in (s.prise, pause) if d)
            groupes.setdefault((s.exercice_id, quoi, s.lest_kg, details), []).append(s)
    morceaux = []
    for (exercice_id, quoi, charge, details), series in groupes.items():
        notes = [s.rpe for s in series if s.rpe is not None]
        mentons = Counter(s.menton for s in series if s.menton)
        menton = " ".join(f"{mentons[m]} {m}" for m in ("oui", "limite", "non") if mentons[m])
        morceaux.append(
            f"{noms[exercice_id]} {len(series)}×{quoi} à {kg(charge)}"
            + (f" ({details})" if details else "")
            + (f", RPE {max(notes):g}" if notes else "")
            + (f", menton {menton}" if menton else "")
        )
    return " ; ".join(morceaux)


def _seance(lu: Suivi, rang: int, modele: SeanceDuProgramme, noms: dict[int, str]) -> dict[str, Any]:
    brut = _sans_vide(modele.model_dump(mode="json", exclude={"titre", "exercices", "renfo"}))
    if brut.get("consigne") == brut["nom"]:
        del brut["consigne"]  # déjà dans le nom : elle en sera relue
    brut["exercices"] = [_sans_vide(e.model_dump(mode="json")) for e in modele.exercices]
    if modele.renfo:
        brut["renfo"] = [_sans_vide(r.model_dump(mode="json")) for r in modele.renfo]
    faites = [s for p, s in sorted(lu.faites.items()) if p % len(lu.modeles) == rang]
    if faites:
        brut["faite_le"] = faites[-1].date.isoformat()
        brut["fait"] = _fait(faites[-1], noms)
    elif rang in lu.abandonnees:
        brut["abandonnee"] = True
    return brut


def _recent(lu: Suivi, jour: dt.date) -> bool:
    dates = [m.date for m in lu.modeles if m.date] + [s.date for s in lu.faites.values()]
    fin = lu.bloc.fin or (max(dates) if lu.prochaine is None and dates else None)
    return fin is None or fin >= jour - dt.timedelta(days=RECENT_JOURS)


def contenu(session: Session, utilisateur: Utilisateur, jour: dt.date) -> dict[str, Any]:
    catalogue = streetlifting.exercices_par_id(session, utilisateur)
    noms = {i: e.nom for i, e in catalogue.items()}
    blocs = []
    for lu in suivi.suivis(session, utilisateur, jour).values():
        if not _recent(lu, jour):
            continue
        objectifs = [session.get(Objectif, lien.objectif_id) for lien in lu.bloc.objectifs]
        blocs.append(
            {
                "id": lu.bloc.id,
                "nom": lu.bloc.nom,
                "type": lu.bloc.type,
                "cycles": lu.bloc.cycles,
                "debut": lu.bloc.debut.isoformat(),
                "objectifs": [
                    {
                        "titre": o.titre,
                        "exercice": catalogue[o.exercice_id].slug,
                        "valeur_cible_kg": o.valeur_cible_kg,
                        "date_cible": o.date_cible.isoformat(),
                    }
                    for o in objectifs
                    if o is not None
                ],
                "seances": [_seance(lu, r, m, noms) for r, m in enumerate(lu.modeles)],
            }
        )
    return {"blocs": blocs}


def _ecrire(valeur: dict[str, Any]) -> str:
    """Une ligne par exercice : lisible, et deux fois plus court qu'un JSON entièrement déplié."""
    texte = json.dumps(valeur, ensure_ascii=False, indent=2)
    sortie: list[str] = []
    courant: list[str] | None = None
    for ligne in texte.splitlines():
        nue = ligne.strip()
        if courant is None and nue == "{" and len(ligne) - len(nue) >= 10:
            courant = [ligne]
        elif courant is not None:
            courant.append(nue)
            if nue in ("}", "},"):
                sortie.append(courant[0] + " " + " ".join(courant[1:]))
                courant = None
        else:
            sortie.append(ligne)
    return "\n".join(sortie)


def _periodes(session: Session, utilisateur: Utilisateur, jour: dt.date) -> str:
    """Les jours coloriés du calendrier, récents ou à venir : un voyage sans salle change le programme."""
    lignes = session.exec(
        select(Periode)
        .where(
            Periode.utilisateur_id == utilisateur.id,
            col(Periode.fin) >= jour - dt.timedelta(days=RECENT_JOURS),
        )
        .order_by(col(Periode.debut))
    ).all()
    return (
        "\n".join(f"- Du {p.debut:%d/%m/%Y} au {p.fin:%d/%m/%Y} : {p.libelle}" for p in lignes) or "Aucune."
    )


def pour_ia(session: Session, utilisateur: Utilisateur, jour: dt.date) -> BlocsPourIA:
    texte = _ecrire(contenu(session, utilisateur, jour))
    exercices = ", ".join(e.slug for e in streetlifting.exercices_accessibles(session, utilisateur))
    message = (
        _modele_du_message()
        .replace("{{JOUR}}", f"{jour:%d/%m/%Y}")
        .replace("{{EXERCICES}}", exercices)
        .replace("{{JSON}}", texte)
        .replace("{{PERIODES}}", _periodes(session, utilisateur, jour))
    )
    return BlocsPourIA(message=message, contenu=texte)
