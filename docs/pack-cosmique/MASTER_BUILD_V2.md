# PLANÈTEDOT — MASTER BUILD V2 (corrigé et vérifié contre la V10.0.7)

```
Branche de travail : dev/claude-cosmic-pack (créée depuis main 1088fdc = V10.0.7 validée). Main reste intouchable.
Source à reprendre : dev/gemini-cosmic-ecosystems (prototypes), module par module, après relecture et tests.
Moteur            : le moteur existant. Rendu par défaut = V9 de index.html. Le pack étend le moteur V10
                    (assets/cosmic/world-v10, Natural World V2.2), uniquement sous drapeau.
Direction         : « Fidélisme Arcade 1:1 » : orbite photoréaliste, diorama en option au palier P3,
                    matière photoréaliste au palier P4.
Cible et coût     : Safari iOS (iPhone) en premier, puis Android. 0 €. Zéro allocation dans les chemins chauds du pack.
Protocole         : 5 lots courts, patch-only, drapeaux éteints par défaut, « OK » de Guillaume entre deux lots,
                    validation sur son iPhone avant toute fusion.
Remplace          : Master Build Ultime #1 à #77 du 01/12/2026 (audit : docs/pack-cosmique/AUDIT_MASTER_BUILD_V1.md).
Date              : 02/12/2026
```

Bonjour,

Tu développes le pack cosmique de PlanèteDot sur la branche `dev/claude-cosmic-pack`. Ce fichier est ta source de vérité. Il a été vérifié ligne à ligne contre le code réel de la V10.0.7 : chaque contrat ci-dessous existe déjà dans `assets/cosmic/world-v10/cosmic-contracts.mjs` (LOT 1 livré et testé). Les fonctions sont désignées par leur nom, jamais par un numéro.

## 0. Règles du jeu (non négociables)

1. **Lis d'abord** : `docs/pack-cosmique/AUDIT_MASTER_BUILD_V1.md`, le référentiel V10.0.7 (joint par Guillaume), `RELAIS.md` (haut du fichier), `assets/cosmic/world-v10/AGENTS.md`, puis chaque fichier que tu modifies, en entier.
2. **Interdit** :
   - modifier `main`, Supabase (schéma, règles d'accès, comptes, données), le stockage audio, les graines et les planètes existantes ;
   - analyser la musique : aucun `AnalyserNode` ni `createMediaElementSource` sur le lecteur, aucune FFT ; on réutilise le spectre précalculé et le paquet audio existants ;
   - un second moteur de rendu, de son, de génération de terrain ou de gouvernance des performances ;
   - une seconde boucle `requestAnimationFrame` (tout passe par `frame()` d'`index.html`) ;
   - `gl.getError`, `readPixels` ou `finish` à chaque image hors diagnostic ;
   - un effet global (post-traitement, tone mapping, matériau imposé) sans test isolé et sans drapeau ;
   - un nom, un personnage, un design ou une silhouette tirés d'une œuvre existante (films, jeux, licences) : toutes les créations sont originales ;
   - toute ressource artistique inédite de Guillaume dans le dépôt public (dépôt public = tout le monde peut lire).
3. **Sans drapeau, rien ne change** : même rendu, mêmes sons, mêmes sauvegardes que la V10.0.7. Preuve à chaque lot : tests existants verts et contrôle Chromium sans drapeau.
4. **Patch-only** : au plus 2 fichiers existants modifiés par lot (la documentation ne compte pas). Les nouveaux modules sont des « feuilles » : pas d'import entre eux, sauf `cosmic-guard.mjs` qui peut être importé par tous.
5. **Fin de lot** : commits séparés, tests Node + navigateur, `RELAIS.md` mis à jour dans le même commit, rapport de 6 lignes (fichiers, tests, ce qui reste à voir sur iPhone, retour arrière), puis tu attends « OK ».
6. **Honnêteté** : Chromium avec WebGL logiciel n'est pas un iPhone. N'écris jamais « validé » avant le test de Guillaume sur son iPhone.

## 1. Contrats gelés (version 1, déjà dans `cosmic-contracts.mjs`)

Toute modification d'une taille, d'un bit ou d'un emplacement passe `COSMIC_CONTRACT_VERSION` à 2 et se justifie dans `RELAIS.md`.

### A. Bus mémoire `SharedWorldViews` : un seul ArrayBuffer de 58 832 octets (< 62 Ko)

Alloué une fois par session par `allocateViews()`, appelé par l'hôte V10 seulement quand un drapeau du pack est allumé. Jamais réalloué, même après une perte de contexte WebGL (ce sont des données CPU).

| Vue | Type et taille | Rôle |
|---|---|---|
| `cells64` | Float32Array(384) | 64 cellules × 6 : solide, liquide, gaz, affinité, densité, alerte |
| `regions6` | Float32Array(36) | couplage amont → aval entre 6 régions (bassins versants de Natural World) |
| `zones6` | Float32Array(48) | 6 zones × 8 : lon, lat, état, alerte, échelle du monument, stade |
| `citizensPos` | Float32Array(4096) | 512 habitants × 8 : lat, lon, hauteur, cap, cible, vitesse, phase ; 500 à 511 = voyageurs |
| `citizensMeta` | Uint8Array(16384) | 512 × 32 octets : âge et sexe, métier, faction, 4 besoins, pose, objet, tenue, climat |
| `heroes` | Float32Array(48) | 6 héros × 8 |
| `travelers` | Float32Array(96) | 12 capsules × 8 |
| `constellation` | Float32Array(432) | 6 planètes × 72 flottants (288 o) : état de veille |
| `instPos` | Float32Array(4096) | 1024 instances × (x, y, z, w) ; w = échelle, cap et phase sur 24 bits (`packPosW`) |
| `instMeta` | Uint32Array(1024) | 1024 instances × 32 bits (ci-dessous) |
| `battle` | Float32Array(256) | grille 7 × 5 (35 × 4) + 12 piles × 8 |
| `pack` | Float32Array(96) | bloc CosmicPack (24 vec4) |

### B. 32 bits par instance (`packInstanceMeta`, jumeau GLSL `COSMIC_DECODE_GLSL`)

| Bits | Champ | Sens |
|---|---|---|
| 0–4 | `materialId` | 32 matériaux discrets |
| 5–8 | `outfitOrRoofId` | tenue ou variante de toit |
| 9–11 | `climateFXMask` | givre, mouillé, poussière |
| 12–14 | `factionCampId` | 0 à 6 ; 7 = voyageur |
| 15–16 | `riposteState` | civil, prêt, brûlé, sélection |
| 17–20 | `animPoseId` | 16 poses |
| 21–22 | `circleLodId` | héroïque, ambiance, monument, objet ou véhicule |
| 23 | `isHero` | échelle ×1,25 et liseré doré |
| 24–31 | `seedColor8` | 256 teintes déterministes |

L'attribut est un `uint` lu avec `vertexAttribIPointer`. Le décodage GPU est prouvé identique au JS sur 4 096 instances (`tests/cosmic-lot1-browser.mjs`).

### C. Bloc `CosmicPack` : 24 vec4, un seul envoi par image

`layout(std140) uniform CosmicPack { highp vec4 uCosmicPack[24]; };`, partagé par tous les programmes du pack (point de liaison 3), mis à jour par un seul `bufferSubData` par image. Repli si le bloc est refusé : `uniform highp vec4 uCosmicPack[24];`. Le `highp` est obligatoire : sans lui, un vertex shader en highp et un fragment en mediump refusent de se lier (erreur reproduite).

| Emplacement | x | y | z | w |
|---|---|---|---|---|
| 0 CAMERA | altitude 0–1 | diorama P3 0–1 | micro-détail P4 0–1 | vague du diorama |
| 1 FOCUS | lon | lat | rayon de la lentille | fondu de la lentille |
| 2 STAR | activité solaire | phase orbitale | magnétosphère | verrouillage de marée |
| 3 AUDIO | basses (`cpAudB`) | médiums (`cpAudM`) | aigus (`cpAudA`) | drop (`cpAudDrop`) |
| 4 QUALITY | palier 0–3 | échelle de rendu | force du CAS | temps modulo 3600 s |
| 5 ARBITER | contemplation | fief | social | affrontement (≥ 0,5 = banque tactique) |
| 6 CLIMATE | direction de Coriolis | force | densité moyenne | plafond OLED |
| 7 BODY | géante gazeuse 0/1 | teinte de l'étoile | ombre des anneaux | phase de la lune |
| 8–13 ZONES | lon | lat | état et alerte | échelle du monument |
| 14 CLOUD_CONE | origine x | y | z | angle du cône sans nuages |
| 15 AMBIENT | rebond r | g | b | gain de la face nuit |
| 16–23 BANK | orbite et loupe (affrontement < 0,5) ou tactique (≥ 0,5) | | | |

Depuis le LOT 7, l'emplacement AUDIO porte les 4 signaux de `src/audio/music-reactivity-4sig.mjs` (spectre fftSize 256 précalculé par l'appli et rejoué en phase avec `<audio>`, sinon paquet V10 de l'image), lus dans les shaders sous les noms `cpAudB`, `cpAudM`, `cpAudA`, `cpAudDrop` (`COSMIC_AUDIO_GLSL`, à placer après le bloc uniforme). Sans ces signaux, `writePackAudio` recopie le paquet V10 comme avant (`uAudA.xyz` = basses, médiums, aigus ; `uAudB.x` = kick). Les uniforms `uAudA` et `uAudB` gardent leur nom et leur sens V10.

### D. Énumérations (noms originaux)

- États : `SOLID 0`, `LIQUID 1`, `GAS 2`.
- Doctrines : `PAIX_NATURE 0` (aucune armée), `ARCANIQUE_SPECTRALE 1`, `OCEANIQUE 2`, `GLACIAIRE 3`, `TEMPEREE_ROYAUME 4`, `GAZEUSE_ANNEAUX 5`, `ROCHEUSE_FERRAILLE 6`.
- Organes (`partId`) : `BODY 0` (châssis, corps, murs), `WHEELS 1` (roues, nacelles, jambes), `EXHAUST 2` (échappement, prisme, cape, toit), `TURRET 3` (tourelle, objet tenu).

### E. Familles et civilisation (`civRules`)

Le passage « type de planète 0 à 11 → famille » reste à un seul endroit : `TYPES` dans `focused-host.mjs`. La doctrine est **dérivée à l'exécution** (famille + graine), jamais écrite dans la sauvegarde.

| Famille V10 | Types existants | Doctrine par défaut | Sol habitable |
|---|---|---|---|
| earth | 11 Terre | TEMPEREE_ROYAUME ou PAIX_NATURE (selon la graine) | oui |
| aquatic | 1 Océanique | OCEANIQUE | oui (îles, pilotis) |
| rock | 0 Tellurique, 10 Rocheuse | ROCHEUSE_FERRAILLE | oui |
| volcanic | 4 Volcanique | ROCHEUSE_FERRAILLE | oui |
| ice | 3 Glacée | GLACIAIRE | oui |
| gas | 2 Géante gazeuse | GAZEUSE_ANNEAUX | **non** : anneaux et flotte seulement |
| spectralMetallic | 6 Spectrale, 9 Métallique | ARCANIQUE_SPECTRALE | oui |
| (aucune) | 5 Cristalline, 7 Mystique, 8 Étoile | aucune | aucune civilisation |

### F à H. Hasard, cadences, budgets

- Hasard des nouveaux modules : `mulberry32(graine)` ou `rngNext(Uint32Array(1))` dans les boucles chaudes. Le terrain garde le hash entier de Natural World V2.2 (identique en JS et en GLSL). Les tirages existants d'`index.html` ne changent pas.
- Cadences dans `frame()` : `tickRates(horloge, dt)` renvoie un masque : chaque image (60 Hz), 15 Hz (cercle héroïque, véhicules, Blitz), 2 Hz (cercle d'ambiance, cellules, vents), 0,2 Hz (statistiques, matrice des régions, loyauté, usure).
- Budget GPU du pack = une **part** du budget V10 du palier (4 / 8 / 16 / 24 Mio, non cumulés) : 0 / 1 / 2 / 3 Mio (`PACK_GPU_BUDGET_MIB`). Palier 0 : aucun rendu du pack.

## 2. Moteur : ce qui existe et ce qu'on étend

| Besoin | Déjà là (on étend, on ne double pas) |
|---|---|
| Terrain, eau, climat, biomes, villes, routes | Natural World V2.2 et la cuisson V10 (`bake-worker.mjs`, cube maps 128 à 256 px par palier). Un relief 16 bits supplémentaire se stocke en R16F (filtrable) ou en RG8 lu par `texelFetch` avec interpolation manuelle, jamais en RG8 filtré. |
| Rendu instancié | `living-cities.mjs` (instanciation existante) et les GLB de la bibliothèque. Les briques procédurales ne servent que là où aucun modèle n'existe (habitants, véhicules). |
| Résolution dynamique, 60/30 i/s, mode économie iOS | `perf()` d'`index.html`. Ralenti au repos et mode sûr s'y ajoutent ; pas de second gouverneur. |
| Netteté | CAS en option dans le compositeur V10 (`scene-bridge.mjs`) quand l'échelle de rendu est sous 1. |
| Shaders | `compileGuarded` pour tout nouveau programme ; compilation à la demande sous drapeau, au premier gros plan ; jamais au démarrage. |
| Diagnostic | `?diagnostics=1` : pastille i/s, ms, p95, palier, moteur, dessins, GPU suivi, stockage, santé, et « Copier le rapport ». |

Règles GPU : pas de `discard` dans les shaders opaques (il désactive l'élimination des surfaces cachées des GPU Apple) ; le tramage Bayer 4 × 4 vit dans une variante compilée à part, utilisée seulement pendant un fondu ; positions en highp, couleurs en mediump, uniforms partagés en highp explicite.

### Les 8 verrous (corrigés)

1. **Musique** : lecture native `<audio>` + MediaSession, écran verrouillé compris (existant, intouchable). L'ambiance Web Audio baisse son gain à 0 quand la page est cachée ; une suspension complète n'est adoptée qu'après un test iPhone de reprise sans geste.
2. **Temps** : `dt = min(rawDt, 0,05)` existe déjà dans `frame()` ; les modules du pack reçoivent ce `dt`.
3. **Déterminisme** : nouveaux modules sans `Math.random` (`mulberry32`) ; mêmes résultats pour la même graine.
4. **Verrou gazeuse** : aucune construction au sol sur une géante gazeuse ; anneaux, nacelles et flotte seulement (`civRules`).
5. **Opacité des solides** : alpha 1, mélange par hauteur, pas de boue entre solide et liquide.
6. **Plafond OLED** : l'émission (lumières, éclats) est plafonnée en linéaire (`CLIMATE.w`), jamais la couleur de base.
7. **Hors ligne** : `applyOfflineStep` en O(1) par planète (< 0,5 ms), appuyé sur la croissance V10 existante ; au moins un foyer de 3 survivants garanti.
8. **Unicité** : un seul moteur tactique, une seule table des 6 zones, un seul chemin d'instanciation, un seul bloc CosmicPack.

## 3. Direction artistique « Fidélisme Arcade 1:1 »

- **Échelle humaine** : adulte 1 u, enfant 0,62 u, porte 1,35 u, étage 1,9 u, caisse 0,42 u, roue de poids lourd 0,75 u. Volumes francs à arêtes chanfreinées, occlusion ambiante cuite dans les sommets.
- **4 paliers sans coupure** (seuils LOD de `full-potential.mjs`, avec hystérésis) :
  - P1–P2 orbite et approche : réalisme spatial, crêtes au terminateur, face nuit vivante, aucun habitant dessiné ;
  - P3 vue 3/4 (42° à 50°) : maquette vivante ; le rendu « diorama voxel » est une **option** (`cosmicVoxel=1`), éteinte par défaut pour rester fidèle à la ligne photoréaliste ;
  - P4 ras du sol : micro-détail photoréaliste des matières (PBR V10), surfaces mouillées ou givrées selon le climat.
- **Véhicules** (4 organes) : porte-convoi, buggy, chariot, barge, traîneau, dessins originaux.
- **Flotte gazeuse** : navette-foyer (~190 triangles), collecteur (~250), escorteur (~220), citadelle d'anneau (~440), dessins originaux, moins de 140 Ko au total.
- **Bâtiments** : 3 strates (socle ancré dans la pente, ouvertures en retrait éclairées la nuit, toit débordant et objets), 4 stades (campement 3 à 9 habitants, hameau 12 à 36, bourg 39 à 96, citadelle 99 à 512), déclinés pour les 7 doctrines.

## 4. Vie et constellation

- **Habitants (3 cercles)** : héroïque (les 24 plus proches, ~90 à 140 triangles, 15 Hz), ambiance (du 25e au 80e, ~30 triangles, 2 Hz), statistique (~420, aucun triangle, 0,2 Hz). Au moins 3 habitants par maison. 6 métiers, 4 besoins, routines jour et nuit, manifestations sous 0,25 de loyauté.
- **Héros par strates** (au plus 6) : I à 2 villes (pionnier ou chef de bande), II à 4 villes (héros de doctrine ou jeune dragon), III à 6 villes (légende, dragon ancien ou tyran). Chaque héros prend la palette et le climat de sa planète.
- **Constellation** : les planètes du **système existant** (`SYS.planets`), pas une structure parallèle. Une planète active en 3D, les autres en veille (`constellation`, 288 o chacune). Changement en moins de 150 ms seulement si la voisine est déjà cuite (cache V10) ; sinon le fondu existant. Expéditions (une famille + un véhicule), routes orbitales visibles.
- **Régions** : les 6 régions sont les 6 plus grands bassins versants ou masses de terre de Natural World ; la matrice `regions6` suit les rivières et les routes (l'amont influence l'aval).

## 5. Musique, ambiance, social

- **Réaction musicale (LOT 7)** : emplacement AUDIO du pack = 4 signaux (basses, médiums, aigus, drop) tirés du spectre précalculé de l'appli (fftSize 256, rejoué en phase avec `<audio>`, jamais branché sur Web Audio), sinon du paquet V10 de l'image. Lissage : attaque rapide, retombée lente. Drop : impulsion courte, au plus 3 par seconde, plafonnée par le verrou OLED, aucune en « réduire les animations ». Blitz : réactivité à 30 %. En pause, le paquet V10 garde son battement lent à 0,15 Hz. Seuls l'eau, les gaz, la mécanique (organes 1 et 2), les tissus, l'air et la lumière réagissent ; **le solide ne bouge jamais**. Tempo des habitants borné de 70 à 135 BPM (moitié du tempo si besoin).
- **Ambiance « Ocular Surround » (LOT 7)** : extension du son de l'appli (même contexte audio, même limiteur, réglages `SND` respectés), synthèse procédurale seule (un tampon de bruit de 132 300 o, < 180 Kio, aucun fichier). Au plus 10 voix spatialisées (5 utilisées, HRTF dès le palier 1), un lit sonore par doctrine, bruitages au P4. Quand la musique joue, c'est l'ambiance qui baisse de 6 dB (rampe linéaire de 0,6 s, retour en 1,2 s à la pause). Pendant le Blitz, l'ambiance et les effets descendent à 30 % ; **la musique ne change pas** (sur iPhone, le volume d'un `<audio>` ne se règle pas). Bouton « Ambiance » indépendant du lecteur. Page cachée : ses sources s'arrêtent ; le pack ne suspend jamais le contexte.
- **Micro-clics** de confirmation (10 ms, LOT 7 : visée et pouvoir du Blitz, bouton « Ambiance ») sur le bus des sons d'interface de l'appli, là où la vibration n'existe pas.
- **« Voyageurs de Piste » V1 (sans changer Supabase)** : le bouton « Laisser une trace » (140 caractères) envoie une transmission existante (`galaxy_transmissions`, type `signal`, charge `{t:'trace', track, text, style}` < 4 Ko) au propriétaire du morceau. Seuls l'auteur et le destinataire la lisent (règles actuelles). L'arrivée orbitale (3,2 s) et le départ (1,6 s) animent les emplacements 500 à 511. Une version **publique** (tout auditeur voit les traces) demande une nouvelle table : accord explicite de Guillaume, signalement et blocage (exigés par l'App Store), limite de débit.
- **Code-Planète** : graine et paramètres seulement, versionné, avec somme de contrôle, en Base64URL < 4 Ko. Jamais `_la`, `_lt`, `_q`, ni compte, ni données privées. Restauré comme une **nouvelle** planète, jamais par écrasement.

## 6. Interface, caméra, Blitz

- **Interface** (nouveaux éléments seulement) : zones sûres, verre fumé `rgba(14,18,24,0.78)` + bordure 1 px, sans `backdrop-filter`, fiches de 3 lignes au plus. L'interface existante ne change pas dans ce pack.
- **Caméra** : ressort critique (ζ = 1), interruptible au doigt, appuyé sur `camera.mjs` et le glissé V10fp. Six plans en option : plongée orbitale 1,1 s, contre-plongée d'évolution 1,8 s, focus héros 1,2 s, départ de capsule 1,4 s, verrouillage tactique 0,65 s, caméra d'accompagnement sur géante gazeuse.
- **Blitz 60 s** : grille 7 × 5 posée sur le lieu exact au P3, barre d'action, 5 à 6 s par coup, sélection analytique en O(1) avec aimantation 24 px, aperçu tant que le pouce est posé, validation au relâchement (glisser hors de la grille annule), arrêt sur image 50 ms et petit choc sonore, aucune secousse de caméra. Mode « Tenir 60 s » sur les planètes de paix. Avec « réduire les animations » : ni arrêt sur image ni plans cinématiques.

## 7. Lots

### LOT 1 — Socle sûr (LIVRÉ le 02/12 sur `dev/claude-cosmic-pack`)

- Nouveaux : `cosmic-contracts.mjs`, `cosmic-guard.mjs`, `cosmic-diagnostics.mjs`, `tests/cosmic-contracts.test.mjs`, `tests/cosmic-lot1-browser.mjs`.
- `index.html` : 3 lignes ajoutées (chargement du diagnostic seulement avec `?diagnostics=1`) et 1 ligne modifiée (`PDDIAG.tick(rawDt)` dans `frame()`).
- Tests : Node 12/12 ; navigateur 4/4 (bloc std140 de 384 o, 4 096 instances décodées à l'identique sur GPU, ShaderGuard, appli sans drapeau inchangée, pastille et rapport) ; tests V10 existants verts.
- iPhone (Guillaume) : ouvrir avec `?diagnostics=1`, lire la pastille sur 3 planètes, verrouiller 2 min en musique, revenir, « Copier le rapport ».

### LOT 2 — Tranche visuelle (LIVRÉ le 02/12 sur `dev/claude-cosmic-pack` ; test iPhone regroupé en fin de pack)

- Objectif : sur une planète `earth`, passer de l'orbite (P1) à la vue 3/4 (P3) puis au ras du sol (P4) sans coupure, avec 1 maison 3 strates, 1 foyer de 3 habitants et 1 véhicule à 4 organes, éclairés jour et nuit, réagissant à la musique sans toucher au sol.
- Geste : le même pincement continue sous le gros plan historique (zoom planète 0,2 → 0,08) ; la plongée n'est permise que si la couche est prête (planète `earth`, palier appli ≥ 1, gros plan V10). Sans `?cosmic=1`, le plancher reste 0,2 et aucun fichier du pack n'est chargé.
- Fichiers existants modifiés (2, règle B04) : `focused-host.mjs` (import dynamique de la couche sous `?cosmic=1`, injection par `createRenderer` de l'adaptateur, `prepare()` après `sceneFrame`, getters `diveable`, `diveMinZoom`, `dive`) et `index.html` (plancher du zoom `pdZoomMin()`, `pdDive()`, étiquettes et satellites effacés pendant la plongée, cartes de la planète masquées au ras du sol, touche sans effet sur les zones en plongée, pastille enrichie). `renderer.mjs` reste intact : la couche enveloppe le rendu planète au lieu de le modifier.
- Nouveaux : `cosmic-dive.mjs` (caméra de plongée : perspective identique à l'orthographique V10 au départ, repère du site en u = 1/600 du rayon), `cosmic-meshes.mjs` + `cosmic-mesh-worker.mjs` (maquettes procédurales originales, occlusion cuite, construites hors du fil principal), `cosmic-pack-gpu.mjs` (bloc `CosmicPack`, un envoi par image), `cosmic-instances.mjs` (programme instancié : 3 maillages, 5 instances, organes animés selon la doctrine), `cosmic-ground.mjs` (calotte de sol de 0,45 rad reprenant `materials.glsl` et `relief-atmosphere.glsl`, bruit périodique pour le détail au ras du sol, ciel), `cosmic-layer.mjs` (chef d'orchestre : site sur la terre ferme, disposition, lumière jour/nuit, brume dans la couche d'air basse, santé, état WebGL restauré).
- Musique : seuls l'eau, la lumière (fenêtres, lanterne, phares) et la mécanique (roues, échappement) réagissent ; tempo des habitants tiré des kicks, borné de 70 à 135 BPM, battement lent à 0,15 Hz sans musique ; « réduire les animations » coupe les mouvements.
- Coût : 13 052 triangles en tout (sol 7 104, maison 4 124, habitant 640, véhicule 1 184), 0,36 Mio de GPU (budget du palier 1 : 1 Mio), 5 appels de dessin au ras du sol ; programmes compilés au premier gros plan sous drapeau, jamais au démarrage.
- Tests : `node --test tests/cosmic-lot2.test.mjs` (11/11 : continuité de la caméra, descente sans passer sous le sol, cadrage portrait, paliers, maquettes orientées et déterministes, sol, bruit, carte cube, site, verrous) ; `node tests/cosmic-lot2-browser.mjs [dossier-captures]` (sans drapeau = V10.0.7, earth : P1 → P4, 5 instances, santé OK, nuit, remontée ; gazeuse : rien). Non-régression : contrats LOT 1, tests V10 (`test.mjs`, `browser-test.mjs`, `app-smoke.mjs`), tests Node existants.
- iPhone (Guillaume) : lien `index.html?world10=1&cosmic=1&diagnostics=1`, planète earth, pincer au-delà du gros plan ; lire les i/s de la pastille sur 3 planètes (dont une gazeuse) ; écran verrouillé 2 min en musique.

### LOT 3 — Mondes (drapeau `cosmic=1`) — étape 1 LIVRÉE le 02/12 sur `dev/claude-cosmic-pack`, acceptée par Guillaume le 02/12 à 17 h 07

- 7 doctrines sur les familles V10 ; 4 stades sur la croissance des villes V10 ; monuments originaux ; flotte gazeuse ; régions = bassins versants et matrice amont → aval ; `applyOfflineStep` O(1) et bouclier familial ; constellation sur `SYS.planets` avec voisines préchauffées.
- Ces fonctions remplacent les anciens numéros #25 à #53 et #69 à #76, qui ne sont plus utilisés.
- Test fumée : crêtes visibles en orbite, évolution d'un stade en 1,8 s, changement de planète sans hausse de mémoire, flotte sur fond nuageux seul sur `gas`.
- Démarré le 02/12 sur instruction de Guillaume (avant l'« OK » du LOT 2). Les fichiers annoncés par ChatGPT (archive LOT 3) ne sont pas arrivés : Claude écrit les maquettes, une étape par message.
- **Étape 1 (livrée)** :
  - `src/vbo/geo-primitives.mjs` : boîte (chanfreinée), solide de révolution (cylindre, cône, dôme, orbe), anneau, toit à deux pans, ouverture en retrait de 0,12 u, vitre ; ordre CCW vu de l'extérieur imposé face par face ; occlusion cuite 0,35 à 1. Interface standard : `{positions, normals, ao, partIds, materialIds, indices (Uint16), triCount}` (+ `pivots` des organes animés).
  - `src/vbo/buildings-7worlds.mjs` : foyer, atelier et monument des 6 mondes à surface (la maison du LOT 2 reste le foyer de la Terre) et la Citadelle d'Anneau de la géante gazeuse (en vol, jamais au sol). 4 704 triangles ; foyers et ateliers ≤ 240, monuments ≤ 430, citadelle ≤ 600. Organe 3 = pièce tournante (ailes, grue, lentilles du phare, couronne, halo, astrolabe).
  - Tampon commun (`mega-vbo-factory.mjs`, Worker `cosmic-models-worker.mjs`, catalogue `cosmic-world-models.mjs`) : 21 maquettes, 10 652 triangles, 0,43 Mio, indices 16 bits ; un appel de dessin par maquette présente.
  - Village (`cosmic-village.mjs`, extrait de `cosmic-layer.mjs` qui le réexporte) : stades tirés de l'ère V10 (1 campement 5 emplacements, 2 hameau 10, 3 bourg 16, 4 citadelle 25), croissance d'un stade en 1,8 s ; chaque emplacement est vérifié sur le terrain du monde (terre ferme sur earth, pas de lave…) ; au moins 3 habitants par foyer (garde-fou HOUSEHOLDS). Essai : `?cosmicStage=1..4` ou `?cosmicStage=demo`.
  - Géante gazeuse : la Citadelle d'Anneau flotte au-dessus des nuages, la plongée s'arrête à la vue 3/4 (plancher du zoom 0,115), aucun sol dessiné.
  - Fichiers existants modifiés (2, règle B04) : `cosmic-instances.mjs` (un tampon commun, un VAO par maquette, pivots, classe vaisseau, matières des mondes 19 à 31) et `cosmic-layer.mjs` ; l'essai `tests/cosmic-lot2-browser.mjs` suit (stade 1 forcé).
  - Essais : `node --test tests/cosmic-lot3.test.mjs` (4/4), `node tests/cosmic-lot3-browser.mjs [captures]`.
- **Étape 2** : reprise dans le LOT 4 (habitants, héros, flotte complète). Restent du LOT 3 : régions, `applyOfflineStep`, constellation.

### LOT 4 — Fin de Phase 2 : véhicules, flotte, habitants, héros, animations `partId` (LIVRÉ le 02/12 sur `dev/claude-cosmic-pack`, accepté par Guillaume le 02/12 à 20 h 26)

- Redéfini par Guillaume le 02/12 à 17 h 07 (« LOT 4 — Fin de Phase 2 »), avec le **Mode Enchaînement Rapide** : aucun test iPhone intermédiaire, tout le pack sera vérifié sur iPhone à la fin de son installation.
- `src/vbo/vehicles-fleet.mjs` (dessins originaux) : camion cargo (Terre), porte-guerre de ferraille (Rocheuse et Volcanique), barge océanique (posée seulement sur l'eau), chenillette glaciaire ; flotte : navette-foyer (vole aussi au-dessus du village spectral), collecteur lourd, escorteur Blitz. 192 à 254 triangles, 4 organes : 0 châssis, coque ou cabine fixe ; 1 roues ou nacelles de portance ; 2 échappements ou anneaux-prismes ; 3 tourelle, grue ou bannière. Chaque essieu a son moyeu (octet 19 du sommet, 5 au plus).
- `src/vbo/characters-heroes.mjs` : homme 1,0 u, femme 0,94 u, enfant 0,62 u (98 à 130 triangles, cercle héroïque), silhouette d'ambiance (28 triangles) ; héros par strates : Héros de Royaume, Chef Brigand, Chef de Convoi, Tisseur de Brume, Amiral d'Anneau, Bébé Dragon, Dragon Ancien (152 à 215 triangles ; bit `isHero` 23 : échelle × 1,25 et liseré doré ; habit teinté par la doctrine).
- Shader (`cosmic-instances.mjs`) : aucune pièce animée sur le CPU. 8 pivots par maquette (3 organes + 5 moyeux) ; w = axe, + 4 = balancement aller-retour. Véhicule (pose 1 = manœuvre de ± 1,2 u en 16 s) : roues qui tournent de la distance parcourue, échappements qui vibrent et s'étirent au kick, tourelle ou grue qui se balance. Vaisseau : nacelles en bascule douce, anneaux-prismes en rotation continue (sens alternés), fanion ou balise. Créature : ailes en miroir, queue, cou ; le Dragon Ancien tourne au-dessus du village (rayon 7 u, 24 s). Bâtiment : grues en balancement. Périodes diviseurs de 3 600 s (l'horloge du pack boucle à l'heure).
- Tampon commun : 39 maquettes, 0,57 Mio, indices 16 bits (`mega-vbo-factory.mjs` : moyeux, classe CREATURE, maquettes valables pour plusieurs mondes ou posées sur l'eau).
- Village (`cosmic-village.mjs`) : stades de 5, 11, 21 et 36 emplacements ; héros de strate I au stade 2, II au stade 3, III au stade 4 (en vol) ; véhicule du monde qui manœuvre au stade 3 (la tranche garde le porte-convoi du LOT 2) ; habitants à leur taille réelle. Gazeuse : flotte de 6 (citadelle, navette, collecteur, 2 escorteurs, Amiral d'Anneau), toujours aucun sol.
- `cosmic-layer.mjs` ramené sous 350 lignes : tempo, lumière, rayons du ciel et garde de l'état WebGL dans `cosmic-layer-kit.mjs` (aucune allocation par image ; la médiane du tempo est triée en place), chargement du tampon dans `cosmic-world-models.mjs`.
- Règle B04 dépassée à la demande de Guillaume (diffs du shader et de la fabrique demandés) : 7 fichiers existants du pack modifiés, aucun hors du pack (`index.html`, `renderer.mjs`, `focused-host.mjs` intacts).
- Essais : `node --test tests/cosmic-lot4.test.mjs` (budgets, 4 organes, roues posées, tailles réelles, moyeux encodés, verrou gazeuse, véhicule et héros de chaque monde) ; `node tests/cosmic-lot3-browser.mjs` (6 mondes, croissance, gazeuse).

### LOT 5 — Phase 3 : démographie 1:1 des 512 PNJ, micro-props d'ambiance, héros par strates (LIVRÉ le 03/12 sur `dev/claude-cosmic-pack`, accepté par Guillaume le 03/12 à 2 h 08)

- Demandé par Guillaume le 02/12 à 20 h 26 (validation du LOT 4), Mode Enchaînement Rapide. `PlaneteDotBridge.mjs` et `multi-rate-scheduler.mjs` cités dans la consigne n'existent pas : leurs rôles sont tenus par `cosmic-life.mjs` (nouveau pont de la vie, appelé par `cosmic-layer.mjs`) et par `tickRates`/`RATE` des contrats (chaque image, 15 Hz, 2 Hz, 0,2 Hz). `citizens512PosBuf` = `views.citizensPos`, `heroStateBuf` = `views.heroes`.
- `src/sim/demographics-512.mjs` : slots 0..499 (résidents depuis 0, gens de passage depuis 499), 500..511 jamais touchés (LOT 8). Zéro maison vide : 3 à 5 habitants par foyer, famille de la tranche du LOT 2 gardée dans la maison du site. Population : 9, 36, 96 puis 500 PNJ aux stades 1 à 4 (résidents + gens de passage, dont environ 85 présents). Cercles : héroïque (les 24 plus proches de l'œil, homme, femme, enfant à leur taille, 15 Hz), ambiance (du 25e au 80e, silhouette, 2 Hz), statistique (le reste, 0 triangle, 0,2 Hz) ; hystérésis contre le va-et-vient. Routines : travail, place, feu de camp, abri pendant l'orage, maison, départ par la lisière, flânerie, ronde des gardes, manifestation sous 0,25 de loyauté, salut à la caméra. 32 bits : tenue = métier, riposteState = bande de loyauté, climat (givre, pluie, poussière), usure = 2 bits hauts de la graine. Carte `CM` des 32 octets (octets 24 à 27 : état de contournement ; 28 à 31 libres).
- `src/sim/steer-obb.mjs` : marche autour des obstacles (emprises orientées des maquettes, arrondies de 0,2 u, 40 au plus) : suivi de bord, sens au détour le plus court, sortie seulement plus près du but ; passages ambigus (0,25 à 0,45 u) fermés à la disposition.
- `src/sim/heroes-strata.mjs` : strates I, II, III à 2, 4, 6 villes (villes naturelles V10 selon l'ère, sinon le stade) et selon la loyauté moyenne (II ≥ 0,35, III ≥ 0,42, extinction 0,05 plus bas) ; Chef de Convoi ou Chef Brigand, héros de doctrine, Bébé Dragon qui devient Dragon Ancien, Amiral d'Anneau seul sur la géante gazeuse. Ligne par strate dans `views.heroes`, bit 23, teinte du biome d'évolution. Triple impact : puissance de zone (≤ 0,8), aura de loyauté lue par la démographie, `heroBlitzStats(kind, strata)`.
- `src/vbo/micro-props.mjs` : arbre de chaque monde, rochers, cristaux, feu de camp, caisse de 0,42 u, pont (eau de l'Océanique) ; 14 à 30 triangles, CCW, occlusion cuite ; 16 maquettes ajoutées au tampon commun (55 maquettes, 0,59 Mio).
- Verrou gazeuse : foyers sur les 4 arcs de la coursive de la Citadelle d'Anneau (qui tourne) et sur le pont de la navette-foyer ; aucun lieu au sol, aucun obstacle, aucun passant.
- Raccord : `cosmic-layer.mjs` (bloc statique, puis bloc dynamique des habitants renvoyé seul ; ombres des habitants les plus proches), `cosmic-world-models.mjs`, `cosmic-instances.mjs` (256 instances, GLSL dans `cosmic-instances-glsl.mjs` : poses de travail, feu, abri, manifestation, 4 couches de tenue, feuillage du biome), `cosmic-layer-kit.mjs` (angle lent bouclé à 40π).
- Budgets : vues 58 832 o ; démographie 3,7 Ko privés ; GPU du pack au stade 4 : 0,73 Mio ; ≈ 0,07 ms par image en moyenne pour la vie du village (Node), pic 1,1 ms toutes les 5 s.
- Essais : `node --test tests/cosmic-lot5.test.mjs` (8/8 : contrats, props, tampon, zéro maison vide, lieux et passages, marche de 150 s sur 3 mondes sans PNJ coincé ni saut, verrou gazeuse, strates) ; `node tests/cosmic-lot3-browser.mjs` et `tests/cosmic-lot2-browser.mjs` mis à jour (bloc statique + habitants dessinés).

### LOT 6 — Fin de Phase 3 : Combat tactique Blitz 60 s, Diorama Nord et ciblage « Zéro Misclick » (LIVRÉ le 03/12 sur `dev/claude-cosmic-pack`)

- Demandé par Guillaume le 03/12 à 2 h 08 (validation du LOT 5), Mode Enchaînement Rapide. Mêmes correspondances qu'au LOT 5 : `PlaneteDotBridge.mjs` = `cosmic-life.mjs` (`startBlitzBattle(ctx)`, `exitBlitzBattle()`, `blitzStep()`) avec le raccord `cosmic-blitz.mjs` (DOM et GL) ; `multi-rate-scheduler.mjs` = `tickRates`/`RATE` (tick tactique sur la cadence HEROIC, 15 Hz).
- `src/combat/blitz-60s-engine.mjs` (350 lignes, pur calcul) : grille hexagonale 7 × 5 pointe en haut (rangées impaires décalées vers l'est ; rangée 0 au sud, arrivée des Dissonants ; rangée 4 au nord, remparts), coordonnées axiales et 6 voisins précalculés, case sous un point en O(1) par arrondi cubique. Chrono 60 s, ouverture 0,65 s, barre ATB de 5 à 6 s par coup selon la vitesse (× 1,15 sur l'eau, × 1,4 dans la brume) ; les Dissonants jouent seuls à ATB pleine (frappe du plus faible à portée, sinon marche vers les remparts) ; les piles du village attendent le pouce (la plus ancienne prête d'abord). Combos des 3 états : l'élément du coup fait passer la case à son état (fusion, vaporisation, condensation × 1,5 ; sens inverse × 0,8 ; même état : résonance) ; trois états sur la même case en 8 s = Triple État (× 2, éclats autour), Harmonie en mode paix, Tempête sur la gazeuse. Héros des strates : fiche `heroBlitzStats`, moral, puissance de zone (défense du village), pouvoir à recharge (zone de 7 cases, portée 3, bouton du HUD). Mode « Tenir 60 s » (doctrine Paix-Nature) : aucune armée offensive, gardiens à racines, sortilèges et brumes, aucun dégât ; jamais sur la géante gazeuse. Verrou gazeuse : formation aérienne (Escorteurs Blitz, Amiral d'Anneau), cases de gaz ou de pluie, jamais de sol solide. Trois vagues (0, 20, 40 s), trois remparts ; Victoire, Village tenu, Brèche, Défaite. Arrêt sur image de 50 ms à chaque impact (temps et barres suspendus, aucune secousse de caméra ; aucun en « réduire les animations ») ; réactivité musicale ramenée à 30 % en 0,2 s. Sortie : `views.battle` (cases 35 × 4, piles 12 × 8, 20 globaux). Déterministe ; aucune allocation après la création (scalaires dans un Float64Array).
- `src/combat/zero-misclick-input.mjs` : pouce posé = rayon de la caméra de plongée vers le plan de la grille (en pixels du canevas), case exacte, sinon la plus proche si le doigt est à moins de 24 px de son bord ; aperçu tant que le pouce est posé (même règle que l'action jouée : jamais d'action différente de l'aperçu) ; relâché = action ; glissé hors grille = rien ; un aperçu qui change sous un doigt immobile doit être vu 0,25 s ; un seul pouce de visée, le second doigt est ignoré.
- `src/combat/blitz-renderer-hud.mjs` : verrou Diorama Nord (ressort critique ω = 9 : 98 % en 0,65 s ; coupe franche en « réduire les animations ») : vue 3/4 à 45° (42° sur la gazeuse), champ 40°, grille entière dans la largeur du téléphone, monument ou Citadelle d'Anneau en toile de fond au nord, ombres des nuages écartées. Grille et anneaux de riposte et de ciblage : un programme compilé au premier Blitz, 2 appels instanciés, 48 o de GPU, profondeur lue sans écriture. Liserés de faction dans le shader des instances (banque tactique 16..23 de `uCosmicPack` quand l'arbitre passe à l'affrontement ; plafonnés par le verrou OLED). HUD : chrono 60 s, mode, remparts, ✕, barre ATB en bas, bouton Pouvoir du héros, aperçu en texte (action, dégâts, riposte, combo), bilan ; fond fumé `rgba(14,18,24,.78)` sans `backdrop-filter`, zones sûres, lecteur accessible dessous ; chaînes tirées de tables figées.
- Raccord : `cosmic-blitz.mjs` (bouton « Blitz 60 s » ou « Tenir 60 s » à la vue 3/4, HUD créé au premier gros plan possible, vue du pouce remplie à chaque image, grille, banque tactique et arbitre, réactivité × 0,3 avant la lecture du paquet audio ; `away()` quand l'hôte ne dessine plus la planète en gros plan : HUD caché, sortie propre à la prochaine image ; aucun minuteur, aucune seconde boucle d'images) ; `cosmic-life.mjs` (piles dans le bloc dynamique, une tranche contiguë par maquette ; habitants à l'abri, démographie et héros en pause ; tout revient à la sortie, props identiques) ; `cosmic-layer.mjs` (ordre : cadences, Blitz, tempo, caméra verrouillée, HUD ; plongée tenue en vue 3/4 et stade figé pendant le Blitz) ; `cosmic-dive.mjs` (verrou de caméra), `cosmic-instances-glsl.mjs`, `cosmic-ground.mjs`, `cosmic-layer-kit.mjs`, `focused-host.mjs` (position de la planète pour le pouce, `away()`).
- Budgets : vues partagées 58 832 o (inchangé) ; GPU du pack + 48 o ; aucune allocation par image dans le Blitz (moteur ≈ 0 octet par image sous Node/V8, pont complet ≈ 20 octets par image).
- Essais : `node --test tests/cosmic-lot6.test.mjs` (12/12 : grille, chrono et ATB, combos, héros et pouvoir, Tenir 60 s, verrou gazeuse, arrêt sur image et réactivité, déterminisme et tas stable, Diorama Nord, pouce, règles du HUD, pont de la vie) ; `node tests/cosmic-lot6-browser.mjs` (Chromium : Blitz sur Terre et sur la gazeuse, pouce, glissé hors grille, ✕, planète quittée) ; essais des LOT 2 à 5 inchangés et verts.
- Limites : habitants à l'abri pendant le Blitz (pas de spectateurs) ; pas encore de son dédié (ajouté au LOT 7) ; sous Chrome/V8, la vie calme du LOT 5 alloue encore environ 2,4 Ko par image (à reprendre dans la passe de fin de pack).

### LOT 7 — Phase 4 : Musique réactive à 4 signaux et moteur audio spatialisé « Ocular Surround » (LIVRÉ le 03/12 sur `dev/claude-cosmic-pack`)

- Demandé par Guillaume le 03/12 à 7 h 32 (validation du LOT 6), Mode Enchaînement Rapide. Correspondances : `PlaneteDotBridge.mjs` = `cosmic-life.mjs` + `cosmic-layer.mjs` + le nouveau raccord `cosmic-audio.mjs` ; `multi-rate-scheduler.mjs` = `tickRates`/`RATE` ; « shader principal » = shaders du pack (`cosmic-instances-glsl.mjs`, `cosmic-ground.mjs`), `renderer.mjs` intact. Les 4 signaux s'appellent `cpAudB`, `cpAudM`, `cpAudA`, `cpAudDrop` dans les shaders, car `uAudA`/`uAudB` existent déjà dans la V10 avec un autre sens.
- `src/audio/music-reactivity-4sig.mjs` (162 lignes) : spectre d'octets de 128 cases au format `getByteFrequencyData` (fftSize 256, −100 → −30 dB). Piste principale : spectre précalculé par l'appli et rejoué en phase avec `<audio>` (`fbuf`, cases de 93,75 Hz), lu par `window.PDAudio.spec` tant que `SPEC.live` ; sinon paquet V10 de l'image. La musique n'est jamais branchée sur Web Audio (lecture écran verrouillé) ; `createSpectrumAnalyser()` (AnalyserNode fftSize 256, `smoothingTimeConstant` 0) pour une source déjà dans Web Audio, branchée par `tapAnalyser()` et lue dans un tampon préalloué. Bandes : basses 40–300 Hz, médiums 300–2 400 Hz, aigus 2,4–11 kHz ; attaque 25/70/20 ms, retombée 160/300/110 ms, plancher et crête adaptatifs (repris du spectre courant au changement de source). Drop : énergie rapide (60 ms) contre lente (1,6 s), seuil max(0,06 ; 1,8 × écart de référence + 0,02), référence à montée lente (0,4 s) et descente en 6 s, réarmement sous la moitié du seuil, écart minimal 0,34 s (au plus 3 éclats par seconde, WCAG 2.3.1), retombée 0,18 s, plafond OLED `CLIMATE.w`, aucun en « réduire les animations ». Blitz × 0,30 par le duck du moteur du Blitz (adouci en 0,2 s), lu avant que le Blitz ne réduise le paquet V10 : pas de double atténuation. Réglage Off/Doux/Plein de l'appli. Déverrouillage Safari iOS au premier `pointerdown`/`touchend` (plus `pointerup`, `click`, `keydown`) : reprise du contexte de l'appli et tampon muet d'un échantillon ; aucun contexte créé.
- `src/audio/ocular-audio-engine.mjs` (264 lignes) : même AudioContext que l'appli, sortie dans son limiteur, micro-clics sur le bus des sons d'interface. Graphe : couches → Blitz (× 0,3) → musique (−6 dB) → master (volume, coupure, page visible) → garde-fou → sortie. Synthèse : un tampon de bruit déterministe (1,5 s à 22 050 Hz, 132 300 o), oscillateurs et filtres. Lits : souffle cosmique grave (orbite P1–P2), vent coloré par la doctrine, pluie, givre cristallin ; voix spatialisées (5 sur 10 permises, HRTF dès le palier 1, equalpower au palier 0) : vagues, murmure de ville, moteurs, forge, pas (P4, jamais sur la gazeuse) ; 7 lits de doctrine (`BEDS`). Niveaux en tourniquet (une couche par image, Web Audio appelé seulement sur changement), positions et pas à 15 Hz programmés à l'heure du contexte, musique, volume et garde-fou à 2 Hz. Musique en cours : −6 dB en 0,6 s (`linearRampToValueAtTime`), retour en 1,2 s. Blitz : ambiance et bruitages à 30 %, impact = sub-thump, visée et pouvoir = micro-clics de 10 ms. Page cachée : gain à 0 puis arrêt de ses sources, jamais de suspension du contexte ; tout renaît à la première image visible. Garde-fou : sans image pendant 1,2 s, extinction en 0,5 s. Bouton « Ambiance » (`createAmbienceToggle` : rond fumé de 44 px en bas à gauche, au-dessus du lecteur, sans `backdrop-filter`, `aria-pressed`), mémorisé dans `pd.ocular.mute`.
- `assets/cosmic/world-v10/cosmic-audio.mjs` (147 lignes, raccord) : lit l'appli par `window.PDAudio` (lecture seule : `ctx`, `master`, `ui`, `snd`, `spec`, `music`) ; `music()` avant le Blitz ; `scene()` après la caméra : poids orbite / diorama / ras du sol, doctrine, météo du site (givre, pluie, orage, vent), eau proche (24 points sur 3 anneaux, au changement de site), recensement à 15 Hz autour du point regardé (centres des foyers et des ateliers, véhicule et marcheur les plus proches, marcheurs à moins de 10 u), voix placées dans le repère de l'écoute ; sons du HUD du Blitz proposés d'abord à l'ambiance ; `away()` et `dispose()`.
- Shaders : `COSMIC_AUDIO_GLSL` (`cosmic-contracts.mjs`). Instances : échappements, flotte, ailes, nacelles, feux et forges aux basses ; tissus, fanions, queues, organes lents et brume aux médiums ; fenêtres et hublots qui scintillent chacun à sa phase (+30 % au plus), prismes à teinte spectrale et anneaux-prismes aux aigus ; drop bref sur les prismes, forges et échappements. Sol : marées aux basses, brume aux médiums, atmosphère au drop (≤ 12 %), programme attaché au bloc `CosmicPack`. Ciel : ≤ 4 % aux basses, ≤ 6 % au drop, horizon qui respire aux médiums, aurore la nuit au-delà de 43° de latitude (pleine à 63°), rideaux côté pôle qui ondulent avec les aigus, vert et violet sourds. Toute émission reste sous le plafond OLED ; le solide ne bouge jamais.
- Raccord : `cosmic-layer.mjs`, `cosmic-layer-kit.mjs` (`fillPack(…, sig)`), `cosmic-blitz.mjs` (`onSfx`), `focused-host.mjs` (`away()` sur une planète sans gros plan V10 ; musique en cours et réglage de réactivité passés à la couche), `cosmic-dive.mjs` (vérification sans tableau par image), `index.html` (6 accesseurs en lecture seule sur `window.PDAudio` : le script de l'appli est un bloc, ses `const` ne sont pas des globales).
- Budgets : vues partagées 58 832 o (inchangé) ; aucune texture ni tampon GPU ajoutés ; audio procédural 132 300 o (< 180 Kio). Tas au régime établi (processus Node neuf) : réactivité ≈ 0 octet par image ; ambiance en plein diorama ≈ 20 octets par image, seulement des nombres mis en boîte par V8 dans ~0,45 appel Web Audio par image (rien sous JavaScriptCore, le moteur de Safari) ; ambiance coupée : 0 octet, 0 appel.
- Essais : `node --test tests/cosmic-lot7.test.mjs` (13/13 : bandes, séparation, drop et groove régulier, Blitz et plafonds, repli V10 puis spectre, AnalyserNode et déverrouillage, budget et voix, −6 dB et Blitz, page cachée et garde-fou, sub-thump et clics, tas stable, raccord, règles des fichiers) ; `node tests/cosmic-lot7-browser.mjs` (Chromium : Terre au stade 4, voix du diorama, bouton, page cachée sans suspension, planète quittée = silence, gazeuse sans pas ; rendu hors ligne de 8 s : −26,6 dBFS, crête 0,225, musique −5,2 dB, Blitz × 0,28) ; pack 64/64 ; `tests/render-audio.test.cjs` 25/25.
- Limites : pas encore écouté sur iPhone ; coût des voix HRTF à surveiller sur les anciens iPhone ; quand la page se cache musique en pause, l'appli suspend elle-même son contexte après 1,5 s (existant) : l'ambiance repart au premier toucher ; ≈ 20 octets par image sous V8 (Android) en plein diorama.

### LOT 8 — Fin de Phase 4 : Social « Voyageurs de Piste », Astéroïdes, Constellation 6 planètes et Code-Planète < 4 Ko (LIVRÉ le 03/12 sur `dev/claude-cosmic-pack`)

- Demandé par Guillaume le 03/12 (validation du LOT 7), Mode Enchaînement Rapide, dernier lot fonctionnel avant la Phase 5. Correspondances : `PlaneteDotBridge.mjs` = `cosmic-life.mjs` + `cosmic-layer.mjs` + le nouveau raccord `cosmic-social.mjs` (avec `cosmic-blitz.mjs` et `cosmic-audio.mjs`) ; `multi-rate-scheduler.mjs` = `tickRates`/`RATE` ; `citizens512PosBuf` = `views.citizensPos` ; `mega-vbo-factory.mjs` = le vrai fichier (catalogue dans `cosmic-world-models.mjs`) ; `ocular-audio-engine.mjs` = `src/audio/ocular-audio-engine.mjs`. Pas de drapeau `cosmicSocial` : tout est sous `?world10=1&cosmic=1`.
- `src/vbo/orbital-events-vbo.mjs` (128 lignes) : Capsule-Émissaire de 24 triangles (sens trigo, occlusion cuite, bande peinte au biome d'origine) ; `addAsteroidRock` (icosaèdre déformé par un bruit entier à graine, 8 à 14 faces en cratère, 36 à 48 triangles, normales facettées, occlusion au fond des cratères ; échelle non uniforme et culbute tirées de la graine, classe `ANIM.ROCK`) ; météore ; traînée d'entrée ambre-orangée plafonnée OLED #5B ; ondes de choc et anneau de contact dessinés par la passe 2 du programme d'anneaux du Blitz (aucun shader nouveau, au plus 6, 1 appel instancié).
- `src/social/track-travelers.mjs` (347 lignes) : une capsule par trace ; vol de 3,2 s (1,6 s en rafale dès 3 arrivées, ou animations réduites) : entrée à 32°, freinage, descente verticale ; anneau de contact et sub-thump panoramique ; visiteur dans les slots 500..511 (faction 7, tenue du biome d'origine) qui descend, marche et salue. La vraie caméra du diorama choisit le point de contact (bas du milieu de l'écran, au-dessus du HUD, sol dégagé) ; jusqu'à 32 quais au sol. Verrou gazeuse : 12 quais sur la Citadelle d'Anneau, visiteurs sur la coursive, rien au sol. Ceinture de 28 à 36 roches (1,03 à 1,06 rayon, 7 planètes sans anneaux sur 10, rotation lente, ombre de la planète, cachées derrière le disque) ; impact toutes les 40 à 75 s au diorama (jamais pendant le Blitz) : météore et traînée (1,3 s) dans la fenêtre, onde au sol, dans l'eau ou dans les nuages, sub-thump, roche refroidie 25 s.
- `src/social/trace-sync.mjs` (93 lignes) : synchro « 0 € » par la transmission existante (`galaxy_transmissions`, type `signal`, `lt = 1`) via `window.PDSocial` (index.html, aucune table ni colonne nouvelle) ; 140 caractères liés au morceau en cours, 20 s entre deux, 12 par heure, 3 essais ; repli local `pd.traces.v1` (sa planète, invité, hors ligne) et mémoire seule en navigation privée.
- `src/world/constellation-codec.mjs` (211 lignes) : 6 planètes (288 o chacune dans la vue `constellation`), 1 active et 5 en veille sans calcul ni GPU, réveil O(1) en forme close (`applyOfflineStep`), la 7e remplace la moins récemment vue ; Code-Planète `PD1.<base64url>.<fnv-1a>` < 4 096 caractères, déterministe, sans identifiant ni morceau, restauré comme nouvelle planète (`importPlanet`).
- `src/social/social-hud.mjs` (119 lignes) : pastille « Traces · n », carte d'arrivée de 6 s, feuille (traces, écrire, Code-Planète, constellation), fond fumé sans `backdrop-filter`, textes par `textContent`.
- Raccord : `cosmic-social.mjs`, `cosmic-layer.mjs`, `cosmic-life.mjs`, `cosmic-instances.mjs` et `cosmic-instances-glsl.mjs` (tranche « événements »), `mega-vbo-factory.mjs` (`ANIM.ROCK`), `cosmic-world-models.mjs` (5 maquettes), `cosmic-layer-kit.mjs`, `ocular-audio-engine.mjs` (`thump(strength, pan)`), `cosmic-audio.mjs` (`thumpAt`), `blitz-renderer-hud.mjs` (`drawWaves`), `cosmic-blitz.mjs`, `demographics-512.mjs` (`toLatLon`, `clearAt`), `focused-host.mjs`, `index.html` (`window.PDSocial`).
- Budgets : vues 58 832 o (inchangé) ; tampon commun 60 maquettes 626 900 o (< 1,6 Mio) ; Voyageurs 2 038 o privés. Passe zéro-GC sous V8 : `Math.hypot` retiré des boucles d'image et nombres de `steer-obb.mjs` rangés dans un tableau typé ; village en marche avec 12 visiteurs : 31 Ko → 3,5 Ko par image sous V8 (Node), Voyageurs au régime établi ≈ 20 o ; JavaScriptCore (Safari) ne met pas les nombres en boîte.
- Essais : `node --test tests/cosmic-lot8.test.mjs` (18/18 : maquettes, tampon, vol, quais, visée dans le champ avec la vraie caméra, impacts, ondes, ceinture, synchro, navigation privée, constellation, `applyOfflineStep`, Code-Planète, raccord, Ocular, règles des fichiers) ; pack 82/82 ; suite complète 117/118 (échec antérieur au pack) ; `node tests/cosmic-lot8-browser.mjs` (Chromium : Terre et Géante gazeuse).
- Limites : synchro essayée sans réseau (premier envoi réel entre deux comptes en Phase 5) ; arrivée d'une trace jusqu'à ~50 s ; impact parfois derrière des maisons dans un village dense ; capsule posée qui sort du cadre quand la caméra tourne ; pas de fiche au tap sur un visiteur.

### Suite : Phase 5 (Polish Safari iOS et vérification globale)

- Test iPhone de tout le pack (lien de test `?world10=1&cosmic=1&diagnostics=1`, stades 1 à 4) : 60 images par seconde, GPU du pack < 1,6 Mio, plongée, 6 mondes, habitants, Blitz, musique et ambiance, Voyageurs, astéroïdes.
- Test fumée du LOT 8 entre deux comptes : laisser une trace sur la planète d'un autre pendant un morceau ; l'ouvrir côté propriétaire (capsule de 3,2 s, carte d'arrivée, visiteur) ; coller un Code-Planète dans un onglet privé puis dans son propre système (nouvelle planète, même graine) ; écran verrouillé 2 min sans coupure.
- Polish : reste des allocations V8 (Android), voix HRTF sur les anciens iPhone, habitants sur les sites marins de l'Océanique, fond sous la flotte gazeuse, fiche au tap (habitant, visiteur, lien familial), vue système sans planètes sur le lien de test. Restent à placer plus tard : rébellions, régions (bassins versants), plans de caméra.
- Fusion dans main seulement après validation sur iPhone et accord de Guillaume.

**Phase 2 terminée (LOT 1 à 4 livrés), Phase 3 terminée (LOT 5 et 6 livrés), Phase 4 terminée (LOT 7 et 8 livrés) : les 8 lots du pack sont installés. Prochaine étape : Phase 5 — polish Safari iOS et vérification globale sur iPhone.**
