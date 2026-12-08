"""La vitrine des succès."""

from fastapi import APIRouter, status
from sqlmodel import col, select

from app.core.authentification import UtilisateurDep
from app.core.base_de_donnees import SessionDep, en_utc
from app.models import SuccesObtenu
from app.moteurs import gabarit, niveaux
from app.moteurs import succes as moteur
from app.schemas.succes import GabaritLu, NiveauLu, RangLu, SuccesLu, Vitrine, Vus
from app.services import succes as service

routeur = APIRouter(prefix="/succes", tags=["succes"])


@routeur.get("")
def vitrine(utilisateur: UtilisateurDep, session: SessionDep) -> Vitrine:
    statistiques = service.actualiser(session, utilisateur)
    acquis = service.obtenus(session, utilisateur)
    lus: list[SuccesLu] = []
    for rang, succes in enumerate(moteur.catalogue()):
        ligne = acquis.get(succes.id)
        if ligne is None and succes.affichage == "secret":
            continue  # aucun emplacement : rien n'annonce qu'il existe
        cache = ligne is None and succes.affichage == "masque"
        montre_progression = ligne is None and succes.affichage == "visible"
        lus.append(
            SuccesLu(
                id=f"masque-{rang}" if cache else succes.id,
                nom="???" if cache else succes.nom,
                description="" if cache else succes.description,
                categorie=succes.categorie,
                rarete=succes.rarete,
                affichage=succes.affichage,
                marque="?" if cache else succes.marque,
                obtenu_le=en_utc(ligne.obtenu_le) if ligne else None,
                nouveau=ligne is not None and not ligne.vu,
                valeur=round(statistiques.get(succes.stat, 0), 2) if montre_progression else None,
                seuil=succes.seuil if montre_progression else None,
            )
        )
    experience = int(statistiques.get("xp_activite", 0)) + niveaux.experience_des_succes(
        s for s in moteur.catalogue() if s.id in acquis
    )
    poids = statistiques.get("poids_actuel_kg")
    corps = gabarit.gabarit(poids, utilisateur.taille_cm) if poids and utilisateur.taille_cm else None
    return Vitrine(
        gabarit=GabaritLu.model_validate(corps, from_attributes=True) if corps else None,
        succes=lus,
        obtenus=sum(1 for s in lus if s.obtenu_le),
        total=len(lus),
        niveau=NiveauLu.model_validate(niveaux.niveau_de(experience), from_attributes=True),
        rangs=[
            RangLu.model_validate(r, from_attributes=True)
            for r in niveaux.rangs(statistiques, reperes_femmes=utilisateur.reperes_femmes)
        ],
    )


@routeur.post("/vus", status_code=status.HTTP_204_NO_CONTENT)
def marquer_vus(vus: Vus, utilisateur: UtilisateurDep, session: SessionDep) -> None:
    lignes = session.exec(
        select(SuccesObtenu).where(
            SuccesObtenu.utilisateur_id == utilisateur.id, col(SuccesObtenu.succes_id).in_(vus.ids)
        )
    ).all()
    for ligne in lignes:
        ligne.vu = True
        session.add(ligne)
    session.commit()
