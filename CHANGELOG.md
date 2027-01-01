# Changelog

Toutes les modifications notables de ce projet seront documentées dans ce fichier.

Le format est basé sur [Keep a Changelog](https://keepachangelog.com/fr/1.0.0/),
et ce projet adhère au [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased] (Non publié)

### Ajouté
- Programme et séance : prise, pause et repos se donnent ligne par ligne, s'affichent dans la séance du jour et pré-remplissent la saisie.
- Maintien chronométré : méthode « maintien » avec ses secondes prévues et tenues, un chrono dans la saisie, et un historique qui compare pronation et supination. Hors du max et des records.
- Demi-tractions hautes : méthode « partielle_haute », hors du max et des records.
- Menton à la barre, sur chaque série de traction : oui, limite ou non. « Non » ne compte pas dans le max estimé, « limite » compte mais ne fait pas un record. Suivi dans Analyse.
- Isolation : curl marteau, rowing élastique et scap pulls, avec leurs autres noms.
- Échauffement dans toutes les séances, plus seulement les tests : ni dans le max, ni dans le volume. Exemple : `docs/exemples/seances-techniques.json`.
- Calendrier : modifie, déplace ou supprime une séance directement sur sa case, à la souris ou au clavier (Suppr). Une séance supprimée se récupère tout de suite (« Annuler ») ou plus tard, dans la liste « supprimées » du mois.
- Le large : choisis le ciel du décor (en direct, grand beau, coucher de soleil, tempête, nuit étoilée, brume du matin). La tempête a sa propre mer, sa pluie et ses éclairs. Le soleil et la lune suivent leurs vraies heures.
- Le large : depuis un espace, tire la page pour revenir à l'accueil.
- Nouvelle icône : l'étrave du navire au soleil couchant, pour l'exécutable et l'onglet du navigateur.
- Onglets allégés (Objectifs, Blocs, Max, Succès, Compte, Marine, Vie courante, Analyse) : une réponse en grand par page, le détail se déplie. Rien n'est retiré.
- Saisie : ce que tu écris est gardé si tu quittes la page.
- Nouveau thème « Le large », par défaut : toute l'appli est posée sur une côte vivante, à l'heure et à la météo réelles. On voyage d'un espace à l'autre sans coupure, la molette fait défiler la journée, les séries de la séance se hissent au bout d'une corde.
- Sommeil : clique (ou appuie) sur une nuit, sa durée s'écrit sur la barre et y reste ; plusieurs nuits peuvent rester ouvertes, un second clic la retire. Aujourd'hui montre aussi les sept dernières nuits.
- Vie courante : les pages occupent l'écran, sans barre de défilement quand tout tient. Les muscles les plus fatigués d'abord, les autres se déplient.
- Calendrier : colorie plusieurs jours de suite avec un mot (« Pologne : pas de salle »), six couleurs au choix. La période se modifie et s'efface, ne touche à aucune séance, et se voit aussi derrière les courbes de l'Analyse et dans le message pour l'IA.
- Rappels : poids et sommeil à noter, séance prévue (avec tes charges du jour), bilan de la semaine. Un seul rappel à la fois, jamais hors de la plage horaire que tu choisis, à reporter de 30 min, d'1 h ou à ce soir. Il s'affiche en bas à gauche de l'appli, dans tous les thèmes. Réglages : le point en bas à droite, puis « Rappels ».
- Rappels quand l'appli est fermée : un petit programme Windows, à activer toi-même dans cette page (rien n'est installé sans ça). Il prévient par une notification de Windows ou par sa propre petite fenêtre.
- Import de plusieurs blocs d'un coup, avec des fins différentes. L'aperçu dit pour chacun s'il est ajouté, remplacé ou ignoré, ce qui change et ce qui mérite une vérification ; tu peux choisir autrement. Les séances faites ne bougent jamais, et un bloc remplacé peut revenir à sa version d'avant.
- « Copier le message pour l'IA » : tous tes blocs, ce que tu as fait et le format à respecter, prêts à coller. Schéma : `docs/import/schema-blocs.json`. Exemple : `docs/exemples/plusieurs-blocs.json`.
- Deux blocs prévus le même jour donnent une seule séance du jour, qui compte pour les deux.
- Calendrier : une séance prévue se décale en la glissant vers un autre jour, ou depuis son panneau. Une séance manquée reste « à rattraper » jusqu'à ce que tu la fasses, la décales ou l'abandonnes. L'appli prévient d'un conflit sans jamais bloquer, et chaque changement s'annule.
- Objectifs : « D'où viennent ces chiffres » explique, sur chaque fiche, pourquoi l'Analyse, la progression et le niveau actuel ne donnent pas le même max.
- Accueil : il s'empile en une colonne sur téléphone, tablette ou avec un fort zoom, au lieu de déborder en largeur. Les autres écrans restent prévus pour l'ordinateur.
- Le programme s'adapte : une séance saisie à la main est reconnue comme celle qui était prévue ; deux séances plus dures (ou plus faciles) que prévu changent les charges à venir, avec la raison en une phrase ; l'objectif peut être revu, sans jamais remplacer le tien. Une seule mauvaise séance ou une mauvaise nuit ne changent rien.
- Reprise plus légère après deux semaines ou plus sans un mouvement.
- Objectifs : un onglet « Max » pour les max vraiment faits, sur une répétition (mouvement, charge, date, programme), sans aucune estimation.
- Test 1RM : un vrai type de séance, violet, titré « Test 1RM Traction ». La montée en charge est un échauffement, à part de la tentative, et ne compte pas dans le max.
- Cluster de tractions : la prise se choisit répétition par répétition, s'affiche dans le détail de la séance et compte dans la fatigue par muscle.
- Un programme pour plusieurs mouvements : un objectif par mouvement dans le même bloc, isolation en nombre de séries, jusqu'à 200 séances datées. Exemple : `docs/exemples/programme-plusieurs-objectifs.json`. L'ancien format marche toujours.
- Classements entre amis : cercles rejoints par un code, quatre tableaux par trimestre (force, progression, semaines en mer, kilomètres nagés), son propre calcul détaillé, partage réglable. Les cartes de rang montrent maintenant leur calcul.
- Niveaux et rangs, en tête de « Mes succès » : un niveau d'assiduité (points plafonnés par semaine, de Mousse à Capitaine) et un rang de force par mouvement (Novice à Élite, charge rapportée au poids du corps) avec ce qui manque pour le suivant. Repères femmes au choix dans « Mon compte ».
- Succès et badges : 53 succès (force, régularité, mer, vie courante, objectifs, dont la tempête, secrète), une vitrine « Mes succès » (★ en bas à droite) avec progression, et une annonce quand on en débloque. Rien en mer ne récompense le danger.
- Comptes pour les potes : inscription sur invitation (lien à usage unique, 7 jours), mot de passe oublié débloqué par l'administrateur (lien de 24 h), page « Mon compte » (mot de passe, export de ses données, suppression du compte). Changer de mot de passe ferme les autres sessions.
- Streetlifting : prise des tractions (supination, pronation, neutre) choisie série par série.
- Streetlifting : séries de back-off, placées où l'on veut dans la séance ; elles n'entrent jamais dans le 1RM estimé, les records, les courbes ni l'auto-régulation.
- Streetlifting : renfo (curl, extension triceps, élévations latérales et frontales, squat), saisi par son seul nombre de séries.
- Nouveaux exercices communs : développé couché et soulevé de terre (charge externe seule, sans poids du corps).
- Développé couché et soulevé de terre à part entière : 1RM, records, courbes, séance du jour, auto-régulation, objectifs et import de bloc se calculent sur la charge à la barre seule, sans pesée requise. La cible d'un objectif y est la charge à la barre (et non un lest) ; elle s'affiche « kg à la barre ».
- Le plafond de charge passe de 300 à 600 kg.
- On ne vise pas de 1RM sur le renfo.
- Moteur de fatigue par muscle (13 muscles, prise, back-off, renfo), ses réglages (`muscles.toml`) et leurs sources (`docs/recuperation-par-muscle.md`). Pas encore branché sur les écrans.
- La récupération est calculée muscle par muscle : la jauge suit le pire des gros muscles, la séance du jour est allégée exercice par exercice, back-off et renfo comptent dans la fatigue, l'eau froide devient un avertissement, et une hausse brutale du volume d'un muscle est signalée.
- Vie courante (vue classique) : temps restant muscle par muscle. Chaque séance renvoie ce qu'elle a coûté à chaque muscle. Répartition des pompes et fiche de sources par exercice.
- Exercices au poids du corps (pompes, tractions, dips, muscle-up, squat), noms explicites (« Traction lestée »…) et module de saisie sur chaque série ; l'import de bloc distingue lest et poids du corps.

### Modifié
- Une série « pause » compte maintenant dans le max estimé. « isométrie » désigne un maintien, plus une pause.
- Le large, Saisie : avec beaucoup d'exercices, les repères et les séries forment une colonne à droite, sans chevauchement.
- Import par collage : tout le texte est lu, même en plusieurs morceaux, entre crochets, cité ou échappé. Avant, un second bloc collé à la suite était perdu sans message.
- Analyse : une courbe ne relie plus que des séances du même type (force, volume, cluster, poids du corps, test), au choix. Tonnage, séries et répétitions deviennent des barres par semaine ou par mois. Chaque graphique affiche la question à laquelle il répond.
- Streetlifting s'ouvre sur le calendrier ; la séance du jour garde son onglet, et l'accueil y mène directement.
- Max d'une séance : la moyenne de ses séries, avec le calcul de chacune à l'écran ; une répétition à la limite fait foi seule. Charges, récupération, sommeil et objectifs : onze incohérences corrigées (`docs/recherche/coherence-des-formules.md`).
- Max estimé : une série longue ou loin de l'échec n'en donne plus (répétitions faites + en réserve ≤ 10). Sans max fiable, l'appli montre la charge réelle et part d'elle pour proposer la suite. Premier essai d'un format : jamais plus de 5 % au-dessus de la charge la plus lourde des 6 dernières semaines.
- Lancement local environ 3,5 fois plus rapide (5,4 s → 1,6 s mesurés de bout en bout) : l'interface n'est reconstruite que si une source a changé, les migrations ne sont jouées que si la base n'est pas à jour (et elle est sauvegardée avant), la sauvegarde n'est faite que si la base a changé, tout tourne dans un seul processus Python, et `uv sync` ne repasse que si les dépendances ont changé (sans réseau, l'installation existante est gardée).
- Le journal de lancement porte le temps écoulé de chaque étape.
- `Oh Hisse.exe` (à reconstruire) affiche une fenêtre « démarre… » et sonde le serveur toutes les 150 ms au lieu de 500.
- Le hachage factice de `core/securite.py` n'est plus calculé à l'import (≈ 0,2 s de moins à chaque démarrage et à chaque lancement des tests).

### Retiré
- Thèmes Classique, Estampe et Matière, et les « vues des espaces » : il reste Le large (sombre, par défaut) et Papier (clair). Aucune donnée n'est touchée ; qui avait un autre thème ouvre Le large.

### Corrigé
- Import : « 5 (pause 2 s) » reste cinq répétitions avec un arrêt, au lieu de devenir un maintien. Les durées « 2:30 » et « 20–25 s » sont comprises ; ce qui ne l'est pas est annoncé. Une charge ou une méthode écrite dans le nom de la séance ne touche plus l'échauffement.
- Saisie : le chrono reste sur la série qui l'a lancé, même si tu ouvres un autre exercice. L'échauffement ne compte plus dans les séries et les kilos affichés, et « une lourde, des légères » le laisse en place. Quitter « maintien » ou « pause » efface leurs secondes. Recharger la page après l'enregistrement ne repropose plus la même séance.
- Papier : une séance commencée est gardée si tu quittes la page. Une seule barre de défilement dans une petite fenêtre, textes pâles plus lisibles, listes « Échauffement » et « Pronation » en entier.
- Objectifs : supprimer demande confirmation.
- Sommeil : changer la durée d'une nuit ne perd plus sa qualité.
- Restauration d'un fichier : périodes coloriées et versions de blocs comprises, plages en un seul exemplaire.
- Les refus d'une saisie (durée trop longue, champ vide) s'écrivent en français.
- Le large : plus de textes superposés dans Objectifs et Analyse ; la séance du jour suit l'exercice en cours.
- Le large : pages plus fluides à l'ouverture, surtout Vie courante et le calendrier. Un quart d'images lentes en moins sur un ordinateur peu puissant.
- Saisie : une séance de volume placée dans un bloc de force reste une séance de volume une fois enregistrée.
- Onglet Max et Analyse : un cluster porte son étiquette et se montre à part de la série classique la plus lourde ; la règle est écrite à l'écran. Une négative (descente seule) ne compte plus comme une charge soulevée, ni ici ni dans les succès, rangs et classements.
- Accueil : les blocs du haut et du bas ne chevauchent plus la carte du centre sur une fenêtre large et peu haute. La carte se règle sur la place qu'elle a, et non plus sur la hauteur de l'écran.
- Marine : les erreurs passagères du premier affichage sont absorbées. Les trois relevés Open-Meteo partent en parallèle avec un délai court (3 s de connexion, 6 s de lecture), un échec passager est retenté une fois, des demandes simultanées ne font qu'un appel, le cache est réchauffé au démarrage et la page Marine réessaie avant d'afficher une erreur.

### Sécurité
- Avant la mise en ligne : les essais de connexion sont limités aussi par compte (10 échecs par quart d'heure) et au total (60 par minute), parce que l'adresse du visiteur peut être falsifiée ; en-têtes de sécurité (politique de contenu, anti-cadre, HSTS en production) sur toutes les réponses.

## [0.5.0] — 2026-11-19 — Démo, production et estran

### Ajouté
- Mode démo pré-rempli : trois semaines d'entraînement dans un bloc de force, deux objectifs, sommeil, pesées, un écart et quatre sorties en mer, datés par rapport au jour de la visite.
- Un seul service en ligne : FastAPI sert l'API et l'interface (image Docker, migrations au démarrage).
- Pilote PostgreSQL (psycopg) ; l'URL fournie par l'hébergeur se colle telle quelle.
- CI : migrations et tests rejoués sur PostgreSQL.
- Blueprint Render (`render.yaml`) et guide de mise en ligne Render + Neon.
- Marine : distance à pied jusqu'à l'eau selon la marée, sur le relief Litto3D de l'estran ; le bord de l'eau est tracé sur la carte ; l'assistant parle en mètres de marche.
- Accueil : lien vers le briefing du jour complet.

### Modifié
- Streetlifting s'ouvre sur le calendrier ; la séance du jour garde son onglet, et l'accueil y mène directement.
- Versions du backend et du frontend alignées sur les tags (0.5.0) : `/api/sante` donne la vraie version.

## [0.4.0] — 2026-11-18 — Vie courante et croisements

### Ajouté
- Récupération : durée selon le type de séance, allongée par un ressenti rouge ou une nuit courte, modulée par les sorties en mer.
- Verdict « écart mérité ? » par points sur 48 h, avec sa raison ; suivi des écarts pris.
- Sommeil : saisie rapide de la nuit, moyenne sur 7 jours, 30 dernières nuits.
- Croisements : le sommeil et la récupération allègent la séance du jour ; l'assistant de sortie propose une baignade de récupération.
- Briefings du jour, de la semaine, de début et de fin de bloc.
- Espace Vie courante ; indicateur « Récupération » sur l'accueil.

### Supprimé
- La page d'attente des espaces : les quatre espaces sont construits.

## [0.3.0] — 2026-11-18 — Marine

### Ajouté
- Marées : pleines et basses mers, hauteur au zéro hydrographique, coefficient via Brest ; vérifiées contre l'annuaire SHOM.
- Client Open-Meteo avec cache et repli sur la dernière réponse en cas de panne.
- Espace Marine : conditions en direct, courbe de marée, rose des vents, 48 h heure par heure.
- Niveau de danger vert / rouge / noir avec ses raisons, dont le vent de terre.
- Assistant de sortie : meilleurs créneaux, temps dans l'eau froide, tenue, sens de nage, gestes de sécurité.
- Carnet de sortie (baignade, nage, plongée) avec conditions relevées automatiquement.
- Carte de la côte : spots, eau, vent et courant animés, tracé de nage.
- Easter egg « Essuyer une tempête ! ».
- Accueil : l'indicateur « En mer ».

### Corrigé
- Les dates-heures sont stockées en UTC (SQLite ignorait le fuseau).

## [0.2.0] — 2026-11-18 — Streetlifting et Objectifs

### Ajouté
- Moteurs de règles : table RPE, 1RM estimé sur poids du corps + lest, poids du corps en moyenne mobile, auto-régulation (charge tirée du 1RM, ±5 %, deload localisé, séries dans la plage du bloc, justification).
- Règles de l'auto-régulation dans `backend/app/moteurs/regles/autoregulation.toml`.
- Tables et API : exercices, séances, séries (prévu et réalisé), pesées, blocs, objectifs.
- Blocs importés depuis un fichier JSON ; séance du jour calculée.
- Espace Streetlifting : séance du jour, saisie, calendrier par blocs, graphiques d'évolution (visx), page des blocs.
- Espace Objectifs : jauge de progression vers la cible, objectif principal, statuts.
- Briefing de l'accueil : séance du jour et objectif principal.

### Modifié
- Streetlifting s'ouvre sur le calendrier ; la séance du jour garde son onglet, et l'accueil y mène directement.
- Les sous-pages d'un espace ne font plus glisser tout l'écran.
- Les espaces Streetlifting et Objectifs sont chargés à la demande.

### Corrigé
- Les garde-fous de l'auto-régulation comparent au même format de répétitions.
- Rechargement automatique de l'API bloqué par les connexions du proxy Vite.

## [0.1.0] — 2026-11-18 — Fondations

### Ajouté
- Backend FastAPI (Python 3.14, uv) : configuration par variables `OH_HISSE_*`, CORS restreint, route de santé.
- Base de données SQLModel + migrations Alembic, table des utilisateurs.
- Authentification : bcrypt, JWT en cookie httpOnly, limitation des tentatives, script de création de compte.
- Mode démo : bac à sable par visiteur, effacé après 24 h ou en quittant la démo.
- Frontend React + TypeScript : client API typé depuis l'OpenAPI du backend, jetons de design par espace.
- Écran de connexion animé, bandeau du mode démo.
- Accueil en croix avec briefing du jour, animation d'entrée, transitions directionnelles entre les espaces.
- Identité de chaque espace : couleur, police et motif animé.
- CI GitHub Actions : format, lint, types, tests, build, migrations et types d'API à jour.
- Note de recherche sur les API externes et prototype de comparaison des marées (phase 0).

### Modifié
- Streetlifting s'ouvre sur le calendrier ; la séance du jour garde son onglet, et l'accueil y mène directement.
- Cahier des charges : décisions de la phase 0 (nom, stack, formule du 1RM, mode démo, source des marées).
- Dossier `docs/Cahier des charges` renommé en `docs/cahier-des-charges`.

### Corrigé (phase 0)
- `.gitignore` : `node_modules/` et `*.db` n'étaient pas ignorés.
- Noms des notes 09 et 13 mal encodés.
- README : la version de npm était présentée comme celle de Vite.