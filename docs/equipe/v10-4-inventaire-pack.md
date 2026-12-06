# V10.4 · Pack cosmique à plein potentiel : inventaire et branchements (Dot, 06/12/2026)

Branche `feature/v10-4-cosmic-pack`, partie de main `1ae86ed` (V10.3.0 en ligne). Tout ce qui suit ne vit que sous `?world10=1&cosmic=1` ; V9 sans drapeau reste identique au pixel.
Détail fichier par fichier (taille, empreinte, usage, état) : `docs/inventaire-pack-cosmique.json` (régénéré par `tools/inventaire/inventaire.py`, 946 fichiers dont `assets/blender`).

## Méthode
- **Statique** : `tools/inventaire/inventaire.py` + `tools/inventaire/runtime-paths.mjs` (chemins évalués depuis les modules du moteur, pas supposés). V10.4 y ajoute les recettes de `atmo-layers.mjs` (toutes les variantes possibles par graine).
- **Dynamique** : trace réseau Chromium (SwiftShader) sur main `1ae86ed`, `?world10=1&cosmic=1`, gros plan des 9 types V10 (0, 1, 2, 3, 4, 6, 9, 10, 11) : 113 fichiers de `assets/cosmic/` demandés (60 modules du moteur, 14 textures `procedural-v19`, 39 GLB `expansion-v14`, 3 GLB `world-v11`, `natural-world-v22/world.mjs`, `expansion-v14/living.mjs`, `social/bulles/bulles.css`). L'outil statique ne voit pas `bulles.css` (CSS des bulles de zone, chargé par `src/social/zone-bubbles.mjs`) : il est bien utilisé.
- Types 5, 7, 8 (Cristalline, Mystique, Étoile) : pas de gros plan V10 (`focused-host.mjs`, table TYPES), donc rien du pack.

## Bilan (fichiers de `assets/cosmic/`)
| État | Avant (main 1ae86ed) | Après (V10.4) |
|---|---|---|
| utilisé | 150 | **188** (+38) |
| sous-utilisé (jeu branché, ce fichier non chargé) | 142 | 142 |
| inutilisé à l'exécution (cité par un manifeste, une doc ou un essai) | 626 | 589 |
| inutilisé (cité nulle part) | 6 | 6 |

Les 38 de plus = 37 fichiers du pack branchés par V10.4 + le module neuf `atmo-layers.mjs` : `world/atmosphere/` 20 PNG (cloud 00, 01, 02, 03, 05, 06, 07 ; dust 00, 01 ; gas 00, 01, 02, 03, 04, 06, 07 ; spectral 00, 04, 06, 07), `world/fx-v07/` 16 PNG (lava 00..07, storm 00..07), `world/detail-masks-v09/aurora.png`. Écartés exprès : `cloud_04` (lenticulaires : hachures diagonales sur Tellurique), `gas_05` (cellules), `spectral_01..03, 05`, `dust_02..07` (en réserve).

## Ce que V10.4 branche (drapeaux de repli)
Un seul atlas RGBA 512² (4 cases de 256², 1 Mio GPU) par planète, chargé à la sélection (2 à 4 PNG en parallèle), jamais pendant le rendu ; unité de texture 4, remise en place après le dessin. Uniforms lus dans des `Float32Array` créés une fois ; les dérives s'accumulent côté CPU et se figent en « réduire les animations ».
| Planète (type) | Ce qu'on voit | Assets | Repli |
|---|---|---|---|
| Terre (11) | nuages sculptés (bords plus fins), cirrus qui glissent plus vite, cyclone en spirale au palier 2, aurores vertes à violettes côté nuit | cloud_00/05, cloud_02, storm_*, aurora | `?cpackAtmo=0` (nuages), `?cpackFx=0` (cyclone, aurores) |
| Océanique (1) | cumulonimbus et cellules, cyclone en spirale | cloud_03/06, cloud_05, storm_* | idem |
| Glacée (3) | stratus et brouillard, aurores ; bande sous-surface qui scintille sur les aigus | cloud_01, cloud_07, aurora | idem |
| Tellurique (0) | voile de sable teinté par l'air, qui dérive | dust_00 | `?cpackAtmo=0` |
| Géante gazeuse (2) | bandes plus riches + motif (ovale, vortex polaires, tempête multiple) ; turbulence sur les médiums ; bandes qui glissent plus vite quand la musique monte | gas_00/01/04/06 + gas_02/03/07 | `?cpackAtmo=0` |
| Spectrale (6) | voiles lumineux (filaments, rubans, arcs) côté nuit, brume lilas, aurores ; lueur sur les aigus | spectral_00/04/06 + spectral_07, aurora | `?cpackAtmo=0`, `?cpackFx=0` |
| Volcanique (4) | réseau de fissures de lave (structure sur les coulées cuites, fissures faibles sur la roche), panaches de cendres qui dérivent | lava_*, dust_01 | `?cpackFx=0` (lave), `?cpackAtmo=0` (cendres) |
| Toutes (plongée) | jauge de plongée P1→P4 au bord droit pendant le pincement (4e cran en pointillé sur gazeuse) | — (DOM) | `?cpackUi=0` |
`?cpack=0` coupe tout le lot V10.4 (rendu V10.3). Rocheuse (10) et Métallique (9) : rien de neuf (pas d'air ; pas de calque du pack prévu pour eux dans le manifeste).

## Idées de l'équipe : prises, écartées
| Qui | Idée | Décision |
|---|---|---|
| Dot Visuels | 1. Nuages réels `cloud_*` à la place de `uClimate.b` | **prise**, adaptée : les PNG sont des motifs sinusoïdaux périodiques ; en remplacement, la Terre devenait couverte de bandes. Ils sculptent la couverture procédurale (±0,16) et donnent les cirrus (≤ 14 %). Glacée = stratus + brouillard. Tellurique : lenticulaires écartées (hachures), sable gardé |
| Dot Visuels | 2. Vraie géante `gas_*` (bandes + motif, rotation différentielle) | **prise** : ajout sur les bandes cuites (remplacer les aplatissait) |
| Dot Visuels | 3. Voiles spectraux (canal B) côté nuit, ≤ #5B | **prise** (dans ce qui luit sans soleil, donc sous le plafond) |
| Dot Visuels | 4. Anneaux `dust_07` + `ringdust` | **écartée pour V10.4** : la V10 n'a pas de passe d'anneau (un dessin de plus) |
| Dot Visuels | 5. Transition du look entre planètes (`approach`) | **écartée pour V10.4** : la nouvelle planète V10 n'apparaît qu'une fois cuite ; un fondu du look mélangerait deux planètes |
| Dot Visuels | Bonus : aurores `aurora.png` | **prise** (Terre, Glacée, Spectrale, côté nuit) |
| Dot Visuels | Socle : `TEXTURE_2D_ARRAY` RG8 | adaptée : atlas 2D RGBA (shader GLSL ES 1.00 du moteur, pas de tableau de textures) |
| Dot Design | 1. Jauge de plongée 4 crans, trait 2 px #1e8bf1, pointillé sur gazeuse, fondu 0,8 s | **prise** (`src/ui/dive-gauge.mjs`, sous `html.pdThumb`, DOM écrit seulement aux changements, nette en « réduire les animations ») ; rebond en butée non fait |
| Dot Design | 2. Onde au toucher en P3/P4 | non faite (temps) : à reprendre avec les anneaux du Blitz |
| Dot Design | 3. Constellation en 6 points | non faite ; le texte « absente depuis X h » n'est pas touché (attend l'accord de Guillaume) |
| Dot Design | 4. Étiquettes à 35 % pendant l'élan | non faite |
| Dot Design | 5. Onde au passage de stade | non faite |
| Dot Son & Com | 1. Bandes de la géante plus rapides avec la musique | **prise**, adaptée : `uAudB.z` revient à 0 tous les 11,4 s (saut) ; phase propre accumulée depuis le niveau, jamais remise à zéro |
| Dot Son & Com | 2. Glacée : bande du terminateur sur les aigus (+15 % max, plafond `cap`) | **prise** (avec le pack seulement) |
| Dot Son & Com | 3. Gain par famille (Spectrale = aigus ; Tellurique, géante = 0) | **prise** (avec le pack ; Rocheuse et Métallique gardent le gain V10.3, car le pack ne les touche pas) |
| Dot Son & Com | 4. Double comptage des basses au sol (`cosmic-ground.mjs`) | non faite : demande un drapeau de repli dans le shader du sol ; à faire en V10.4.x |
| Dot Son & Com | 5. Pondération planète/sol pendant la plongée | non faite (à vérifier d'abord si les deux sont dessinés ensemble) |
| Ancien plan 10.0.8 (`equipe/ecart-vision-1008.md`) | atlas du pack par famille (nuages, gaz, lave), réactions par environnement | **repris** (idée, pas le code : la branche `feature/v10-vision-pack` n'avait que l'inventaire) |
| Ancien plan 10.0.8 | palette d'album, ordre des sacrifices codifié | non repris : palette = décision artistique à soumettre à Guillaume ; ordre des sacrifices déjà en partie dans `DIVE_CUT` (renderer.mjs), à codifier avec un essai |

## Inventaire par famille
États « avant » : main `1ae86ed` ; « après » : cette branche. « utilisé » = chargé à l'exécution par le moteur V10 (au moins dans un cas), « sous-utilisé » = jeu branché dont ce fichier n'est pas chargé.

| Famille (dossier/motif) | Fichiers | Total | Taille unitaire | Déf. | Avant (main 1ae86ed) | Après (V10.4) | Où c'est utilisé |
|---|---|---|---|---|---|---|---|
| ` (code, docs, données)` | 5 | 155 Ko | 1 Ko–148 Ko |  | 4 inutilisé, 1 inutilisé (cité nulle part) | 4 inutilisé, 1 inutilisé (cité nulle part) | — |
| `natural-world-v21/ (code, docs, données)` | 1 | 2 Ko | 2 Ko |  | 1 inutilisé | 1 inutilisé | — |
| `natural-world-v22/ (code, docs, données)` | 3 | 35 Ko | 3 Ko–25 Ko |  | 2 inutilisé, 1 utilisé | 2 inutilisé, 1 utilisé | module importé par le moteur V10 (focused-host.mjs) |
| `natural-world-v22/apercu-graine7.png` | 1 | 205 Ko | 205 Ko | 512² | 1 inutilisé | 1 inutilisé | — |
| `procedural-v19/ (code, docs, données)` | 4 | 6 Ko | 1 Ko–2 Ko |  | 4 inutilisé | 4 inutilisé | — |
| `procedural-v19/alien_*.png` | 3 | 256 Ko | 17 Ko–215 Ko | 512²/97² | 2 utilisé, 1 sous-utilisé | 2 utilisé, 1 sous-utilisé | détail spectralMetallic; relief spectralMetallic |
| `procedural-v19/alien.glb` | 3 | 481 Ko | 24 Ko–364 Ko |  | 3 sous-utilisé | 3 sous-utilisé | — |
| `procedural-v19/alpine_*.png` | 3 | 318 Ko | 17 Ko–275 Ko | 512²/97² | 2 utilisé, 1 sous-utilisé | 2 utilisé, 1 sous-utilisé | atlas détail Terre; atlas relief Terre; détail earth; détail ice; … |
| `procedural-v19/alpine.glb` | 3 | 481 Ko | 24 Ko–364 Ko |  | 3 sous-utilisé | 3 sous-utilisé | — |
| `procedural-v19/desert_*.png` | 3 | 262 Ko | 16 Ko–221 Ko | 512²/97² | 2 utilisé, 1 sous-utilisé | 2 utilisé, 1 sous-utilisé | atlas détail Terre; atlas relief Terre; détail earth; détail rock; … |
| `procedural-v19/desert.glb` | 3 | 481 Ko | 24 Ko–364 Ko |  | 3 sous-utilisé | 3 sous-utilisé | — |
| `procedural-v19/island_*.png` | 3 | 264 Ko | 16 Ko–223 Ko | 512²/97² | 2 utilisé, 1 sous-utilisé | 2 utilisé, 1 sous-utilisé | détail aquatic; détail earth; relief aquatic; relief earth |
| `procedural-v19/island.glb` | 3 | 481 Ko | 24 Ko–364 Ko |  | 3 sous-utilisé | 3 sous-utilisé | — |
| `procedural-v19/polar_*.png` | 3 | 308 Ko | 17 Ko–267 Ko | 512²/97² | 2 utilisé, 1 sous-utilisé | 2 utilisé, 1 sous-utilisé | atlas détail Terre; atlas relief Terre; détail aquatic; détail earth; … |
| `procedural-v19/polar.glb` | 3 | 481 Ko | 24 Ko–364 Ko |  | 3 sous-utilisé | 3 sous-utilisé | — |
| `procedural-v19/tropical_*.png` | 3 | 243 Ko | 17 Ko–202 Ko | 512²/97² | 2 utilisé, 1 sous-utilisé | 2 utilisé, 1 sous-utilisé | atlas détail Terre; atlas relief Terre; détail aquatic; détail earth; … |
| `procedural-v19/tropical.glb` | 3 | 481 Ko | 24 Ko–364 Ko |  | 3 sous-utilisé | 3 sous-utilisé | — |
| `procedural-v19/volcanic_*.png` | 3 | 224 Ko | 16 Ko–183 Ko | 512²/97² | 2 utilisé, 1 sous-utilisé | 2 utilisé, 1 sous-utilisé | détail volcanic; relief volcanic |
| `procedural-v19/volcanic.glb` | 3 | 481 Ko | 24 Ko–364 Ko |  | 3 sous-utilisé | 3 sous-utilisé | — |
| `social/ (code, docs, données)` | 18 | 33 Ko | 0 Ko–10 Ko |  | 18 inutilisé | 18 inutilisé | — |
| `social/assets/applause-*-atlas.png` | 3 | 542 Ko | 166 Ko–190 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/applause.gif` | 3 | 228 Ko | 74 Ko–77 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/applause.png` | 3 | 24 Ko | 8 Ko–9 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/bass-*-atlas.png` | 3 | 692 Ko | 219 Ko–238 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/bass.gif` | 3 | 250 Ko | 81 Ko–84 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/bass.png` | 3 | 31 Ko | 10 Ko–11 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/chills-*-atlas.png` | 3 | 399 Ko | 121 Ko–144 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/chills.gif` | 3 | 117 Ko | 37 Ko–40 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/chills.png` | 3 | 18 Ko | 5 Ko–7 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/diamond-*-atlas.png` | 3 | 449 Ko | 138 Ko–158 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/diamond.gif` | 3 | 156 Ko | 49 Ko–53 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/diamond.png` | 3 | 20 Ko | 6 Ko–7 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/fire-*-atlas.png` | 3 | 450 Ko | 137 Ko–161 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/fire.gif` | 3 | 178 Ko | 58 Ko–61 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/fire.png` | 3 | 20 Ko | 6 Ko–7 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/groove-atlas.png` | 1 | 402 Ko | 402 Ko | 768² | 1 inutilisé | 1 inutilisé | — |
| `social/assets/groove.gif` | 1 | 312 Ko | 312 Ko |  | 1 inutilisé | 1 inutilisé | — |
| `social/assets/groove.png` | 1 | 24 Ko | 24 Ko | 192² | 1 inutilisé | 1 inutilisé | — |
| `social/assets/groove.webp` | 1 | 82 Ko | 82 Ko | 192² | 1 inutilisé | 1 inutilisé | — |
| `social/assets/headphones-*-atlas.png` | 3 | 498 Ko | 153 Ko–175 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/headphones.gif` | 3 | 137 Ko | 44 Ko–47 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/headphones.png` | 3 | 25 Ko | 8 Ko–9 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/hiphop-atlas.png` | 1 | 450 Ko | 450 Ko | 768² | 1 inutilisé | 1 inutilisé | — |
| `social/assets/hiphop.gif` | 1 | 360 Ko | 360 Ko |  | 1 inutilisé | 1 inutilisé | — |
| `social/assets/hiphop.png` | 1 | 26 Ko | 26 Ko | 192² | 1 inutilisé | 1 inutilisé | — |
| `social/assets/hiphop.webp` | 1 | 91 Ko | 91 Ko | 192² | 1 inutilisé | 1 inutilisé | — |
| `social/assets/love-*-atlas.png` | 3 | 406 Ko | 124 Ko–143 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/love.gif` | 3 | 118 Ko | 38 Ko–40 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/love.png` | 3 | 19 Ko | 6 Ko–7 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/magic-*-atlas.png` | 3 | 510 Ko | 157 Ko–180 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/magic.gif` | 3 | 172 Ko | 56 Ko–58 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/magic.png` | 3 | 23 Ko | 7 Ko–8 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/mind-*-atlas.png` | 3 | 596 Ko | 188 Ko–207 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/mind.gif` | 3 | 267 Ko | 88 Ko–90 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/mind.png` | 3 | 26 Ko | 8 Ko–9 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/music-*-atlas.png` | 3 | 482 Ko | 148 Ko–171 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/music.gif` | 3 | 133 Ko | 43 Ko–45 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/music.png` | 3 | 23 Ko | 7 Ko–8 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/night-*-atlas.png` | 3 | 358 Ko | 107 Ko–129 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/night.gif` | 3 | 112 Ko | 36 Ko–38 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/night.png` | 3 | 16 Ko | 5 Ko–6 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/repeat-*-atlas.png` | 3 | 345 Ko | 105 Ko–122 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/repeat.gif` | 3 | 109 Ko | 35 Ko–37 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/repeat.png` | 3 | 12 Ko | 4 Ko–4 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/sad-*-atlas.png` | 3 | 576 Ko | 179 Ko–201 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/sad.gif` | 3 | 230 Ko | 75 Ko–78 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/sad.png` | 3 | 25 Ko | 8 Ko–9 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/salsa-atlas.png` | 1 | 340 Ko | 340 Ko | 768² | 1 inutilisé | 1 inutilisé | — |
| `social/assets/salsa.gif` | 1 | 257 Ko | 257 Ko |  | 1 inutilisé | 1 inutilisé | — |
| `social/assets/salsa.png` | 1 | 20 Ko | 20 Ko | 192² | 1 inutilisé | 1 inutilisé | — |
| `social/assets/salsa.webp` | 1 | 81 Ko | 81 Ko | 192² | 1 inutilisé | 1 inutilisé | — |
| `social/assets/space-*-atlas.png` | 3 | 565 Ko | 177 Ko–197 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `social/assets/space.gif` | 3 | 242 Ko | 79 Ko–82 Ko | 128² | 3 inutilisé | 3 inutilisé | — |
| `social/assets/space.png` | 3 | 25 Ko | 8 Ko–9 Ko | 96² | 3 inutilisé | 3 inutilisé | — |
| `social/bulles/ (code, docs, données)` | 2 | 7 Ko | 3 Ko–4 Ko |  | 1 inutilisé, 1 inutilisé (cité nulle part) | 1 inutilisé, 1 inutilisé (cité nulle part) | — |
| `social/bulles/dot.svg` | 1 | 0 Ko | 0 Ko |  | 1 inutilisé | 1 inutilisé | — |
| `social/bulles/message.svg` | 1 | 0 Ko | 0 Ko |  | 1 inutilisé | 1 inutilisé | — |
| `social/bulles/reponse.svg` | 1 | 0 Ko | 0 Ko |  | 1 inutilisé | 1 inutilisé | — |
| `world-v10/ (code, docs, données)` | 67 | 535 Ko | 0 Ko–30 Ko |  | 4 inutilisé (cité nulle part), 6 inutilisé, 56 utilisé, 1 nouveau | 4 inutilisé (cité nulle part), 6 inutilisé, 57 utilisé | cité dans index.html; module importé par le moteur V10 (focused-host.mjs); shader chargé par program.mjs (V10) |
| `world/ (code, docs, données)` | 30 | 3.75 Mo | 1 Ko–2.40 Mo |  | 30 inutilisé | 30 inutilisé | — |
| `world/atmosphere/cloud.png` | 8 | 433 Ko | 45 Ko–63 Ko | 256² | 8 inutilisé | 7 utilisé, 1 inutilisé | V10.4 type 1; V10.4 type 11; V10.4 type 3 |
| `world/atmosphere/dust.png` | 8 | 723 Ko | 86 Ko–95 Ko | 256² | 8 inutilisé | 2 utilisé, 6 inutilisé | V10.4 type 0; V10.4 type 4 |
| `world/atmosphere/gas.png` | 8 | 486 Ko | 48 Ko–79 Ko | 256² | 8 inutilisé | 7 utilisé, 1 inutilisé | V10.4 type 2 |
| `world/atmosphere/manifest.json` | 1 | 10 Ko | 10 Ko |  | 1 inutilisé | 1 inutilisé | — |
| `world/atmosphere/spectral.png` | 8 | 663 Ko | 73 Ko–96 Ko | 256² | 8 inutilisé | 4 utilisé, 4 inutilisé | V10.4 type 6 |
| `world/chemistry-v12/ (code, docs, données)` | 3 | 5 Ko | 1 Ko–2 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `world/detail-masks-v09/aurora.png` | 1 | 35 Ko | 35 Ko | 128² | 1 inutilisé | 1 utilisé | V10.4 type 11; V10.4 type 3; V10.4 type 6 |
| `world/detail-masks-v09/canopy.png` | 1 | 34 Ko | 34 Ko | 128² | 1 inutilisé | 1 inutilisé | — |
| `world/detail-masks-v09/comet.png` | 1 | 34 Ko | 34 Ko | 128² | 1 inutilisé | 1 inutilisé | — |
| `world/detail-masks-v09/fog.png` | 1 | 33 Ko | 33 Ko | 128² | 1 inutilisé | 1 inutilisé | — |
| `world/detail-masks-v09/moraine.png` | 1 | 35 Ko | 35 Ko | 128² | 1 inutilisé | 1 inutilisé | — |
| `world/detail-masks-v09/reef.png` | 1 | 34 Ko | 34 Ko | 128² | 1 inutilisé | 1 inutilisé | — |
| `world/detail-masks-v09/ringdust.png` | 1 | 34 Ko | 34 Ko | 128² | 1 inutilisé | 1 inutilisé | — |
| `world/detail-masks-v09/roadwear.png` | 1 | 34 Ko | 34 Ko | 128² | 1 inutilisé | 1 inutilisé | — |
| `world/detail-masks-v09/roofweather.png` | 1 | 34 Ko | 34 Ko | 128² | 1 inutilisé | 1 inutilisé | — |
| `world/detail-masks-v09/sediment.png` | 1 | 33 Ko | 33 Ko | 128² | 1 inutilisé | 1 inutilisé | — |
| `world/detail-masks-v09/strata.png` | 1 | 35 Ko | 35 Ko | 128² | 1 inutilisé | 1 inutilisé | — |
| `world/detail-masks-v09/wetness.png` | 1 | 34 Ko | 34 Ko | 128² | 1 inutilisé | 1 inutilisé | — |
| `world/expansion-v14/ (code, docs, données)` | 3 | 44 Ko | 1 Ko–43 Ko |  | 1 utilisé, 2 inutilisé | 1 utilisé, 2 inutilisé | module importé par le moteur V10 (focused-host.mjs) |
| `world/expansion-v14/models/bridge.glb` | 8 | 134 Ko | 17 Ko–17 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/broadleaf.glb` | 8 | 425 Ko | 53 Ko–53 Ko |  | 1 utilisé, 7 sous-utilisé | 1 utilisé, 7 sous-utilisé | vegetation (palier ≥ 2) |
| `world/expansion-v14/models/cactus.glb` | 8 | 293 Ko | 37 Ko–37 Ko |  | 1 utilisé, 7 sous-utilisé | 1 utilisé, 7 sous-utilisé | vegetation (palier ≥ 2) |
| `world/expansion-v14/models/cargo_ship.glb` | 8 | 323 Ko | 40 Ko–40 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/greenhouse.glb` | 8 | 350 Ko | 44 Ko–44 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/harbor_crane.glb` | 8 | 155 Ko | 19 Ko–19 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/ice_spire.glb` | 8 | 196 Ko | 24 Ko–24 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/expansion-v14/models/launch_pad.glb` | 8 | 139 Ko | 17 Ko–17 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/lighthouse.glb` | 8 | 252 Ko | 31 Ko–32 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/market.glb` | 8 | 201 Ko | 25 Ko–25 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/monument.glb` | 8 | 207 Ko | 26 Ko–26 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/observatory.glb` | 8 | 417 Ko | 52 Ko–52 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/pine.glb` | 8 | 259 Ko | 32 Ko–32 Ko |  | 1 utilisé, 7 sous-utilisé | 1 utilisé, 7 sous-utilisé | vegetation (palier ≥ 2) |
| `world/expansion-v14/models/rail_station.glb` | 8 | 201 Ko | 25 Ko–25 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/road_vehicle.glb` | 8 | 323 Ko | 40 Ko–40 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/rock_arch.glb` | 8 | 793 Ko | 99 Ko–99 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/expansion-v14/models/satellite_dish.glb` | 8 | 151 Ko | 19 Ko–19 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/solar_array.glb` | 8 | 152 Ko | 19 Ko–19 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/space_beacon.glb` | 8 | 186 Ko | 23 Ko–23 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/stadium.glb` | 8 | 350 Ko | 44 Ko–44 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/train.glb` | 8 | 357 Ko | 45 Ko–45 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/volcanic_vent.glb` | 8 | 196 Ko | 25 Ko–25 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/expansion-v14/models/water_tower.glb` | 8 | 184 Ko | 23 Ko–23 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/models/wind_turbine.glb` | 8 | 139 Ko | 17 Ko–17 Ko |  | 4 utilisé, 4 sous-utilisé | 4 utilisé, 4 sous-utilisé | living-cities palier 1; living-cities palier 2; living-cities palier 3 |
| `world/expansion-v14/textures/detail.png` | 12 | 146 Ko | 12 Ko–12 Ko | 128² | 12 inutilisé | 12 inutilisé | — |
| `world/fx-v07/dust.png` | 8 | 829 Ko | 96 Ko–109 Ko | 256² | 8 inutilisé | 8 inutilisé | — |
| `world/fx-v07/eruption.png` | 8 | 370 Ko | 42 Ko–50 Ko | 256² | 8 inutilisé | 8 inutilisé | — |
| `world/fx-v07/lava.png` | 8 | 1.01 Mo | 114 Ko–147 Ko | 256² | 8 inutilisé | 8 utilisé | V10.4 type 4 |
| `world/fx-v07/ (code, docs, données)` | 1 | 14 Ko | 14 Ko |  | 1 inutilisé | 1 inutilisé | — |
| `world/fx-v07/meteor.png` | 8 | 187 Ko | 15 Ko–33 Ko | 256² | 8 inutilisé | 8 inutilisé | — |
| `world/fx-v07/rain.png` | 8 | 330 Ko | 37 Ko–45 Ko | 256² | 8 inutilisé | 8 inutilisé | — |
| `world/fx-v07/runoff.png` | 8 | 584 Ko | 67 Ko–77 Ko | 256² | 8 inutilisé | 8 inutilisé | — |
| `world/fx-v07/snow.png` | 8 | 95 Ko | 9 Ko–14 Ko | 256² | 8 inutilisé | 8 inutilisé | — |
| `world/fx-v07/storm.png` | 8 | 499 Ko | 61 Ko–65 Ko | 256² | 8 inutilisé | 8 utilisé | V10.4 type 1; V10.4 type 11 |
| `world/performance-v18/ (code, docs, données)` | 4 | 128 Ko | 1 Ko–124 Ko |  | 4 inutilisé | 4 inutilisé | — |
| `world/textures/asphalt_*.png` | 4 | 58 Ko | 6 Ko–31 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/textures/basalt_*.png` | 4 | 55 Ko | 5 Ko–28 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/textures/brick_*.png` | 4 | 55 Ko | 5 Ko–26 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/textures/concrete_*.png` | 4 | 56 Ko | 5 Ko–26 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/textures/granite_*.png` | 4 | 59 Ko | 6 Ko–28 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/textures/grass_*.png` | 4 | 52 Ko | 5 Ko–26 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/textures/ice_*.png` | 4 | 50 Ko | 5 Ko–21 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/textures/lava_*.png` | 4 | 53 Ko | 5 Ko–26 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/textures/ (code, docs, données)` | 1 | 0 Ko | 0 Ko |  | 1 inutilisé | 1 inutilisé | — |
| `world/textures/metal_*.png` | 4 | 60 Ko | 6 Ko–28 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/textures/sand_*.png` | 4 | 60 Ko | 5 Ko–28 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/textures/slate_*.png` | 4 | 59 Ko | 6 Ko–29 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/textures/snow_*.png` | 4 | 64 Ko | 5 Ko–29 Ko | 128² | 4 inutilisé | 4 inutilisé | — |
| `world/universe-v13/ (code, docs, données)` | 3 | 4 Ko | 1 Ko–2 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `world/volume-v17/ (code, docs, données)` | 4 | 5 Ko | 0 Ko–2 Ko |  | 4 inutilisé | 4 inutilisé | — |
| `world/world-v10/ (code, docs, données)` | 100 | 8.58 Mo | 1 Ko–211 Ko |  | 100 inutilisé | 100 inutilisé | — |
| `world/world-v11/ (code, docs, données)` | 3 | 45 Ko | 1 Ko–40 Ko |  | 3 inutilisé | 3 inutilisé | — |
| `world/world-v11/apartment.glb` | 8 | 972 Ko | 90 Ko–208 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/barn.glb` | 8 | 577 Ko | 65 Ko–79 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/castle.glb` | 8 | 956 Ko | 107 Ko–134 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/chalet.glb` | 8 | 508 Ko | 50 Ko–79 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/church.glb` | 8 | 557 Ko | 65 Ko–75 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/cottage.glb` | 8 | 508 Ko | 50 Ko–79 Ko |  | 1 utilisé, 7 sous-utilisé | 1 utilisé, 7 sous-utilisé | landmarks (palier ≥ 2) |
| `world/world-v11/factory.glb` | 8 | 596 Ko | 65 Ko–85 Ko |  | 1 utilisé, 7 sous-utilisé | 1 utilisé, 7 sous-utilisé | landmarks (palier ≥ 2) |
| `world/world-v11/fort.glb` | 8 | 660 Ko | 79 Ko–86 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/greenhouse.glb` | 8 | 620 Ko | 73 Ko–82 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/lighthouse.glb` | 8 | 504 Ko | 63 Ko–63 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/market.glb` | 8 | 619 Ko | 72 Ko–82 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/station.glb` | 8 | 619 Ko | 72 Ko–82 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/tower.glb` | 8 | 1.42 Mo | 110 Ko–242 Ko |  | 1 utilisé, 7 sous-utilisé | 1 utilisé, 7 sous-utilisé | landmarks (palier ≥ 2) |
| `world/world-v11/townhouse.glb` | 8 | 453 Ko | 46 Ko–70 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/warehouse.glb` | 8 | 525 Ko | 61 Ko–71 Ko |  | 8 inutilisé | 8 inutilisé | — |
| `world/world-v11/windmill.glb` | 8 | 492 Ko | 57 Ko–66 Ko |  | 8 inutilisé | 8 inutilisé | — |
