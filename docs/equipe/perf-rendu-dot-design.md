# Perf V10 · DPR adaptatif et netteté de l'interface · Dot Design (04/12/2026)

## 1. Le HUD ne dépend pas du DPR du canvas
Le HUD à une main, les feuilles, le mini-lecteur, Code-Planète, Blitz et l'anneau #1e8bf1 de 2 px sont **en DOM et en CSS** (`thumb-hud.mjs`, `social-hud.mjs`). Le navigateur les rend toujours à la résolution native de l'écran (×3 sur iPhone), quel que soit le DPR du canvas WebGL.
Donc : **descendre le canvas jusqu'à 1,0 ne rend pas le HUD flou.** Règle à garder : **aucun texte ni pictogramme d'interface dessiné dans le canvas.** Tout ce qui doit être lisible reste en DOM.

## 2. Plancher de DPR pour la scène
- **1,0 au minimum sur iPhone** (×3 natif, donc 1/3 de la définition). En dessous, le chrome et les bords des planètes « bavent » à l'œil. Ne jamais descendre sous 1,0.
- Garder **1,3** comme cible normale (palier 1) et 1,65 au palier 2, comme dans mon tableau du 27/11.
- **Hystérésis** : on descend si le temps d'image dépasse 18 ms sur 1 s, et on remonte seulement après 3 s sous 12 ms. Le pas est de 0,15 au maximum.
- **Ne jamais changer le DPR pendant un geste** (pincement, orbite) ni dans les 2 s qui suivent un changement de scène, pour éviter un saut de netteté visible. Le changement se fait au relâché.
- Pour éviter les réallocations : allouer la cible une fois à la taille du DPR maximum et dessiner dans une sous-zone (`viewport`), comme dans mon point A2.

## 3. Ce qui doit rester à pleine résolution (ou ne pas dépendre du DPR)
1. **Tout le DOM** (HUD, lecteur, feuilles, textes) : déjà le cas.
2. **Le logo chrome et la pochette** s'ils sont affichés dans la scène : à passer en `<img>` DOM superposé plutôt qu'en texture, pour qu'ils restent nets à n'importe quel DPR.
3. Pour **le contour de la planète, le terminateur et les anneaux**, voir §4 : ce sont les bords qui trahissent la basse définition, plus que les surfaces.
4. Le reste peut descendre (atmosphère, nuages, bloom, particules, galaxies), et peut même passer en demi-résolution : bloom et atmosphère sont flous par nature.

## 4. Anti-aliasing peu coûteux des bords de planète
Le plus rentable, du moins cher au plus cher :
1. **Bord analytique dans le fragment shader** : comme on connaît le rayon à l'écran, on calcule `d = distance au bord` en pixels et `alpha = clamp(0.5 - d / fwidth(d), 0., 1.)`. C'est un fondu d'environ 1 px, pour un coût quasi nul. Le code utilise déjà `fwidth` + `smoothstep` à plusieurs endroits (l.1694, l.1709, l.2806) : c'est le même principe à appliquer au contour de la sphère et des anneaux.
2. **Rebord d'atmosphère** : un halo additif de 1 à 2 px au limbe (fresnel) masque l'escalier et donne de l'éclat en même temps.
3. **Pas de MSAA au palier 1** (coûteux sur les GPU Apple avec une cible hors écran). On le garde seulement au palier 2 si le budget le permet.
4. **Pas de FXAA plein écran** : il adoucirait aussi les détails du sol et des villes. Si besoin, on fait un FXAA « bords seulement » sur un masque de profondeur, mais (1) suffit en général.
5. Anneaux et bandes très serrés : on les fond vers leur couleur moyenne quand `fwidth` devient grand (déjà fait l.2956). C'est à généraliser aux bandes de gazeuses pour éviter le moiré à DPR 1,0.

## 5. Test iPhone
Forcer le DPR à 1,0 (`?dpr=1` si tu l'ajoutes), puis comparer avec 1,65 en zoomant sur une planète à anneaux. Les bords doivent rester lisses et le HUD identique au pixel près.
