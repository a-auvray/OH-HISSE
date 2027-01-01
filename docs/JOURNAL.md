# Journal de bord

## Modèle d'entrée

**Date :** [JJ/MM/AAAA]
**Branche :** [type/espace-fonctionnalite]

### Ce qui a été fait
- 

### Choix techniques
- 

### Ce qui a bloqué / Solutions trouvées
- 

---

## 18/11/2026 — Phase 0 : cadrage

**Branches :** `chore/hygiene-depot`, `docs/cadrage-phase-0`

### Ce qui a été fait
- Dépôt assaini : `.gitignore` réparé (`node_modules` et `*.db` n'étaient pas ignorés à cause de retours à la ligne manquants), noms de notes réencodés en UTF-8, dossier `docs/cahier-des-charges` aligné sur l'arborescence du CDC.
- API externes testées sur Ouistreham, Colleville-Montgomery et Hermanville-sur-Mer → [`docs/recherche/api-externes.md`](recherche/api-externes.md).
- Prototype de marée (`prototypes/marees/comparer_marees.py`) comparé à l'annuaire SHOM de Ouistreham.
- Décisions de la phase 0 reportées dans le CDC (notes 00, 01, 03, 04, 07, 09 à 13).

### Choix techniques
- **Marées sans service payant.** La hauteur d'eau d'Open-Meteo, décalée de +4,9 m pour la ramener au zéro hydrographique, colle à l'annuaire à ±0,22 m. Les horaires dérivent jusqu'à 1 h 30 en mortes-eaux, à cause de la tenue du plein de la baie de Seine : l'appli affichera donc une estimation.
- **Coefficient recalculé** par sa définition SHOM (marnage à Brest / 6,10 m) : 0 à 3 points d'écart.
- **1RM : formule RPE seule**, sur poids du corps + lest.

### Ce qui a bloqué / Solutions trouvées
- Le service de maree.shom.fr n'est pas une API publique : écarté. La comparaison s'est faite sur l'annuaire publié par maree.info.
- RGE ALTI (IGN) s'arrête au haut de plage (≈ −0,4 m IGN69) : l'estran découvert à marée basse demandera Litto3D, ou la pente par spot.

---

## 18/11/2026 — Phase 1 : fondations (`v0.1.0`)

**Branches :** `feature/socle-backend`, `feature/socle-frontend`, `feature/base-de-donnees`, `feature/authentification`, `feature/coquille-navigation`

### Ce qui a été fait
- Socle backend (FastAPI, uv, Ruff, mypy strict) et frontend (React 19, TypeScript 7, Vite 8), CI sur les deux.
- Base SQLModel + Alembic, table `utilisateur`.
- Authentification par cookie httpOnly, mode démo en bac à sable, script de création de compte.
- Écran de connexion, accueil en croix, transitions directionnelles, identité visuelle des quatre espaces.

### Choix techniques
- **Types d'API générés** depuis l'OpenAPI de FastAPI. La CI échoue si le backend change sans que les types suivent : le front et le back ne peuvent plus diverger.
- **Cookie httpOnly plutôt que localStorage** : le jeton est hors de portée du JavaScript. Le frontend demande donc l'état de session à `/api/auth/moi`.
- **Proxy Vite** `/api` → FastAPI : même origine en local, donc pas de souci de cookie inter-domaines.
- **Bac à sable démo par visiteur**, supprimé par cascade : l'isolation repose sur la même règle que la protection des données perso (chaque ligne appartient à un utilisateur).
- **Transitions** : la page qui entre et celle qui sort bougent ensemble (`AnimatePresence`). Le sens du trajet est calculé en état dérivé, pas dans une ref, sinon le double rendu de StrictMode le fausse.
- **oxlint** au lieu d'ESLint : c'est le linter du gabarit Vite, et ESLint gère mal TypeScript 7.

### Ce qui a bloqué / Solutions trouvées
- `openapi-fetch` capture `fetch` à sa création, donc les tests ne pouvaient pas simuler le réseau → `fetch` est résolu à chaque appel.
- Le moteur de test SQLite en mémoire donnait une base vide à chaque connexion → connexion unique partagée (`StaticPool`).
- PyJWT signalait une clé HMAC trop courte → 32 caractères minimum imposés dans la configuration.
- Une PR empilée sur une autre a été fermée par GitHub quand sa branche de base a été supprimée → désormais, une branche part toujours de `main`.
- Le navigateur de test signale « réduire les animations » : l'appli coupe alors les transitions, par accessibilité. Elles ont été vérifiées en les forçant temporairement.

---

## 18/11/2026 — Phase 2 : Streetlifting et Objectifs (`v0.2.0`)

**Branches :** `feature/streetlifting-moteurs`, `feature/streetlifting-seances`, `feature/blocs-objectifs-seance-du-jour`, `feature/streetlifting-interface-seance`, `feature/streetlifting-calendrier-analyse`, `feature/blocs-objectifs-interface`

### Ce qui a été fait
- Moteurs purs : table RPE, 1RM sur poids du corps + lest, poids en moyenne mobile, auto-régulation.
- Modèle de données de la note 09 et API complète : séances, séries, pesées, blocs JSON, objectifs, séance du jour, évolution.
- Interface : séance du jour, saisie (prévu / réalisé), calendrier par blocs, graphiques visx, page des blocs, espace Objectifs avec jauge, briefing de l'accueil.

### Choix techniques
- **Une seule formule** pour le 1RM et la charge proposée : la table RPE. La séance suivante découle du 1RM estimé récent × %(reps, RPE cible).
- **Garde-fous par format** : le ±5 % et le deload se comparent à la dernière séance du même nombre de reps.
- **Accès** : une ligne d'un autre utilisateur répond 404, comme une ligne inexistante. Testé pour un autre compte et pour la démo.
- **Prévu et réalisé sur la même série** : pas de table supplémentaire, et le calendrier affiche les deux.
- **Chargement à la demande** des espaces lourds (visx) : le paquet principal reste sous 500 Ko.

### Ce qui a bloqué / Solutions trouvées
- En test manuel, des triples lourds bridaient la charge d'une série de 8 → garde-fous comparés au même format (2 tests ajoutés).
- Le rechargement de l'API restait bloqué par les connexions gardées par le proxy Vite → `--timeout-graceful-shutdown 1`.
- `calendrier.ts` et `Calendrier.tsx` se télescopaient sous Windows (casse ignorée) → la logique est renommée `chronologie.ts`.
- `ParentSize` (visx) attendait un premier signal de ResizeObserver → hook `useLargeur` qui mesure dès le montage.
- Le tuple `[min, max]` de l'API devenait un tableau côté client → le backend émet une liste de deux nombres.

---

## 18/11/2026 — Phase 3 : Marine (`v0.3.0`)

**Branches :** `feature/marine-services`, `feature/marine-interface`, `feature/marine-carnet`, `feature/marine-danger`, `feature/marine-assistant-interface`, `feature/marine-carte`

### Ce qui a été fait
- Moteur des marées testé contre l'annuaire SHOM sur une vraie série enregistrée ; client Open-Meteo avec cache.
- Espace Marine : conditions, courbe de marée, vent, 48 h ; carnet en trois modes avec conditions relevées.
- Moteurs de danger, de recommandations et d'assistant, avec les seuils validés ; badge, onglet Assistant, easter egg.
- Carte MapLibre : spots, eau, vent et courant animés, tracé de nage vers le carnet.

### Choix techniques
- **Aucun appel réseau dans les tests** : les réponses Open-Meteo du 18/11 sont enregistrées dans `tests/donnees/` et rejouées.
- **Panne d'Open-Meteo** : la dernière réponse connue est servie, marquée périmée, plutôt qu'une erreur.
- **Vent de terre** : la côte regarde vers le nord, un vent du sud pousse vers le large ; c'est un critère à part du niveau de danger.
- **Durées en eau froide** : pas de table officielle ; repères RNLI (15 °C) et 1-10-1 (Giesbrecht), marges prudentes, sources notées au CDC.
- **Pas de fausse précision** : la distance jusqu'à l'eau reste qualitative tant que le relief de l'estran (Litto3D) n'est pas intégré.

### Ce qui a bloqué / Solutions trouvées
- SQLite ignorait le fuseau : 16 h à Paris relu comme 16 h UTC → type de colonne `DateHeureUTC`.
- `carnet.ts` et `Carnet.tsx` se seraient télescopés sous Windows → `formulaireSortie.ts`.
- MapLibre 6 n'a plus d'export par défaut → imports nommés ; carte chargée à la demande (~1 Mo).
- L'écart IGN69 / zéro hydrographique à Ouistreham n'est pas trouvable en ligne → à lire dans les Références Altimétriques Maritimes du SHOM avec Litto3D.

---

## 18/11/2026 — Phase 4 : Vie courante et croisements (`v0.4.0`)

**Branches :** `feature/vie-courante-moteurs`, `feature/croisements`, `feature/briefings`, `feature/vie-courante-interface`

### Ce qui a été fait
- Moteurs purs de récupération, de cheat meal, de sommeil et de briefing ; règles validées dans `regles/vie_courante.toml`.
- Croisements : sommeil et récupération → séance du jour ; récupération → assistant de sortie ; tous les espaces → briefings.
- Espace Vie courante (jauges en anneau, saisie rapide, 30 nuits, briefings) ; les quatre indicateurs de l'accueil sont branchés.

### Choix techniques
- **Rien n'est stocké** : récupération, verdict et briefings sont recalculés à chaque demande (note 09), ils ne peuvent pas être périmés.
- **Rejouer les événements dans l'ordre** : chaque séance ou sortie déplace la fin de récupération ; la mer peut l'allonger (nage longue ou froide) ou l'avancer (baignade de récupération active).
- **La forme du jour** passe par le même objet que le sommeil dans le moteur d'auto-régulation : chaque ajustement reste justifié dans la séance.
- **Briefings** : le service rassemble des faits simples, le moteur les met en phrases ; la progression d'un objectif est passée dans un service partagé.

### Ce qui a bloqué / Solutions trouvées
- `str.capitalize()` passait « °C » en « °c » → fonction `majuscule` qui ne touche que la première lettre.
- Un arrondi à la limite (12,45 t) dans un test → donnée de test sans ambiguïté.
- La session de l'aperçu était le compte personnel → vérification de l'interface en lecture seule, sans écrire dans ses données.

---

## 19/11/2026 — Phase 5 : démo, production et estran (`v0.5.0`)

**Branches :** `feature/demo-donnees`, `feature/conteneur`, `feature/postgresql`, `feature/render`, `feature/estran`, `feature/cloture-phase5`

### Ce qui a été fait
- Mode démo pré-rempli : trois semaines de vie cohérente (bloc de force, séances, objectifs, sommeil, pesées, écart, sorties en mer), datées par rapport au jour de la visite.
- Un seul service en ligne : FastAPI sert l'API et l'interface ; image Docker en deux étapes, migrations au démarrage.
- PostgreSQL : pilote psycopg, migrations aller-retour et toute la suite de tests rejouées en CI sur PostgreSQL 17.
- Blueprint Render et guide pas à pas Render + Neon (`docs/DEPLOIEMENT.md`).
- Estran : relief Litto3D du Shom, distance à pied jusqu'à l'eau selon la marée, bord de l'eau tracé sur la carte.

### Choix techniques
- **Même origine pour l'API et l'interface** : le cookie httpOnly circule sans CORS, aucune origine tierce n'est autorisée.
- **Déploiement seulement si la CI est verte** (`autoDeployTrigger: checksPass`) ; la CI construit et démarre aussi l'image.
- **Litto3D préparé une fois** : 2,2 Go téléchargés, 274 ko gardés dans le dépôt (profils et traits de côte). L'outil de préparation déclare ses propres dépendances : l'appli n'embarque ni numpy ni scipy.
- **ZH = IGN69 − 4,08 m** à Ouistreham, trouvé dans les Références Altimétriques Maritimes du Shom (couche WFS publique).
- **Profils perpendiculaires au rivage** : la côte fait ≈ 25° entre Hermanville et Colleville ; marcher « vers le nord » allongeait la distance d'environ 10 %.
- **Bord de l'eau = eau reliée au large** : les bâches et les contours à l'intérieur des terres ne sont pas la mer.

### Ce qui a bloqué / Solutions trouvées
- Les tests d'isolement supposaient une démo vide → ils vérifient maintenant que mes données n'y apparaissent pas.
- Le limiteur de la démo débordait d'un test à l'autre → remis à zéro avant chaque test (`conftest.py`).
- L'URL de Neon (`postgresql://`) aurait chargé psycopg2 → convertie pour psycopg.
- Le téléchargement Litto3D calait → reprise automatique avec détection de blocage (`curl -C -`).
- Le contour du masque « mer » suivait aussi le bord du relevé → lignes coupées là où elles longent une zone sans données.
- Une cuvette mal détectée dans le moteur (le test d'eau continue s'arrêtait un point trop tôt) → trouvée par les tests, corrigée.

---

## 23/11/2026 — Thèmes : le socle

**Branche :** `feature/themes-socle`

### Ce qui a été fait
- Refonte du design décidée à partir d'un lookbook de 13 directions (accueil, transitions, deux par espace), toutes jugées bonnes : plutôt que d'en choisir une, l'application aura plusieurs thèmes complets, changeables dans l'interface (`docs/THEMES.md`).
- Socle : registre de thèmes, fournisseur qui charge seulement le thème choisi, sélecteur discret (thème, favoris, niveau d'animation Cinéma / Sobre / Immobile), voile pendant le changement.
- Le design d'origine devient le thème « Classique », sans aucun changement visible.
- Garde-fous : test de contrat (chaque thème fournit l'accueil, les quatre espaces et sa transition) et budget de poids vérifié en CI.

### Choix techniques
- **Thèmes globaux, transitions comprises** : mélanger les pièces de deux thèmes sonnerait faux.
- **Thème = présentation seulement** : données, logique et routes restent communes, pour éviter les écarts et les bugs entre thèmes.
- **Chargement à la demande, préchauffé au survol** : le paquet de départ passe de 137 à 125 ko gzip, les polices des espaces suivent leur thème.
- **Réglages dans le navigateur** (`localStorage`) pour l'instant ; les mettre dans le profil viendra si besoin.

### Ce qui a bloqué / Solutions trouvées
- Les prototypes du lookbook plantaient dans une fenêtre de taille nulle (onglet en arrière-plan) : leur script attend maintenant une vraie taille. Ils restent un outil de choix, pas du code repris tel quel.

---

## 23/11/2026 — Thème Papier : l'accueil

**Branches :** `feature/accueil-donnees`, `feature/theme-papier`

### Ce qui a été fait
- Les données du briefing sortent de l'affichage (`useBriefing`) : les thèmes en montrent le même contenu sans le recalculer.
- Phrase du jour calculée à partir des données (repos si la récupération n'est pas finie, sinon le type de bloc ; la mer ouverte, fermée ou « avant 17 h »).
- Thème Papier, accueil : feuille crème aux quatre bords repliés (un mot géant par espace), un bloc par espace avec sa jauge de progression, courbe de marée avec le danger heure par heure, ton jour et ton soir (couleurs inversées). Il apparaît dans le sélecteur ; ses espaces restent ceux de Classique pour l'instant.

### Choix techniques
- **Accueil lisible d'abord** : texte plus gros et mieux contrasté que dans le prototype, détails au survol retirés des infos essentielles.
- **Ton jour/soir propre au thème**, mémorisé dans le navigateur ; couleurs de danger identiques dans les deux tons.
- **Courbe de marée sans bibliothèque** (Catmull-Rom en Bézier) : le thème pèse 4 ko de JS.

### Ce qui a bloqué / Solutions trouvées
- Un test de l'accueil Classique manquait de `heures` et de `marees` dans ses données simulées, que la phrase du jour lit : complété pour coller à l'API réelle.
- Un test du sélecteur a échoué une fois sur une machine chargée : délai des attentes asynchrones élargi.

---

## 23/11/2026 — Thème Papier : la coque des espaces

**Branche :** `feature/papier-coque`

### Ce qui a été fait
- Coque commune des espaces Papier (feuille, en-tête et onglets, dos du pli vers l'accueil, ton jour/soir partagé avec l'accueil), avec une identité par espace : police, couleur et décor propres.
- Streetlifting, Marine et Vie courante passent dans la coque. Leurs pages intérieures s'affichent sur une plaque d'imprimerie qui garde leurs couleurs d'origine, en attendant leurs versions Papier.
- Les données de Marine (plages, conditions) sortent de l'affichage (`useMarine`), partagées par les deux thèmes.

### Choix techniques
- **Plaque plutôt que réécriture des 25 feuilles de style** : recolorer toutes les pages d'un coup mélangeait des fonds sombres écrits en dur et des textes devenus noirs, donc illisibles. Chaque page quitte la plaque quand elle est refaite.
- **Ton partagé par un petit magasin externe** (`useTon`) : le changer sur l'accueil le change dans les espaces, sans contexte à passer.
- **Défilement dans le contenu** : l'en-tête et le dos du pli restent en place.

---

## 23/11/2026 — Thème Papier : Marine, les conditions

**Branche :** `feature/papier-marine`

### Ce qui a été fait
- Page « Conditions » de Marine refaite pour Papier : la réponse d'abord (« Vas-y entre 13h30 et 15h30. », « Pas avant 9h. »), puis la plage en coupe dessinée à la gravure — sable en pointillé, eau en hachures qui monte et recule avec la marée, houle qui dérive selon la période — et un curseur pour voyager dans le temps.
- Instruments au trait (thermomètre avec le seuil de choc thermique à 15 °C, vent, vagues, courant, ciel) et frise de 48 heures (hauteur : le vent, couleur : le danger), qui suivent l'heure choisie.
- Le titre « answer-first » (`titreMarine`) et le meilleur créneau (`useCreneau`) sont communs aux thèmes.

### Choix techniques
- **Coupe schématique mais cohérente** : l'altitude du sable décroît toujours, ce qui permet de trouver la ligne de rivage par dichotomie pour n'importe quelle hauteur de marée.
- **Niveau d'eau animé par ressort** vers la valeur choisie, au lieu de sauter.

### Ce qui a bloqué / Solutions trouvées
- `coupe.ts` (géométrie) et `Coupe.tsx` (composant) ne différaient que par la casse : conflit sous Windows. Géométrie renommée `geometrieCoupe.ts`.
- Étiquettes de marée superposées : décalées et limitées à environ un cycle.

---

## 23/11/2026 — Thème Papier : Streetlifting, séance du jour et analyse

**Branche :** `feature/papier-streetlifting`

### Ce qui a été fait
- Séance du jour en « feuille de séance » : un exercice par ligne (rang en contour, nom en Anton, une case à cocher par série, charge en grand qui compte jusqu'à sa valeur), les raisons de l'auto-régulation en marge, l'avancement du bloc en crans qui montent.
- Analyse en une seule grande planche (tracé qui se dessine, hachures, valeur exacte au survol) et un rail de miniatures, une par grandeur : on compare cinq courbes d'un coup d'œil et on met celle qu'on veut sur la planche, sans tableau de bord.
- Les données sortent de l'affichage : `useSeanceDuJour`, `useAnalyse`, `metriques.ts`, partagés avec Classique.

### Choix techniques
- **Planche sans bibliothèque de graphiques** : tracé lisse et graduations ronds calculés à la main (`courbe.ts`), le thème reste à 19 ko de JS.
- **Un seul graphique grand plutôt que cinq petits** : le rail de miniatures suffit à comparer.

### Ce qui a bloqué / Solutions trouvées
- jsdom n'a pas de `ResizeObserver` : un stub muet dans la préparation des tests (les composants qui lisent leur largeur n'affichent alors pas leur graphique, ce que les tests n'ont pas à voir).
- Un axe ne montrait qu'une graduation : le pas de 2,5 est maintenant permis.

---

## 23/11/2026 — Thème Papier : Vie courante, « Aujourd'hui »

**Branche :** `feature/papier-vie-courante`

### Ce qui a été fait
- Page « Aujourd'hui » refaite pour Papier, calme et aérée : la phrase du jour en grand (Instrument Serif en italique), un anneau qui respire pour la récupération, une assiette dont les parts se remplissent pour l'écart mérité, des champs « sous une ligne » pour la nuit et la pesée. Aucun encadré, beaucoup d'air : tout l'inverse de Streetlifting.
- Les données et les trois gestes (noter l'écart, la nuit, la pesée) sortent de l'affichage dans `espaces/vie-courante/etat.ts`, partagés avec Classique.

### Choix techniques
- **Mêmes gestes dans les deux thèmes** : les fonctions `noterEcart`, `noterNuit` et `peser` sont communes, donc aucune fonctionnalité n'existe dans un seul thème.
- **Mouvement = souffle** : trois anneaux décalés qui respirent sur 7 secondes, rien ne clignote.

---

## 23/11/2026 — Thème Papier : Objectifs

**Branche :** `feature/papier-objectifs`

### Ce qui a été fait
- Espace Objectifs refait pour Papier : chaque objectif est une **drisse**, un fil vertical qu'on hisse. La pince monte (avec un ressort lent) à hauteur du pourcentage atteint, la cible flotte en haut, le fil est plein jusqu'à la pince et en pointillé au-dessus. Le principal est grand, avec sa fiche (mouvement, cible, échéance, 1RM estimé, blocs) ; les autres sont alignés à côté.
- Identité propre : violet, capitales larges (Unbounded), chiffres en mono, règle graduée le long du bord de la page.
- Données et gestes (créer, marquer atteint, abandonner, reprendre, mettre en avant, supprimer) sortent de l'affichage dans `espaces/objectifs/useObjectifs.ts`, partagés avec Classique.

### Choix techniques
- **Un fil par objectif, pas un graphique** : la tension vers la cible se lit sans légende, et c'est ce que le cahier des charges demandait (« la tension vers la cible »).
- **Même formulaire, même validation** : `creerObjectif` est commun.

---

## 23/11/2026 — Thème Papier : la transition

**Branche :** `feature/papier-transition`

### Ce qui a été fait
- Transition propre au thème : en entrant dans un espace, sa page se **déplie comme un rabat**, articulée sur le bord par lequel on y arrive (Marine sur son bord gauche, Vie courante sur son bord bas…), avec l'ombre du pli qui s'efface à mesure qu'elle s'ouvre. L'accueil reste dessous, tassé et assombri. Au retour, la page se replie.
- Le niveau d'animation s'applique : « Sobre » raccourcit la transition et réduit l'angle, « Immobile » la coupe.
- Les quatre espaces sont maintenant ceux de Papier : le thème ne charge plus Classique, et chaque espace ne se charge qu'à son ouverture (le thème pèse 5 ko de JS au départ).

### Choix techniques
- **La scène connaît son espace** (nouvelle propriété `espace` de `PropsScene`, nulle pour l'accueil) : la charnière se déduit de l'espace, pas du sens du trajet, donc l'aller et le retour utilisent le même pli.
- **L'espace est toujours au-dessus de l'accueil** (z-index), que l'on entre ou que l'on sorte : le rabat recouvre ou découvre l'accueil sans calcul de sens.
- **Polices rapatriées dans Papier** (Anton, Fraunces) puisqu'il n'importe plus Classique.

### Ce qui a bloqué / Solutions trouvées
- Après des changements de branche, Vite servait un ancien module (la page Marine montrait l'ancienne vue) : relance du serveur de développement, comme noté dans mes notes de projet.

---

## 24/11/2026 — Usage quotidien en local

**Branche :** `feature/lancement-local`

### Ce qui a été fait
- `lancer.bat` : construit l'interface, migre la base, sauvegarde, démarre sur http://localhost:8000 et ouvre le navigateur.
- Sauvegarde de la base SQLite (`app/core/sauvegarde.py`, `scripts/sauvegarder.py`) : copie datée cohérente même si l'application tourne, les 30 dernières gardées dans `sauvegardes/` (ignoré par Git). Sans effet sur PostgreSQL.
- Mode d'emploi : `docs/UTILISATION.md`.
- Parcours Streetlifting vérifié de bout en bout sur une base jetable : import d'un bloc, pesée, séance du jour, saisie, 1RM estimé, séance suivante avec charges calculées, évolution, suppression. Marine : conditions, assistant et carnet répondent avec les vraies données.

### Choix techniques
- **Sauvegarde par l'API `backup` de SQLite** plutôt qu'une copie de fichier : la copie reste cohérente même pendant une écriture.
- **Une seule adresse** (interface servie par FastAPI) : un seul processus à lancer, aucun proxy.

---

## 24/11/2026 — Un .exe pour lancer l'application

**Branche :** `feature/lanceur-exe`

### Ce qui a été fait
- `Oh Hisse.exe` : un petit lanceur (C#, 8 ko) qui démarre `lancer.bat` depuis son propre dossier et en renvoie le code de sortie, avec une icône (carré encre, « OH » crème, point orange).
- `outils/construire-exe.ps1` le reconstruit en une commande ; `outils/lanceur/Lanceur.cs` en est la source.

### Choix techniques
- **Compilateur fourni avec Windows** (csc.exe du .NET Framework) : rien à télécharger ni à installer, et le code du lanceur est lisible dans le dépôt.
- **Un lanceur, pas une application empaquetée** : la logique reste dans `lancer.bat`, donc une seule chose à maintenir. Le .exe n'est pas versionné (`*.exe` ignoré) ; le script de construction l'est.
- **Non signé** : Windows SmartScreen peut avertir au premier lancement (documenté).

### Correctif : lanceur copié sur le Bureau
- Copié sur le Bureau, le lanceur ne trouvait plus `lancer.bat`. Il mémorise maintenant le dossier du projet à la construction (fichier généré, ignoré par Git) et le cherche à côté de lui, puis à cet endroit.
- Le navigateur n'attend plus d'être ouvert avant le serveur, et la fenêtre reste ouverte en cas de problème (uv ou Node absents, port 8000 pris, erreur).

---

## 24/11/2026 — Une vraie application

**Branche :** `feature/appli-bureau`

### Ce qui a été fait
- `Oh Hisse.exe` devient une application : plus de fenêtre noire ; le serveur démarre en arrière-plan, l'interface s'ouvre dans sa propre fenêtre (navigateur Chromium en mode application, avec un profil à part), et la fermer arrête le serveur. Les erreurs s'affichent dans une boîte de dialogue, le détail dans `journal-lancement.txt`.
- Papier devient le thème par défaut (Classique reste le thème de secours). Les réglages ne sont mémorisés qu'après un vrai choix, et sous une nouvelle clé : l'ancienne avait figé Classique dès la première visite, d'où « ça démarre l'ancienne version ».
- Port configurable (`OH_HISSE_PORT`).

### Choix techniques
- **Mode application d'un navigateur déjà installé** plutôt qu'Electron ou Tauri : aucun téléchargement de plusieurs dizaines de Mo, pas de moteur de plus à maintenir. Brave, Chrome, Edge et Opera sont reconnus.
- **Profil dédié** (`%LOCALAPPDATA%\OhHisse\profil`) : la fenêtre est un processus à elle, que le lanceur peut attendre pour savoir quand arrêter le serveur.

### Ce qui a bloqué / Solutions trouvées
- Le lanceur n'arrivait jamais à voir le serveur : sa vérification passait par le proxy système et par `localhost` (IPv6 d'abord, alors que le serveur n'écoute qu'en IPv4). Elle interroge maintenant `127.0.0.1` sans proxy. Trouvé en suivant l'état du serveur, de la fenêtre et du lanceur seconde par seconde.

---

## 24/11/2026 — Pas d'écran de connexion en local

**Branche :** `feature/sans-connexion-local`

### Ce qui a été fait
- Mode `OH_HISSE_SANS_CONNEXION=1` : sans jeton valide, l'API ouvre le compte personnel (le premier compte non démo). L'interface reçoit un utilisateur connecté dès son premier appel : l'écran de connexion n'apparaît jamais.
- Activé par `lancer.bat` (donc par `Oh Hisse.exe` et le raccourci). Le travail commencé sur un écran de connexion Papier est mis de côté (remisé), « on verra plus tard ».

### Choix techniques
- **Garde-fous plutôt qu'un simple interrupteur** : le serveur refuse de démarrer en production avec ce mode, ne sert que `localhost` / `127.0.0.1` (contre le « DNS rebinding » : un site qui ferait résoudre son nom vers localhost ne peut pas atteindre l'application), et ne choisit jamais un bac à sable démo.
- **Rien ne change pour la mise en ligne** : sans la variable, la connexion reste obligatoire, comme avant.

### Ce qui a bloqué / Solutions trouvées
- Mes nouveaux tests faisaient échouer deux tests d'autres fichiers : la fixture vidait le cache de configuration avant de restaurer l'environnement, ce qui gardait le mode actif pour la suite. L'environnement est restauré d'abord.

---

## 24/11/2026 — Icône et raccourci

**Branche :** `feature/icone-raccourci`

- Nouvelle icône, dessinée par le script de construction : fond nuit en dégradé, la croix des quatre espaces (vert en haut, orange à gauche, bleu à droite, violet en bas) autour d'un « ! » crème. Un seul fichier `.ico` à cinq tailles (256, 64, 48, 32, 16) pour rester net partout.
- `outils/creer-raccourci.ps1` crée le raccourci « Oh Hisse » sur le Bureau avec cette icône.
- Essai en conditions réelles par le raccourci : démarrage en 6 s, fenêtre « Oh Hisse ! », arrêt complet du serveur à la fermeture.
- Corrigé au passage : les routes prenaient le jour du serveur (UTC) au lieu du jour de Paris, donc entre minuit et 1 h ou 2 h à Paris l'application et ses tests n'étaient pas d'accord sur la date. Tout passe par `vie_courante.aujourdhui()`.

---

## 24/11/2026 — Accueil Papier plus lisible

**Branche :** `feature/papier-accueil-lisible`

- Le centre de l'accueil est posé un peu plus haut (surface plus claire, filet, ombre légère) et un filet sépare la croix des quatre espaces : les frontières se lisent mieux.
- La phrase du jour dit enfin quelque chose d'utile : la séance du jour en gros (« Force · séance 9/12 »), son premier exercice dessous, puis la récupération et la mer en clair. Fini « la mer est fermée » : « Mer : danger rouge, vent 15 km/h. Pas de sortie conseillée. »
- Le mode sombre existait déjà (un petit « Soir » presque invisible) : le bouton s'appelle « Mode sombre / Mode clair » et se voit.

---

## 24/11/2026 — Pages intérieures accordées au thème

**Branche :** `feature/papier-pages-accordees`

### Ce qui a été fait

- Fini la « plaque » sombre : saisie, calendrier, blocs, sommeil, briefings, assistant, carte et carnet s'affichent maintenant aux couleurs de la feuille, en clair comme en sombre.
- Les feuilles de style de ces pages n'écrivent plus aucune couleur de surface en dur : elles utilisent des jetons (`--surface`, `--creux`, `--filet`, `--sur-accent`…) que chaque thème redéfinit. Classique garde ses valeurs d'origine, Papier donne les siennes ; un futur thème n'a qu'à faire de même.

### Ce qui a bloqué / Solutions trouvées

- Le panneau « Récapitulatif » de la saisie débordait de sa carte et sous le dos du pli (les champs et les neuf boutons de ressenti avaient une largeur minimale plus grande que la colonne) : colonnes `minmax(0, 1fr)`.
- La carte de Marine reste sombre : c'est son fond de carte.

---

## 24/11/2026 — Panneaux dépliables

**Branche :** `feature/papier-bandeau-panneaux`

- Nouveau composant `Panneau` (thème Papier) : un titre et un résumé toujours visibles, le détail se déplie dessous, et le choix est retenu d'une visite à l'autre. Même geste, même place partout.
- Appliqué là où l'écran était chargé : les raisons de chaque charge (séance du jour), la frise des 48 heures (Marine), le pourquoi de la récupération et le détail des points de l'écart (Vie courante). L'essentiel reste lisible d'un coup d'œil, la précision est à un clic.
- Les lignes de houle derrière le contenu de Marine sont plus discrètes : elles gênaient la lecture du bas de page.

---

## 24/11/2026 — Thème Estampe

**Branche :** `feature/theme-estampe`

### Ce qui a été fait
- Troisième thème : **Estampe**. Un accueil en canvas 2D où quatre faisceaux de fils d'encre partent des bords et disent chacun une donnée par leur mouvement (récupération, bloc, danger de la mer, progression), un centre qui est le briefing, et une transition en « passe d'encre ». Jour ou sombre.
- Les quatre espaces, avec toutes leurs pages, s'affichent dans une coque d'imprimeur (en-tête de relevé, faisceau de fils sur le bord d'entrée). Le mode sombre est maintenant un réglage commun à Papier et Estampe (`themes/ton.ts`).
- Pour que les pages d'origine servent à tous les thèmes : elles ne contiennent plus aucune couleur en dur (jetons de surface, y compris le texte du danger en mer), la page Objectifs est séparée de son enveloppe Classique, et les barres de défilement suivent le ton.

### Ce qui a bloqué / Solutions trouvées
- `fils.ts` et `Fils.tsx` ne diffèrent que par la casse : tsc refuse sous Windows. Le modèle s'appelle `modele.ts`.
- Les libellés des bords tombaient dans la réserve du centre : ils sont maintenant au bord de l'écran, sur une petite plaque qui coupe les fils.

---

## 24/11/2026 — Thème Matière

**Branche :** `feature/theme-matiere`

### Ce qui a été fait
- Quatrième thème : **Matière**, un banc d'essai. Sur une dalle de carbone (sombre) ou de béton (jour), quatre plaques en croix : de l'acier poli par le bloc aux couleurs de revenu de la friction, un estran que la vraie marée couvre, de l'albâtre éclairé par la récupération, un polymère aux franges de contrainte qui se resserrent vers la cible. Au centre, le briefing sur la dalle nue.
- Les espaces portent l'échantillon de leur matière. La transition est une plaque qui se pose.
- Les quatre espaces communs sont maintenant fabriqués par `themes/espacesCommuns.tsx` : un thème n'écrit plus que sa coque, les pages sont partagées et accordées par les jetons. Estampe en profite aussi.

### À savoir
- Pas de WebGL : tout est en canvas 2D, le thème pèse 5 ko de JS.

---

## 24/11/2026 — Panneaux accordés dans Estampe et Matière

**Branche :** `feature/themes-panneaux-accordes`

- Audit page par page d'Estampe et de Matière, clair et sombre. Trois choses n'étaient pas accordées :
  - les titres des cartes de briefing prenaient les polices propres à chaque espace d'origine (Anton, Fraunces…), absentes de ces thèmes : elles sont maintenant des jetons (`--police-streetlifting`…) que chaque coque redéfinit ;
  - les panneaux teintés du carnet, de l'assistant, du sommeil et d'« Aujourd'hui » étaient translucides sur le papier, donc ternes : ils reposent sur `--fond-panneau` ;
  - la carte de Marine restait sombre : elle prend un fond clair dans un thème de jour, et ses surcouches (vent, bord de l'eau, tracé) changent de couleur avec.
- Non vérifié : les tuiles de la carte (pas de réseau dans mon environnement de test) ; seul le cadre et la palette l'ont été.

---

## 24/11/2026 — Vues de Streetlifting propres à Estampe et à Matière

**Branche :** `feature/themes-vues-streetlifting`

- **Estampe :** la séance du jour est un relevé (strates du bloc encrées jusqu'à la séance du jour, tableau réglé, charge en italique) ; l'analyse est mise en page par filets et petites capitales.
- **Matière :** la séance du jour est une plaque d'acier dont les bandes (une par séance du bloc) prennent les couleurs de revenu de la friction, puis une plaque gravée par exercice ; l'analyse est faite de plaques posées sur la dalle.
- Un thème peut maintenant donner ses vues à `EspaceStreetliftingCommun` (celles qu'il ne donne pas restent les pages communes). L'analyse a une structure commune (`AnalyseThemee`) dont la feuille de style fait la page de chaque thème. `Panneau` et la miniature de courbe sont partagés entre thèmes.

---

## 24/11/2026 — Vues de Marine propres à Estampe et à Matière

**Branche :** `feature/themes-vues-marine`

- **Estampe :** les conditions sont un relevé de marégraphe : la marée en courbe d'encre fine hachurée dessous, avec les marées extrêmes en petites capitales et un repère à l'heure choisie ; les instruments sont posés sur des filets, les chiffres en italique.
- **Matière :** la marée est une plaque d'estran (le sable à gauche, l'eau qui arrive par la droite et avance avec la marée, clapot qui dérive, front sombre au rouge, eau noire et figée au noir) ; les instruments sont des plaques gravées.
- Structure commune (`ConditionsThemee`) : la réponse, le graphique du thème, le curseur de temps, cinq instruments, la frise des 48 heures dans un panneau. Le thème fournit sa feuille de style et son graphique.

---

## 24/11/2026 — Vues de Vie courante propres à Estampe et à Matière

**Branche :** `feature/themes-vues-vie-courante`

- **Estampe :** « Aujourd'hui » est un relevé calme : la phrase en italique, la récupération en faisceau de fibres qui s'encrent, l'écart en quatre strates, les rubriques sur filets.
- **Matière :** la récupération est un disque d'albâtre traversé par la lumière du jour (il s'éteint quand on est peu récupéré), l'écart quatre éprouvettes de polymère, les rubriques des plaques.
- Structure commune (`AujourdhuiThemee`) avec les formulaires de nuit et de pesée ; chaque thème donne ses deux jauges et sa feuille de style.

---

## 24/11/2026 — Vues d'Objectifs propres à Estampe et à Matière

**Branche :** `feature/themes-vues-objectifs`

- **Estampe :** chaque objectif est une drisse : des câbles tendus du bord vers le centre, dont le mou disparaît avec la progression ; fiche sur filets, chiffres en italique.
- **Matière :** chaque objectif est une éprouvette de polymère sous lumière polarisée, aux franges de contrainte de plus en plus serrées, cadre net à 100 % ; fiche sur plaque.
- Structure commune `ObjectifsThemee`. Le formulaire de création reste celui des pages communes (aux jetons du thème) : il garde des coins arrondis même dans Estampe, à reprendre si tu veux un formulaire tout en filets.
- Avec cette brique, les quatre espaces ont une vue propre dans Estampe comme dans Matière.

---

## 24/11/2026 — La carte de Marine s'affiche enfin

**Branche :** `fix/carte-travailleur`

- **Cause :** MapLibre 6 charge son travailleur depuis un fichier à part (`maplibre-gl-worker.mjs`) qu'il cherche à côté du morceau de la carte. Vite ne l'embarquait pas : le journal du lanceur montrait `GET /assets/maplibre-gl-worker.mjs → 404`, et la carte restait vide. En développement tout marchait, d'où le piège.
- **Correction :** un petit plugin Vite (`vite.config.ts`) livre le travailleur sous `assets/maplibre-gl-worker.js` (un nom en `.js`, que tout serveur sert en JavaScript), et `Carte.tsx` lui indique cette adresse dans l'application construite.
- **Garde-fou :** `npm run budget` (CI) échoue si le travailleur est absent du build, et lui donne sa propre limite de poids.
- Vérifié dans l'application construite : fond de carte, trait de côte, spots et vent, en ton jour comme en ton sombre.

---

## 25/11/2026 — Variantes d'espace : le mécanisme

**Branche :** `feature/variantes-mecanisme`

- Les 13 directions du lookbook : trois accueils (les trois thèmes), deux transitions et deux directions par espace. Les directions d'espace deviennent des **variantes** choisissables espace par espace (décidé avec toi : « les autres directions d'espace »).
- Mécanisme seul dans cette brique, sans variante encore : `variantes/` (registre qui se remplit tout seul, fournisseur, composant `Vue`, choix mémorisé) et une section « Vues des espaces » dans les réglages, invisible tant qu'aucune variante n'existe.
- Les quatre thèmes passent leurs pages principales par `Vue` : Classique, Papier, et les deux coques communes (Estampe, Matière).

---

## 07/12/2026 — Les 8 variantes d'espace, et des formes qui suivent le thème

**Branche :** `feature/themes-coherence-formes`

- **Variantes d'espace livrées** (PR 63 à 70), une par direction du lookbook : Streetlifting (Ligne de charge, Banc d'essai), Marine (Le Relevé Vivant, L'Étale), Vie courante (Rémanence, Le Tirage du jour), Objectifs (Drisses de Gabo, Tirage et Calque). Chacune est relue par un second agent, qui a trouvé et fait corriger de vrais défauts (NaN affiché, étiquettes qui débordent, contrastes, écritures sans réseau, focus clavier). Poids : 6 à 15 ko de JS gzip chacune, chargées à la demande.
- **Formes des pages communes :** les angles arrondis des pages intérieures (saisie, calendrier, blocs, carnet, briefings…) étaient écrits en dur, donc identiques dans tous les thèmes : des cartes rondes et ombrées dans Estampe, qui est tout en filets. 64 angles passent par quatre jetons (`--rayon-grand`, `--rayon-carte`, `--rayon-petit`, `--rayon-pastille`) que chaque thème redéfinit : Estampe en angles droits et sans ombre, Matière en plaques à peine adoucies, Classique et Papier inchangés.
- **Bandeau de la démo :** posé en haut il recouvrait le titre de chaque espace ; il est maintenant en bas, au centre.
- Le test `FournisseurTheme` (instable quand la machine est chargée) a un délai plus large.
- Reste : « Se déconnecter » apparaît encore en mode sans connexion (le serveur ne dit pas à l'interface que ce mode est actif : à faire avec un champ d'API).

---

## 07/12/2026 — Lancement local rapide

**Branche :** `feature/lancement-rapide`

- **Mesuré avant de corriger** (même protocole, 3 passes chacun, du double-clic à `/api/docs` en 200) : 5,4 s avant, **1,6 s** après. Détail de l'ancien lancement : build de l'interface 1,8 s (dont 0,75 s pour `npx` seul), `alembic upgrade head` 1,1 s *pour ne rien faire*, sauvegarde 0,5 s (presque tout l'import de la configuration), serveur 1,7 s.
- `lancer.bat` ne fait plus que les vérifications ; tout le reste est dans `backend/scripts/demarrer.py` (un seul processus Python, les imports ne sont payés qu'une fois). Les décisions « faut-il refaire ça ? » sont des fonctions pures dans `app/core/lancement.py`, testées (`tests/test_lancement.py`), dont une qui compare la tête de migrations lue dans les fichiers à celle d'Alembic.
- **Sauvegarde plus sûre** : avant une migration (et non après), et seulement si la base a changé. Avant, chaque lancement faisait une copie : dix lancements dans la journée chassaient les 30 copies gardées.
- `uv sync` seulement quand `uv.lock` ou `pyproject.toml` est plus récent qu'un témoin dans `.venv` ; sans réseau on garde l'installation existante au lieu d'afficher « l'installation a échoué ».
- `lancer.bat` passe en CRLF (`.gitattributes`) : avec des fins de ligne LF, `cmd.exe` peut mal lire les étiquettes `goto`.
- **Pas fait, volontairement** : ouvrir la fenêtre sur `127.0.0.1` au lieu de `localhost`. Le navigateur range thème, variantes et réglages dans le `localStorage` *par adresse* : changer d'adresse les aurait tous remis à zéro.
- **Reste** (brique à part, car elle touche au comportement de Marine) : l'erreur passagère la plus probable, les trois appels Open-Meteo successifs de `/api/marine/conditions` sans nouvelle tentative côté interface quand le réseau n'est pas prêt.
- `Oh Hisse.exe` n'est pas versionné : il faut le reconstruire (`outils\construire-exe.ps1`) pour avoir la fenêtre d'attente. Sans cela, il profite quand même du nouveau `lancer.bat`.

---

## 07/12/2026 — Import de bloc : coller le JSON, objectif créé tout seul

**Branche :** `feature/import-bloc-colle`

- **Coller sans fichier :** bouton « Coller et importer » (lit le presse-papiers) et zone de texte. Le texte collé est lu avec indulgence (balises ```json, phrases autour, commentaires, virgules en trop, guillemets typographiques, BOM) ; un JSON cassé est signalé avec sa ligne et sa colonne.
- **Objectif dans le JSON :** un champ `objectif` (`exercice`, `valeur_cible_kg`, `date_cible`, et facultativement `titre`, `type`, `principal`) crée l'objectif dans Objectifs et le rattache au bloc. Un objectif en cours de même cible ou de même titre est retrouvé, pas dupliqué. Principal par défaut s'il n'y en a pas déjà un.
- **Plus tolérant côté serveur :** l'exercice se reconnaît par son nom (« Tractions », « Muscle up »…), le programme enregistré garde l'identifiant ; les séries s'écrivent aussi « 3-5 » ou « 3 à 5 ».
- L'exemple `docs/exemples/bloc-force.json` porte maintenant son objectif.
- L'import du fichier d'exemple passait déjà côté serveur (testé avec et sans BOM) : l'échec venait donc du contenu ou du fichier collé. Les messages d'erreur disent maintenant précisément quoi corriger.

---

## 07/12/2026 — Marine : plus d'erreur au premier affichage

**Branche :** `feature/marine-conditions-fiables`

- **Cause probable** (lue dans le code, pas observée chez toi) : au lancement, l'accueil, la carte et la page Marine demandent les conditions en même temps ; le cache est vide, chaque demande faisait trois appels Open-Meteo **à la suite** (10 s de délai chacun), sans nouvel essai. Un réseau pas encore prêt donnait une erreur qu'un rechargement faisait disparaître.
- **Serveur :** les trois relevés en parallèle ; délai de 3 s pour se connecter et 6 s pour lire ; un échec passager (réseau, délai, 429, 5xx) est retenté une fois ; des demandes identiques simultanées ne font qu'un appel, et celles qui attendaient pendant un échec reçoivent le même verdict (5 s) ; cache réchauffé en tâche de fond au démarrage.
- **Interface :** la page Marine et la carte réessaient deux fois (0,8 s puis 1,6 s) avant d'afficher une erreur ; l'écran reste « en chargement » pendant ce temps. Le briefing d'accueil est inchangé : il tolère déjà l'absence de la mer et ne doit pas attendre.
- **Mesuré** sur le serveur seul : conditions en 0,17 s avec réseau ; réseau bloqué (proxy injoignable), 503 en 4,4 s pour une demande arrivée pendant le réchauffement.
- Les tests n'appellent jamais le réseau : le réchauffement du démarrage y est neutralisé (`conftest.py`).

---

## 07/12/2026 — Avant la mise en ligne : durcissement

**Branche :** `feature/securite-en-ligne`

- **Faille corrigée :** la limite de 5 essais de connexion par minute se contournait. Avec `--forwarded-allow-ips='*'`, uvicorn prend la **première** adresse de `X-Forwarded-For`, que le client écrit lui-même (lu dans son code). Le comportement exact du proxy de Render n'est pas documenté de façon fiable : aucune protection ne repose donc sur l'adresse seule. S'ajoutent une limite **par compte** (10 échecs par quart d'heure) et un **plafond global** (60 essais par minute ; 100 démos par heure). La mémoire des limiteurs est bornée.
- Revers assumé : quelqu'un qui connaît ton e-mail peut bloquer ta connexion un quart d'heure en se trompant dix fois. Ta session déjà ouverte n'est pas touchée.
- **En-têtes** sur toutes les réponses, dont une politique de contenu : aucun script externe ni en ligne, et un seul domaine extérieur (le fond de carte OpenFreeMap). Vérifié dans l'application construite, thème Papier : aucune violation sur l'accueil et les quatre espaces, carte comprise.


---

## 07/12/2026 — Analyse : les exercices principaux seulement, dans tous les thèmes

**Branche :** `feature/analyse-principaux`

- La page commune filtrait déjà les principaux, mais les analyses de Papier, d'Estampe, de Matière et des variantes proposaient aussi l'isolation et le squat. Le filtre est passé dans le hook commun (`useAnalyse`) : une seule règle pour toutes les vues. Ces exercices ne comptent que pour la récupération.

---

---

## 07/12/2026 — Socle en ligne : des comptes pour les potes

**Branche :** `feature/inscription-sur-invitation`

Décidé avec la carte blanche du 07/12/2026 :
- **Invitation uniquement** : pas d'inconnus ni de robots, coût maîtrisé. **Aucun e-mail** : l'administrateur transmet lui-même les liens, donc aucun service extérieur à configurer.
- Le jeton d'un lien est dans le **fragment** de l'adresse (après `#`), jamais envoyé au serveur ni écrit dans un journal ; la base n'en garde qu'une empreinte ; un lien ne sert qu'une fois.
- Le **premier compte** devient administrateur (migration, et `creer_compte.py` sur une base neuve). Il ne se supprime pas depuis l'application.
- Le jeton de session porte une **version** : changer de mot de passe ferme les autres appareils. La mise à jour ne déconnecte personne.
- L'**export** parcourt toutes les tables : une table ajoutée demain est exportée sans qu'on y pense (un test l'exige).
- Pas encore : pseudo unique, visibilité entre amis (ils viendront avec les cercles), copie de l'historique local vers la base en ligne, sauvegarde planifiée de la base en ligne.

---

## 07/12/2026 — Import de bloc indulgent, avec aperçu

**Branche :** `feature/import-bloc-apercu`

- **Pourquoi le collage échouait :** le journal du lanceur ne montrait aucun envoi vers l'import : le texte était rejeté par l'interface avant le serveur. `JSON.parse` refuse les caractères qu'un copier-coller glisse sans qu'on les voie (espaces insécables, apostrophes courbes), que le nettoyage précédent ne traitait pas ; et le message d'erreur pouvait rester hors de l'écran.
- **Lecture côté serveur** (`moteurs/lecture_json.py`, pur et testé) : espaces invisibles, tous les guillemets, virgules en trop ou oubliées, commentaires, balises ```json, mots de Python, virgule décimale ; sinon la ligne, la colonne et la correction. Un texte coupé n'est jamais refermé à ta place.
- **Normalisation** (`moteurs/import_bloc.py`, règles dans `regles/import_bloc.toml`) : nombres en texte, « 5x3 RPE 8 » sur une ligne, noms de champs en français ou en anglais, variantes des noms d'exercice (« Traction lestée », « bench », « SDT »), valeurs par défaut annoncées, objectif écrit en phrase. Un exercice inconnu ou de renfo est écarté avec un avertissement, jamais remplacé.
- **Aperçu avant import** (`POST /api/streetlifting/blocs/apercu`) : rien n'est enregistré avant « Importer ce bloc ». Un Ctrl+V dans la zone suffit à lancer la lecture. La réponse s'affiche sous les boutons et défile jusqu'à l'écran.
- L'ancien lecteur côté interface (`blocJson.ts`) est supprimé : une seule lecture, testée.


---

---

## 07/12/2026 — Saisie de séance en trois modules

**Branche :** `feature/saisie-modules`

- **Trois modules, aucun obligatoire**, chacun avec sa couleur (mêlée à l'encre du thème pour rester lisible) : Force (rouge, exercices principaux), Volume (bleu, principaux plus légers et isolation), Poids de corps (vert). Un module s'ajoute d'un clic ; trois modèles de séance posent les modules d'un coup. Résumé par module dans le récapitulatif.
- **Séries copiées :** corriger les répétitions ou la charge d'une série la recopie dans les suivantes restées identiques et pas encore faites (sans RPE).
- **Contrôles de la brique 5 de la récupération par muscle** intégrés : prise par série sur les tractions, back-off coché série par série, isolation comptée en séries seulement.
- **Anciennes séances :** rangées à l'écran d'après l'exercice, sans module inventé à l'enregistrement.
- Dépend du serveur pour le module Poids de corps (exercices et champ `module`, session « Récupération par muscle ») : sans eux, ce module n'est pas proposé.
- **Top set + back-off** (le « top 7 » du message d'origine, précisé le 07/12) : dans le module Force, un clic transforme l'exercice en une série lourde suivie de trois back-off. La charge des back-off est le top set moins 10 % de la charge totale soulevée (poids du corps compris au lest), au pas des disques, et suit le top set tant qu'ils ne sont pas faits. Le repère de 10 % est un choix, modifiable à la main.

---

## 08/12/2026 — Succès et badges

**Branche :** `feature/succes`

- Les badges étaient rangés en « V+ » (notes 02 et 07 du CDC) : demandés le 07/12/2026, ils sont construits.
- **53 succès** dans `regles/succes.toml`, calculés par des fonctions pures (`moteurs/succes.py`) sur tout l'historique.
- **Pas de recalcul à chaque affichage** : toute écriture d'une donnée personnelle marque son propriétaire « à recalculer » (un écouteur sur la session, aucune route à modifier) ; le calcul a lieu à la consultation suivante, et une fois par jour pour les succès liés à la durée. Il relit tout l'historique du compte : peu de chose à cette échelle, et toujours juste après une correction (au lieu de compteurs incrémentaux, plus fragiles).
- **Sécurité en mer** : tout succès de mer exige un niveau vert, aucun sous 10 °C ni au-delà du temps conseillé. La tempête reste le clin d'œil secret de la note 07 : pas d'emplacement avant, pas d'annonce.
- Les insignes disent la rareté par leur forme (anneaux, hachures, rayons), pas par la seule couleur.
- La vitrine et « Mon compte » prennent la **coque du thème** (feuille Papier, relevé Estampe, plaque Matière, jour ou sombre) ; Classique garde son fond sombre. Aucune couleur de surface en dur. L'annonce et l'étoile, qui flottent au-dessus de tout, restent sombres comme le panneau des réglages.
- Pas dedans : XP et niveaux, classements entre amis.

---

## 07/12/2026 — Séances lisibles : titres courts, une couleur par type, planning au calendrier

**Branche :** `feature/seances-lisibles`

- **Une seule règle de titre et de type** (`moteurs/seances.py`, testée sur le programme réel), utilisée par le calendrier, la séance du jour, les blocs, l'accueil et le briefing : « Traction 3×5 », « Traction 5×5 PDC ». Dès qu'un exercice de force est présent la séance est « force » ; 6 répétitions et plus à la charge, « volume » ; sans lest, « poids de corps ». Le nom saisi à la main est conservé dans le détail.
- **Calendrier :** une couleur par type ; en plein les séances faites, en pointillé les séances programmées. Une séance programmée disparaît quand sa date est passée ou quand elle est faite. On l'ouvre pour la lire et « Faire cette séance » pré-remplit la saisie, rattachée au bloc.
- **Programmes écrits en toutes lettres :** la date (« Ven. 11 déc. », « 14-20 déc. »), le type (LOURD, VOLUME, PDC) et les charges (« @ 12,5 kg ») sont lus dans le nom de la séance, sans rien réécrire en base. L'import garde aussi les champs `date`, `type`, `consigne` et `charge_kg`.
- **La charge écrite au programme** est celle de la séance du jour : l'auto-régulation ne la remplace plus.
- **Rouvrir un bloc** clos (il n'y avait aucun moyen de revenir sur « Clore aujourd'hui »).

---

## 07/12/2026 — Les blocs dans Objectifs, et les séances d'avant la première pesée

**Branche :** `feature/blocs-dans-objectifs`

- **Les blocs quittent Streetlifting pour Objectifs** (onglet « Blocs », dans les quatre thèmes) : ce sont les programmes qui mènent aux caps. L'ancienne adresse redirige. « Rattacher un bloc » depuis un objectif ouvre l'import avec cet objectif : le bloc importé lui est rattaché.
- **Audit de cohérence sur une copie des données réelles :** l'objectif annonçait « saisis des séances avec RPE » alors que des séances avec RPE existaient. Ce qui manquait était une pesée, et une pesée saisie après coup n'aurait jamais compté pour les séances précédentes. La toute première pesée vaut désormais pour les séances des trois semaines d'avant (marquée « pas à jour »), et le message dit ce qui manque vraiment.

---

## 07/12/2026 — Retours à l'usage : charges justes, explications en clair, saisie empilée

**Branche :** `fix/retours-lisibilite`

- **Une séance facile ne mesure plus le max :** la séance au poids du corps à RPE 6 faisait tomber le 1RM de +45 à +24 kg, plonger la courbe et baisser les charges proposées. Le 1RM ne se mesure que sur des séries à RPE 7 ou plus (ou en échec) ; c'est un choix de modélisation, à calibrer. L'auto-régulation garde un repli quand il n'y a que des séries faciles.
- **La charge à l'écran est toujours la bonne :** le compteur animé partait de zéro et pouvait rester figé sur une valeur fausse.
- **« Pourquoi cette charge » en phrases simples**, la principale visible sans rien ouvrir ; la consigne longue du programme est repliée.
- **Analyse :** « Max estimé » (le meilleur des quatre dernières semaines) et « Record », avec une phrase qui dit ce que veut dire « +20 kg ».
- **Calendrier :** la pastille de ressenti est retirée des vignettes, son vert se confondait avec « poids de corps ».
- **Saisie :** les trois modules gardent leur place les uns sous les autres, et chacun se referme (avec confirmation s'il est déjà noté).

---

## 07/12/2026 — La progression part de ton max, pas de zéro

**Branche :** `feature/max-de-depart`

- Un objectif affichait « 53 % » pour un max déjà acquis avant de commencer. La progression se compte maintenant du **max de départ** à la cible.
- Le départ est celui que tu indiques (à la création, sur la fiche de l'objectif, ou `depart_kg` dans le JSON d'un bloc) ; seules les séances depuis ce jour comptent alors. Sans indication, la première estimation connue sert de départ, et la fiche le dit (« estimé »).
- Migration `d5a2c9e17f30` : deux colonnes facultatives, aucune donnée touchée.
---

## 07/12/2026 — Le centre de l'accueil, qu'on lit d'un coup d'œil

**Branche :** `feature/carte-du-jour`

- Le paragraphe central (« À la une… ») ne se lisait pas. Il est remplacé par une carte commune à Papier, Estampe et Matière (`accueil/CarteDuJour`) : la séance du jour encadrée de la couleur de son type, son titre court et sa charge en grand, puis trois lignes à pastille de couleur (récupération, mer avec son niveau de danger, objectif), chacune cliquable. Classique garde son tableau de bord.
- **Objectif à préciser :** quand l'estimation du max dépasse déjà la cible sans max de départ indiqué, l'appli n'annonce plus « 100 % » : elle demande le max réel.

---

## 08/12/2026 — Niveaux et rangs de force

**Branche :** `feature/niveaux`

- **Deux choses séparées** : le niveau récompense la régularité (points déduits de l'historique, plafonnés à 300 par semaine ; une sortie au noir ne rapporte rien de plus que d'avoir été actif), les rangs disent la force. S'entraîner plus ne fait donc pas passer pour plus fort, et pousser le volume ou sortir par mauvais temps ne paie pas.
- **Tous les nombres sont des choix de jeu** (`regles/niveaux.toml`), pas des normes publiées : barème, courbe (`50 × (n−1)^1,7`), seuils des rangs.
- **Repères femmes** (réglage facultatif) : les seuils sont multipliés par 0,72, le rapport entre les références femmes et hommes de l'IPF GL à 63 kg (0,70 au développé, 0,73 au total). L'appliquer à tous les mouvements est une simplification.
- Écart avec le dossier de recherche : le développé couché a un rang par rapport au poids du corps, comme les autres, plutôt qu'en points IPF GL (validité échue fin 2023, et il faudrait le sexe de chacun). L'IPF GL reste candidate pour les classements entre amis.
- Aucun registre de points : tout se recalcule avec les succès, donc une séance corrigée corrige les points.

---

## 08/12/2026 — Le max estimé, justifié

**Branche :** `feature/max-explique`

- L'analyse montre le calcul du max avec les nombres de la série retenue, sa fourchette et sa fiabilité (`GET /api/streetlifting/max/{exercice_id}`).
- **Au lest** (traction, dips, muscle-up), le poids du corps compte dans la charge ; **à la barre** (développé, soulevé de terre), non.
- **Développé couché :** pourcentages propres, tirés de la méta-analyse de Nuzzo et al. 2023.
- **Moins optimiste :** une séance est mesurée par sa série la plus lourde (la première à ce poids), et non par la plus flatteuse. Sur les données du 01/12, le max passe de +45,1 à +41,3 kg.
- Méthode, sources et hypothèses : [`docs/recherche/max-estime.md`](recherche/max-estime.md).

---

## 08/12/2026 — Classements entre amis

**Branche :** `feature/classements`

- La « version sociale » était rangée à part dans la note 02 du CDC : demandée avec la mise en ligne, elle commence ici par des **cercles** (pas de classement public, pas de demandes d'amis à gérer).
- **Ce que les autres voient** : le nom, le titre et le score. Jamais le poids, les séances ni les notes ; le détail du calcul, qui contient le poids, n'est envoyé qu'à la personne concernée (test dédié). Le partage se coupe espace par espace. La démo n'a pas de cercle.
- **En mer, rien ne récompense le danger** : sorties au vert seulement, distance seulement dans les temps conseillés.
- **Équité** : force corrigée du poids du corps, repères femmes, et un tableau de progression pour les débutants. Calculs, source et hypothèses : `docs/recherche/classements.md`.
- Les scores sont gardés avec les statistiques des succès : pas de recalcul tant que personne n'a rien saisi.


---

## 08/12/2026 — Clusters et méthodes d'intensification

**Branche :** `feature/methodes-intensification`

- Une série peut porter une méthode : cluster, échelle, dégressive, rest-pause, myo-reps, pause, tempo, négatives (champ `methode` du JSON, liste dans la saisie). Le titre la dit : « Traction 4×3 cluster ».
- Cluster, échelle, dégressive, rest-pause et myo-reps écrits dans le nom d'une séance sont reconnus : un bloc déjà importé n'a pas à être refait. Une ligne à 1 répétition n'est jamais prise pour un cluster.
- **Choix de modélisation :** une série avec méthode ne sert pas au max estimé (la table suppose des répétitions enchaînées). La charge réellement soulevée compte toujours.
- Migration `a3e8d1f5c640` : une colonne facultative.

---

## 08/12/2026 — Récupération : une séance facile ne bloque plus deux jours

**Branche :** `fix/recuperation-seance-facile`

- Les séries sans RPE suivent celles notées ; la charge compte (lourd et court ×1,3, poids du corps sans forcer ×0,7). Détail et sources : [`recuperation-par-muscle.md`](recuperation-par-muscle.md).

---

## 08/12/2026 — Succès : il faut avoir fait la répétition

**Branche :** `feature/succes-reels`

- Paliers, rangs et classements ne comptent plus que les charges **réellement soulevées**.
- Seuils de force relevés et prolongés (traction jusqu'à +100 kg), rang « Légende » ; Élite reste la référence des classements. Choix de jeu.
- Eau froide : paliers sous 14, 12, 10 et 8 °C, seulement dans le temps conseillé, par vent et vagues faibles ; rien sous 5 °C.
- Migration `b4f9e2a6d751` : les paliers de force déjà obtenus sont recalculés.

---

## 08/12/2026 — Analyse : le réel à côté de l'estimation

- L'analyse montre la charge la plus lourde réellement soulevée, le max réel sur une répétition (ou « jamais essayé »), et dit « estimation provisoire » sous trois séances mesurées (hypothèse).
- Nouvelle courbe « Charge réelle ».

---

## 08/12/2026 — Sauvegarde, carte centrale et gabarit

- « Mon compte » sait restaurer un fichier exporté, sur un compte vide seulement, en tout ou rien.
- La carte centrale de l'accueil a un cadre en cordage et quatre œillets de laiton.
- Taille facultative dans « Mon compte » ; avec la dernière pesée elle donne un titre (Roseau … Titan) d'après l'IMC. Les catégories sont celles de l'OMS ; les titres et leurs bornes sont un choix de jeu.
- Paliers de poids de corps tous les 5 kg, de 60 à 110 kg. Migration `c5a1f3b7e862`.

---

## 22/12/2026 — Un max estimé fiable, ou pas de max

**Branche :** `fix/max-fiable`

- **Constat :** 4×12 dips à +15 kg (RPE 6, 7, 8, 8) donnaient un max de +76,5 kg, et une charge proposée de +43,75 kg pour 6 répétitions, +70 kg pour une seule. Trois causes : la table est lue bien au-delà de ce qu'elle décrit (12 répétitions à RPE 7 en « valent » 15), le garde-fou de ±5 % ne jouait pas la première fois qu'un format est fait, et une séance trop facile servait de repli pour deviner un max.
- **Série qui mesure un max :** RPE 7 au moins (ou échec) **et** répétitions faites + en réserve ≤ 10. Source : Reynolds et al., 2006 (développé couché et presse, à l'échec) ; l'étendre aux mouvements au lest est une hypothèse.
- **Premier essai d'un format :** jamais plus de 5 % au-dessus de la charge totale la plus lourde des 6 dernières semaines (hypothèse), arrondi en dessous.
- **Sans max fiable :** la charge part de ce qui a été soulevé, ± 2,5 kg selon le RPE (hypothèse). Un cluster ne prouve qu'une répétition, une négative aucune.
- **Effet sur l'historique réel :** seul le max des dips disparaît. Tractions (+41,3 puis +38,6) et développé (95,6 kg) ne bougent pas. Le single au développé passe de 92,5 à 88,75 kg.
- **Écran :** « Pas de max fiable », avec la charge réellement soulevée, dans toutes les vues (composant commun).
- Écartés : limite à 8 (elle retirait une série correcte de tractions), limite à 12 (12 dips à l'échec valaient encore +58,2), RPE 8 minimum (les dips restaient à +69,9).

---

## 22/12/2026 — Batterie de cohérence sur toutes les formules

**Branche :** `test/coherence-formules`

- Max, charges, récupération, poids, sommeil et objectifs balayés sur toute leur plage. Tableau : `docs/recherche/coherence-des-formules.md`.
- Prises une par une, les formules tiennent. Les douze écarts viennent de leur assemblage : plusieurs séries, plusieurs séances, garde-fous qui se contredisent.
- **Rien n'est corrigé** : chaque écart est figé par un test `xfail(strict=True)`, en attendant la validation des corrections.

---

## 22/12/2026 — Onze écarts corrigés

**Branche :** `fix/coherence-formules`

- **Accord de l'utilisateur** sur les corrections du tableau. Le n° 9 (longue coupure) attend l'adaptation du programme.
- **Max d'une séance :** la moyenne des séries, au lieu de la plus lourde. L'écran montre le calcul de chaque série, puis la moyenne.
- **Charges :** arrondi à l'intérieur de ±5 %, décharge non retenue, −10 % une seule fois par paire d'échecs, clusters comparés entre eux, phrases qui donnent la vraie raison.
- **Sommeil :** moins de 4 h n'est plus traité plus doucement que 5 h.
- **Récupération :** plus de saut à 1,25 kg de lest ni à la 6e répétition. J'avais proposé d'estomper le « lourd » de 5 à 8 répétitions : la batterie y trouvait encore un creux, d'où une règle plus simple.
- **Objectifs :** une cible atteinte le reste.

---

## 22/12/2026 — Un programme pour plusieurs mouvements

**Branche :** `feat/objectifs-multiples`

- **Plusieurs objectifs par bloc**, un par mouvement. Le lien unique `bloc.objectif_id` devient la table `blocobjectif` (migration `e2d7b9a4c150`). La migration recrée la table `bloc` : elle refuse de tourner si les clés étrangères sont actives, car chaque séance y perdrait son bloc. Essayée aller, retour, aller sur une copie de la vraie base : mêmes séances, mêmes séries.
- **Isolation acceptée** dans les séances d'un bloc, en nombre de séries, et reprise dans la saisie.
- **Limites :** 200 séances (14 avant) et 100 répétitions (12 avant). Des séances toutes datées sans `cycles` ne se répètent pas.
- Au-delà de 12 répétitions au lest, le calcul de charge plantait (la table s'arrête là) : il part maintenant du réel.
- Un programme long répétait la même remarque à chaque séance : elle n'est écrite qu'une fois, avec son nombre. Au-delà de 24 séances, un cran de l'avancement en représente plusieurs.
- **Choix :** un seul bloc en cours à la fois, comme avant. Avec plusieurs objectifs, un programme complet tient dans un bloc.
- L'ancien format et les anciens exports « Mes données » passent toujours.

---

## 22/12/2026 — La prise de chaque répétition d'un cluster

**Branche :** `feat/prise-par-rep`

- Dans un cluster de tractions, un bouton par répétition (P, S, N). Les séries normales gardent leur liste. La case « Échec » ne change pas.
- Changer une prise la recopie dans les clusters suivants identiques et pas encore faits ; un cluster déjà noté ne bouge jamais.
- Stockage : colonne `serie.prises` (migration `f3a8c1d6e274`, un simple ajout), remplie seulement quand les prises sont mêlées. Une prise unique reste dans `serie.prise`, comme avant.
- **Fatigue :** chaque répétition pèse autant, avec la répartition de sa prise. Un cluster mêlé est donc la moyenne de ses répétitions.
- Les clusters des 8 et 21/12 ne sont pas modifiés ici : ils se corrigent à l'écran (Calendrier → la séance → Modifier). Essayé sur une copie : seuls les prises et l'effort par muscle changent (fléchisseurs du coude du 21/12 : 1,22 → 1,43 série équivalente).
- Corrigé au passage : passer une traction avec prise vers un autre exercice faisait refuser la séance.

---

## 22/12/2026 — Le test 1RM, un vrai type de séance

**Branche :** `feat/type-test`

- Type `test`, violet (`--type-test`), dans le calendrier, sa légende, le panneau, la carte d'accueil et la liste des blocs. Titre : « Test 1RM Traction ».
- **Le test du 2 janvier, déjà importé, est relu** sans rien réécrire en base : « montée 30x3, 37.5, 42.5, 45, puis 47.5 / 50 si fluide » donne quatre paliers et deux tentatives. Sans le mot « montée » suivi de charges, rien n'est séparé.
- « 85 % du 1RM » ou « singles » ne font pas un test ; « test » dans une séance sans single non plus.
- **Saisie :** module « Test 1RM », avec une case « Échauffement » à la place de « Back-off ». Une seule tentative est pré-remplie : la seconde (« si fluide ») dépend de la première, et ne doit pas s'enregistrer comme faite par oubli.
- **Max :** la montée en charge n'y entre pas. Une tentative ratée (0 répétition, échec) n'efface plus le single réussi juste avant.
- **Récupération :** la montée sans RPE compte comme facile (RPE 6, hypothèse) au lieu de RPE 8. Le test du 2 janvier demande ainsi environ 36 h, la valeur annoncée par la recherche pour des singles lourds, au lieu de 50 h. Un single seul, sans montée, reste à 0 h : une répétition isolée fatigue peu le muscle, et le modèle ne mesure que lui.
- Migration `a6d4e8b2f913` : elle élargit deux contrôles sur PostgreSQL. Sur SQLite ils n'ont jamais existé : rien ne change dans la base.
- Vu à l'écran dans les quatre thèmes et les deux variantes.

---

## 22/12/2026 — Le calendrier en premier

**Branche :** `feat/calendrier-en-premier`

- `/streetlifting` ouvre le calendrier, premier onglet, dans tous les thèmes. La séance du jour est à `/streetlifting/seance-du-jour`.
- **Liens de l'accueil :** entrer dans l'espace mène au calendrier. Les liens qui parlent de la séance du jour (la carte du jour « Voir la séance », la ligne du briefing, « Séance suivante » après une saisie) mènent à la séance du jour, pas au calendrier.
- L'ancienne adresse `/streetlifting/calendrier` renvoie au nouvel endroit.

---

## 22/12/2026 — Des graphiques qui comparent ce qui se compare

**Branche :** `feat/graphiques-comparables`

**Le défaut.** « Charge réelle » reliait 22 kg (3×5), 0 kg (poids du corps), 30 kg (cluster), 12,5 kg (volume) et 30 kg (cluster). Les dents de scie montraient l'ordre des séances, pas un progrès.

**Revue des six métriques, et ce qu'elles donnent sur les tractions du 1er au 21/12 :**

| Métrique | Verdict | Sur l'historique |
| --- | --- | --- |
| 1RM estimé | gardée | +43,8 puis +37,3 : deux séances seulement mesurent un max |
| Charge réelle | corrigée : un type de séance à la fois | cluster 30 → 30 ; force et volume : une séance chacun, l'écran dit qu'il n'y a rien à comparer encore |
| RPE moyen | corrigée : un type à la fois | cluster 9 → 10 à la même charge : plus dur, ce que l'ancienne courbe noyait |
| Tonnage | corrigée : barres par semaine | 1 485, 5 036, 0, puis 962 kg (semaine en cours) |
| Séries | corrigée : barres par semaine | 3, 12, 0, 3 |
| Répétitions | corrigée ; **retrait proposé** | 15, 58, 0, 9 : même question que les séries et le tonnage. Laissée en place, à l'utilisateur de décider |

- Le type affiché d'abord est celui qui a le plus de séances. Une semaine sans séance est une barre à zéro ; celle en cours est plus claire.
- Au survol : le format et l'autre moitié de l'information (« 3×3 cluster · RPE 10 », « 3×3 cluster · à 30 kg de lest »).
- **Banc d'essai :** le RPE moyen imprimé au-dessus des barres est retiré : il mélangeait les types de séance.
- « Charge réelle » du développé couché dit « kg à la barre » dans tous les thèmes (seul Classique le faisait).
- **Limites :** dans « Force », un 3×5 et un single restent sur la même courbe (même type au calendrier), et une séance volontairement légère la fait baisser ; le survol dit le format et le RPE.
- **Signalé, pas modifié :** les back-offs ne comptent pas dans les totaux (règle existante, écrite sous le graphique) ; en Banc d'essai, la courbe caractéristique part de la dernière séance (+37,3) alors que « Max estimé » donne le meilleur des quatre dernières semaines (+43,8).
- Vu à l'écran en Papier, Classique, Matière et dans les deux variantes ; Estampe par les tests.

---

## 22/12/2026 — Un onglet pour les max vraiment faits

**Branche :** `feat/onglet-max`

- Troisième onglet d'**Objectifs**, « Max », dans tous les thèmes : mouvement, charge, date, programme, et les max battus depuis.
- **Un max réel est une répétition unique réussie.** Rien n'y est calculé, et aucun max estimé n'y apparaît.
- La montée en charge d'un test compte ici : si 47,5 kg rate après 45 kg réussi, le max réel est 45 kg. Une tentative ratée ne compte jamais.
- Sans répétition unique, l'écran le dit et montre la série la plus lourde (« +30 kg × 3 »), sans l'appeler un max. **C'est le cas de tous les mouvements aujourd'hui** : l'historique ne contient aucun single. Le test du 2 janvier donnera le premier.
- Un single facile (l'activation du 28/12, à RPE 6) s'affichera comme max réel jusqu'au test : c'est la charge la plus lourde faite une fois. Son RPE est écrit à côté.
- **Laissé de côté :** saisir à la main un ancien max. Le « max actuel » déclaré dans un objectif (+40 kg) reste dans la fiche de l'objectif : il est déclaré, pas enregistré dans une séance.

---

## 22/12/2026 — Le programme s'adapte à ce qui a été fait

**Branche :** `feat/adaptation-programme`

Règles, seuils, sources et effet sur l'historique : `docs/recherche/adaptation-du-programme.md`, écrit avant le code.

- **Séance reconnue :** une séance saisie à la main est rapprochée de celle qui était prévue (mouvement, nature, répétitions à une près, 2 jours de tolérance). Aucun lien n'est écrit en base ; le choix « Séance du programme » de la saisie permet de corriger ou de dire « hors programme ». Le bloc passe de 0/8 à 3/8, et la séance du jour du 8 au 23 décembre.
- **Suite adaptée :** deux séances plus dures que prévu sur les trois dernières baissent les charges à venir (5 % au plus), deux plus faciles les montent (2,5 % au plus). Une seule ne change rien, et l'appli le dit.
- **Sommeil, ressenti, récupération :** ils divisent par deux le poids d'une séance dure, et retirent 2 % le jour même. Ils ne changent jamais le programme à eux seuls.
- **Coupure (écart n° 9) :** la reprise est plus légère, pour les charges écrites comme pour les charges calculées.
- **Objectif :** une cible revue s'affiche à côté de la tienne, qui n'est jamais modifiée.
- **Le programme écrit ne change pas en base.** Tout est rejoué à la lecture : corriger une séance corrige la suite.
- Migration `b7e3f5a9c264` : une colonne `seance.hors_programme`, fausse partout. Essayée sur une copie de la vraie base.

**Sur l'historique réel :** −5 % depuis le 21/12, à cause des clusters du 8 et du 21. 23/12 : +15 → +10 kg ; 28/12 : +30 → +25 ; tentatives du 02/01 : 47,5 / 50 → 41,25 / 43,75 ; objectif : +45 → +40 kg.

**Erreurs déjà faites, évitées ici :** baisser à chaque échec (écart n° 3) ; comparer un cluster à des séries normales (n° 8) ; annoncer une raison déduite de la charge (n° 7).

**À savoir**
- Un programme dont toutes les dates sont passées est maintenant « fini » ; avant, il restait actif jusqu'à la dernière séance faite.
- « Séance 6 / 8 » donne la place dans le programme, pas le nombre de séances faites (3 / 8, dans Blocs).
- La consigne recopiée du programme garde ses charges d'origine : c'est ton texte. La charge à mettre est à côté.
- La jauge de l'objectif vise toujours la cible d'origine.
- Vu à l'écran dans les quatre thèmes et les quatre variantes.

---

## 23/12/2026 — Accueil : plus rien ne se chevauche

**Branche :** `fix/accueil-chevauchement` (retours de review du 23/12, point 8)

- **Cause :** la carte du centre ne se resserrait qu'en dessous de 860 px de haut, alors que la place qu'on lui laisse dépend du thème. En Papier, entre 860 et 950 px, elle dépassait de 3 à 18 px sur la récupération et l'objectif. En Classique, le briefing recouvrait « Objectifs » de 128 px sur une fenêtre de 730 px.
- **Correction :** la carte mesure la case qu'on lui donne (`@container`), et non la fenêtre. En Classique, la rangée du centre n'est jamais plus petite que son contenu.
- **Écrans étroits :** sous 1100 px, l'accueil passe en une colonne, la carte du jour d'abord. `html:has([data-accueil])` lève la largeur minimale pour lui seul.
- Mesuré dans les quatre thèmes, de 390 à 3440 px de large et de 600 à 1300 px de haut : aucun recouvrement.
- **Laissé de côté :** les autres écrans gardent leur largeur minimale de 1100 px.

---

## 23/12/2026 — Le cluster porte son nom

**Branche :** `fix/max-lisible` (retours de review du 23/12, point 4)

- **Avant :** « le plus lourd soulevé » prenait la charge la plus haute, toutes méthodes confondues. Les 3 × 30 kg du 8 et du 21/12 s'affichaient comme une série normale, alors que ce sont des clusters.
- **Maintenant :** la série classique la plus lourde (+22 kg × 5) sert de référence. Le cluster plus lourd est affiché à côté, avec son étiquette. « Pause » et « tempo » restent des séries classiques : ils rendent la série plus dure, pas plus facile.
- **Le cluster compte-t-il ?** Ni comme max réel, ni dans le max estimé (c'était déjà le cas). Un cluster fait à fond peut seulement plafonner le niveau actuel de l'objectif. Il prouve une répétition à sa charge, donc il compte pour les rangs.
- **Négatives :** une descente freinée passait pour une charge soulevée, et même pour un max réel si elle faisait une répétition. Corrigé. Tes séances n'en contiennent aucune.
- Aucune migration : rien de tout cela n'est enregistré, tout est relu depuis les séances.

### Le max de +43,8 kg, expliqué (point 2)

Aucun chiffre n'est enregistré, donc rien à recalculer. Le calcul est juste, mais trois écrans montraient trois valeurs sans dire pourquoi :

| Chiffre | Où | D'où il vient |
|---|---|---|
| +43,8 kg | Analyse | la meilleure séance des quatre dernières semaines, le 1er décembre |
| +37,3 kg | progression de l'objectif | même calcul, mais seulement depuis le 8 décembre, jour où le max de départ a été indiqué |
| +39 kg | niveau actuel (cible revue) | moyenne des deux mesures (+40,6), limitée par le cluster fait à fond le 21 décembre |

La fiche de l'objectif le dit maintenant, avec les dates et les chiffres du moment (« D'où viennent ces chiffres »). La base contient des efforts de 9, 8 et 8 pour le 1er décembre ; avec 9, 9 et 9, le max serait de +41,3 kg.

---

## 23/12/2026 — Décaler, rattraper ou abandonner une séance

**Branche :** `feat/decaler-seance` (retours de review du 23/12, point 1)

- **Avant :** la date venait du programme importé, sans moyen de la changer. Une séance non faite quittait le calendrier dès le lendemain, et la séance du jour deux jours après. Deux séances de la semaine du 14 au 20/12 avaient disparu ainsi.
- **Maintenant :** une séance prévue se glisse vers un autre jour, ou se décale depuis son panneau (clavier, doigt). Une séance dont le jour est passé reste à sa place, « à rattraper », tant qu'elle n'est ni faite, ni décalée, ni abandonnée. Une séance abandonnée reste montrée, barrée.
- **Rien n'est réécrit :** une table à part (`changementseance`) garde chaque déplacement, avec l'ancienne date, la nouvelle et l'annulation éventuelle. Le programme importé reste tel quel. Annuler défait le dernier changement, puis le précédent.
- **Avertir sans bloquer :** jour déjà pris, séance déjà faite ce jour-là, muscles pas encore remis avant ou après, ordre du programme inversé, test 1RM après l'échéance. L'appli le dit, puis laisse faire.
- **« Trop proche » :** même moteur de récupération que la jauge. On suppose les séances prévues faites comme écrites, à 18 h, et on regarde s'il reste assez de fatigue pour alléger la séance. C'est une estimation. En plus, la veille et le lendemain d'une séance de force ou d'un test du même mouvement sont toujours signalés, même si le calcul ne voit pas de fatigue.

### Où la nouvelle date compte

| Endroit | Effet |
|---|---|
| Calendrier, séance du jour, accueil, briefing | adaptés : ils montrent le nouveau jour, et disent quand la prochaine séance n'est pas pour aujourd'hui |
| Reconnaissance d'une séance saisie | adaptée : elle est comparée à la nouvelle date |
| Ordre des séances et charges à venir | adaptés : la suite se calcule dans l'ordre des jours |
| Blocs, choix de la séance à la saisie | adaptés : nouvelle date, avec la date d'origine |
| Récupération, objectifs, courbes, records | rien à changer : ils ne lisent que les séances faites, à leur date réelle |
| Export et suppression du compte | rien à changer : ils prennent toute nouvelle table |

Migration `c8f4a6b1d375`, qui ajoute seulement une table. Essayée dans les deux sens sur une copie de la vraie base : toutes les tables existantes sont identiques.

---

## 23/12/2026 — Importer plusieurs blocs, sans rien perdre

**Branche :** `feat/import-plusieurs-blocs` (retours de review du 23/12, point 5)

- **Avant :** un seul bloc par import, toujours ajouté. `{"blocs": [...]}` et une liste de blocs étaient refusés. Deux JSON collés à la suite, ou dans deux encadrés : le second disparaissait sans message. Un texte entre crochets avant le JSON, ou un JSON échappé, faisait tout échouer.
- **Lecture :** tous les JSON du texte sont lus. Un morceau illisible est signalé, avec sa ligne, sans empêcher les autres. Un JSON abrégé par « … » est refusé avec le conseil de redemander la version complète : deviner la suite serait pire.
- **Remplacer :** les séances se retrouvent par leur jour et un mouvement commun. Une séance faite reste exactement comme elle était. Une séance à venir est gardée, modifiée, ajoutée ou retirée selon le texte, et l'aperçu donne le compte. Pour un programme sans dates, qui se répète, la suite est remplacée en entier.
- **Revenir en arrière :** avant chaque remplacement, le bloc, ses objectifs, la place de ses séances faites et ses décalages sont copiés dans `versionbloc`.
- **Tout ou rien :** l'enregistrement refait la même lecture que l'aperçu, en une seule transaction.
- **Pour l'IA :** l'appli écrit elle-même le message, avec les blocs, le format et ce qui a été fait. Recollé tel quel, il est reconnu identique : rien ne change.

### Où plusieurs blocs comptent

| Endroit | Effet |
|---|---|
| Séance du jour, accueil, briefing, saisie | adaptés : deux blocs le même jour donnent une seule séance |
| Reconnaissance d'une séance faite | adaptée : elle peut compter pour deux blocs, mais une même série ne sert qu'une fois |
| Calendrier, à rattraper | déjà prévus pour plusieurs blocs |
| Objectifs | un objectif du même titre avec une autre cible n'est pas écrasé : l'aperçu le signale |
| Récupération, courbes, records | rien à changer : ils ne lisent que les séances faites |

Migration `d9a5b7c2e486`, qui ajoute seulement une table. Essayée dans les deux sens sur une copie de la vraie base : les tables existantes sont identiques.

---

## 24/12/2026 — Colorier une période du calendrier

**Branche :** `feat/periodes` (retours de review du 23/12, point 3)

- **Avant :** un trou dans l'entraînement ne s'expliquait nulle part. Le calendrier ne connaissait que les séances et les blocs.
- **Maintenant :** « Colorier une période », puis on glisse la souris du premier au dernier jour. Au doigt ou au clavier, on prend le premier puis le dernier, même d'un mois à l'autre. Pendant le choix, un bouton couvre chaque case : aucune séance ne s'ouvre ni ne se déplace par erreur.
- **Une note, rien de plus :** aucune séance ni aucun calcul n'en dépend (un test compare le planning avant et après).
- **Deux périodes qui se croisent** sont permises. La plus courte, donc la plus précise, donne sa couleur à la case ; les deux noms restent lisibles.
- **Couleurs :** six teintes à l'écart de celles des types de séance. Contrastes mesurés à l'écran sur une case coloriée, dans les quatre thèmes, clair et sombre : au moins 8,9 pour les textes de la case.

### Où une période compte

| Endroit | Effet |
|---|---|
| Calendrier | cases teintées, nom au premier jour et chaque lundi, liste sous le mois |
| Analyse (quatre thèmes, deux variantes) | bande derrière la courbe ou les barres, et liste datée au-dessus |
| Message pour l'IA | les périodes récentes ou à venir y sont : un voyage sans salle change le programme |
| Petites courbes (miniatures, objectifs) | pas de bande : elles sont trop petites pour qu'on y lise un nom |
| Séances, récupération, objectifs, records | rien ne change |

Migration `e1c7d9a4f352`, qui ajoute seulement une table. Essayée dans les deux sens sur une copie de la vraie base : les tables existantes sont identiques.

Les tests du serveur tournent maintenant toujours « à midi » : deux d'entre eux échouaient juste après minuit, parce que la séance « d'hier » n'avait alors que quelques heures.

---

## 24/12/2026 — Rappels

**Branche :** `feat/rappels` (retours de review du 23/12, point 9)

- **Avant :** aucun rappel. Et fermer la fenêtre de l'appli arrête le serveur : une notification du navigateur ne pouvait donc rien donner une fois l'appli fermée.
- **Maintenant :** trois rappels (saisie du jour, séance prévue, bilan), réunis en un seul s'ils tombent ensemble. Reporter remplace le report précédent : rien ne s'accumule. Jamais hors de la plage horaire.
- **Une seule source :** le moteur `rappels.py` décide, le service rassemble les faits. Les charges et la récupération viennent du même service que « Séance du jour », pas d'une copie. L'appli et le programme Windows lisent la même réponse.
- **Appli fermée :** un petit programme Windows (`outils/rappels/Rappels.cs`), désactivé au départ. Il n'a aucune règle à lui : il demande à Python quand l'heure annoncée est passée ou quand la base a changé (il regarde une fois par minute). Pas de réseau, rien à télécharger.
- **Seulement en local :** l'activation est refusée en ligne, avec connexion, ou ailleurs que sous Windows.
- **Petite fenêtre au choix :** les notifications sont coupées sur le PC d'essai. L'appli ne touche pas à ce réglage de Windows : elle le signale, et propose sa propre fenêtre. Elle ne prend pas le clavier. Fenêtre ou notification, tout attend la fin d'un plein écran ou le déverrouillage.
- **Relecture :**
  - Deux séances prévues sur les mêmes jours (« entre le 14 et le 20 ») comptaient pour une dans le bilan : elles comptent pour deux. Une séance rattrapée de la semaine d'avant apparaît dans « autres séances faites » au lieu de disparaître.
  - Changer l'heure d'un rappel déjà montré le fait revenir à la nouvelle heure.
  - Appli ouverte, le rappel arrive à l'heure pile (il pouvait avoir jusqu'à dix minutes de retard, et Windows l'annonçait en double).
  - La barre reste petite : les titres d'abord, « Détail » pour le reste. Elle se tait sur la page où elle mène, et les pages défilent assez pour montrer ce qu'elle cache.
- **Choix à confirmer :** la plage vaut pour les trois rappels ; « ce soir » veut dire 19 h ; le bilan du dimanche porte sur la semaine en cours, celui d'un autre jour sur la dernière semaine finie ; une séance prévue sur plusieurs jours est rappelée le premier et le dernier.

### Où les rappels comptent

| Endroit | Effet |
|---|---|
| Accueil et espaces, quatre thèmes et variantes | une barre en bas à gauche, aux couleurs du thème, de jour comme de soir |
| Réglages du thème, Mon compte | un lien vers « Rappels » |
| Saisie d'une pesée, d'une nuit, d'une séance | la barre se met à jour aussitôt |
| Séance décalée, abandonnée, faite | suivie : le rappel lit le même calendrier |
| Export, restauration, suppression du compte | les réglages suivent ; une restauration n'écrase pas ceux du compte |
| Compte démo | pas de rappel |
| Calculs (récupération, 1RM, objectifs) | rien à changer : les rappels ne font que lire |

Migration `a7d3e9c5b814`, qui ajoute seulement deux tables. Essayée dans les deux sens sur une copie de la vraie base : les tables existantes sont identiques.

---

## 24/12/2026 — Vie courante et sommeil

**Branche :** `feat/vie-courante` (retours de review du 23/12, points 6 et 7)

- **Avant (sommeil) :** la durée d'une nuit n'apparaissait qu'au survol de la souris, donc jamais au doigt, et l'axe seul donnait une idée de l'heure.
- **Maintenant :** chaque nuit notée est un bouton. Un appui la fait réagir et écrit « 7 h 30 » sur la barre ; la durée reste jusqu'au second appui. Souris, doigt et clavier. Une nuit trop courte porte sa durée au-dessus de la barre, un jour sans nuit n'est qu'un pointillé.
- **Un seul dessin :** `BarresDeNuits` sert aux pages communes et aux trois thèmes qui les reprennent ; les deux variantes gardent leur dessin, avec le même geste.
- **Avant (mise en page) :** des colonnes étroites, de grands vides et une barre de défilement alors que l'écran avait la place.
- **Maintenant :** les panneaux se partagent la hauteur et la largeur de l'écran. Six muscles au plus d'abord, « et 7 autres » pour la suite. Le fond du thème va jusqu'aux bords.
- **Corrigé au passage :** moins d'une demi-heure de récupération s'affichait « encore 0 h » (accueil, briefing) ; c'est « encore 1 h » jusqu'à la fin.

### Où ça compte

| Endroit | Effet |
|---|---|
| Aujourd'hui et Sommeil (tous les thèmes, deux variantes) | nouvelles barres, nouvelle mise en page |
| Accueil des thèmes, briefings | seulement le « 0 h » corrigé |
| Calculs (récupération, moyenne de sommeil, écart mérité) | rien ne change |
| Base de données | rien ne change |

Ces pages restent faites pour un écran d'ordinateur : sous 1100 px de large, elles défilent.

---

## 24/12/2026 au 27/12/2026 — « Le large », nouveau style par défaut

**Branche :** `feat/nouveau-style`

### Ce qui a été fait
- Un cinquième thème, par défaut : un seul monde peint derrière toute l'appli (côte, mer, ciel, coque du navire), à l'heure et à la météo réelles. Changer d'espace, c'est déplacer la caméra, sans coupure.
- Accueil : la séance en titre, les trois autres espaces en repères, et la molette qui fait défiler la journée.
- Séance du jour : on tire la corde (ou Espace) et chaque série se hisse. Analyse, Objectifs, Marine et Vie courante ont leur propre dessin ; les autres pages communes sont accordées au thème.
- Le rappel est un pavillon ambre, qui se range dans la marge une fois lu.
- Les quatre autres thèmes restent là. Celui qui était choisi passe dans les favoris.

### Choix techniques
- **Un seul canvas WebGL2**, hors de React : il survit aux changements de page, et ne se redessine que si quelque chose bouge. Sans WebGL2, un dégradé calculé avec la même lumière prend sa place.
- **L'encre suit la lumière** : le contraste de chaque texte posé sur le paysage est mesuré sur l'image peinte, et l'appli choisit entre encre claire et encre sombre. Les pages denses passent sous un voile de nuit, dont la luminosité est plafonnée.
- **Nouvelle clé de préférences `oh-hisse.themes.v3`** : l'ancienne (`v2`) n'est pas modifiée, revenir en arrière ne perd rien. Aucune donnée d'entraînement n'est touchée, aucune migration.
- **Poids tenu** : le départ reste sous 150 ko, le monde fait 23 ko, chargé à la demande.

### Ce qui a bloqué / Solutions trouvées
- Une page de jour était illisible devant le soleil : le voile multipliait la lumière sans la borner. Il a maintenant un plafond.
- La bouée était dimensionnée sur la hauteur de l'écran et recouvrait des chiffres sous 16:9 : elle suit aussi la largeur.
- Classique : le nom de la plage choisie était illisible (défaut ancien), corrigé au passage.

---

## 27/12/2026 au 29/12/2026 — Le large : lisibilité, calendrier direct, tempête, icône

**Branche :** `feat/large-identite`

### Ce qui a été fait
- Calendrier plus lisible, avec modifier, déplacer et supprimer sur la case. La suppression est douce : la séance est datée `supprimee_le` et peut revenir à l'identique.
- Ciel au choix, tempête refaite avec une vraie houle : le navire, la bouée et le titre suivent la même lame.
- Retour à l'accueil en tirant la page, depuis les quatre espaces.
- Onglets chargés allégés avec un même dépliant (`src/commun/Depliant.tsx`) : Blocs montrait 524 mots au premier regard.
- Icône de l'exécutable dessinée pour le projet (`outils/lanceur/oh-hisse.ico`).

### Choix techniques
- **Migration `b8e2f6c4a197`** : trois colonnes ajoutées, aucune donnée modifiée. Le lanceur sauvegarde la base avant de la passer.
- **Une réponse par page**, trois à cinq chiffres, le reste sous un dépliant nommé. La sécurité en mer, ce qui attend et les erreurs restent toujours visibles.

### Ce qui a bloqué / Solutions trouvées
- Streetlifting s'ouvrait par à-coups : des règles CSS `:has()` trop larges rendaient chaque mesure de texte coûteuse. Elles sont remplacées par des attributs.
- Une page pouvait rester plusieurs secondes sans texte sur un ordinateur chargé : son code se charge maintenant avec le décor (de 3 ou 4 s à 0,4 s).

### Reste à faire
- Ne garder que deux thèmes, Le large et Papier.
- Chercher les derniers ralentissements, puis tout vérifier.

---

## 01/01/2027 — Exécution des séries : prise, maintien, pauses, menton, échauffement

**Branche :** `feat/maintien-menton-prise`

### Ce qui a été fait
- Prise, pause, repos et durée par ligne de programme, de l'import jusqu'au message pour l'IA.
- Méthodes « maintien » et « partielle_haute », hors du max et des records.
- Menton noté série par série, suivi dans Analyse avec l'historique des maintiens par prise.
- Échauffement dans toutes les séances. Trois mouvements d'isolation en plus.

### Choix techniques
- **Migration `c9f3a7d5b208`** : colonnes facultatives et trois exercices ajoutés. Vérifiée sur une copie de la vraie base : chaque ligne relue à l'identique.
- **Un maintien s'écrit en secondes, avec zéro répétition** : il ne peut entrer dans aucun calcul de kilos ou de max par mégarde.
- **Deux prises ne se comparent qu'à charge égale** : 19 s à +15 kg et 25 s au poids du corps ne disent rien l'une de l'autre.
- **Une série « pause » compte dans le max estimé** (choix de l'utilisateur) : le max affiché peut légèrement bouger.

### Ce qui a bloqué / Solutions trouvées
- Le chrono et les repères recouvraient les séries dans la Saisie du style Le large dès six exercices : ils forment maintenant une colonne quand la place manque.

---

## 01/01/2027 — Deux thèmes seulement

**Branche :** `feat/deux-styles`

### Ce qui a été fait
- Classique, Estampe, Matière et les variantes d'espace retirés. Le large (sombre) et Papier (clair) restent.
- Les favoris du sélecteur n'avaient plus de sens à deux : retirés aussi.
- Une séance de volume dans un bloc de force garde son type à l'enregistrement.

### Choix techniques
- **Les deux thèmes passent par `espacesCommuns`** : mêmes routes, mêmes onglets, chacun donne sa coque et ses vues.
- **Papier est le thème de secours** si Le large ne se charge pas.
- Les pages qu'aucun des deux thèmes n'atteint depuis `main.tsx` ont été cherchées puis supprimées, avec leurs polices.

---

## 01/01/2027 — À-coups à l'ouverture des pages

**Branche :** `perf/ouverture-des-pages`

### Ce qui a été mesuré
- Version construite, Brave sans fenêtre, 1920×940, mesure « long-animation-frame » sur un parcours de toutes les pages et sur les gestes (molette, réglages, ciel, séance, saisie, souris sur les courbes).
- Ordinateur à sa vitesse normale, seul au travail : 7 à 35 ms pour la pire image de presque toutes les pages, aucun blocage après l'ouverture.
- Navigateur neuf : 100 à 400 ms d'à-coups la toute première fois, le temps que la carte graphique prépare les dessins de Brave lui-même. Il les garde ensuite ; l'appli n'y peut rien.
- Processeur ralenti quatre fois, médiane de trois passages : 42 → 32 images lentes sur le parcours, « Vie courante » de 13 à 6, retour au calendrier de 118 à 69 ms.

### Choix techniques
- **Choix de l'encre** (`monde/contraste.ts`) : les points derrière un texte sont relevés une fois, deux valeurs sont cherchées au lieu de tout trier, et un filtre est écarté dès qu'un texte ne passe pas. Mêmes encres qu'avant, calcul quatre à cinq fois plus court.
- **Polices** (`large/polices.ts`) : `document.fonts.ready` répond toujours, et faisait mesurer chaque page deux fois. On ne remesure plus que si une police vient vraiment d'arriver.
- **Calendrier** : les largeurs de texte restent en mémoire tant que la fenêtre ne change pas.

---

## 01/01/2027 — Vérification complète

**Branche :** `fix/verification-finale`

### Ce qui a été fait
- Quatre relectures séparées : données et calculs, Le large, Papier, code et documentation. Aucun défaut bloquant ; les défauts trouvés sont corrigés (liste dans le CHANGELOG).
- Sept paquets `@visx` inutilisés retirés, avec des styles et des commentaires sans objet.

### Choix techniques
- **Le brouillon de saisie est commun aux deux thèmes** (`espaces/streetlifting/brouillon.ts`) : une séance commencée dans l'un se finit dans l'autre.
- **Supprimer un objectif se confirme sur place** (`commun/SupprimerSur.tsx`) : rien ne permet de le retrouver ensuite.
- **Placement des caps** (`reperes.ts`) : une ligne raide passait entre les cinq points contrôlés. Toute la portion qui croise le texte est maintenant regardée, corde comprise.

### Pas vérifié
- Le chrono pendant un vrai effort, les largeurs de téléphone, et les rappels Windows en conditions réelles.
