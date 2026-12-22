# Cohérence des formules : batterie du 22/12/2026

Chaque formule est balayée sur toute sa plage (1 à 12 répétitions, RPE 6 à 10 par demi-point, avec ou sans
échec, du poids du corps au très lourd), avec des règles de bon sens. Plusieurs centaines de milliers de vérifications en
exploration ; l'essentiel reste dans la suite automatique : `backend/tests/moteurs/test_coherence.py` et
`backend/tests/test_coherence_objectifs.py`.

**Les douze écarts sont corrigés** (validés par l'utilisateur le 22/12/2026). Le n° 9, la longue coupure,
est traité avec l'adaptation du programme. Chacun garde son test.

## Ce qui est cohérent

| Formule | Cas testés | Résultat |
| --- | --- | --- |
| Max d'une série | 5 exercices, 1–12 rép., tous les RPE, poids de corps 55, 77 et 100 kg | plus lourd, plus de répétitions ou RPE plus bas : le max monte toujours |
| Aller-retour charge → max → charge | mêmes cas | exact |
| Une répétition d'erreur sur le ressenti | séries qui mesurent un max | le max bouge de 5 % au plus |
| Échec, single, clusters, négatives, pause, tempo | tous les exercices | échec = RPE 10 ; un single à RPE 10 = la charge ; aucune méthode ne donne de max |
| Charge proposée, une séance connue | 21 375 cas | jamais au-dessus du max estimé, premier essai à +5 % au plus, viser plus dur n'allège jamais |
| Après un échec | 13 167 cas | jamais plus lourd (à un demi-pas d'arrondi près) |
| Fatigue avant la séance | 0 à 120 h restantes | plus de fatigue : jamais plus dur, plus lourd ni plus long |
| Récupération | 10 exercices, 1 à 9 séries | plus de séries, mauvais ressenti, nuit courte ou longue nage n'accélèrent jamais ; le temps la fait toujours baisser ; 106 h au plus (8 × 12 à RPE 10) |
| Poids du corps | 3 000 tirages | toujours entre la plus basse et la plus haute pesée ; 1 kg de retard si tu perds 1 kg par semaine |
| Sommeil | 2 000 tirages | moyenne et dernière nuit justes |
| Progression d'objectif | 420 cas | entre 0 et 100 %, monte avec le max |

## Écarts trouvés

| N° | Cas | Résultat avant | Pourquoi | Correction |
| --- | --- | --- | --- | --- |
| 1 | Séance de deux séries, la seconde un peu plus lourde | 5 × +22 (RPE 8) puis 5 × +22 (RPE 10) : +45,1 ; avec +23 : +38,9. 11 % des cas | la série la plus lourde fait foi, même quand une autre est meilleure | moyenne des séries qui mesurent un max ; un vrai single à RPE 10 ou en échec, le plus lourd du jour, fait foi seul ; jamais moins que ce qui a été soulevé |
| 2 | Nuit de moins de 4 h | cible RPE 8,5 : 7,5 après 5 h, mais 8 après 3 h, et 2,5 kg de plus | sous 4 h, seul un plafond joue, sans la baisse | baisser d'un cran **et** plafonner à 8 |
| 3 | Séries menées à l'échec, séance après séance | +30 → 28,75 → 18,75 → 8,75 → 0 kg | chaque échec de plus retire encore 10 % | −10 % une seule fois, puis le compteur repart à zéro |
| 4 | Bloc de décharge | 5 × +20 à RPE 9 : +15 kg (−5 %) au lieu de +11,25 (−9 %) | le garde-fou de ±5 % bloque aussi l'allègement voulu | en décharge, seul le +5 % reste |
| 5 | Dips 5 répétitions aujourd'hui | 12,5 kg proposés, alors que 12 répétitions sont passées à 15 kg | la dernière séance de 5, très facile, l'emporte sur tout | au moins la charge déjà faite sur plus de répétitions, sans effort plus dur, dans les 6 semaines ; pas après un échec ni en décharge |
| 6 | Garde-fou de ±5 % | jusqu'à +6,25 % (40 kg au développé : 42,5) ; 9 % des cas | arrondi au plus proche après la limite | arrondir vers l'intérieur de la limite |
| 7 | Phrase affichée | « la dernière fois était dure (effort 6/10) » ; 2 à 3 % des cas | elle est déduite de la charge, pas de l'effort | ne citer l'effort que s'il explique le changement ; sinon citer la vraie cause |
| 8 | Clusters et séries normales de 3 | après un cluster à +35, les séries de 3 passent de +25 à +30 | même nombre de répétitions = même format | comparer les clusters entre eux seulement |
| 9 | Longue coupure | même charge après 1 semaine ou 1 an | la date de la dernière séance n'entre pas dans le calcul | reprise plus légère selon la durée, de −2,5 % (2 semaines) à −15 % (6 mois) ; voir `adaptation-du-programme.md` |
| 10 | 5 × 5 tractions RPE 8 | 39,5 h au poids du corps, 61 h avec 1,25 kg | tout lest compte « lourd » | le facteur monte avec le lest, plein à 20 kg (hypothèse) : 41 h avec 1,25 kg |
| 11 | 5 puis 6 répétitions, même lest et RPE | 61 h pour 5 × 5, 54 h pour 5 × 6 | le « lourd » s'arrête net après 5 | une série plus longue ne pèse jamais moins que 5 répétitions à la même charge et à la même réserve (l'estomper de 5 à 8 laissait encore un creux) |
| 12 | Objectif atteint | plus atteint quatre semaines après | seul le meilleur max des 4 dernières semaines compte | une cible atteinte le reste |

## Effet des corrections sur l'historique réel

- Tractions : +41,3 → **+43,8** le 01/12, +38,6 → **+37,3** le 12/12. Développé : 95,6 kg, inchangé.
- Dips, 5 répétitions : 12,5 → **15 kg**. Tractions, 6 répétitions : 13,75 → 12,5 kg.
- Récupération le 22/12 à 19 h 30 : 31,5 → 31,3 h.

Limite de la moyenne : une série d'échauffement notée RPE 7 ou plus la tire vers le bas. Il faut la saisir comme
échauffement.

## À savoir, sans correction proposée

- **La limite de 10 répétitions possibles est nette.** Une série de 10 à l'échec donne un max, une de 11 n'en
  donne pas. Conséquence : une séance un peu trop facile fait parfois proposer jusqu'à 5 % de moins. C'est
  prudent.
- **Le max affiché peut baisser sans séance** : c'est le meilleur des quatre dernières semaines. Tractions :
  +43,8 jusqu'au 28/12, puis +37,3 le 29/12.
- **Un single isolé à RPE 10 compte 0 h de récupération** (49,5 h avec sa montée en charge). Le modèle ne suit
  que la fatigue des muscles, pas la fatigue nerveuse. À revoir avec la séance « Test 1RM ».
- **Perdre du poids augmente le lest proposé d'autant** : 4 kg perdus, 3,75 kg de lest en plus. La charge totale
  est supposée constante, c'est une hypothèse.
- **Développé couché et autres mouvements** n'ont pas la même table : 3,8 points d'écart à 10 répétitions.
