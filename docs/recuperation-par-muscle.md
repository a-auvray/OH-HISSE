# Récupération par muscle — sources, modèle et limites

Référence du modèle de `backend/app/moteurs/fatigue.py` et de ses réglages `backend/app/moteurs/regles/muscles.toml`.
Les décisions prises avec l'utilisateur sont au §10 ; elles l'emportent sur les propositions des sections précédentes.

## 0. Comment les sources ont été vérifiées (et ce qui n'a pas pu l'être)

- Chaque référence ci-dessous a été retrouvée **par DOI ou par titre exact dans Europe PMC** (auteurs, année, revue, pages, DOI). Les pages PubMed sont bloquées pour mon outil de lecture (mur de cookies) ; j'ai donc lu **le résumé complet** de la plupart des articles, et **le texte intégral** de seulement quatre : Snarr 2017, Coratella 2020, McKenzie 2022 (dips), Martín-Fuentes 2020.
- **Une erreur de la recherche web a été attrapée** : la recherche renvoyait le DOI `10.1007/s40279-024-02006-3` pour Robinson 2024 ; c'est en fait Swinton 2024. Le bon DOI de Robinson est `10.1007/s40279-024-02069-2`. Toute référence a été recoupée pour cette raison.
- Niveaux de preuve utilisés : **A** méta-analyse / revue systématique · **B** étude contrôlée mesurant la fatigue ou l'adaptation · **C** étude EMG ou biomécanique (petit échantillon) · **D** hypothèse de modélisation (aucune source directe).
- **Non retrouvé / non vérifié** (je ne les cite pas comme appuis) : l'étude EMG des dips en fonction de l'angle du coude (Çınarlı 2021), les EMG de squat par profondeur, une méta-analyse sur l'amplitude de mouvement, les volumes musculaires du membre inférieur (Handsfield), toute étude sur la fatigue neurale propre au soulevé de terre, tout chiffre sur la part du poids du corps réellement soulevée aux dips/tractions, l'effet chiffré du sommeil de Craven 2022 (résumé tronqué).

## 1. Diagnostic du modèle actuel (lu dans `recuperation.py` et `vie_courante.toml`)

| # | Constat | Conséquence |
|---|---|---|
| 1 | La durée ne dépend que du **type** de séance (max 96 h, force 72 h, volume 48 h, légère 24 h). Le **nombre de séries n'entre pas en compte** : 3 séries ou 15 séries de même type donnent la même durée. | Contredit la relation dose-réponse du volume (Schoenfeld 2017 ; Burd 2010 : 3 séries > 1 série en amplitude et durée de la synthèse protéique). |
| 2 | Le type est décidé par **une seule série** (`any(reps ≤ 2 et RPE ≥ 9)` = « max » → 96 h). Un single à RPE 9 pèse plus qu'une séance de 12 séries à RPE 8,5. | Escalier à marches : RPE 8,9 → 72 h, RPE 9 → 96 h. |
| 3 | Les séances **ne s'additionnent pas** : `fin = max(fin, candidate)`. Deux séances lourdes à 24 h d'écart donnent la même fin qu'une seule. | Viole « plus de séries = plus de fatigue ». |
| 4 | **Aucun muscle, aucun exercice** : `SerieResumee` ne contient que reps, RPE, échec. Une séance de jambes et une séance de tractions donnent le même minuteur. | Impossible d'entraîner les jambes le lendemain d'un haut du corps. |
| 5 | Séries sans RPE ignorées ; `echec` = RPE 10. Pas de notion de charge relative, de prise, de back-off, de renfo. | Les fonctions demandées n'ont aucun point d'ancrage. |
| 6 | Malus en **heures fixes** (ressenti ≤ 4 : +24 h ; nuit < 6 h : +12 h), seule la nuit **suivante** compte. | Le sommeil de la veille agit aussi (Craven 2022 ; Lamon 2021). |
| 7 | La mer : +12 h si nage > 30 min ou eau < 12 °C. Le froid est traité comme fatigue. | La littérature trouvée sur l'eau froide porte sur l'**atténuation de l'adaptation** (Roberts 2015 ; Fyfe 2019), pas sur une fatigue plus longue. |
| 8 | Les durées 72/96 h ne sont **pas retrouvées** dans les données de récupération fonctionnelle lues : retour à la ligne de base à 33 h après un protocole intense chez des athlètes de force (Raastad & Hallén 2000) ; écarts entre protocoles jusqu'à 24–48 h (Morán-Navarro 2017 ; Pareja-Blanco 2020). Elles peuvent encoder courbatures et dommages, ce que le CDC signale déjà comme « à calibrer ». | Voir question Q1. |
| 9 | Le 1RM, l'auto-régulation et la prise en compte du poids du corps sont écrits pour `poids du corps + lest` (`rpe.e1rm_total`, `Performance.charge_max_totale`, `services.performances` qui exige une pesée). | Développé couché et soulevé de terre demandent un poids du corps effectif de 0 (voir §5). |
| 10 | Front : `depuisSeance` ne regroupe que les séries **consécutives** d'un même exercice. | Un back-off posé ailleurs créerait un groupe séparé : il faut un drapeau de série, pas une position. |

À conserver : les fonctions pures, le TOML, le calage 24/48 h des consignes (`allegement_au_dela_h`, `sans_max_au_dela_h`), et `cheat_meal` (qui lit aussi `SerieResumee`).

## 2. Ce que la littérature établit, facteur par facteur

| Facteur demandé | Effet retenu | Sources (vérifiées) | Preuve | Incertitude / conciliation |
|---|---|---|---|---|
| **Volume (séries)** | Plus de séries → plus de fatigue et de stimulus, avec rendements décroissants. | Schoenfeld, Ogborn, Krieger 2017, *J Sports Sci* 35:1073-1082, DOI 10.1080/02640414.2016.1210197 (chaque série en plus ≈ +0,37 % de gain de masse) ; Burd et al. 2010, *J Physiol* 588:3119-3130, DOI 10.1113/jphysiol.2010.192856 (3 séries : synthèse protéique plus forte et plus longue que 1 série) ; Pelland et al. (préprint SportRxiv, « The Resistance Training Dose-Response… », statut de publication non vérifié) | A / B | Rendements décroissants documentés par le préprint seulement. Le modèle reste **linéaire par série** au niveau de la dose ; la saturation vient du logarithme du temps (§4). |
| **RPE / proximité de l'échec** | Fatigue neuromusculaire plus forte et récupération plus lente quand on va à l'échec, à volume égal. | Morán-Navarro et al. 2017, *Eur J Appl Physiol* 117:2387-2399, DOI 10.1007/s00421-017-3725-7 (3×10 à l'échec vs 6×5 : chute plus forte du saut et de la vitesse, récupération plus lente entre 24 et 48 h) ; Pareja-Blanco et al. 2020, *J Strength Cond Res* 34(10):2867-2876, DOI 10.1519/jsc.0000000000002756 (10 protocoles : plus de fatigue à l'échec, surtout avec beaucoup de répétitions) | B | **Pour la fatigue le sens est net.** Pour le stimulus de croissance il est discuté : Robinson et al. 2024, *Sports Med* 54:2209-2231, DOI 10.1007/s40279-024-02069-2 (hypertrophie ↑ quand on se rapproche de l'échec, force indifférente, analyse exploratoire) ; Refalo et al. 2023, *Sports Med* 53:649-665, DOI 10.1007/s40279-022-01784-y et Grgic et al. 2022, *J Sport Health Sci* 11:202-211, DOI 10.1016/j.jshs.2021.01.007 (pas d'avantage net de l'échec). **Réconciliation** : on modélise la **fatigue**, pas le stimulus ; la fatigue croît bien avec la proximité de l'échec. |
| **Fiabilité du RPE** | Le RPE se convertit en répétitions en réserve (RIR = 10 − RPE) ; on **sous-estime** les répétitions restantes d'environ 1 rep en moyenne, et on est moins précis au-delà de 12 répétitions. | Zourdos et al. 2016, *J Strength Cond Res* 30:267-275, DOI 10.1519/jsc.0000000000001049 ; Helms et al. 2016, *Strength Cond J* 38:42-49, DOI 10.1519/ssc.0000000000000218 ; Halperin et al. 2022, *Sports Med* 52:377-390, DOI 10.1007/s40279-021-01559-x ; Hackett et al. 2017, *J Strength Cond Res* 31:2162-2168, DOI 10.1519/jsc.0000000000001683 (titre seul) | A / B | Hétérogénéité très forte (I² ≈ 98 %). Le RPE et la « proximité de l'échec » sont **la même variable** dans l'app (RPE = 10 − RIR) : ce n'est pas deux facteurs à cumuler. |
| **Répétitions, charge relative** | À proximité égale de l'échec, des séries longues fatiguent plus la fonction musculaire qu'une série lourde courte ; un chargement « force » (15×1RM) fait perdre moins de force qu'un chargement « volume » (5×10RM) mais réduit la commande neurale. | Pareja-Blanco 2020 (ci-dessus) ; Walker et al. 2012, *J Electromyogr Kinesiol* 22:356-362, DOI 10.1016/j.jelekin.2011.12.009 (perte de force isométrique −30 % après 15×1RM vs −48 % après 5×10RM ; baisse de l'amplitude EMG seulement avec le chargement maximal) | B | Étude de Walker : 13 hommes **non entraînés**, presse à cuisses. Transfert aux tractions à vérifier. |
| **Cinétique de récupération** | Récupération fonctionnelle de l'ordre de 24 à 72 h selon dose et proximité de l'échec ; synthèse protéique élevée ≈ 24–36 h (≈ 29 h après 3 séries). | Raastad & Hallén 2000, *Eur J Appl Physiol*, DOI 10.1007/s004210050673 (retour à la base à 33 h ; récupération biphasique, nouvelle baisse entre 11 et 22 h) ; MacDougall et al. 1995, *Can J Appl Physiol* 20:480-486, DOI 10.1139/h95-038 ; Burd 2010 | B | Petits échantillons (n = 6 à 10 hommes). Les 72–96 h du modèle actuel sont **au-delà** de ce que ces données montrent. |
| **Fatigue neurale (idée A)** | La fatigue **centrale** d'un effort bref et intense se résorbe en minutes ; une récupération incomplète de la commande volontaire peut subsister ≈ 30 min. Les baisses de plusieurs jours sont surtout **périphériques** (couplage excitation-contraction, dommages). | Carroll, Taylor, Gandevia 2017, *J Appl Physiol* 122:1068-1076 (DOI non vérifié : probablement 10.1152/japplphysiol.00775.2016) ; Enoka & Duchateau 2016, *Med Sci Sports Exerc* 48:2228-2238, DOI 10.1249/mss.0000000000000929 ; Walker 2012 | A (revue) / B | **L'idée « le soulevé de terre pèse surtout sur le système nerveux pendant plusieurs jours » n'est pas appuyée par ce que j'ai lu.** À traiter comme hypothèse (§4.5). |
| **Habituation (idée B)** | Les dommages musculaires s'atténuent avec l'entraînement : forts à la semaine 1, plus faibles à la semaine 3, minimaux à la semaine 10 ; effet protecteur du « repeated bout ». | Damas et al. 2016, *J Physiol* 594:5209-5222, DOI 10.1113/jp272472 ; Hyldahl, Chen, Nosaka 2017, *Exerc Sport Sci Rev* 45:24-33, DOI 10.1249/jes.0000000000000095 | B / A (revue) | Le sens est établi, **le coefficient ne l'est pas**. Aucune source trouvée pour une règle chiffrée de « montée progressive du volume ». |
| **Sommeil (idée D)** | Une perte de sommeil aiguë (≤ 6 h) dégrade la performance physique ; une nuit blanche réduit la synthèse protéique de 18 % et baisse la testostérone de 24 %. | Craven et al. 2022, *Sports Med* 52:2669-2690, DOI 10.1007/s40279-022-01706-y (69 publications ; amplitude non lue) ; Lamon et al. 2021, *Physiol Rep* 9:e14660, DOI 10.14814/phy2.14660 (n = 13, privation **totale**) | A / B | Pas de dose-réponse pour 5 h vs 7 h dans mes sources. |
| **Eau froide (idée D)** | L'immersion froide après la séance **atténue** l'hypertrophie des fibres et la signalisation anabolique ; la force n'est pas touchée. | Roberts et al. 2015, *J Physiol* 593:4285-4301, DOI 10.1113/jp270570 (n = 21 + 9) ; Fyfe et al. 2019, *J Appl Physiol* 127:1403-1418, DOI 10.1152/japplphysiol.00127.2019 (n = 16 ; 15 min à 10 °C) | B | Immersion contrôlée de 10–15 min, pas une nage prolongée en mer. |
| **Muscles de la nage** | Le crawl sollicite douze muscles de l'épaule (activité cinématique + EMG). | Pink et al. 1991, *Am J Sports Med* 19:569-576, DOI 10.1177/036354659101900603 (titre vérifié, contenu non lu) | C | Rien pour convertir minutes de nage → séries. |
| **Contraction excentrique** | Les excentriques causent plus de dommages ; risque et bénéfice discutés. | Hody et al. 2019, *Front Physiol* 10:536, DOI 10.3389/fphys.2019.00536 (titre vérifié, contenu non lu) | A (revue) | Non modélisé en v1 : l'app ne saisit pas le tempo. |
| **Amplitude / longueur du muscle** | Triceps : +28,5 % de volume de la longue portion en position bras levé contre +19,6 % en position neutre, avec des charges 34–39 % plus faibles. | Maeo et al. 2023, *Eur J Sport Sci* 23:1240-1250, DOI 10.1080/17461391.2022.2100279 (n = 21, bras contre bras) | B | Concerne l'hypertrophie, pas la fatigue ; non modélisé en v1. |

### Limite de l'EMG, et comment je passe aux pourcentages

Vigotsky et al. 2018, *Front Physiol* 8:985, DOI 10.3389/fphys.2017.00985 : l'amplitude EMG normalisée dépend de la normalisation, de l'électrode et du muscle ; elle **n'est ni une part de force, ni une mesure de stimulus d'hypertrophie**. Deux muscles à 80 % de leur MVIC ne fournissent pas 50/50 du couple. Les études lues le confirment : normalisation hétérogène selon les travaux (Martín-Fuentes 2020 : « pas de critère unifié », 3 jeux d'unités différents), valeurs parfois supérieures à 100 % (grand dorsal à 117–130 % chez Youdas).

**Méthode retenue, en trois étapes :**
1. **Hiérarchie qualitative** par exercice à partir des EMG : muscle moteur principal, synergiste fort, synergiste faible, stabilisateur.
2. **Coefficient d'effort relatif** `c(exercice, muscle)` ∈ [0 ; 1], le moteur principal valant 1. C'est la logique des « séries fractionnaires » (une série de tractions compte pour 1 série de dos, pour une fraction de série de biceps). Il décrit à quel point chaque muscle est près de son propre échec quand la série se termine ; ce n'est pas une répartition du travail.
3. **Répartition en % affichée** `part = c / Σc`, qui fait la somme à 100 %. C'est ce que l'utilisateur appelle « 30/30/30 ».

Point important pour la question 5 : **une répartition à 100 % est la mauvaise grandeur pour compter la fatigue.** Si l'on additionnait les parts, un curl (un seul muscle à 90 %) chargerait le biceps deux fois plus qu'une série de tractions qui, elle, le met près de son échec. Le prototype a d'abord donné cet artefact avant que je passe aux coefficients.

## 3. Tableau exercice × muscle (hypothèse de modélisation, à valider)

Légende des muscles : pec = pectoraux · da/dl/dp = deltoïde antérieur/latéral/postérieur · tri = triceps · fl = fléchisseurs du coude (biceps, brachial, brachio-radial) · dos = grand dorsal et grand rond · sca = trapèzes, rhomboïdes, dentelé · avb = avant-bras (préhension) · tro = tronc (érecteurs, abdominaux) · fes = fessiers · isc = ischio-jambiers · qua = quadriceps.

**Parts affichées (%, somme = 100)**. Le coefficient `c` utilisé dans le calcul est la part divisée par la plus grande part de la ligne.

| Exercice | pec | da | dl | dp | tri | fl | dos | sca | avb | tro | fes | isc | qua |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Traction, pronation | 5 | | | 7 | 4 | 20 | **38** | 14 | 7 | 5 | | | |
| Traction, **supination** | 7 | | | 5 | 4 | **27** | 33 | 12 | 7 | 5 | | | |
| Traction, neutre | 6 | | | 6 | 3 | 24 | **36** | 13 | 7 | 5 | | | |
| Dips | **32** | 23 | | | **30** | 2 | 4 | 6 | | 3 | | | |
| Muscle-up | 10 | 8 | | 4 | 14 | 15 | **25** | 12 | 6 | 6 | | | |
| Développé couché | **38** | 22 | | | **32** | 2 | | 4 | | 2 | | | |
| Soulevé de terre | | | | | | | 9 | 8 | 8 | **24** | 20 | 14 | 17 |
| Squat | | | | | | | | | | 16 | 27 | 14 | **43** |
| Curl | | 3 | | | | **90** | | | 7 | | | | |
| Extension triceps | | 2 | | | **95** | | | | 3 | | | | |
| Élévations latérales | | 12 | **55** | 15 | 2 | | | 16 | | | | | |
| Élévations frontales | 12 | **60** | 12 | | | 2 | | 12 | | 2 | | | |

**À propos de l'exemple de l'utilisateur (dips ≈ 30 % pectoraux, 30 % triceps, 30 % deltoïde antérieur)** : l'ordre est confirmé, la valeur ne l'est pas. McKenzie et al. 2022 (*Int J Environ Res Public Health* 19(20):13211, DOI 10.3390/ijerph192013211, n = 13) trouvent le pectoral, le deltoïde antérieur et le triceps nettement plus actifs aux barres qu'au banc, mais **sans normalisation et avec des valeurs données seulement en figure** : aucun pourcentage de répartition n'est extractible. 30/30/30 laisse 10 % aux autres muscles, alors que le même article mesure aussi grand dorsal, dentelé antérieur, trapèze supérieur et infra-épineux, tous plus actifs aux barres qu'au banc. Je propose donc **32 / 30 / 23 et 15 % pour le reste**. Écart par rapport à 30/30/30 : à l'intérieur de l'incertitude.

**Appuis par exercice (vérifiés) et leurs limites**

| Exercice | Ce qui est établi | Ce qui est hypothèse |
|---|---|---|
| Tractions, **prise** | Youdas et al. 2010, *J Strength Cond Res* 24(12):3404-3414, DOI 10.1519/jsc.0b013e3181f1598c (n = 25) : %MVIC grand dorsal 117–130, biceps 78–96, infra-épineux 71–79, trapèze inférieur 45–56, pectoral 44–57 ; **pectoral et biceps plus actifs en chin-up qu'en pull-up**, trapèze inférieur plus actif en pull-up. Dickie et al. 2017, *J Electromyogr Kinesiol* 32:30-36, DOI 10.1016/j.jelekin.2016.11.004 (n = 19) : activations **globalement similaires** entre supination, pronation, neutre ; seul le trapèze moyen est plus actif en pronation (60,1 vs 37,1 %MVIC). Snarr et al. 2017, *J Hum Kinet* 58:5-13, DOI 10.1515/hukin-2017-0068 (n = 15) : la prise n'était pas testée (traction, suspension, serviette) ; grand dorsal 79,8–85,3 %MVC, aucune différence significative. Lusk et al. 2010, *J Strength Cond Res* 24:1895-1900, DOI 10.1519/jsc.0b013e3181ddb0ab : grand dorsal plus actif en pronation qu'en supination, **au tirage vertical, pas aux tractions**. | Les deux études de tractions divergent (Youdas : différences ; Dickie : globalement similaire). Réconciliation : le **sens** des écarts (supination → biceps et pectoral ↑, grand dorsal ↓ ou stable) est retenu, mais en **modificateurs faibles** (± 3 à 7 points de part). L'avantage mécanique du biceps en supination est plausible, non mesuré ici. |
| Développé couché | Barnett, Kippers, Turner 1995, *J Strength Cond Res* 9(4):222-227 (vérifié par la notice BISp, pas de DOI) ; Lehman 2005, *J Strength Cond Res*, DOI 10.1519/r-15024.1 (prise serrée : triceps ↑, pectoral sternal ↓ ; prise supinée : biceps et pectoral claviculaire ↑) ; Saeterbakken et al. 2011, *J Sports Sci* 29:533-538, DOI 10.1080/02640414.2010.543916 (pectoral et deltoïde antérieur identiques barre/haltères) ; Lauver et al. 2016, *Eur J Sport Sci*, DOI 10.1080/17461391.2015.1022605. | Les parts décimales. La largeur de prise n'est pas saisie : on prend la prise moyenne. |
| Soulevé de terre | Martín-Fuentes et al. 2020, *PLoS One* 15(2):e0229507, DOI 10.1371/journal.pone.0229507 (revue systématique) : érecteurs du rachis (≈ 86 % chez Andersen 2018) et quadriceps plus actifs que fessiers et biceps fémoral dans le soulevé de terre et ses variantes ; Escamilla 2002 (n = 13, 12RM) : fessier 35 %, biceps fémoral 28 %, semi-tendineux 27 %, vaste latéral 40 %, droit fémoral 19 %. | Aucune valeur %MVIC pour trapèze et grand dorsal dans cette source ; ces parts sont des hypothèses. Variante (sumo, roumain) non distinguée. |
| Squat | Contreras et al. 2015, *J Appl Biomech* 31:452-458, DOI 10.1123/jab.2014-0301 (n = 13 femmes, 10RM) : vaste latéral ≈ 99,5 % en moyenne ; fessier supérieur 29,4 % et inférieur 45,4 % ; biceps fémoral 14,9 %. | EMG de squat très dépendant de la profondeur (non vérifiée). Part du tronc estimée. |
| Curl | Marcolin et al. 2018, *PeerJ* 6:e5165, DOI 10.7717/peerj.5165 (n = 12) : biceps et brachio-radial activés ; barre EZ plus que haltère. | Le groupe « fléchisseurs » est un groupe, pas un muscle. |
| Extension triceps | Kholinne et al. 2018, *Acta Orthop Traumatol Turc* 52:201-205, DOI 10.1016/j.aott.2018.02.005 (n = 10, EMG + modèle OpenSim) : la longue portion domine à 0° d'élévation de l'épaule, le vaste médial prend le relais à 90° et plus. Maeo 2023 (ci-dessus). | Le groupe « triceps » n'est pas subdivisé. |
| Élévations | Coratella et al. 2020, *Int J Environ Res Public Health* 17(17):6015, DOI 10.3390/ijerph17176015 (10 culturistes, 8RM, normalisé MVIC) : élévation latérale rotation neutre ≈ 36 % antérieur / 55 % moyen / 52 % postérieur, soit un **postérieur très actif** ; l'élévation frontale donne l'activité maximale du deltoïde antérieur et du pectoral claviculaire ; valeurs lues dans le texte de discussion, pas dans un tableau. | Part du postérieur à 15 % : l'EMG suggère plus, le couple moteur suggère moins. |
| Muscle-up | Aucune étude EMG trouvée. | Entièrement construit comme une traction (phase de tirage) suivie d'un dip (phase de poussée). |

**Fourchette d'incertitude à annoncer** : pour un muscle principal, ± 25 % de la valeur ; pour un muscle à moins de 10 %, ± 100 % (il peut valoir 0 ou doubler). Les coefficients ne sont pas des mesures : ce sont des **a priori à recalibrer** (§9).

## 4. Modèle de fatigue par muscle

### 4.1 Dose d'une série (par muscle)

```
RIR   = 0 si échec, sinon 10 − RPE ; RIR par défaut = 1 pour le renfo (voir Q4) et 2 si RPE absent
N     = min(reps + RIR, 20)                    # répétitions jusqu'à l'échec
dose(série, muscle) = c(exercice, prise, muscle) × exp(−λ · RIR) × (N / 10)^γ
```

| Paramètre | Valeur | Statut |
|---|---|---|
| `c` | tableau §3 | hypothèse, EMG qualitative + logique des séries fractionnaires |
| `λ = 0,25` par rep en réserve | RIR 0 → 1 ; RIR 1 → 0,78 ; RIR 3 → 0,47 ; RIR 5 → 0,29 | **hypothèse de modélisation** : le sens est établi (Morán-Navarro 2017 ; Pareja-Blanco 2020), la valeur ne l'est pas ; elle doit rester entre 0,15 et 0,40 pour que RIR 5 pèse encore entre 15 et 50 % d'une série à l'échec |
| `γ = 0,5` | 5 reps jusqu'à l'échec pèsent 0,71 d'une série de 10 | **hypothèse de modélisation** (Pareja-Blanco 2020 : « surtout quand le nombre de répétitions est élevé ») |
| Référence N = 10 | | convention |

### 4.2 Fatigue dans le temps, par muscle

Chaque série ajoute sa dose à l'instant de la séance (18 h, comme aujourd'hui). La fatigue de chaque muscle décroît de façon exponentielle :

```
F_m(t) = Σ dose_i,m · exp(−(t − t_i) / τ)          # additif : deux séances s'empilent
restant_m(t) = max(0, τ · ln(F_m(t) / θ))          # heures avant retour sous le seuil
```

- `τ = 35 h` : **calage sur l'échelle actuelle** (24/48/72/96 h ≈ une marche de 24 h chaque fois que la dose double : 24 / ln 2 ≈ 35 h). Valeur cohérente avec les récupérations fonctionnelles de 24 à 72 h de la littérature, sans en être tirée. **Hypothèse de modélisation.**
- `θ` : fixé pour que la séance de référence « volume » du CDC (4 tractions de 8 + 4 dips de 6 à RPE 7,5) laisse son muscle le plus chargé (le dos) à **48 h** (θ ≈ 0,62 série-équivalente). Changer l'ancre déplace toutes les durées d'un coup.
- Le logarithme donne la **saturation** : doubler les séries ajoute environ 24 h, pas le double.

### 4.3 Résultats du prototype qui a précédé le moteur

Pire muscle après la séance, avec les paramètres ci-dessus. **Ces nombres montrent l'ordre de grandeur du modèle ; ils ne sont pas des prédictions validées.**

| Séance | Muscle le plus long à récupérer | Suivants |
|---|---|---|
| 3 × curl, RPE 9 (RIR 1) | fléchisseurs 48 h | – |
| 3 × curl, RPE 8 (RIR 2) | fléchisseurs 41 h | – |
| 5 × 5 chin-up (supination), RPE 8,5 | dos 52 h | fléchisseurs 45 h · trapèzes 17 h |
| Référence : 4 × 8 tractions + 4 × 6 dips, RPE 7,5 | dos 48 h | pectoraux 45 h · triceps 42 h |
| 5 × 1 traction, RPE 9 | dos 36 h | fléchisseurs 14 h |
| Soulevé de terre 4 × 5, RPE 8,5 | tronc 45 h | fessiers 38 h · quadriceps 33 h |
| Développé couché 5 × 5, RPE 8 | pectoraux 49 h | triceps 43 h · deltoïde ant. 30 h |
| Séance légère : 3 × 5 tractions, RPE 6 | dos 18 h | – |
| Squat 5 × 5, RPE 8,5 | quadriceps 52 h | fessiers 36 h · tronc 18 h |
| Élévations latérales 4 × 12, RPE 9 | deltoïde latéral **61 h** | trapèzes 18 h |
| Extension triceps 3 × 12, RPE 9 | triceps 51 h | – |

**Ce que ces chiffres disent, honnêtement :**
- Plus de séries → plus de fatigue ; RPE plus élevé → plus de fatigue : **ces deux monotonies sont garanties par construction** et seront testées.
- **Le curl ne pèse moins que les tractions lourdes qu'au niveau global ou du dos** : sur le biceps lui-même, 3 curls à RIR 1 (48 h) valent presque 5×5 de chin-ups (45 h). C'est physiologiquement défendable (le biceps y est près de l'échec), mais cela ne dit pas « un curl pèse moins » sans règle d'agrégation (§5).
- **Les 4 × 12 d'élévations latérales donnent 61 h**, plus que les tractions lourdes : c'est un **défaut du modèle**, pas un résultat. La dose est calculée sans tenir compte de la **masse** du muscle ni de ce que sa fatigue coûte à l'organisme. Voir §5.
- **Les singles lourds donnent moins de fatigue musculaire (36 h) que les séances de volume**, ce qui rejoint Walker 2012 (−30 % contre −48 % de force) et **contredit les 96 h actuelles du CDC** pour la « tentative de max ». C'est la question Q1.

### 4.4 Facteurs demandés : où ils entrent

| Facteur | Traité par | Statut |
|---|---|---|
| Volume | somme des doses, logarithme sur le temps | établi dans le sens, valeur calée |
| RPE | `exp(−λ·RIR)` | sens établi, λ hypothèse |
| Proximité de l'échec | **même variable que le RPE** (RIR) ; `echec = RIR 0` | idem |
| Charge relative | seulement via `N = reps + RIR` (une charge élevée = peu de reps) ; la composante neurale n'est pas modélisée en v1 | partiel |
| Répétitions | `(N/10)^γ` | γ hypothèse |
| Prise | coefficients `c` des tractions | modificateurs faibles, preuve divergente |
| Muscle sollicité | `c` | hypothèse EMG |
| Taille du muscle | poids de masse dans l'état global (§5) | ordre de grandeur, à calibrer |
| Amplitude | **non modélisé** (non saisie) ; effet connu sur l'hypertrophie (Maeo 2023) | reporté |
| Type de contraction | **non modélisé** (tempo non saisi) ; Dickie 2017 : l'EMG concentrique du biceps, du brachio-radial et du pectoral dépasse l'excentrique | reporté |

### 4.5 Idée A : fatigue neurale séparée

La littérature lue ne soutient pas une fatigue neurale de plusieurs jours spécifique au soulevé de terre ou aux singles (§2). Options :
- **A1 (recommandée)** : ne pas la modéliser en v1 ; garder le soulevé de terre comme grosse dose musculaire (tronc, fessiers, ischios, quadriceps).
- **A2** : ajouter un compteur séparé à décroissance **courte** (τ ≈ quelques heures à 1 jour), alimenté par `%1RM` élevé et par les exercices à grande masse, qui n'influence que la séance du lendemain. C'est une hypothèse sans source ; je ne la coderais qu'avec ton accord.

### 4.6 Idée B : habituation

```
τ_m = τ₀ · (1 − κ · h_m)       h_m = min(1, volume chronique 28 j du muscle / volume de référence)
```
`κ ≤ 0,3` : **hypothèse de modélisation**, le sens vient de Damas 2016 et Hyldahl 2017. Elle raccourcit les récupérations des muscles habitués ; pas de source chiffrée pour la « montée progressive », donc **je ne propose pas de plafond de progression du volume** sans ta décision (Q6). Les ratios charge aiguë / chronique ne sont pas utilisés : leur validité n'a pas été vérifiée.

### 4.7 Idée D : sommeil, ressenti, mer

- **Sommeil et ressenti** : au lieu d'heures fixes, un **multiplicateur de dose** sur les dernières 24–48 h (nuit < 6 h : 1 + δ, ressenti ≤ 4 : 1 + ε). δ et ε sont des **hypothèses** (aucune source de dose-réponse). Je garderais les valeurs actuelles (équivalent +12 h et +24 h) converties en multiplicateur tant qu'elles ne sont pas contredites.
- **Sorties en mer** : la nage ajoute une dose aux muscles du crawl (dos, pectoraux, deltoïdes, triceps), proportionnelle à durée × intensité (hypothèse, Pink 1991 donne les muscles, pas la dose). **Le froid n'est pas une fatigue supplémentaire dans les sources lues** : il atténue l'adaptation si on s'immerge juste après une séance de volume (Roberts 2015 ; Fyfe 2019). Proposition : remplacer « eau froide = +12 h » par un **avertissement** « évite l'eau froide dans les heures qui suivent une séance d'hypertrophie » (Q5).

## 5. De la récupération globale à la récupération par muscle

**État par muscle** : `restant_m` pour les 13 muscles. Affiché dans l'app comme une liste triée avec un code couleur (vert / orange / rouge selon les seuils actuels 24 h et 48 h).

**Règle d'état global (jauge du dashboard, briefing)** : deux candidates, à trancher (Q2).
- **G1 : le pire muscle.** Simple et lisible. Défaut du prototype : 4 × 12 de latérales (61 h) ferait passer toute la jauge au rouge.
- **G2 (recommandée) : le pire muscle parmi ceux dont la masse dépasse un seuil, plus un indicateur secondaire** « muscle isolé fatigué : deltoïde latéral » qui n'affecte pas la jauge. Le seuil s'appuie sur la masse relative : Holzbaur et al. 2007, *J Biomech* 40:742-749, DOI 10.1016/j.jbiomech.2006.11.011 (muscles du membre supérieur : épaule 52,5 %, coude 31,4 %, poignet 16,0 % du volume ; **deltoïde 15,2 %**) et Janssen et al. 2000, *J Appl Physiol* 89:81-88, DOI 10.1152/jappl.2000.89.1.81 (33,0 kg de muscle chez l'homme, 21,0 kg chez la femme). Je n'ai pas trouvé une table complète par muscle : les poids du prototype sont des **ordres de grandeur à calibrer**.

**Consigne de séance (le vrai gain)** : l'allègement se calcule **par exercice du jour** :
```
fatigue_exercice = Σ_m  part(exercice, m) · restant_m          # moyenne pondérée par les parts
```
- plus de 24 h : cible de RPE −0,5 et séries au minimum, **pour cet exercice seulement** ;
- plus de 48 h : pas de tentative de max sur cet exercice.
Un dos fatigué allège les tractions mais pas les squats ; des élévations latérales épuisées n'allègent ni les tractions ni les dips. C'est ce qui répond à « un curl doit peser moins qu'une séance lourde de tractions » : le curl n'allège que les exercices qui engagent les fléchisseurs du coude, pondérés par leur part (27 % en supination).

**Assistant de sortie (mer)** : on garde `recup_active_conseillee` quand le pire muscle des muscles de nage (dos, pectoraux, deltoïdes, triceps) dépasse 48 h.

**Compatibilité** : `consigne()` conserve sa signature (`Consigne`) ; une nouvelle fonction fournit `consigne_pour_exercice(...)`. Les exercices **sans coefficients** (exercices ajoutés par l'utilisateur) retombent sur l'ancien minuteur global, pour ne rien casser.

## 6. Schéma de données, migration, TOML (conception, rien d'écrit)

**Tables**
- `exercice` : + `categorie` (`principal` | `renfo`, défaut `principal`), + `charge_externe` (bool, défaut `false` ; `true` pour développé couché et soulevé de terre).
- `serie` : + `prise` (`supination` | `pronation` | `neutre`, nullable ; les séries existantes restent NULL = traction « inconnue » traitée en pronation), + `type_serie` (`travail` | `backoff`, défaut `travail`). Contraintes `CHECK` sur les valeurs.
- **Nouvelle table `renfo_seance`** (`id`, `seance_id` FK `CASCADE`, `exercice_id` FK, `series` entier 1–20, `rir` flottant nullable) : le renfo ne saisit que le nombre de séries. Je le mets à part plutôt que dans `serie`, pour ne pas inventer des répétitions à 0 et ne pas polluer le 1RM ni les graphes de volume.
- Aucune colonne retirée ni renommée : les séances enregistrées restent valides.

**Migration Alembic** : `add_column` avec `server_default` (`travail`, `principal`, `false`), `batch_alter_table` pour SQLite, insertion des 7 nouveaux exercices communs (`developpe-couche`, `souleve-de-terre`, `curl`, `extension-triceps`, `elevations-laterales`, `elevations-frontales`, `squat`) comme dans la migration initiale. Elle doit passer sur SQLite **et** PostgreSQL, et l'aller-retour (`upgrade`/`downgrade`) sera testé sur une base contenant des séances existantes.

**Schémas Pydantic** : `SerieEcrite` gagne `prise` et `type_serie` ; `SeanceEcrite` gagne `renfo: list[RenfoEcrit]`. Validation : la prise n'est acceptée que pour les tractions (et muscle-up) ; `backoff` refusé sur le renfo.

**1RM et auto-régulation** : `services.performances` et `vers_lecture` filtrent `type_serie = travail`. Pour `charge_externe`, on passe un poids du corps effectif de **0** à `rpe.e1rm_total`, `Performance.charge_max_totale` et `proposer` : le calcul reste identique, sans pesée requise. Hypothèse retenue : tout le poids du corps compte pour les dips et les tractions (la part réellement soulevée aux dips est inférieure à 100 %, mais je n'ai pas de source).

**Règles TOML** : nouveau fichier `moteurs/regles/muscles.toml` (coefficients par exercice et par prise, masses relatives, λ, γ, τ, θ, RIR par défaut) ; `vie_courante.toml` garde les seuils de consigne.

## 7. Plan de tests (pytest, cas chiffrés)

Sur les fonctions pures de `moteurs/fatigue.py` (nouveau) et `recuperation.py` :
1. **Monotonie du volume** : 4 séries > 3 séries sur chaque muscle sollicité (valeurs chiffrées du §4.3).
2. **Monotonie du RPE** : même séance à RPE 7, 8, 9, 10 → `restant` strictement croissant.
3. **Prise** : 5 × 5 en supination → fléchisseurs > pronation ; dos pronation ≥ dos supination.
4. **Curl vs tractions lourdes** : sur l'exercice « traction », l'allègement après 3 curls est inférieur à celui après 5 × 5 en supination.
5. **Back-off** : compte dans la fatigue, absent du 1RM et de `proposer`.
6. **Renfo** : N séries sans reps → dose avec RIR par défaut.
7. **Additivité** : deux séances à 24 h d'écart > une seule (le défaut n°3 du diagnostic).
8. **Régression** : les séances existantes sans prise ni type de série donnent les mêmes 1RM qu'avant ; un exercice sans coefficients retombe sur l'ancien minuteur.
9. **Développé couché / soulevé de terre** : 1RM calculé sur la charge externe seule, sans pesée.
10. **Fuseau** : jour de Paris (`aujourdhui()`), jamais `date.today()`.
11. **Migration** : aller-retour sur base peuplée, SQLite et PostgreSQL.

## 8. Changements d'interface

- **Prise par série** (tractions et muscle-up seulement) : trois boutons à trois états, mémorisés d'une série à l'autre ; défaut = prise de la série précédente.
- **Série de back-off** : une case « back-off » par série, ou un bouton « Ajouter une série de back-off » qui l'insère à la position courante ; affichage en teinte atténuée avec la mention « n'entre pas dans le 1RM ». Le regroupement actuel par exercice consécutif (`depuisSeance`) sera remplacé par un regroupement qui tient compte du drapeau.
- **Renfo** : une section « Renfo » sous les exercices principaux : liste à cocher (curl, extension triceps, élévations latérales et frontales, squat) avec un compteur de séries.
- **Impact par muscle** : sous le récapitulatif de la séance, barres horizontales par muscle (part affichée et dose) ; sur le tableau de bord, liste des muscles avec leur temps restant et la raison (« dos : 5 × 5 en supination, hier »).
- `formulaire.ts` et `Saisie.tsx` : tests Vitest existants à adapter ; nouveaux tests sur `versEcriture` (prise/back-off) et sur `depuisSeance` (regroupement).
- Les variantes d'espace (`frontend/src/variantes/`) ne sont **pas touchées**.

## 9. Limites et calibrage à prévoir avec tes données

1. Les coefficients `c` sont des **a priori d'EMG qualitative** ; aucune étude lue ne donne une répartition en pourcentages.
2. `λ`, `γ`, `τ`, `θ`, `κ`, les poids de masse et les multiplicateurs de sommeil sont des **hypothèses de modélisation**, calées sur l'échelle actuelle plutôt que sur des mesures.
3. Les études de récupération lues portent sur 6 à 25 hommes, souvent non entraînés ou entraînés sur presse à cuisses, squat et développé couché ; **aucune sur les tractions ou les dips**.
4. Le RPE se sous-estime d'environ une répétition en moyenne ; le modèle suppose la saisie fidèle.
5. Pas de tempo, pas d'amplitude, pas de variante de prise au développé ni de variante de soulevé : un facteur manquant est traité comme neutre.
6. Une seule heure de séance fixe (18 h) ; pas de nutrition ni de stress.
7. **Calibrage possible** avec tes données : noter après chaque séance les courbatures par muscle (0 à 3) pour ajuster `c` et `τ` ; comparer la baisse de reps à RPE égal entre séances séparées par 24, 48, 72 h pour ajuster `τ` et `θ` ; suivre la charge estimée avant/après une séance de jambes pour vérifier l'indépendance des muscles.

## 10. Décisions (02/12/2026 et suivantes)

| Sujet | Décision |
|---|---|
| Échelle des durées | Suivre la littérature : plus de 96 h imposées pour un max ; les durées sortent du modèle par muscle. |
| Calage | La séance de référence du cahier des charges (4 × 8 tractions + 4 × 6 dips à RPE 7,5) laisse son muscle le plus chargé à 48 h. C'est la seule ancre numérique. |
| État global | Le pire des **gros muscles** (pectoraux, grand dorsal, trapèzes, tronc, fessiers, ischios, quadriceps) ; un petit muscle fatigué ne donne qu'un avertissement. La liste est explicite dans le TOML, sans seuil de masse inventé. |
| Renfo | Toutes les séries à RPE 9 ; seul le nombre de séries est saisi. |
| Eau froide | Elle n'allonge plus la fatigue : avertissement si elle suit de près une séance. La nage ne compte pas comme dose par muscle ; les autres règles de sortie en mer sont inchangées. |
| Habituation | Oui, mais légère : la constante de temps baisse de 15 % au plus. |
| Fatigue neurale | Non modélisée (les sources lues ne l'appuient pas au-delà de quelques minutes). |
| Alerte de montée rapide du volume | Codée (07/12/2026, carte blanche) : information seulement, aucun pouvoir prédictif de blessure revendiqué. |
| Exercices ajoutés par l'utilisateur | Sans répartition connue, ils gardent l'ancien minuteur par type de séance. |

### Réglages ajoutés à l'écriture du moteur (hypothèses de modélisation)

- Habituation : volume des 28 jours précédant la semaine en cours ; « habitué » à 24 séries-équivalentes (≈ 6 par semaine).
- Renfo : 10 répétitions supposées par série (elles ne sont pas saisies).
- Eau froide : avertissement si la sortie commence 6 h au plus après la séance, affiché 24 h.
- Ressenti rouge, nuit courte, longue nage et baignade de récupération gardent leurs heures de l'ancien système ; elles s'appliquent en multipliant la fatigue par exp(heures / τ), ce qui revient exactement à ajouter ou retirer ces heures.

### Consigne par exercice : formule retenue

Le §5 proposait une moyenne des temps restants pondérée par les parts. À l'écriture, elle diluait trop : les muscles stabilisateurs, reposés, ramenaient un dos très fatigué sous les seuils d'allègement. La formule retenue est le **maximum** sur les muscles de `restant × coefficient` (1 pour le moteur principal) : un exercice est retenu par son muscle le plus limitant, à hauteur du rôle de ce muscle.

### Alerte de montée rapide du volume

Dose d'un muscle sur les 7 derniers jours ≥ 1,5 fois la moyenne hebdomadaire des 4 semaines précédentes, au moins 8 séries-équivalentes, et au moins 3 de ces 4 semaines travaillées. Seuils : hypothèses.

### Erratum

Le tableau du §3 donnait 102 % au développé couché (2 % de grand dorsal en trop). La ligne corrigée, celle du TOML : pectoraux 38, triceps 32, deltoïde antérieur 22, trapèzes et dentelé 4, fléchisseurs du coude 2, tronc 2.

## 11. Fiche par exercice : répartition et sources

Parts en % (somme 100), celles de `regles/muscles.toml`. Niveau de preuve **de la répartition** : toutes sont des
hypothèses de modélisation (D) ; la colonne indique le meilleur niveau des études qui appuient la **hiérarchie** des
muscles (A méta-analyse ou revue systématique, B étude contrôlée d'entraînement, C étude EMG ou biomécanique).
Incertitude : ± 25 % de la valeur pour un muscle principal, jusqu'à ± 100 % sous 10 %.

| Exercice | Répartition retenue | Appuis (auteurs, année, revue, DOI) | Preuve de la hiérarchie | Conciliation des divergences |
|---|---|---|---|---|
| Développé couché | pectoraux 38, triceps 32, deltoïde ant. 22, trapèzes et dentelé 4, fléchisseurs 2, tronc 2 | Lehman 2005, *J Strength Cond Res*, 10.1519/r-15024.1 ; Saeterbakken et al. 2011, *J Sports Sci*, 10.1080/02640414.2010.543916 ; Lauver et al. 2016, *Eur J Sport Sci*, 10.1080/17461391.2015.1022605 ; Barnett et al. 1995, *J Strength Cond Res* 9(4):222-227 | C | La prise déplace l'effort entre triceps et pectoraux (Lehman) : prise moyenne retenue, la largeur n'étant pas saisie. |
| Soulevé de terre | tronc 24, fessiers 20, quadriceps 17, ischios 14, grand dorsal 9, avant-bras 8, trapèzes 8 | Martín-Fuentes et al. 2020, *PLoS One*, 10.1371/journal.pone.0229507 (revue ; Andersen 2018 et Escamilla 2002 y figurent) | A pour le bas du corps, D pour dos, trapèzes et avant-bras | Andersen (1RM) donne fessiers 95 % et biceps fémoral 108 % MVIC, Escamilla (12RM) 35 % et 28 % : charges et normalisations différentes, seul l'ordre est retenu. |
| Squat (renfo et poids du corps) | quadriceps 43, fessiers 27, tronc 16, ischios 14 | Contreras et al. 2015, *J Appl Biomech*, 10.1123/jab.2014-0301 (vaste latéral ≈ 99,5 % MVIC, fessiers 29 à 45 %, biceps fémoral 15 %) | C | Une seule étude, chez des femmes entraînées ; l'écart d'EMG entre quadriceps et fessiers est atténué car l'amplitude EMG n'est pas une part de force. |
| Pompes | pectoraux 34, triceps 29, deltoïde ant. 20, trapèzes et dentelé 9, tronc 8 | Calatayud et al. 2015, *J Strength Cond Res*, 10.1519/JSC.0000000000000589 (à EMG égale, pompes et développé donnent des gains de force similaires) ; Kikuchi & Nakazato 2017, *J Exerc Sci Fit*, 10.1016/j.jesf.2017.06.003 (hypertrophie du pectoral et du triceps similaire à 40 % 1RM) ; Cogley et al. 2005, *J Strength Cond Res*, 10.1519/15094.1 (mains serrées : pectoral et triceps plus actifs) | B pour l'équivalence avec le développé, D pour dentelé et tronc | Répartition calquée sur le développé couché, avec plus de dentelé et de gainage. |
| Curl | fléchisseurs du coude 90, avant-bras 7, deltoïde ant. 3 | Marcolin et al. 2018, *PeerJ*, 10.7717/peerj.5165 | C | Les variantes (barre, EZ, haltères) diffèrent peu : non distinguées. |
| Extension triceps | triceps 95, avant-bras 3, deltoïde ant. 2 | Kholinne et al. 2018, *Acta Orthop Traumatol Turc*, 10.1016/j.aott.2018.02.005 ; Maeo et al. 2023, *Eur J Sport Sci*, 10.1080/17461391.2022.2100279 | B (Maeo), C (Kholinne) | La position du bras change la portion du triceps sollicitée, non le muscle. |
| Élévations latérales | deltoïde lat. 55, trapèzes 16, deltoïde post. 15, deltoïde ant. 12, triceps 2 | Coratella et al. 2020, *Int J Environ Res Public Health*, 10.3390/ijerph17176015 | C | L'EMG montre un deltoïde postérieur très actif ; sa part est réduite car son bras de levier en abduction est faible. |
| Élévations frontales | deltoïde ant. 60, pectoraux 12, deltoïde lat. 12, trapèzes 12, fléchisseurs 2, tronc 2 | Coratella et al. 2020 (ci-dessus) | C | – |

**Part du poids du corps soulevée aux pompes** : 0,64 en pic de force (Ebben et al. 2011, *J Strength Cond Res*,
10.1519/JSC.0b013e31820c8587, n = 23) ; 0,69 bras tendus et 0,75 en bas en statique (Suprak et al. 2011,
*J Strength Cond Res*, 10.1519/JSC.0b013e3181bde2cf, n = 28). Les résumés confirment les protocoles ; les valeurs
ont été lues dans des citations secondaires. Valeur à retenir pour le calcul de charge : **0,69**.
Pour le squat au poids du corps, aucune source vérifiée : jambes et pieds ne sont pas soulevés, **0,88** (hypothèse).


## Recalage du 08/12/2026

Un 5×5 au poids du corps à RPE 6 affichait environ 50 h. Deux causes : les quatre séries sans RPE étaient comptées à RPE 8, et une série facile pesait encore lourd.

| Changement | Appui |
|---|---|
| Une série sans RPE prend celui des séries notées du même exercice à la même charge | hypothèse de modélisation |
| `λ` passe de 0,25 à 0,4 (borne haute de la fourchette retenue) | sens établi : [3×4 sur 8 possibles récupéré en 6 h, 3×8 sur 8 encore diminué à 48 h](https://thieme-connect.com/products/ejournals/html/10.1055/s-0035-1564254) (González-Badillo 2016) ; [l'échec allonge de 24 à 48 h](https://pubmed.ncbi.nlm.nih.gov/28965198/) (Morán-Navarro 2017). La valeur est une hypothèse |
| Lesté ou à la barre, 5 répétitions au plus : ×1,3. Sans lest avec 2 répétitions en réserve ou plus : ×0,7 | **hypothèse de modélisation**, demandée par l'utilisateur ; aucune étude lue ne donne ces valeurs |
| Renfo compté à RPE 8 au lieu de 9 | hypothèse de modélisation |

Sur les séances réelles : le 3×5 à +22 kg donne 47 h, le 5×5 au poids du corps 16 h.

## Recalage du 22/12/2026

| Changement | Appui |
|---|---|
| Le facteur de charge monte avec le lest, de ×0,7 (ou ×1) à sa pleine valeur à 20 kg. Avant, 1,25 kg de lest ajoutait 22 h | hypothèse de modélisation |
| Une série de plus de 5 répétitions ne pèse jamais moins que 5 répétitions à la même charge et à la même réserve. Avant, la 6e répétition retirait 7 h à un 5×5 | hypothèse de modélisation |

Sur l'historique réel, l'état du 22/12 à 19 h 30 passe de 31,5 à 31,3 h.
