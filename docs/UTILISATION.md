# Utiliser Oh Hisse ! au quotidien (en local)

## Lancer

Double-clique sur **`Oh Hisse.exe`**. C'est une vraie application : pas de fenêtre noire, Oh Hisse ! s'ouvre dans
**sa propre fenêtre** (sans onglets ni barre d'adresse), et **fermer cette fenêtre arrête tout**. Au démarrage, en
arrière-plan, il démarre le serveur sur http://localhost:8000, puis ouvre la fenêtre (une petite fenêtre
« démarre… » s'affiche dans l'intervalle). **Un lancement ordinaire prend environ 1,5 seconde** : chaque étape se
saute quand rien n'a changé.

1. L'**interface** n'est reconstruite (quelques secondes) que si une source a changé depuis la dernière construction.
2. Les **migrations** ne sont jouées que si la base n'est pas à jour ; elle est alors **sauvegardée d'abord**.
3. Ta base est **sauvegardée** dans `sauvegardes/` (une copie datée, les 30 dernières sont gardées) quand le serveur
   est prêt, et seulement si elle a changé depuis la dernière copie : lancer dix fois de suite ne fait donc plus
   défiler les anciennes sauvegardes.
4. Les **dépendances** du serveur ne sont mises à jour (`uv sync`) que si `uv.lock` ou `pyproject.toml` a changé ;
   sans réseau, l'installation existante est gardée.

Il utilise un navigateur de la famille Chromium (Brave, Chrome, Edge ou Opera ; celui par défaut s'il en est un),
avec un profil à part : tes onglets et ton historique ne sont pas touchés. Si quelque chose ne va pas (un programme
manquant, le port 8000 déjà pris, une erreur), une boîte de dialogue affiche la fin du journal ; le détail complet
est dans `journal-lancement.txt`. Prérequis : [uv](https://docs.astral.sh/uv/) et Node.js 24.

Pour un lancement avec la fenêtre noire (voir ce qui se passe, arrêter avec `Ctrl+C`), utilise **`lancer.bat`** : il
ouvre l'application dans ton navigateur habituel. Pour changer de port, définis la variable `OH_HISSE_PORT`.
`lancer.bat /reconstruire` force la reconstruction de l'interface. Chaque ligne du journal (`journal-lancement.txt`)
porte le temps écoulé depuis le début du démarrage : `[ 0.49 s] Base a jour…`, `[ 1.00 s] Pret.`. Si un lancement te
paraît lent, c'est là qu'on voit quelle étape pèse.

**Raccourci sur le Bureau** : `outils\creer-raccourci.ps1` crée « Oh Hisse » sur ton Bureau, avec l'icône (l'étrave
du navire au soleil couchant). `Oh Hisse.exe` cherche `lancer.bat` à côté de lui, puis dans le dossier du projet,
mémorisé au moment où le programme a été construit : un raccourci ou une copie fonctionnent donc de n'importe où. Si tu
déplaces le dossier du projet, reconstruis-le. Il n'est pas signé : au premier lancement, Windows peut afficher
« Windows a protégé votre ordinateur » ; clique sur « Informations complémentaires » puis « Exécuter quand même ».
L'exécutable n'est pas versionné ; pour le (re)construire (ferme-le d'abord, Windows ne remplace pas un programme
ouvert), puis recréer le raccourci :

```powershell
powershell -ExecutionPolicy Bypass -File outils\construire-exe.ps1
powershell -ExecutionPolicy Bypass -File outils\creer-raccourci.ps1
```

## Pas d'écran de connexion

En usage personnel, **il n'y a pas d'écran de connexion** : l'application s'ouvre directement sur ton compte (le premier
compte non démo de la base). `lancer.bat` et `Oh Hisse.exe` activent ce mode avec la variable `OH_HISSE_SANS_CONNEXION=1`.
Il est **interdit en production** (le serveur refuse de démarrer) et il ne répond qu'aux adresses `localhost` /
`127.0.0.1`, pour qu'un autre site ne puisse pas s'en servir. Pour retrouver l'écran de connexion, retire la ligne
`OH_HISSE_SANS_CONNEXION` de `lancer.bat`. Il faut quand même un compte : le premier se crée avec
`uv run python scripts/creer_compte.py` (dossier `backend`). Le bouton « Se déconnecter » de l'accueil n'a plus
d'intérêt dans ce mode : un rechargement rouvre ton compte.

## Où sont tes données

Dans `backend/oh-hisse.db` (SQLite), un seul fichier qui reste d'un lancement à l'autre.
Il n'est jamais envoyé sur GitHub (`*.db` est ignoré).

- **Sauvegarder à la main** : `cd backend` puis `uv run python scripts/sauvegarder.py`.
- **Restaurer** : arrête l'application, copie une sauvegarde de `sauvegardes/` sur `backend/oh-hisse.db`, relance.
- **Changer de machine** : copie `backend/oh-hisse.db` (ou une sauvegarde) au même endroit.

## Première fois

Le compte se crée en ligne de commande (l'inscription n'est pas ouverte) :

```bash
cd backend
uv run python scripts/creer_compte.py
```

Puis, dans **Objectifs → Blocs**, importe un bloc (exemples : `docs/exemples/`).
Le bloc se **colle directement** (Ctrl+V dans la zone, ou bouton « Coller ») : un aperçu montre ce qui a été compris et ce
qui a été deviné, puis « Importer » enregistre. Le texte n'a pas besoin d'être exact. Les `objectifs` du
bloc, un par mouvement, sont créés dans **Objectifs** et rattachés, ou retrouvés s'ils existent déjà.

### Passer d'un bloc au suivant avec une IA

1. Dans **Objectifs → Blocs**, clique sur « Copier le message pour l'IA ».
2. Colle-le dans ta conversation et écris ta demande à l'endroit indiqué.
3. Copie toute la réponse, reviens dans **Blocs** et clique sur « Coller ».
4. L'aperçu dit pour chaque bloc : ajouté, remplacé, ou déjà dans l'appli. La liste « À l'import » permet de choisir
   autrement.
5. Clique sur « Importer ».

- Les séances déjà faites restent telles quelles, même si l'IA les a oubliées. Tes décalages restent aussi.
- Un bloc absent du texte n'est pas touché.
- Un bloc fini n'est pas écrasé par un nouveau du même nom : le nouveau est ajouté à côté.
- « Revenir à la version d'avant », sur la carte du bloc, annule le dernier remplacement.
- Deux blocs le même jour donnent une seule séance du jour. Une fois faite, elle compte pour les deux.

### Décrire l'exécution dans le programme

Chaque ligne de `exercices` accepte, en plus de `series`, `reps`, `charge_kg` et `rpe_cible` :

| Champ | Ce qu'on y met | Ce que ça fait |
| --- | --- | --- |
| `prise` | `"pronation"`, `"supination"` ou `"neutre"` | affichée en séance, déjà choisie à la saisie |
| `pause_s` | secondes d'arrêt à chaque répétition | affichée en séance |
| `repos_s` | secondes de repos entre les séries | affiché en séance |
| `methode` : `"maintien"` + `duree_s` | secondes à tenir | un chrono à la saisie, hors du max et des records |
| `methode` : `"partielle_haute"` | demi-tractions hautes | hors du max et des records |
| `methode` : `"pause"` | répétitions avec un arrêt | compte dans le max |
| `echauffement` : `true` | série de montée, dans toute séance | ni dans le max ni dans le volume |

Le `renfo` accepte `reps`, `pause_s`, `repos_s` et `echauffement`. Nouveaux mouvements : `curl-marteau`,
`rowing-elastique`, `scap-pulls`. Exemple complet : `docs/exemples/seances-techniques.json`.

Tous ces champs sont facultatifs : tes anciens programmes s'importent comme avant.

## Noter une séance

1. **Séance du jour** : le bloc propose la séance suivante, avec les charges calculées à partir de ton 1RM
   estimé (le premier jour, sans historique, tu choisis la charge).
2. **Commencer la séance** ouvre la saisie préremplie : renseigne le lest, le RPE de chaque série, ajoute
   ou retire des séries, puis **Valider**.
   - **Maintien** : lance le chrono, arrête-le en lâchant la barre, les secondes se notent. Tu peux aussi les taper.
   - **Menton** (tractions) : oui, limite ou non, pour une série ou pour toutes. « Non » ne sert pas à estimer ton
     max ; « limite » y sert, mais ne fait pas un record.
   - **Échauffement** : ces séries sont notées à part.
   - **Analyse**, sur une traction, compare tes maintiens en pronation et en supination, et suit ton menton.
   - Une séance commencée est gardée, dans les deux styles : tu peux changer de page et revenir la finir.
3. Le **calendrier**, premier onglet de Streetlifting, montre la séance suivante, **Analyse** trace tes progrès.
4. Une séance déjà notée se corrige depuis le calendrier.
5. **Colorier une période** (en haut du calendrier) : glisse du premier au dernier jour, ou touche le premier puis le dernier, et écris pourquoi (« Pologne : pas de salle »). Les séances de ces jours ne bougent pas. Pour la modifier ou l'effacer, clique son nom.
6. Une séance prévue se **décale** : glisse-la vers un autre jour, ou ouvre-la et choisis une date. Tu peux aussi l'abandonner, et annuler. Une séance manquée reste affichée « à rattraper » jusqu'à ta décision.
7. Survole une séance (ou va dessus au clavier) pour la **modifier**, la **déplacer** ou la **supprimer**. Une séance
   supprimée se récupère avec « Annuler », ou plus tard dans la liste des supprimées du mois.

## Vie courante

Ta récupération, l'écart, ton poids et tes nuits tiennent sur une page. Un clic (ou un appui) sur une nuit écrit sa durée
sur la barre ; elle y reste, un second clic la retire. L'onglet « Sommeil » montre les trente dernières nuits.

## Marine

L'espace Marine lit Open-Meteo (météo, houle, température de l'eau) : il demande une connexion internet.
Si le service ne répond pas, les dernières données en cache sont affichées et signalées comme telles.

## Choisir son thème

« Le large » est le thème par défaut : ta côte, à l'heure et à la météo du moment. Sur l'accueil, la molette fait défiler
la journée (le ciel, la marée et le danger suivent), et on voyage d'un espace à l'autre en tirant le paysage, avec les
flèches du clavier ou d'un clic. Échap, ou tirer la page, ramène à l'accueil.

Le bouton en bas à droite de l'écran ouvre les réglages : le thème (Le large, sombre,
ou Papier, clair, avec son mode soir), le niveau d'animation et, pour Le large, le ciel du décor : en direct, grand beau, coucher de soleil, tempête, nuit
étoilée ou brume du matin. Ton choix est mémorisé. Le ciel choisi ne change que le décor : les conditions en mer restent
les vraies.

## Mon compte

Les réglages (le point en bas à droite) mènent à **Mon compte** : changer de mot de passe (les autres appareils sont
alors déconnectés), télécharger ses données, se déconnecter. L'administrateur y crée les liens d'invitation et de mot
de passe oublié (voir [DEPLOIEMENT.md](DEPLOIEMENT.md)). En local sans écran de connexion, ces liens ne servent à
personne d'autre : le serveur n'écoute que cet ordinateur.

## Rappels

Les réglages (le point en bas à droite), ou « Mon compte », mènent à **Rappels**. Trois rappels, chacun avec son heure :

- **Poids et sommeil du jour** : seulement s'il en manque un.
- **Séance prévue** : le jour même, avec les charges de « Séance du jour ». Rien si elle est faite, décalée ou abandonnée.
- **Bilan de la semaine** : séances faites et prévues, poids et sommeil moyens, jours sans rien de noté.

Rien ne s'affiche en dehors de la plage horaire choisie (8 h à 21 h au départ). S'il y a plusieurs choses à rappeler,
elles tiennent dans un seul rappel. « Détail » déplie une longue séance ou le bilan. « Dans 30 min », « Dans 1 h » et « Ce soir » le font revenir une fois ; la croix
l'écarte pour la journée.

| Situation | Ce qui se passe |
|---|---|
| Appli ouverte | le rappel s'affiche en bas à gauche, sauf sur la page où il mène |
| Appli fermée, programme activé | il s'affiche sur l'ordinateur, s'il est allumé et ta session ouverte |
| Appli fermée, programme non activé | rien |
| Ordinateur éteint ou en veille | rien ; au réveil, le rappel manqué s'affiche une fois, s'il en est encore temps |

**Le petit programme Windows** n'est pas installé au départ. « Activer » le construit avec les outils fournis avec
Windows (rien n'est téléchargé), ajoute un raccourci « Oh Hisse - rappels » au dossier Démarrage et inscrit le nom et
l'icône d'Oh Hisse pour les notifications. « Désactiver » l'arrête et retire les deux. Supprimer le raccourci à la main
l'arrête aussi.

Session verrouillée ou plein écran (jeu, film) : le rappel attend que tu puisses le voir.

Si les notifications sont coupées dans Windows, la page le dit. Tu peux les rallumer (Paramètres › Système ›
Notifications), ou choisir « une petite fenêtre d'Oh Hisse ». Un souci est noté dans `journal-rappels.txt`.
Pour que « Ouvrir » mène à la bonne page, reconstruis `Oh Hisse.exe` (voir « Lancer ») ; sinon il ouvre l'accueil.

## Mes succès

L'étoile en bas à droite ouvre la vitrine : les succès obtenus, la progression vers les autres, et des « ??? » à
découvrir. Une petite annonce apparaît en bas à gauche quand on en débloque. Les succès de force comptent ce qui a
été réellement soulevé, ou le 1RM estimé d'une série lourde (RPE 8 au moins, 6 répétitions au plus). Un succès
obtenu n'est jamais retiré. Les seuils sont dans `backend/app/moteurs/regles/succes.toml`.

En tête de la vitrine, le **niveau** monte avec la régularité (séances, sorties au vert, nuits, pesées, records), et
les **rangs de force** comparent ta meilleure charge à ton poids du corps, avec les kilos qui manquent pour le rang
suivant. Les barèmes sont dans `backend/app/moteurs/regles/niveaux.toml` ; « Mon compte » propose des repères femmes.

## Entre amis

Depuis « Mes succès », **Classements entre amis** : crée un cercle et donne son code à un ami déjà inscrit (ou entre le
sien). Quatre tableaux par trimestre : force, progression, semaines en mer, kilomètres nagés. En bas de page, ton
calcul de force est détaillé, et tu choisis ce que tu montres. Le détail des formules est dans
[recherche/classements.md](recherche/classements.md).

