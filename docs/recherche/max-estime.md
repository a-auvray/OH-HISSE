# Le max estimé : méthode, sources et hypothèses

Écrit le 08/12/2026. Le code est dans `backend/app/moteurs/rpe.py`, le détail montré à l'écran dans
`frontend/src/espaces/streetlifting/ExplicationMax.tsx`.

## Le calcul

1. **Charge soulevée.** Traction, dips, muscle-up : poids du corps + lest. Développé couché, soulevé de
   terre : la barre seule.
2. **Effort équivalent** = répétitions faites + répétitions en réserve (10 − RPE).
3. **Pourcentage du max** pour cet effort : courbe du développé couché, ou table générale.
4. **Max** = charge soulevée ÷ pourcentage. Au lest, on retire ensuite le poids du corps.

Exemple d'une série : 5 répétitions à +22 kg, RPE 9, pour 77 kg. Charge 99 kg, effort 6, 83,7 %, max 118,3 kg au total,
soit +41,3 kg de lest.

## Ce qui vient de la littérature

| Élément | Source |
| --- | --- |
| Échelle RPE en répétitions de réserve | Zourdos et al., 2016, _J Strength Cond Res_, doi:10.1519/JSC.0000000000001049 |
| Développé couché : environ 4 répétitions à 90 %, 8,8 à 80 %, 14,1 à 70 % | Nuzzo, Pinto, Nosaka, Steele, 2023, _Sports Medicine_, [doi:10.1007/s40279-023-01937-7](https://pmc.ncbi.nlm.nih.gov/articles/PMC10933212/) |
| Les pratiquants sous-estiment leurs répétitions restantes d'environ 1 (IC 0,17 à 1,73), moins près de l'échec et en séries courtes | Halperin et al., 2022, _Sports Medicine_ 52(2):377-390, [PMID 34542869](https://pubmed.ncbi.nlm.nih.gov/34542869/) |
| Le ressenti est moins juste loin de l'échec et avec beaucoup de répétitions | Zourdos et al., 2021, _J Strength Cond Res_, [doi:10.1519/JSC.0000000000002995](https://openrepository.aut.ac.nz/items/efef3b25-6701-4fb5-bb82-55fcd2a26027) |
| Les formules à répétitions sous-estiment le max au soulevé de terre de 9 à 14 % | LeSuer et al., 1997, _J Strength Cond Res_ (**lue par des sources secondaires seulement**) |

## Quelles séries mesurent un max (22/12/2026)

RPE 7 au moins (ou échec), **et** répétitions faites + en réserve ≤ 10. Au-delà, l'appli n'affiche pas de max.

- **Appui :** Reynolds, Gordon et Robergs, 2006, _J Strength Cond Res_ 20(3):584-592
  ([PDF](https://www.unm.edu/~rrobergs/478RMStrengthPrediction.pdf)) : 70 adultes,
  développé couché à la barre et presse à cuisses, séries menées à l'échec. Le 5RM prédit le mieux le max
  (développé : R² 0,993 à 5 répétitions, 0,976 à 10, 0,955 à 20), et ils recommandent de ne pas dépasser
  10 répétitions pour les équations linéaires.
- **Hypothèses :** l'étendre aux tractions, dips, muscle-up et soulevé de terre, et à une table qui n'est pas linéaire ; compter les
  répétitions en réserve dans la limite de 10 (l'étude porte sur des séries menées à l'échec).

## Ce qui n'est pas validé par une étude

- **La table générale** (traction, dips, muscle-up, soulevé de terre) est celle de Mike Tuchscherer : un
  outil d'entraîneurs, pas une étude. Je n'ai trouvé aucune table répétitions / % du max propre aux
  tractions ou dips lestés, ni au muscle-up.
- **Hypothèses de modélisation**, à calibrer avec tes maxima testés :
  - droite entre les points de la courbe du développé, prolongée au-delà de 14 répétitions ;
  - seules les séries à RPE 7 ou plus (ou en échec) mesurent un max ;
  - une séance est mesurée par la moyenne de ses séries (la meilleure gonflait le résultat, la plus lourde
    pouvait le faire baisser quand on l'alourdissait) ; une répétition à la limite fait foi seule ;
  - le max affiché est le meilleur des quatre dernières semaines ;
  - la fourchette correspond à une répétition d'erreur sur le ressenti, dans un sens ou dans l'autre ;
  - fiabilité « bonne » : 5 répétitions ou moins à RPE 9 ou plus ; « moyenne » : 8 ou moins à RPE 8 ou
    plus ; « faible » sinon.
- **Soulevé de terre :** aucune correction n'est appliquée, l'écran dit seulement que le chiffre est
  probablement bas.
- **Muscle-up :** c'est aussi un geste technique ; le pourcentage y est le moins sûr.

## Pour calibrer

Un essai réel à une répétition, comparé au chiffre affiché la veille, dit de combien l'estimation se trompe
chez toi, exercice par exercice.
