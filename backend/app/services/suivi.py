"""Relie ce qui a été fait à ce que les programmes prévoyaient, et adapte la suite.

Rien n'est écrit en base : tout est recalculé à la lecture. Corriger une séance corrige donc aussitôt la
suite du programme (docs/recherche/adaptation-du-programme.md).
"""

import datetime as dt
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from sqlmodel import Session, col, select

from app.models import Bloc, ChangementSeance, Exercice, Objectif, Seance, Serie, Utilisateur
from app.moteurs import adaptation, fatigue, poids, rattachement, seances, sommeil
from app.moteurs.adaptation import Demande, Mesure, SeanceFaite, Suite
from app.moteurs.autoregulation import baisse_apres_coupure, charger_regles, kg, phrase_coupure
from app.moteurs.rattachement import Attendue, mouvement
from app.moteurs.rpe import arrondir, e1rm_seance
from app.schemas.blocs import ExerciceDuProgramme, SeanceDuProgramme
from app.schemas.objectifs import CalculMax, MesureMax, RevisionObjectif
from app.schemas.streetlifting import SeanceReconnue
from app.services import streetlifting as service
from app.services import vie_courante
from app.services.programme import enrichir, modifier, noms_par_slug

# --- Quelle séance faite correspond à quelle séance prévue -----------------------------


@dataclass
class Suivi:
    """Où en est un programme."""

    bloc: Bloc
    modeles: list[SeanceDuProgramme]
    faites: dict[int, Seance] = field(default_factory=dict)  # position dans la suite → séance
    prochaine: int | None = None  # position de la séance à faire ; None : programme fini
    # Les séances décalées ou abandonnées (`modeles` porte déjà leur nouvelle date).
    changements: dict[int, ChangementSeance] = field(default_factory=dict)  # rang → l'état actuel
    journal: dict[int, list[ChangementSeance]] = field(
        default_factory=dict
    )  # rang → tout, annulations comprises
    dates_ecrites: list[tuple[dt.date | None, dt.date | None]] = field(default_factory=list)
    # Les séances dont on a changé les exercices pour ce jour-là : leurs charges sont celles qu'on a voulues.
    modifiees: set[int] = field(default_factory=set)

    @property
    def rang(self) -> int | None:
        return None if self.prochaine is None else self.prochaine % len(self.modeles)

    @property
    def rangs_faits(self) -> set[int]:
        return {position % len(self.modeles) for position in self.faites}

    @property
    def debut(self) -> dt.date:
        """Le premier jour du programme : plus tôt que prévu si une séance a été avancée avant."""
        return min([self.bloc.debut, *(c.au for c in self.changements.values() if c.au is not None)])

    @property
    def abandonnees(self) -> set[int]:
        return {rang for rang, c in self.changements.items() if c.action == "abandonner"}

    @property
    def retirees(self) -> set[int]:
        """Abandonnées, et qu'on ne veut plus voir sur le calendrier."""
        return {rang for rang, c in self.changements.items() if c.retiree}

    def en_retard(self, jour: dt.date) -> list[int]:
        """Les séances passées, ni faites ni abandonnées : elles attendent une décision."""
        if self.bloc.fin is not None and self.bloc.fin < jour:
            return []
        return [
            rang
            for rang, m in enumerate(self.modeles)
            if (quand := m.date_fin or m.date) is not None
            and quand < jour
            and rang not in self.rangs_faits
            and rang not in self.abandonnees
        ]


def _appliquer(lu: Suivi, journal: list[ChangementSeance], noms: dict[str, str]) -> None:
    """Chaque séance à son nouveau jour, avec ce qu'on a choisi d'y faire. Le programme reste intact."""
    lu.dates_ecrites = [(m.date, m.date_fin) for m in lu.modeles]
    contenus: dict[int, dict[str, Any]] = {}
    for c in journal:
        if c.rang >= len(lu.modeles):
            continue
        lu.journal.setdefault(c.rang, []).append(c)
        if c.annule_le is None:
            lu.changements[c.rang] = c
            if c.contenu is not None:
                contenus[c.rang] = c.contenu
    for rang, c in lu.changements.items():
        date = c.au or c.du  # abandonnée : elle reste montrée là où elle était
        # Remise à sa place d'origine, elle retrouve aussi sa plage (« 14 au 20 »).
        fin = lu.dates_ecrites[rang][1] if date == lu.dates_ecrites[rang][0] else None
        lu.modeles[rang] = lu.modeles[rang].model_copy(update={"date": date, "date_fin": fin})
    for rang, contenu in contenus.items():
        lu.modeles[rang] = modifier(lu.modeles[rang], contenu, noms)
        lu.modifiees.add(rang)


def _ligne_principale(modele: SeanceDuProgramme) -> ExerciceDuProgramme | None:
    """Ce à quoi la séance se reconnaît : un maintien seulement s'il n'y a rien d'autre."""
    travail = [e for e in modele.exercices if not e.echauffement]
    return next((e for e in travail if e.methode != service.MAINTIEN), travail[0] if travail else None)


def _genre(ligne: ExerciceDuProgramme, modele: SeanceDuProgramme) -> str:
    charge = 0.0 if ligne.charge_kg is None and modele.type_seance == "poids_de_corps" else ligne.charge_kg
    return rattachement.genre(
        seances.Ligne(ligne.exercice, "", ligne.reps, charge=charge, methode=ligne.methode)
    )


def _attendues(lu: Suivi) -> list[Attendue]:
    bloc, modeles, abandonnees = lu.bloc, lu.modeles, lu.abandonnees
    suite = []
    for position in range(len(modeles) * bloc.cycles):
        modele = modeles[position % len(modeles)]
        ligne = _ligne_principale(modele)
        date = modele.date if position < len(modeles) else None  # les dates sont celles du premier cycle
        suite.append(
            Attendue(
                position=position,
                rang=position % len(modeles),
                debut=date,
                fin=modele.date_fin if date else None,
                mouvement=mouvement(ligne.exercice) if ligne else None,
                genre=_genre(ligne, modele) if ligne else None,
                reps=ligne.reps if ligne and ligne.methode != service.MAINTIEN else 0,
                abandonnee=position in abandonnees,
            )
        )
    return suite


def _de_travail(seance: Seance) -> list[Serie]:
    return [s for s in seance.series if s.type_serie == service.TRAVAIL]


def _genre_fait(serie: Serie, slug: str) -> str:
    return rattachement.genre(
        seances.Ligne(slug, "", serie.reps, charge=serie.lest_kg, methode=serie.methode)
    )


def suivis(session: Session, utilisateur: Utilisateur, jour: dt.date) -> dict[int, Suivi]:
    """L'avancement de chaque programme. Une séance n'est reconnue que par un seul, le plus récent d'abord."""
    blocs = session.exec(
        select(Bloc)
        .where(Bloc.utilisateur_id == utilisateur.id)
        .order_by(col(Bloc.debut).desc(), col(Bloc.id).desc())
    ).all()
    if not blocs:
        return {}
    assert utilisateur.id is not None  # noqa: S101
    noms = noms_par_slug(session, utilisateur.id)
    slugs = {i: e.slug for i, e in service.exercices_par_id(session, utilisateur).items()}
    toutes = {s.id: s for s in service.seances(session, utilisateur) if s.id is not None}
    libres = {cle: s for cle, s in toutes.items() if s.bloc_id is None and not s.hors_programme}
    marge = dt.timedelta(days=adaptation.charger_regles().tolerance_jours)

    journal: dict[int, list[ChangementSeance]] = {}
    for changement in session.exec(
        select(ChangementSeance)
        .where(ChangementSeance.utilisateur_id == utilisateur.id)
        .order_by(col(ChangementSeance.id))
    ).all():
        journal.setdefault(changement.bloc_id, []).append(changement)

    def faite(cle: int, s: Seance) -> rattachement.Faite:
        lignes = tuple(
            (mouvement(slugs[x.exercice_id]), _genre_fait(x, slugs[x.exercice_id]), x.reps)
            for x in _de_travail(s)
        )
        return rattachement.Faite(cle, s.date, lignes)

    resultat: dict[int, Suivi] = {}
    suites: dict[int, list[Attendue]] = {}
    for bloc in blocs:
        assert bloc.id is not None  # noqa: S101
        lu = Suivi(bloc, [enrichir(s, bloc.debut, noms) for s in bloc.programme])
        _appliquer(lu, journal.get(bloc.id, []), noms)
        attendues = _attendues(lu)
        prises = rattachement.attribuer(
            attendues,
            {cle: s.rang_modele for cle, s in toutes.items() if s.bloc_id == bloc.id},
            [
                faite(cle, s)
                for cle, s in libres.items()
                if lu.debut - marge <= s.date and (bloc.fin is None or s.date <= bloc.fin)
            ],
        )
        for cle, position in prises.items():
            lu.faites[position] = toutes[cle]
            libres.pop(cle, None)
        resultat[bloc.id], suites[bloc.id] = lu, attendues
    # Deux programmes le même jour, faits en une séance : elle compte aussi pour l'autre.
    restes = {
        s.id: rattachement.reste(faite(s.id, s), suites[bloc_id][position])
        for bloc_id, lu in resultat.items()
        for position, s in lu.faites.items()
        if s.id is not None and not s.hors_programme
    }
    for bloc_id, lu in resultat.items():
        siennes = {s.id for s in lu.faites.values()}
        autres = [f for cle, f in restes.items() if cle not in siennes]
        for cle, position in rattachement.communes(suites[bloc_id], lu.faites, autres).items():
            lu.faites[position] = toutes[cle]
        lu.prochaine = rattachement.prochaine(suites[bloc_id], lu.faites, jour)
    return resultat


def seances_reconnues(session: Session, utilisateur: Utilisateur, jour: dt.date) -> dict[int, SeanceReconnue]:
    """Pour chaque séance faite, celle du programme à laquelle elle correspond."""
    reconnues = {}
    for bloc_id, suivi in suivis(session, utilisateur, jour).items():
        for position, seance in suivi.faites.items():
            rang = position % len(suivi.modeles)
            modele = suivi.modeles[rang]
            assert seance.id is not None  # noqa: S101
            if seance.id in reconnues and seance.bloc_id != bloc_id:
                continue  # comptée par deux programmes : on montre celui qu'on a choisi, sinon le plus récent
            reconnues[seance.id] = SeanceReconnue(
                bloc_id=bloc_id,
                bloc=suivi.bloc.nom,
                rang_modele=rang,
                titre=modele.titre or modele.nom,
                date=modele.date,
                date_fin=modele.date_fin,
                automatique=seance.bloc_id is None,
            )
    return reconnues


# --- La forme du jour ------------------------------------------------------------------


def forme_du_jour(
    session: Session, utilisateur: Utilisateur, instant: dt.datetime
) -> tuple[fatigue.EtatMusculaire, float | None]:
    """État de chaque muscle et sommeil de la nuit, à cet instant."""
    donnees = vie_courante.donnees(session, utilisateur, instant)
    nuit = sommeil.tendance(donnees.nuits, instant.date()).derniere_nuit
    return vie_courante.etat_musculaire(donnees, instant), nuit.heures if nuit else None


def _attenuante(
    session: Session, utilisateur: Utilisateur, slug: str, faites: dict[dt.date, Seance]
) -> Callable[[dt.date], str | None]:
    """Ce qui explique une séance dure : la nuit, le ressenti, la récupération. Une seule raison suffit."""
    regles = adaptation.charger_regles()

    def chercher(date: dt.date) -> str | None:
        midi = dt.datetime.combine(date, dt.time(12), vie_courante.PARIS)  # avant la séance elle-même
        etat, heures = forme_du_jour(session, utilisateur, midi)
        if heures is not None and heures < regles.sommeil_h:
            return f"après une nuit de {f'{heures:g}'.replace('.', ',')} h"
        ressenti = faites[date].ressenti
        if ressenti is not None and ressenti <= regles.ressenti:
            return f"un jour sans ({ressenti}/10 de ressenti)"
        if fatigue.restant_pour(etat, slug)[0] > regles.recuperation_h:
            return "sans récupération complète"
        return None

    return chercher


# --- La suite adaptée ------------------------------------------------------------------


@dataclass(frozen=True)
class SuiteDuMouvement:
    suite: Suite
    repos_jours: int | None  # depuis la dernière séance sur ce mouvement
    nom: str = ""

    @property
    def coupure(self) -> float:
        return baisse_apres_coupure(self.repos_jours)

    def facteur(self, reprise: bool) -> float:
        """`reprise` : la première séance du mouvement après la coupure. La plus forte baisse l'emporte."""
        return min(self.suite.facteur, 1 - self.coupure) if reprise else self.suite.facteur

    def raison(self, reprise: bool) -> str | None:
        if reprise and self.coupure and 1 - self.coupure < self.suite.facteur:
            assert self.repos_jours is not None  # noqa: S101
            return phrase_coupure(self.repos_jours, self.coupure)
        return adaptation.expliquer(self.suite)


def _demande(
    serie: Serie, lignes: list[tuple[str, ExerciceDuProgramme]], slug: str, bloc: Bloc
) -> Demande | None:
    """Ce que le programme demandait pour cette série : la ligne du même genre, la plus proche."""
    genre = _genre_fait(serie, slug)
    comparables = [ligne for g, ligne in lignes if g == genre]
    if not comparables:
        return None
    ligne = min(
        comparables, key=lambda e: (abs(e.reps - serie.reps), abs((e.charge_kg or 0) - serie.lest_kg))
    )
    rpe = ligne.rpe_cible or charger_regles().rpe_par_defaut(bloc.type, ligne.reps)  # type: ignore[arg-type]
    if ligne.charge_kg is not None:
        return Demande(ligne.reps, rpe, ligne.charge_kg)
    if serie.lest_prevu_kg is not None:
        # Le programme laisse la charge à l'appli : on compare à celle qu'elle avait proposée.
        return Demande(serie.reps_prevues or ligne.reps, serie.rpe_cible or rpe, serie.lest_prevu_kg, True)
    return None


def adapter(
    session: Session, utilisateur: Utilisateur, suivi: Suivi, jour: dt.date
) -> dict[str, SuiteDuMouvement]:
    """Pour chaque mouvement du programme, ce que les séances faites changent à la suite."""
    catalogue = service.exercices_par_id(session, utilisateur)
    pesees = service.pesees(session, utilisateur)
    toutes = service.seances(session, utilisateur, fin=jour)
    prevues = sorted(
        ((s.date, position, s) for position, s in suivi.faites.items() if s.date <= jour), key=lambda x: x[:2]
    )
    resultat = {}
    slugs = dict.fromkeys(e.exercice for m in suivi.modeles for e in m.exercices)
    par_slug = {e.slug: e for e in catalogue.values()}
    for cle in dict.fromkeys(mouvement(s) for s in slugs):
        exercice = par_slug.get(cle)
        if exercice is None or exercice.categorie != "principal":
            continue
        dates = sorted(
            {s.date for s in toutes if any(mouvement(catalogue[x.exercice_id].slug) == cle for x in s.series)}
        )
        faites = []
        for date, position, seance in prevues:
            modele = suivi.modeles[position % len(suivi.modeles)]
            # Au poids du corps, il n'y a pas de charge à juger ni à changer.
            lignes = [
                (_genre(e, modele), e)
                for e in modele.exercices
                if mouvement(e.exercice) == cle
                and not e.echauffement
                and e.charge_kg != 0
                and e.methode != service.MAINTIEN  # des secondes ne se jugent pas comme des répétitions
            ]
            pdc = service.poids_pris_en_compte(exercice.charge_externe, poids.poids_a_la_date(pesees, date))
            if not lignes or pdc is None:
                continue
            series = tuple(
                (service.serie_moteur(x), demande)
                for x in _de_travail(seance)
                if mouvement(catalogue[x.exercice_id].slug) == cle
                and x.menton != "non"
                and (demande := _demande(x, lignes, catalogue[x.exercice_id].slug, suivi.bloc)) is not None
            )
            avant = [d for d in dates if d < date]
            faites.append(SeanceFaite(date, pdc, series, (date - avant[-1]).days if avant else None))
        par_date = {date: s for date, _, s in prevues}
        suite = adaptation.suivre(faites, cle, _attenuante(session, utilisateur, cle, par_date))
        resultat[cle] = SuiteDuMouvement(suite, (jour - dates[-1]).days if dates else None, exercice.nom)
    return resultat


def suites_pour(lu: Suivi, rang: int, suites: dict[str, SuiteDuMouvement]) -> dict[str, SuiteDuMouvement]:
    """Une charge que tu as choisie toi-même pour ce jour-là n'est pas retouchée."""
    return {} if rang in lu.modifiees else suites


@dataclass(frozen=True)
class ChargeAdaptee:
    kg: float
    ecrite_kg: float | None  # None : inchangée
    raisons: tuple[str, ...] = ()


def charge_adaptee(
    ligne: ExerciceDuProgramme,
    suites: dict[str, SuiteDuMouvement],
    poids_kg: float | None,
    *,
    reprise: bool = False,
    baisse_du_jour: float = 0.0,
    raison_du_jour: str | None = None,
) -> ChargeAdaptee | None:
    """La charge à mettre pour cette ligne ; None si le programme n'en écrit pas."""
    ecrite = ligne.charge_kg
    if ecrite is None:
        return None
    m = suites.get(mouvement(ligne.exercice))
    if m is None or ecrite == 0 or poids_kg is None:
        return ChargeAdaptee(ecrite, None)
    facteur = m.facteur(reprise) * (1 - baisse_du_jour)
    charge = adaptation.adapter_charge(ecrite, poids_kg, facteur, charger_regles().pas_de_lest_kg)
    raisons = [r for r in (m.raison(reprise), raison_du_jour if baisse_du_jour else None) if r is not None]
    if charge == ecrite:
        surveillance = adaptation.expliquer_surveillance(m.suite)
        return ChargeAdaptee(ecrite, None, (surveillance,) if surveillance else ())
    return ChargeAdaptee(charge, ecrite, tuple(raisons))


def phrases(suites: dict[str, SuiteDuMouvement]) -> list[str]:
    """Ce qui change, ou ce qui est surveillé, mouvement par mouvement."""
    return [
        f"{m.nom} : {phrase[0].lower()}{phrase[1:]}"
        for m in suites.values()
        if (phrase := m.raison(reprise=True) or adaptation.expliquer_surveillance(m.suite))
    ]


# --- L'objectif ------------------------------------------------------------------------


def _mesures(
    session: Session, utilisateur: Utilisateur, exercice: Exercice, jour: dt.date
) -> tuple[list[Mesure], list[Mesure], dict[dt.date, float]]:
    """Les max estimés séance par séance, ce que prouvent les clusters durs, et le poids compté par jour."""
    assert exercice.id is not None  # noqa: S101
    regles = adaptation.charger_regles()
    mesures, clusters, corps = [], [], {}
    for p in service.performances(session, utilisateur, exercice.id, avant=jour):
        corps[p.date] = p.poids_du_corps_kg
        if (total := e1rm_seance(list(p.series), p.poids_du_corps_kg, exercice.slug)) is not None:
            mesures.append(Mesure(p.date, total))
        durs = [
            c
            for s in p.series
            if (c := adaptation.capacite_cluster(s, p.poids_du_corps_kg, exercice.slug, regles)) is not None
        ]
        if durs:
            clusters.append(Mesure(p.date, min(durs)))
    return mesures, clusters, corps


def calcul_du_max(
    session: Session, utilisateur: Utilisateur, objectif: Objectif, exercice: Exercice, jour: dt.date
) -> CalculMax | None:
    """Les chiffres qui décrivent le même mouvement (Analyse, progression, niveau), et d'où vient chacun."""
    mesures, clusters, corps = _mesures(session, utilisateur, exercice, jour)
    pdc = service.poids_pris_en_compte(
        exercice.charge_externe, poids.poids_a_la_date(service.pesees(session, utilisateur), jour)
    )
    if not mesures or pdc is None:
        return None

    def lue(m: Mesure) -> MesureMax:
        return MesureMax(date=m.date, max_kg=round(m.total_kg - corps[m.date], 1))

    recentes = [m for m in mesures if m.date > jour - dt.timedelta(weeks=4)] or [mesures[-1]]
    niveau = adaptation.niveau_actuel(mesures, clusters, jour)
    return CalculMax(
        meilleure=max(map(lue, recentes), key=lambda m: m.max_kg),
        compte_depuis=objectif.depart_le if objectif.depart_kg is not None else None,
        niveau_kg=None if niveau is None else max(0.0, round(niveau.total_kg - pdc, 1)),
        niveau_mesures=[] if niveau is None else [lue(m) for m in niveau.mesures],
        niveau_plafond=lue(niveau.plafond) if niveau and niveau.plafond else None,
    )


def reviser_objectif(
    session: Session,
    utilisateur: Utilisateur,
    objectif: Objectif,
    exercice: Exercice,
    blocs: list[Bloc],
    jour: dt.date,
) -> RevisionObjectif | None:
    """La cible revue par la tendance du programme qui la vise, ou None si elle tient."""
    if objectif.statut != "en_cours" or not blocs:
        return None
    tous = suivis(session, utilisateur, jour)
    recents = sorted((b for b in blocs if b.debut <= jour), key=lambda b: (b.debut, b.id or 0), reverse=True)
    if not recents:
        return None
    m = adapter(session, utilisateur, tous[recents[0].id or 0], jour).get(mouvement(exercice.slug))
    decision = m.suite.decision if m else None
    pdc = service.poids_pris_en_compte(
        exercice.charge_externe, poids.poids_a_la_date(service.pesees(session, utilisateur), jour)
    )
    if decision is None or pdc is None or m is None or m.suite.facteur == 1:
        return None
    mesures, clusters, _ = _mesures(session, utilisateur, exercice, jour)
    revision = adaptation.reviser(
        pdc + objectif.valeur_cible_kg,
        "baisse" if m.suite.facteur < 1 else "hausse",
        mesures,
        clusters,
        jour,
        objectif.date_cible,
    )
    if revision is None:
        return None
    pas = charger_regles().pas_de_lest_kg
    cible = max(0.0, arrondir(revision.cible_total_kg - pdc, pas))
    niveau = max(0.0, round(revision.niveau_total_kg - pdc, 1))
    if cible == objectif.valeur_cible_kg:
        return None
    signe = "" if exercice.charge_externe else "+"
    jours = (objectif.date_cible - jour).days
    reste = f"il reste {jours} jour{'s' if jours > 1 else ''}" if jours else "c'est aujourd'hui"
    effort = "dures" if decision.sens == "baisse" else "faciles"
    # Après une remontée partielle, les dernières séances ne sont plus ce qui explique la baisse.
    cause = (
        f"{len(decision.dates)} séances plus {effort} que prévu : " if decision.sens == revision.sens else ""
    )
    raison = f"{cause}ton niveau actuel est estimé à {signe}{kg(niveau)}, et {reste}"
    return RevisionObjectif(
        cible_kg=cible, niveau_kg=niveau, sens=revision.sens, raison=raison[0].upper() + raison[1:]
    )
