# Thèmes

Décidé le 23/11/2026, à partir du lookbook de design (13 directions, toutes
gardées). L'application a plusieurs **thèmes complets** entre lesquels on
change dans l'interface. Cette décision complète la note 11 du cahier des
charges (« Design et navigation »), qui prévoyait un seul design.

## Principes

- **Un thème est global.** Il fournit l'accueil, les quatre espaces et leur
  transition, qui vont ensemble. On ne mélange pas les pièces de deux thèmes :
  une mer très animée à côté d'un accueil minimaliste sonne faux. Des variantes
  pourront naître d'un thème qui marche particulièrement bien.
- **Le thème ne fait que présenter.** Les données, la logique, les routes et les
  actions sont communes à tous les thèmes. Aucune donnée ni action n'existe dans
  un seul thème (pas de version « gratuite » et de version « payante »).
- **Un socle commun, des extras permis.** Les fonctions principales de chaque
  page sont présentes dans tous les thèmes (au minimum une jauge de progression,
  les badges de danger…). Un thème plus riche peut montrer davantage, à partir
  des mêmes données. La liste des blocs obligatoires par page se précise au fil
  de la construction des thèmes.
- **Les transitions appartiennent au thème.** Elles pourront devenir
  échangeables plus tard, ce n'est pas prioritaire.
- **Les réglages sont discrets** : un point en bas à droite, qui ne se montre
  qu'au survol (`themes/Selecteur.tsx`). Thème, favoris, niveau d'animation.
- **Niveau d'animation : Cinéma / Sobre / Immobile.** Réglage global, mémorisé
  avec le thème. L'attribut `data-animations` de `<html>` permet aux feuilles de
  style de s'y adapter, et « Immobile » coupe les animations de `motion`. Les
  animations restent actives même si le système demande de les réduire
  (décision du 18/11/2026).

## Fonctionnement

```
themes/
  types.ts            Theme (les pièces) et MetaTheme (de quoi l'afficher sans le charger)
  registre.ts         la liste des thèmes ; chacun se charge par import()
  FournisseurTheme    charge le thème choisi, le remplace, mémorise les réglages
  Selecteur           le panneau discret
  large/              une côte vivante derrière toute l'appli : le thème par défaut
  classique/          le design d'origine, devenu un thème
  papier/             feuille crème aux bords repliés, ton jour et ton soir (accueil et coque des espaces ; les vues sont refaites une à une)
```

- Seul le thème courant est téléchargé. Un autre thème commence à se
  télécharger quand on survole sa ligne dans le sélecteur ; au clic, un voile de
  200 ms couvre l'écran le temps du changement.
- Si un thème ne se charge pas, celui qui marche reste en place et un message
  s'affiche. Au démarrage, un thème mémorisé introuvable retombe sur « Classique ».
- Les réglages sont dans le `localStorage` du navigateur (`oh-hisse.themes.v3`).
  Les mémoriser dans le profil, pour les retrouver d'un appareil à l'autre, est
  une évolution possible.
- Un thème peut garder une place au rappel dans ses pages (`<PlaceDuRappel />`, `rappels/PlaceDuRappel.tsx`) :
  il s'y range en fanion replié et ne recouvre rien. Sans place, il reste une barre en bas de l'écran.
- Les feuilles de style d'un thème se rattachent à `[data-theme='<id>']` sur
  `<html>` ; les modules CSS ont déjà des noms uniques.

## Légèreté (exigence)

Rien d'un thème ne doit peser sur l'application tant qu'on ne l'utilise pas, ni
la ralentir quand on l'utilise.

| Règle | Comment |
|---|---|
| Aucun thème dans le paquet de départ | chargement par `import()`, polices comprises : chaque thème importe les siennes |
| Poids contrôlé | `npm run budget` (CI) : départ ≤ 150 ko JS et 12 ko CSS gzip, morceau de thème ou d'espace ≤ 80 ko, carte à part |
| Un seul thème en mémoire à la fois | `Theme.liberer()` est appelé quand on le quitte (contexte WebGL, boucles d'animation) |
| Pas de travail caché | un thème met ses boucles d'animation en pause quand l'onglet est masqué et n'ouvre qu'un seul contexte WebGL |
| WebGL mesuré | résolution plafonnée à 1,5 ; repli automatique vers un rendu plus simple si la fluidité baisse |
| Polices légères | variables et en sous-ensemble latin, chargées seulement avec le thème qui les utilise |
| Images | générées à part, compressées, ajoutées thème par thème |

Mesure du socle : le paquet de départ est passé de 137 à 125 ko gzip (les
polices des espaces ne se chargent plus qu'avec leur thème).

## Créer un thème

1. Créer `themes/<id>/index.ts` qui exporte un `Theme` par défaut : `Accueil`,
   `Espaces` (les quatre), `Scene`, et si besoin `liberer`.
2. Y importer ses polices et ses styles, rattachés à `[data-theme='<id>']`.
3. Ajouter une ligne dans `registre.ts` (nom, description, couleurs d'aperçu).
4. `contrat.test.ts` vérifie que rien ne manque ; `npm run budget` que le poids
   reste dans les limites.

## Où en sont les thèmes

| Thème | Accueil | Espaces | Transition |
|---|---|---|---|
| Le large | fait | toutes les pages, à lui ou accordées | fait : la caméra voyage, sans coupure |
| Classique | fait | fait | fait |
| Papier | fait (jour et soir) | coque et vues principales faites pour les quatre ; pages intérieures accordées par les jetons de surface | faite : un rabat qui se déplie |
| Estampe | fait (jour et sombre) : quatre faisceaux de fils d'encre | pages de l'espace dans une coque d'imprimeur (en-tête de relevé, faisceau sur le bord d'entrée) | faite : une passe d'encre qui révèle la page depuis son bord |
| Matière | fait (jour et sombre) : quatre plaques de matière sur une dalle | pages de l'espace dans une coque à échantillon de matière | faite : la plaque se pose |

L'accueil de Papier montre les mêmes données que celui de Classique, lues par
`accueil/useBriefing` ; la phrase du jour (`accueil/phrase.ts`) est calculée à
partir de ces données, jamais écrite à la main.

Fait pour Papier : Marine (page Conditions, la plage en coupe), Streetlifting (séance du
jour, analyse en planche avec rail de miniatures), Vie courante (« Aujourd'hui », calme et
aérée) et Objectifs (des drisses qu'on hisse). La transition est un rabat qui se déplie autour du bord par lequel on entre dans
l'espace. Les pages intérieures (saisie, calendrier, blocs, sommeil, briefings, assistant,
carte, carnet) gardent leur mise en page mais prennent les couleurs du thème (voir ci-dessous).
Pour chaque page, les données et les actions sortent d'abord de l'affichage dans
un hook commun, puis le thème en montre une version à lui.

**La coque et les jetons de surface.** Chaque espace Papier est une coque commune (`papier/Coque`) :
la feuille, l'en-tête avec ses onglets, le dos du pli pour retourner à l'accueil, le ton
jour ou sombre, et un décor propre à l'espace (houle pour Marine, hachures pour
Streetlifting, lumière qui respire pour Vie courante, règle graduée pour Objectifs). Les pages
intérieures n'écrivent plus aucune couleur de surface en dur : elles utilisent les jetons de
`styles/tokens.css` (`--surface`, `--surface-haute`, `--creux`, `--voile`, `--filet`,
`--sur-accent`, `--ombre-carte`, `--fond-panneau` (le fond sous les panneaux teintés),
`--succes-texte`, `--alerte-texte`, `--danger-texte`, les polices d'espace `--police-streetlifting`,
`--police-marine`, `--police-vie-courante`, `--police-objectifs`, plus
`--accent` et `--accent-clair`), que chaque thème redéfinit. Un nouveau thème n'a donc qu'à
donner ces valeurs pour que toutes les pages lui soient accordées ; il redessine ensuite
celles qui méritent une mise en page à lui.

**Estampe.** L'accueil est un canvas 2D (pas de WebGL, 4,6 ko JS de thème) : chaque bord a
un faisceau qui dit une donnée par son comportement. En haut des fibres s'encrent avec la
récupération et se penchent avec l'heure ; à gauche des strates, une bande par séance du
bloc, serrées par le RPE cible ; à droite un écoulement orienté par le vent, secoué par
les rafales, trouble au rouge, figé au noir ; en bas une drisse dont le mou disparaît avec
la progression. Ce que chaque faisceau représente est calculé dans `estampe/modele.ts`
(testé), le dessin est dans `dessin.ts`. Les espaces réutilisent les pages communes dans
la coque Estampe : leur identité vient de la coque, des jetons et du faisceau d'entrée.
Le mode sombre est un réglage commun (`themes/ton.ts`, clé `oh-hisse.ton`) : Papier et
Estampe le partagent, Classique, déjà sombre, l'ignore.

**Matière.** Un banc d'essai en canvas 2D (5 ko JS de thème) : sur une dalle de carbone (sombre)
ou de béton (jour), quatre plaques dont les matières ne changent pas d'un ton à l'autre. L'acier
(Streetlifting) a une bande polie par séance du bloc, qui prend les couleurs de revenu de
l'acier chauffé selon l'effort ; le sable (Marine) est couvert par la vraie marée (la hauteur
est interpolée entre les marées extrêmes), le clapot suit le vent, un front sombre entre au
rouge, tout est noir et figé au noir ; l'albâtre (Vie courante) est éclairé par la récupération ;
le polymère (Objectifs) a une éprouvette par objectif en cours, aux franges de contrainte de plus
en plus nombreuses, cadre verrouillé à 100 %. Le modèle est dans `matiere/modele.ts` (testé), le
dessin dans `dessin.ts`. Les espaces sont fabriqués par `themes/espacesCommuns.tsx` (les
pages communes dans la coque du thème) : un thème n'écrit que sa coque.

**Vues propres à Estampe et à Matière.** Elles ne réécrivent pas les pages : une structure commune
(`AnalyseThemee`, `ConditionsThemee`, `AujourdhuiThemee`, `ObjectifsThemee`) porte les données et
les gestes, et le thème donne sa feuille de style et les dessins qui comptent (la courbe de marée,
les jauges, la progression d'un objectif). La séance du jour est écrite à part dans chaque thème.
`EspaceStreetliftingCommun`, `EspaceMarineCommun`, `EspaceVieCouranteCommun` et
`EspaceObjectifsCommun` reçoivent ces vues ; celles qu'on ne leur donne pas restent les pages communes.

**Variantes d'espace.** Le lookbook donnait deux directions par espace ; les trois accueils sont les
trois thèmes, et les autres directions deviennent des **variantes** : une autre façon de montrer les
pages principales d'un espace (séance du jour et analyse, conditions de Marine, « Aujourd'hui »,
objectifs). Une variante ne lit que les jetons : elle prend ses couleurs, ses polices et son ton dans
n'importe quel thème, dans sa coque. On la choisit espace par espace, dans le panneau des réglages
(« Vues des espaces » : « Du thème » ou une variante) ; le choix est mémorisé (`oh-hisse.variantes`).
Les routes, les données et les gestes restent communs.

```
variantes/
  <espace>/<id>/meta.ts     nom, description, import() du code ; seul fichier dans le paquet de départ
  <espace>/<id>/index.tsx   exporte les vues de la variante (celles de VuesParEspace)
  registre.ts               trouve les meta.ts tout seul (import.meta.glob), aucune liste à tenir
  FournisseurVariantes      charge la variante choisie (et elle seule), garde le thème si elle échoue
  Vue                       <Vue espace nom parDefaut> : la vue de la variante, sinon celle du thème
```

Créer une variante : un dossier `variantes/<espace>/<id>/` avec son `meta.ts` ; aucune autre ligne à
modifier. `registre.test.ts` vérifie qu'elle est rangée dans le bon espace et se charge ; `npm run budget`
tient son poids (≤ 80 ko JS).

**Le large.** Un seul canvas WebGL2, derrière toute l'appli, peint la côte d'Ouistreham à l'heure et à la
météo réelles : le soleil et la lune à leur place (avec sa phase), la houle selon les vagues, la marée, le
feu de la bouée à la couleur du danger. La croix de navigation est une caméra : en haut les nuages (Vie
courante), à droite la bouée en pleine mer (Marine), en bas la plongée vers la lampe (Objectifs), à gauche
la coque du trois-mâts (Streetlifting). Les pages sont peintes sur ce monde.

```
themes/large/
  monde/monde.frag     le dessin
  monde/tempete.frag   ce que la tempête y ajoute, téléchargé et compilé si on la choisit
  monde/dessins.ts     les versions du dessin : celle du lieu d'arrivée est prête la première
  monde/astres.ts      le vrai soleil et la vraie lune d'Ouistreham (formules de Meeus, pur, testé)
  monde/lumiere.ts     de l'heure aux couleurs du ciel, les ressorts (pur, testé)
  monde/houle.ts, foudre.ts   les vagues et les éclairs de la tempête (purs, testés)
  monde/ombres.ts      l'ombre d'un texte sur le paysage, là où il est écrit seulement
  monde/CielAuChoix.tsx  le choix du ciel, dans les réglages
  monde/peintre.ts     le contexte WebGL : ouvrir, peindre, mesurer, rendre
  monde/monde.ts       l'objet unique : où est la caméra, quelle heure on regarde, quel temps il fait
  cadrages.ts          pour chaque route : la place de la coque et l'épaisseur du voile de nuit
  pieces/              le cordage, les nombres qui défilent, le pochoir (`Pochoir.tsx`, dessin dans `rouleau.ts`)
  <espace>/            les vues du thème
```

- **L'encre suit la lumière :** un texte posé sur le paysage porte `data-encre` ; `monde.ts` lit les pixels
  peints dessous et le passe en clair ou en sombre. Sur la coque, sous l'eau et sous le voile, il est clair.
- **Le ciel au choix** (`themes/ambiances.ts`, préférence `ciel`) : En direct, Grand beau, Coucher de soleil, Tempête,
  Nuit étoilée, Brume du matin. Seul le décor change ; `monde.prevision`, `monde.maree` et `monde.instant` restent vrais.
- **La foudre :** deux éclats au plus en une seconde (WCAG 2.3.1), jamais en Sobre ; en Immobile, un seul instant figé.
- **Le soleil** a sa vraie hauteur jusqu'à 17,4° (midi au solstice d'hiver) ; plus haut, l'image le tasse pour le garder
  dans le cadre. Il est à droite le matin (est) et à gauche le soir (ouest). La phase de la lune est vraie, sa course non.
- **Tracé ou peint :** au pochoir, un contour est à faire ou proposé, un plein est fait. `<Pochoir texte peint />`
  garde un vrai texte dessous, pour les lecteurs d'écran et la copie.
- **La saisie** (`streetlifting/saisie/`) écrit la séance en phrases. `ecriture.ts` dit ce qui est tracé ou peint
  (pur, testé) ; les règles et les appels sont ceux de la page commune (`useSaisie.ts`, `gestes.ts`, `kilos.ts`).
- **`vuesPropres` :** ce thème a dessiné ses pages, les variantes d'espace ne s'y appliquent pas. Les choix de
  variantes restent mémorisés pour les autres thèmes.
- **Sans WebGL**, un ciel et une mer en dégradé CSS remplacent le canvas ; tout le reste marche.
- **Animations :** seul le réglage de l'appli compte (Cinéma, Sobre, Immobile), jamais celui de Windows.
- Une page commune se retouche pour ce thème sous `:global(html[data-theme='large'])`, à la fin de sa feuille.
- **Les signes** (`pieces/`) : `Plaque` dit le type d'une séance, peinte si elle est faite, tracée si elle est à venir ;
  `Filin` montre une avancée sur une corde, `Fonte` des kilos, `Pochoir` un grand mot sur la coque. Le pavillon à deux
  pointes reste pour ce qui attend l'utilisateur et pour la couleur de baignade.

**La carte de Marine** suit le ton : fond clair (style positron) dans un thème de jour, sombre
la nuit et dans Classique ; ses surcouches (vent, bord de l'eau, tracé) changent de couleur avec.

Le lookbook et ses prototypes sont dans `design-lookbook/` (hors dépôt).

## Thème par défaut

Le large est le thème par défaut depuis le 24/12/2026 ; Classique est le thème de secours, si celui qui est choisi ne
se charge pas. La clé `oh-hisse.themes.v3` n'est écrite qu'après un vrai choix. Tant qu'elle n'existe pas, le thème de
l'ancienne clé `v2` est gardé dans les favoris (il se retrouve en tête de liste) et l'ancienne clé n'est pas touchée.
