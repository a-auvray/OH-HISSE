# L'adaptation de la suite du programme : règles et seuils

Écrit le 22/12/2026, avant le code. Moteurs : `backend/app/moteurs/adaptation.py` et
`backend/app/moteurs/rattachement.py`. Seuils : `backend/app/moteurs/regles/adaptation.toml`.

## Le principe

- **Le programme écrit n'est jamais modifié en base.** L'adaptation est recalculée à chaque lecture, à partir
  des séances faites. Corriger ou supprimer une séance corrige donc aussitôt la suite.
- **Une séance se compare à ce qui était prévu ce jour-là**, jamais à une séance d'une autre nature.
- **Rien ne bouge sur une seule séance.** Il en faut deux, sur les trois dernières, dans le même sens.
- Chaque modification tient en une phrase, avec les dates qui la justifient.

## 1. Reconnaître la séance prévue

Une séance enregistrée hors de « Séance du jour » n'a aucun lien avec le programme. Elle est reconnue si :

| Condition | Règle |
| --- | --- |
| Mouvement | le mouvement principal de la séance prévue a été fait |
| Nature | la même : cluster, poids du corps, ou séries lestées |
| Répétitions | à une près |
| Date | dans la période prévue, ou à **2 jours** près |

- Si plusieurs conviennent, la plus proche en date gagne. Une séance prévue n'est prise qu'une fois.
- Sans dates dans le programme, la séance doit correspondre à la **suivante** de la liste.
- C'est écrit dans le détail de la séance, et se corrige dans la saisie (« Séance du programme ») : une autre
  séance, ou « hors programme ». Ce choix l'emporte toujours.
- Une séance prévue dont la période est passée n'est plus proposée : on passe à la suivante. Elle se rattrape
  encore 2 jours, sauf si une autre a commencé ou qu'une suivante est déjà faite.
- Rien n'est écrit dans tes séances : la reconnaissance est recalculée à chaque lecture.

## 2. Mesurer l'écart au prévu

Pour chaque série notée (RPE ou échec) :

> écart = (charge totale faite ÷ % de la table) ÷ (charge totale prévue ÷ % de la table) − 1

La même table sert des deux côtés. Son défaut sur les clusters (elle suppose des répétitions enchaînées)
s'annule donc presque. Le poids du corps du jour sert aussi des deux côtés : maigrir ou grossir ne crée pas
d'écart tout seul, seul l'effort ressenti en crée un.

- Un échec compte comme RPE 10. Une série sans RPE ne dit rien.
- Une séance légère (visée **et** faite sous RPE 7) n'apprend rien : elle n'est pas jugée. Les séances au poids du
  corps non plus.
- Si le programme n'écrit pas la charge, on compare à celle que l'appli avait proposée. La suite est alors déjà
  réglée par l'auto-régulation : seul l'objectif peut être revu.

| Verdict | Seuil |
| --- | --- |
| comme prévu | entre −3 % et +3 % |
| plus dure | −3 % ou moins |
| plus facile | +3 % ou plus |

3 % valent environ un point de RPE dans la table.

## 3. Une mauvaise séance, ou une tendance ?

On regarde les **3 dernières séances jugées**, sur 28 jours au plus.

| Situation | Effet |
| --- | --- |
| une séance dure | rien ne change ; l'appli le dit et surveille |
| 2 séances dures sur 3 | baisse égale à l'écart moyen des 3, **5 % au plus** |
| 2 séances faciles sur 3, aucune dure | hausse égale à l'écart moyen, **2,5 % au plus** |
| la séance suivante est comme demandé | rien ne bouge : le nouveau niveau est le bon |

- Une séance dure compte pour **moitié** si la journée l'explique : nuit de moins de 6 h, ressenti de 4 ou
  moins, ou plus de 24 h de récupération restantes. Plusieurs raisons ne se cumulent pas. Il faut alors un
  total de 1,5.
- Après un changement, on compare à la charge **demandée**, plus à la charge écrite, et le compte repart de zéro : la
  charge ne rebondit pas.
- En tout, jamais plus de 15 % sous le programme, ni plus de 10 % au-dessus. Au-delà, il faut un autre programme.
- Tout le mouvement suit : séries, montée en charge du test, tentatives. Les séances au poids du corps ne
  bougent pas.

## 4. Le jour même

Une nuit de moins de 6 h, ou une récupération incomplète, retire **2 %** aux charges de la séance du jour
seulement. Les deux ne s'ajoutent pas. Le jour d'un test, la charge reste et l'appli prévient. Une mauvaise
nuit isolée ne change donc jamais le programme.

## 5. La coupure

| Sans le mouvement depuis | Reprise |
| --- | --- |
| moins de 14 jours | rien |
| 14 à 27 jours | −2,5 % |
| 28 à 55 jours | −5 % |
| 8 semaines à 6 mois | −10 % |
| plus de 6 mois | −15 % |

Pour la première séance seulement ; la suite dépend de comment elle se passe. Si une baisse est déjà en cours,
la plus forte des deux s'applique, pas la somme. La même règle vaut pour les charges calculées (écart n° 9 de
`coherence-des-formules.md`).

## 6. L'objectif

Il n'est revu que si une tendance est confirmée, et reste affiché à côté de l'original.

- **Niveau actuel :** la moyenne des trois dernières séances qui mesurent un max. Un cluster dur (RPE 9 ou plus) le
  plafonne : avec des pauses, on fait au moins aussi bien que d'une traite.
- **Projection :** niveau × (1 + 0,5 % par semaine restante).
- À la baisse si la projection passe sous la cible ; à la hausse si elle la dépasse de plus de 2,5 kg.
  Jamais plus de 10 % de baisse ni 5 % de hausse sur la charge totale.

## Sur ton historique, du 1er au 21 décembre

| Séance faite | Reconnue comme | Prévu | Fait | Écart | Décision |
| --- | --- | --- | --- | --- | --- |
| 01/12 3×5 | avant le programme | – | +22 kg | – | – |
| 07/12 5×5 PDC | hors programme | – | – | – | – |
| 08/12 cluster | 1. cluster du 8 ou 9 | +30 kg, RPE 7 | +30 kg, RPE 9 | −6,2 % | rien : une seule séance |
| 12/12 4×6 | 2. volume du 11 | +12,5 kg, RPE 7,5 | +12,5 kg, RPE 7,5 à 8 | −1,1 % | comme prévu |
| 14 et 16/12 pompes | hors programme | – | – | – | – |
| 21/12 cluster | 5. cluster du 21 | +32,5 kg, RPE 7,5 | +30 kg, RPE 10, 2 échecs | −9,9 % | **−5 %** : 2 séances dures sur 3 |

| À venir | Écrit | Adapté |
| --- | --- | --- |
| 23/12 3×5 léger | +15 kg | +10 kg |
| 28/12 3 singles | +30 kg | +25 kg |
| 02/01 montée du test | 30, 37,5, 42,5, 45 | 25, 31,25, 36,25, 38,75 |
| 02/01 tentatives | 47,5 puis 50 | 41,25 puis 43,75 |
| Objectif du 02/01 | +45 kg | **+40 kg** (niveau estimé : +39,1 kg) |

Le 22/12, la séance du 23 s'affiche à +8,75 kg, pas +10 : le grand dorsal n'est pas encore remis (2 % du jour).

**Ce qui pèse dans cette décision.** Le 8/12, un cluster noté RPE 9 pour 7 prévu ; le 21/12, RPE 10 et deux échecs à une
charge plus basse que prévu. Si les répétitions des deux séries ratées n'ont pas toutes été faites, corrige leur nombre
dans la séance : l'écart grandit, mais la baisse reste limitée à 5 %.

## Les scénarios rejoués à chaque changement

Dans `backend/tests/moteurs/test_adaptation.py`.

| Scénario | Résultat |
| --- | --- |
| une mauvaise séance, puis normal | rien ne change |
| échecs à répétition, sans suivre la baisse | −5 % à la 2e, −9,8 % à la 4e, puis stable ; −15 % au plus |
| plus facile que prévu, deux fois | +2,5 % |
| une mauvaise nuit isolée | rien ; 2 % de moins ce jour-là |
| deux séances dures après deux mauvaises nuits | rien ; à la troisième, −5 % |
| poids de 77 à 70 kg puis retour, effort comme prévu | rien ne change |
| deux semaines de coupure | −2,5 % pour la reprise seulement |
| historique réel | rien le 8 ni le 12/12 ; −5 % le 21/12 |

## Ce qui vient de la littérature

| Élément | Source |
| --- | --- |
| Un même max, retesté, varie de 4,2 % (coefficient médian, 32 études) : un écart isolé de cet ordre ne prouve rien | Grgic et al., 2020, _Sports Medicine – Open_, [doi:10.1186/s40798-020-00260-z](https://link.springer.com/article/10.1186/s40798-020-00260-z) |
| La force maximale se perd d'autant plus que l'arrêt est long | Bosquet et al., 2013, _Scand J Med Sci Sports_, [doi:10.1111/sms.12047](https://pubmed.ncbi.nlm.nih.gov/23347054/) (103 études ; **résumé seulement**) |
| Elle tient environ 3 semaines, puis baisse plus vite (rugby et football américain) | revue de 2013, [PMID 23529287](https://pubmed.ncbi.nlm.nih.gov/23529287/) (**résumé seulement**) |
| Le manque de sommeil baisse la performance de 7,6 % en moyenne, toutes épreuves confondues, avec une très grande dispersion | Craven et al., 2022, _Sports Medicine_, [doi:10.1007/s40279-022-01706-y](https://link.springer.com/article/10.1007/s40279-022-01706-y) (**résumé seulement** : je n'ai pas pu lire le chiffre propre à la force) |

## Ce qui est une hypothèse

Aucune étude ne donne ces chiffres : la règle « 2 sur 3 », les 28 jours, le poids de moitié, les plafonds (5 %, 2,5 %,
15 %, 10 %), les 2 % du jour, les paliers de reprise, les 2 jours de tolérance, et surtout **0,5 % de progrès par
semaine**. Ce sont des choix de prudence, à calibrer avec tes séances. Le test du 2 janvier est la première
occasion.
