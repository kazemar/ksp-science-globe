# KspScienceExport (facultatif)

Plugin KSP 1.12.5 qui écrit `Documents/KSP-Science/<partie>.json` à chaque gain de science et à chaque sauvegarde.

**État : jamais compilé ni testé en jeu.** Les DLL de KSP sont nécessaires et ne sont pas redistribuables.

```
dotnet build -c Release -p:KSPRoot="C:/Program Files (x86)/Steam/steamapps/common/Kerbal Space Program"
```

Copier ensuite `KspScienceExport.dll` dans `GameData/KspScienceExport/`, lancer une partie, puis ouvrir le JSON dans l'application.
En cas de problème, chercher `[KspScienceExport]` dans `KSP.log`.

`Alt gauche + F9` exporte aussi les cartes de biomes chargées par le jeu dans `Documents/KSP-Science/biomes/`.
L'application ne sait pas encore les lire (voir la feuille de route).

L'export ne contient pas la couverture SCANsat : pour la vue « Cartographie », ouvrir plutôt `persistent.sfs`.
