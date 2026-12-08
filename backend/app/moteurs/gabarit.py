"""Un titre d'après la taille et le poids : un clin d'œil, pas un avis médical.

Il part de l'indice de masse corporelle (poids ÷ taille²). Les catégories de l'OMS (moins de 18,5 :
insuffisance pondérale ; 25 et plus : surpoids ; 30 et plus : obésité) sont dites telles quelles ; les titres
et leurs bornes sont un choix de jeu. L'indice ne distingue pas le muscle de la graisse.
"""

from dataclasses import dataclass

# (à partir de cet indice, titre)
TITRES = (
    (0.0, "Poids plume"),
    (18.5, "Roseau"),
    (21.0, "Lame fine"),
    (23.0, "Bien gréé"),
    (25.0, "Costaud"),
    (27.5, "Colosse"),
    (30.0, "Titan"),
)


@dataclass(frozen=True)
class Gabarit:
    titre: str
    imc: float
    repere_oms: str
    prochain: str | None  # le titre au-dessus
    prochain_kg: float | None  # poids à partir duquel il commence


def _repere(imc: float) -> str:
    if imc < 18.5:
        return "sous la zone de référence"
    if imc < 25:
        return "dans la zone de référence"
    return "surpoids" if imc < 30 else "obésité"


def gabarit(poids_kg: float, taille_cm: int) -> Gabarit:
    metres2 = (taille_cm / 100) ** 2
    imc = round(poids_kg / metres2, 1)
    rang = max(i for i, (depuis, _) in enumerate(TITRES) if imc >= depuis)
    suivant = TITRES[rang + 1] if rang + 1 < len(TITRES) else None
    return Gabarit(
        TITRES[rang][1],
        imc,
        _repere(imc),
        suivant[1] if suivant else None,
        round(suivant[0] * metres2, 1) if suivant else None,
    )
