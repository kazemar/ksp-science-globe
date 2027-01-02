# Relevés de science KSP

Application web statique (Vite, Three.js, JavaScript sans framework) qui montre l'avancement de la science de KSP 1.12.5 sur des globes. Interface en cinq langues : anglais (référence et repli), français, allemand, espagnol, chinois simplifié ; sans choix du joueur (`store.lang` nul), celle du navigateur.

## Commandes

- `npm run dev`, `npm run build`, `npm test` (Node 22.12 ou plus)
- `SAVES_DIR=... npm start` après un build : serveur local utilisé par Docker
- `python tools/build_biomes.py <kittopia-dumps>` puis `node tools/make_example.mjs` : régénère `public/data/`, ne jamais l'éditer à la main
- `python tools/build_maps.py <kittopia-dumps>` : régénère `public/data/maps/` (altitude et visuel)

## Repères

- `src/experiments.js` : catalogue des expériences, masques, mini-biomes du KSC
- « Que faire à cette altitude » : groupes de matériel dans `experiments.js` (`KITS`, `kitOf`), lignes dans `model.js` (`planOf`) ; science encore possible pour un véhicule : `INSTRUMENTS` et `chancesOf`, textes `kit.`, `kitNote.` et `need.` (noms officiels des pièces)
- `src/sfs.js` : lecture de `persistent.sfs`, `ScienceDefs.cfg` et de l'export du plugin
- `src/scansat.js` : décodage de la couverture SCANsat, seuils de science
- `src/relief.js` : altimétrie (couleurs, ombrage, légende) et image et voile de chaque couche du menu SCANsat (`pictureOf`, `maskOf`) ; dans `main.js`, `visible()` décide de ce qui est voilé, pour le globe, les vignettes, les limites et le PDF
- `src/model.js` : relevés possibles, croisement avec la sauvegarde, totaux
- `src/palettes.js` : jeux de couleurs, lecture des palettes `.gpl` ajoutées (gardées dans `store.palettes`), et motifs de la vue Avancement (motifs dessinés deux fois : shader de `globe.js` et `hasInk` pour les vignettes, à garder identiques) ; couleur des trajectoires (`ORBIT_COLORS`, `orbitColorFor`), posée dans `--craft`
- `src/i18n.js` et `src/locales/*.js` : textes de l'interface, une clé par texte, `en.js` fait référence ; bâtiments du KSC : `kscName`, jamais la clé `ksc.` seule (spoiler)
- `src/checklist.js` (contenu) et `src/xlsx.js` (format) : export Excel ; `src/mapsheet.js` (page), `src/projections.js` et `src/pdf.js` (format) : export PDF. Écrits sans bibliothèque ; après un changement de format, ouvrir le fichier dans Excel ou un lecteur PDF
- `src/sites.js` : bases de Kerbin et sites cachés des autres astres (positions, spoilers), drapeaux et repères de la partie (`marksOf`, lus par `sfs.js` dans `save.marks`), véhicules posés ou en orbite (`orbitersOf`, `save.vessels` ; équipage, instruments et science à bord calculés dans `sfs.js`, noms des pièces dans `src/locales/parts.js`) et placement des étiquettes, partagé par le globe et le PDF
- `src/share.js` : lien de partage et fichier de configuration ; contenu reçu, donc relu champ par champ
- `src/rings.js` : anneaux d'altitude autour du globe (SVG), placés d'après `globe.disc()`, et orbites des véhicules, qui tournent avec le globe (`placeOrbits`) ; échelle de l'astre commune aux deux (`ringScale`), trait continu là où un instrument peut encore rapporter (`gainsIn` dans `model.js`) ; vue éloignée jusqu'à la sphère d'influence (`reachOf`, `drawSystem`, `nearness` ; `showMoons` et `placeMoons` dans `main.js`), satellites naturels placés par `courseOf` avec `orbit.turn` de `bodies.json` ; teintes par `data-sit` dans `style.css`
- `src/flat.js` : vue 2D (`store.flat`), mêmes méthodes que `Globe` : toute nouvelle méthode appelée par `main.js` va dans les deux ; `globe` désigne la vue ouverte, `isFlat` dit laquelle
- Fluidité : `onView` passe à chaque image, n'y rien mesurer dans la page (`offsetWidth`…) ; ce qui change autour du globe appelle `touch()` ; la molette ne fixe qu'un but (`goal`), rejoint en douceur par `approach`, dans les deux vues
- `src/orbits.js` : orientation d'une orbite par rapport au sol et position du véhicule à la date de la sauvegarde (`courseOf`), projection et partie cachée par le globe. Ne pas se servir des `lat` et `lon` d'un véhicule en orbite : KSP ne les met pas à jour hors de sa portée
- `src/globe.js` : rendu ; `src/sources.js` : accès aux fichiers et au serveur ; `src/main.js` : interface
- `sfs.js` et `model.js` ne touchent pas au DOM : toute règle de jeu y va, avec un test

## Pièges

- Identifiant d'un relevé : `<expérience>@<astre><situation><biome sans espaces>`, par exemple `surfaceSample@MunSrfLandedMidlands`.
- Nom interne et nom affiché d'un biome diffèrent parfois : « Northern Basin » s'affiche « Northeast Basin » sur Mun et Duna. Accepter les deux.
- Le Soleil s'appelle `Sun` dans les fichiers, Kerbol à l'écran.
- Les cartes brutes de KSP ont la longitude inversée et décalée de 90° : u = 1 - (lon - 90) / 360. `build_biomes.py` les redresse, le reste du code travaille en lon/lat normales (est positif).
- Sur Eve, Craters et Akatsuki Lake sont inaccessibles et exclus des totaux. Grissom Crater (Tylo) manque sur la carte mais compte.
- `evaScience` annonce un masque de 63 dans ScienceDefs.cfg, mais ne sert que posé ou dans l'espace (49).
- Détection : sans indice, seul le jeu de base est affiché. Ordre de priorité dans `buildState` : choix manuel, sauvegarde (`installed`), définitions chargées. `ROCScenario`, `ROCSeed` et `DeployedScience` existent aussi sans le DLC : seul un `SEISMICENERGY` rempli prouve Breaking Ground.
- `ScienceDefs.cfg` : un masque de situation nul veut dire que le mod gère lui-même. SCANsat utilise toujours `InSpaceHigh` sans biome (`SCAN_EXPERIMENTS`). Un autre mod de ce type demande une règle dans `experiments.js`, sinon seuls ses relevés déjà faits s'affichent.
- Carte SCANsat : base64 (`/` devient `-`, `=` devient `_`), LZF, puis tableau .NET BinaryFormatter ; 360 x 180, longitude d'abord, sud en premier, 2 octets par case (4 avant la version 19).
- Cartes d'altitude : gris 0 = 0 m (ou la mer), échelle linéaire dans `scales.json`. Minmus et Laythe sont écrêtées : pleine échelle de 5 000 m estimée, à confirmer en jeu.
- Trois réglages de spoilers : `spoilers` (sites cachés), `mapSpoilers` (vue Biomes, grisée sans lui ni SCANsat : `limitModes`) et `scanSpoilers` (vue SCANsat). Zones non scannées : visuel assombri (`dimmed`, même calcul dans le shader ; `showGround`). Rien de scanné : `isBare()`, le visuel entier.
- Science SCANsat : rien sous 30 % de couverture, plafond entier au-dessus de 97,5 %, proportionnelle entre les deux.
- `recovery@<astre><étape>` : pour Kerbin, les valeurs de Orbited et SubOrbited sont inversées par rapport aux autres astres.
- `applyScienceScale = false` (Breaking Ground) : le plafond reste multiplié par le coefficient de l'astre d'après les commentaires du fichier ; à confirmer sur un premier relevé réel.
- Un plafond n'est jamais tout à fait atteint : un relevé est « fait » à 95 %.
- `OTHER_MODS` (« Autres mods ») est un identifiant enregistré dans le navigateur : ne pas le traduire, passer par `modName`.
- Chrome refuse les fichiers sous `Program Files` avec `showOpenFilePicker`, pas avec le glisser-déposer.

## Branches

Une branche par sujet, fusionnée dans `beta` pour l'essai en ligne (`/beta/`), puis `beta` dans `main` une fois validée. Ne pas envoyer sur `main` sans accord.

## Version

La fenêtre « Infos » affiche `version` et `released` de `package.json` : changer les deux (et `package-lock.json`) à chaque version publiée.

## Règles

- La sauvegarde ne quitte jamais l'appareil : aucun envoi. Seule exception : ce que le joueur partage lui-même (lien après le `#`, fichier). La progression n'entre dans le lien que si la case est cochée, sans nom de vaisseau.
- Visites : comptage anonyme par GoatCounter dans `src/visits.js`, sans script extérieur, sur le site principal seulement. N'y ajouter ni donnée de la partie, ni réglage, ni rien de ce qui suit le `#` ; tout changement se dit dans `safeVisits` (fenêtre « Infos »).
- Vue partagée (`guest` dans `main.js`) : `persist()` n'enregistre que `guest.own`, les données du visiteur. Un nouveau réglage de `store` va dans `SETTINGS` ou `DATA`.
- Les liens déjà envoyés doivent rester lisibles : changer le format demande un nouveau numéro `share=`.
- Le jeu et ses fichiers sont en lecture seule.
- Aucun texte affiché en dur : clé dans les cinq fichiers de `src/locales/`, puis `t()` ou `data-i18n`. Une erreur montrée porte une `key`.
- Les noms d'astres restent ceux du jeu en anglais, dans toutes les langues. Un biome s'affiche avec `biomeName` (noms officiels dans `src/locales/biomes.js`) ; `name` et `display`, en anglais, servent d'identifiants.
- Termes du jeu (situations, expériences, bâtiments, points de navigation) : reprendre ceux des dictionnaires officiels de KSP dans chaque langue (`GameData/Squad/Localization/dictionary.cfg`, une seule langue par installation ; toutes sur github.com/Apofoo/KSP-Localization), pas une traduction libre.
- Texte issu d'une sauvegarde : `textContent`, jamais `innerHTML`.
- Avant d'utiliser une API de bibliothèque ou de changer de version, vérifier la documentation à jour (Context7).

## Feuille de route

1. Confirmer la détection « sans DLC » sur une vraie sauvegarde 1.12 du jeu seul (vérifiée seulement sur une partie publique en 1.8.1).
2. Compiler et tester le plugin, puis lui faire exporter la couverture SCANsat.
3. Importer les biomes exportés par le plugin (packs de planètes, Tylo corrigé).
4. Confirmer les plafonds de Breaking Ground dès qu'un relevé existe dans une sauvegarde.
5. Recherche des relevés les plus rentables restants.

Validé le 30/12/2026 sur une sauvegarde 1.12.5 réelle (153 relevés, SCANsat 22.3) : tous reconnus, aucun écart de plafond.
Ne jamais ajouter une sauvegarde personnelle au dépôt : les tests utilisent des données fictives.
