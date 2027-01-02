# Relevés de science KSP

Globes 3D des astres de Kerbal Space Program 1.12.5, colorés selon l'avancement des relevés de science.
L'application lit la sauvegarde du jeu, dans le navigateur : pas de compte, pas de base de données.

Nom affiché sur la page : « Kartographic Science Progress ». Les liens « Infos » et « Auteur » ouvrent une présentation ; les catégories de la fiche se déplient d'un clic.

## Démarrer

```
npm install
npm run dev
```

Puis cliquer sur la prise rouge (une bulle la montre tant que rien n'est chargé ni coché), qui ouvre les options, et sur « Ouvrir ma sauvegarde », et choisir `Kerbal Space Program/saves/<partie>/persistent.sfs`. Une fois la partie chargée, les options se referment, la prise se branche et passe au vert ; la date de la dernière version de la sauvegarde s'affiche dessous. Les options indiquent alors le fichier chargé et permettent d'en ouvrir un autre. Pour essayer sans partie, les options proposent des données d'exemple : la prise se branche aussi, mais sur fond orange, avec « Échantillon » dessous.

## Trois façons de suivre une partie

| Façon | Mise à jour | À savoir |
|---|---|---|
| Fichier choisi dans Chrome ou Edge | automatique, à chaque sauvegarde du jeu | impossible si KSP est dans `Program Files`, que ces navigateurs bloquent |
| Fichier glissé sur la page (tous navigateurs) | à refaire à la main | marche même depuis `Program Files` |
| Docker | automatique | marche même depuis `Program Files` |

Le plugin du dossier `plugin/` (facultatif, non testé) écrit un export dans `Documents`, lisible par Chrome et Edge.

## Langues

L'interface s'ouvre dans la langue du navigateur : anglais, français, allemand, espagnol ou chinois simplifié, et en anglais pour toute autre langue. Le menu « Options » permet d'en choisir une autre ; ce choix est conservé dans le navigateur.
Les biomes portent leur nom officiel dans chaque langue (`src/locales/biomes.js`) ; les noms d'astres restent en anglais. Pour corriger une traduction, modifier `src/locales/<langue>.js`.

## Artefacts : bases, sites cachés, drapeaux, repères et véhicules

Le menu « Artefacts » est collé au bord haut, à côté du menu « Affichage » (Visuel, Avancement, Biomes, SCANsat) ; un clic sur le nom replie ou rouvre chacun. Un bouton par groupe l'affiche ou le masque, et le dernier ouvre la liste détaillée décrite ci-dessous. Sur un écran étroit, les deux menus sont des onglets : ouvrir l'un ferme l'autre.

Sur Kerbin, le menu « Artefacts » affiche ou masque l'emplacement de chaque base, sur le globe et dans l'export PDF. Les bases à découvrir dans le jeu n'y figurent que si les spoilers sont dévoilés. Dessert et Woomerang demandent l'extension Making History.

Sur onze autres astres, ce menu fait de même pour les easter eggs du jeu (arches, monolithes, épaves...), une fois les spoilers dévoilés. Les monolithes verts n'y sont pas : leur position change d'une partie à l'autre.

Les drapeaux plantés et les points de navigation de la partie sont lus dans la sauvegarde et placés sur le globe (drapeau orange, losange violet) et dans l'export PDF (points des mêmes couleurs). Le menu « Artefacts » permet de les masquer, et liste leurs noms : comme pour les bases et les sites cachés, un clic tourne le globe vers l'endroit choisi. Ils ne figurent jamais dans un lien de partage, mais le fichier de configuration les contient, avec leur nom.

Le menu liste aussi les véhicules de chaque astre. Ceux qui sont au sol (posés, amerris ou sur l'aire de lancement) sont placés sur le globe, carré bleu. Ceux qui sont en orbite sont donnés avec leur type et les altitudes de leur périastre et de leur apoastre ; la bulle de l'orbite ajoute l'inclinaison, que la fiche montre aussi par un petit schéma vu de côté. Les débris, les astéroïdes, les kerbals en AEV et les véhicules en vol ou en train de quitter l'astre n'y figurent pas. Un clic sur un véhicule, dans le menu ou sur le globe, ouvre sa fiche : équipage et métiers, instruments de science, points que rapporteraient les relevés à bord si on récupérait le véhicule, et contenu d'un éventuel laboratoire. La fiche se déplace par son en-tête ; la punaise la garde ouverte pendant qu'on se sert du reste de la page, et un clic sur un autre véhicule en change le contenu. Un instrument en orange peut encore rapporter de la science là où se trouve le véhicule (altitudes de son orbite, ou biome où il est posé) ; une infobulle donne les expériences, les biomes et les points, et la portion d'orbite où chaque relevé se fait clignote doucement, de la même teinte d'orange que sa ligne. S'y ajoutent la sortie en AEV et le rapport d'équipage si un kerbal autre qu'un touriste est à bord. Un relevé déjà à bord d'un véhicule n'est plus compté.

Les orbites sont dessinées autour du globe, à l'échelle de l'astre et des anneaux d'altitude : on voit quelles situations chaque véhicule traverse. Le trait est continu, et épaissi, là où un instrument du véhicule peut encore rapporter de la science ; il est en tirets ailleurs, donc partout pour un véhicule sans instrument ou qui a déjà tout pris. Quand une orbite sort de l'écran, le véhicule reste au bord avec une flèche : dézoomer la montre en entier. Seuls le sol et l'atmosphère sont épaissis, et l'espace proche du Soleil resserré. Elles tournent avec le globe et passent derrière lui : inclinaison, orientation et position du véhicule sont celles du moment de la sauvegarde. Un véhicule caché derrière l'astre se retrouve en tournant le globe, ou par le menu, qui le ramène devant. Les orbites des satellites naturels, dans la vue éloignée, restent un schéma vu de face. Les orbites des véhicules sont jaunes, comme leurs pastilles, pour ne pas se confondre avec les liserés blancs des situations. Si le jeu de couleurs choisi est trop proche du jaune, elles prennent d'elles-mêmes une autre couleur, distincte aussi en cas de daltonisme ; « Options », « Couleurs » permet de la choisir. Une case du menu « Artefacts » les masque, et une autre ne garde que les véhicules, au sol ou en orbite, dotés d'instruments de science. Le partage suit la même règle que pour les drapeaux : rien dans un lien, tout dans le fichier de configuration, équipage compris.

## Spoilers

Dans « Options », trois cases, décochées par défaut :

- « Sites cachés » : sans elle, les bases et les sites à découvrir dans le jeu ne sont pas montrés, et « ??? » remplace le nom de Baikerbanur tant que la partie n'y a aucun relevé. Les totaux restent justes.
- « Biomes » : sans elle, la vue « Biomes » ne montre que les zones déjà scannées avec SCANsat ; si SCANsat n'est pas actif, elle est grisée. La vue « Avancement » et les listes ne changent pas.
- « SCANsat » : de même pour l'altimétrie, le visuel et les biomes du menu SCANsat. Les ressources et les anomalies restent limitées à la couverture de la sauvegarde.

Si rien n'est scanné sur l'astre pour la vue choisie, la carte montre son visuel haute résolution.

Le choix vaut pour la page comme pour les exports.

## Couches par altitude

Dans la vue « Avancement », des anneaux entourent le globe, un par altitude : posé, vol bas, vol haut, espace bas, espace haut. Chacun a sa teinte et se remplit selon les relevés faits. La bande colorée qui le précède, en plus clair, couvre les altitudes de cette situation ; l'épaisseur de l'atmosphère est exagérée. Un clic sur un anneau ou sur son nom ne garde que cette altitude, un second clic, ou le bouton « Tout », revient à toutes. L'icône « N » remet la vue de face, nord en haut. Le globe, la fiche, les vignettes, leurs pourcentages et l'export PDF suivent ; un tiret signale un astre sans cette altitude (pas de vol sans atmosphère). Les relevés amerris ne comptent qu'avec toutes les altitudes.

La languette « Astres », au bord bas de l'écran, ouvre et referme la frise des planètes et des lunes, masquée au départ. Des lignes y montrent l'arborescence : Kerbol et ses planètes, chaque planète et ses lunes.

Un trait à chaque pôle du globe rappelle l'axe de rotation, et une flèche autour du pôle nord donne le sens. Dans KSP, aucun axe n'est penché et tous les astres tournent vers l'est.

Le bouton « 2D / 3D », en haut, remplace le globe par une carte plane, plus légère pour un ordinateur peu puissant : molette ou pincement pour zoomer, glisser pour déplacer. Les altitudes passent sous la carte, et une orbite y est dessinée par sa trace au sol, sans tenir compte de la rotation de l'astre ; les anneaux et la vue éloignée n'existent qu'en 3D. En 3D, l'image perd un peu de netteté pendant les mouvements si l'ordinateur ne suit pas.

Dézoomer va jusqu'à la limite de la sphère d'influence de l'astre ; un bouton, à côté de la boussole, y mène et en revient, avec un arrêt sur les satellites quand ils sont serrés au centre (Jool, Duna). Le bouton suivant montre l'astre autour duquel tourne celui qui est affiché, et l'ouvre : Kerbin depuis Mun, Kerbol depuis Kerbin. À sa droite, l'image de l'astre affiché, puis ses propres satellites (les planètes pour Kerbol) s'ouvrent de la même façon ; sur téléphone, ils sont dans la frise des astres. Les satellites naturels apparaissent sur leur orbite, à l'échelle, et un clic ouvre leur page. Pour Kerbol, qui n'a pas de limite, la vue va jusqu'à l'astre le plus lointain. Comme celles des véhicules, ces orbites ont leur vraie inclinaison, tournent avec le globe et passent derrière lui ; chaque satellite est placé à la date de la sauvegarde, ou au début du jeu sans partie. Les plus petits astres sont grossis pour rester visibles. Quand deux astres se superposent, le nom de celui qui est derrière s'efface, puis son image : tourner la vue les sépare.

Choisir une altitude ouvre aussi « Que faire à cette altitude » dans la fiche : toutes les expériences possibles à cet endroit, groupées selon ce qu'il faut (équipage, sortie en AEV, instruments, science déployée, bras d'analyse, satellite SCANsat), avec la pièce à emporter ou le geste à faire et les points qui restent.

Sur téléphone, la ligne à chevron, sous le nom de l'astre, agrandit la carte : un appui ou un glissement vers le bas masque les menus et la fiche, un second appui ou un glissement vers le haut les ramène.

## Légende des biomes

Quand la carte est colorée par biome, une légende repliable donne le nom de chaque couleur. Elle ne cite que les biomes visibles sur la carte. Dans l'export PDF, les couleurs figurent dans le tableau « Relevés par biome ».

## Vue SCANsat

Son menu regroupe les couches de SCANsat : altimétrie, visuel, biomes, ressources et anomalies. Pour les deux dernières, seule la couverture est montrée. La teneur en minerai n'est pas affichée : la sauvegarde ne la contient pas, le jeu la calcule. L'altimétrie et le visuel fonctionnent sur le globe et dans l'export PDF. En altimétrie, la bulle donne l'altitude sous le pointeur.
Les altitudes sont approchées : 256 niveaux par astre, soit un pas de 20 à 120 m. L'échelle est calée sur le plus haut sommet connu de chaque astre ; pour Minmus et Laythe, dont la carte est écrêtée, elle est estimée, et les sommets portent « 5 000 m et plus ».
Kerbol et Jool n'ont pas de sol, donc pas de carte. Les gisements ne sont pas dessinés : ils changent d'une partie à l'autre.

## Couleurs

Dans « Options », la vue « Avancement » se règle en gris, rouge, vert, « Adapté au daltonisme » (jaune vers bleu) ou motifs.
L'avancement est rangé en six tranches : 0 %, 1 à 24, 25 à 49, 50 à 74, 75 à 99 et 100 %.
Une case inverse les couleurs, pour n'importe quel jeu : le foncé veut alors dire « rien de fait ». Les cases et les barres suivent ; si la teinte d'une case faite devient claire, sa coche passe en foncé.
Le choix est conservé dans le navigateur.

On peut aussi ajouter ses propres couleurs au format `.gpl` (palette GIMP) avec « Add a palette », ou en glissant le fichier sur la page. Chaque palette ajoutée peut être renommée ou retirée.
Sur [ColorBrewer](https://colorbrewer2.org/#type=sequential&scheme=BuGn&n=6), choisir un jeu « sequential » :

| Classes | Résultat |
|---|---|
| 6 | idéal : une couleur par tranche, reprise telle quelle |
| 3 à 5 | accepté, les teintes manquantes sont calculées |
| 7 à 9 | accepté, ramené à six teintes |

## Export

Le bouton « Export » propose deux fichiers, créés dans le navigateur et dans la langue de l'interface :

- **Liste Excel** : une feuille par astre, avec chaque expérience par biome et par situation. Les totaux se recalculent si l'on ajoute des `✓` dans Excel.
- **Carte PDF** : la carte affichée (astre, vue et couche SCANsat) sur une page A4 paysage, dans la projection choisie. Les projections sont celles de SCANsat : rectangulaire, Kavrayskiy VII et polaire. La page porte la flèche du nord et une échelle, juste à l'équateur (est-ouest), ou au pôle pour la projection polaire : aucune de ces projections ne garde les distances partout. La page est une image à 300 points par pouce : son texte ne peut pas être sélectionné.

## Partage et configuration

La page retrouve à chaque visite la langue, les couleurs, l'astre, la vue, la couche SCANsat et la projection. Le bouton de partage (trois points reliés) propose en plus :

- **Lien de partage** : il ouvre la même page, avec le même affichage. Si l'on coche « Inclure ma progression », il contient aussi le nom de la partie et l'état des relevés. Tout est écrit dans l'adresse après le `#`, que le navigateur n'envoie pas au serveur ; toute personne qui a le lien peut en revanche le lire.
- **Fichier de configuration** : tous les réglages, la partie et la couverture SCANsat, pour une copie de secours, un autre ordinateur ou un partage complet.

Une partie partagée s'ouvre en lecture seule, sans toucher aux données de la personne qui l'ouvre.

## Docker

Copier `.env.example` en `.env`, indiquer le dossier `saves`, puis :

```
docker compose up --build
```

L'application est sur http://localhost:8080, accessible depuis cet ordinateur seulement. Le dossier est monté en lecture seule.

## GitHub Pages

Dans le dépôt : Settings, Pages, Source « GitHub Actions ». Chaque envoi sur `main` ou `beta` teste, construit et publie les deux versions :

| Branche | Adresse |
|---|---|
| `main` | https://kazemar.github.io/ksp-science-globe/ |
| `beta` | https://kazemar.github.io/ksp-science-globe/beta/ |

Autoriser aussi `beta` dans Settings, Environments, github-pages. La bêta garde ses réglages à part de ceux du site principal.

## Contenu détecté

L'application part du jeu de base et s'enrichit selon la sauvegarde ouverte :

| Contenu | Indice lu dans `persistent.sfs` |
|---|---|
| Breaking Ground | réglages sismiques du scénario `DeployedScience`, ou un relevé du DLC |
| SCANsat | mod chargé d'après `LoaderInfo`, ou un relevé SCANsat |
| Autres mods | noms dans `LoaderInfo` ; leurs expériences demandent le fichier décrit plus bas |

Making History n'ajoute aucune expérience et n'est donc pas affiché.
Chaque contenu peut être forcé ou retiré dans « Options », partie par partie.

## Mods

Les valeurs du jeu de base, de Breaking Ground et de SCANsat sont intégrées. Pour les autres mods, dans « Options » :

- glisser `GameData/ModuleManager.ConfigCache` : un seul fichier, avec les expériences de tous les mods après correctifs ;
- ou glisser le `ScienceDefs.cfg` de chaque mod, et au besoin son fichier de traduction pour les noms.

Sans ces fichiers, les relevés de mods déjà faits apparaissent quand même sous « Autres mods », mais pas ceux qui restent à faire.

**SCANsat** : la couverture est lue dans la sauvegarde. Les vues « Biomes » et « SCANsat » en donnent la part scannée ; le reste montre seulement le visuel, assombri (gris uni dans le PDF), sauf si l'on choisit de tout montrer,
et la section SCANsat indique les points à prendre avec « Analyze Data ».

Non pris en charge : les planètes ajoutées par des mods, et les échantillons d'astéroïdes et de comètes.

## Régénérer les cartes

```
git clone https://github.com/Kopernicus/kittopia-dumps
pip install numpy pillow shapely
python tools/build_biomes.py kittopia-dumps
python tools/build_maps.py kittopia-dumps
```

## Sources

Cette liste figure aussi dans la fenêtre « Sources » de l'application (`index.html`) : garder les deux à jour.

- Expériences, plafonds de science, situations et format des sauvegardes : fichiers de [Kerbal Space Program](https://www.kerbalspaceprogram.com/) 1.12.5 et de Breaking Ground 1.7.1.
- Cartes d'altitude, cartes visuelles, cartes et légendes de biomes : [Kopernicus/kittopia-dumps](https://github.com/Kopernicus/kittopia-dumps), publié sous WTFPL. Les images d'origine viennent du jeu.
- Altitudes des sommets : [wiki de KSP](https://wiki.kerbalspaceprogram.com/) et [forum KSP](https://forum.kerbalspaceprogram.com/topic/173446-lowest-highest-points-of-celestial-bodies/).
- Positions des bases de Kerbin et des sites cachés : wiki de KSP, et [MechJeb](https://github.com/MuMech/MechJeb2) pour Cove.
- Biomes d'Eve impossibles à atteindre : [suivi des bugs de KSP](https://bugs.kerbalspaceprogram.com/issues/27145).
- Mini-biomes du KSC : [Amorymeltzer/ksp](https://github.com/Amorymeltzer/ksp).
- Format de couverture, couches et seuils de science : [KSPModStewards/SCANsat](https://github.com/KSPModStewards/SCANsat).
- Termes officiels du jeu dans chaque langue : [KSP-Localization](https://github.com/Apofoo/KSP-Localization).
- Code généré par Claude (à partir des idées de l'auteur !).
- Projet de fan, sans lien avec les éditeurs de Kerbal Space Program.

## Visites

Le site principal compte ses visites de façon anonyme avec [GoatCounter](https://www.goatcounter.com/) (open source, serveurs en Finlande et en Allemagne) : page d'origine, pays, langue, navigateur, système et largeur d'écran, sans cookie ni adresse IP enregistrée.
Rien de la partie, des réglages ou d'un lien partagé n'est transmis (`src/visits.js`). La bêta, la version locale, Docker et les copies du site ne comptent pas.

## Licence

[MIT](LICENSE) : le code peut être utilisé, modifié et redistribué librement, à condition de garder la mention de l'auteur et le texte de la licence.

La licence couvre le code de ce dépôt. Elle ne couvre pas les cartes et noms de biomes de `public/data/`, tirés de Kerbal Space Program,
ni les bibliothèques installées par npm (Three.js sous MIT, police Barlow sous SIL OFL), qui gardent leur propre licence.
