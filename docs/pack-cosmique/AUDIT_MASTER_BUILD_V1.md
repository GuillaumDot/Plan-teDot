# Audit du « Master Build Ultime (#1 à #77) » contre la V10.0.7

Claude, 02/12/2026. Grille : `PlaneteDot_MAIN_V10.0.7_Referentiel_Comparaison_BUILD` (livrables A à F).
Socle comparé : main `1088fdc` (blob `index.html` = `29da078…`, vérifié par `git hash-object`), plus la branche `dev/gemini-cosmic-ecosystems` (`f7789dc`) que vise le prompt.
Lecture seule de Supabase production (schéma et règles d'accès, aucune ligne de données lue, rien modifié).
Aucun test iPhone dans cet audit : les mesures viennent de Node et de Chromium avec WebGL logiciel.

## F. Verdict (en premier)

- **Prompt V1 tel quel : À ADAPTER.** Il ne peut pas être exécuté sans casser des garde-fous du référentiel : analyse FFT de la musique native (impossible sur iPhone sans couper la lecture écran verrouillé), nouvelle table Supabase en production, renommage des uniforms audio existants, socle « #1–#24 sur main » qui n'existe pas, numéros #25–#53 jamais définis, plusieurs doublons de systèmes déjà en place.
- **Prompt V2 corrigé (`MASTER_BUILD_V2.md`) : PRÊT POUR BRANCHE DE TEST.** Son LOT 1 est écrit sur `dev/claude-cosmic-pack` (depuis main `1088fdc`), drapeaux éteints, testé en Node et en Chromium. Rien n'est validé tant que Guillaume ne l'a pas vu sur iPhone.

## A. Matrice B01 à B77

Statuts : EXISTANT (déjà là, preuve), COMPATIBLE (nouveau, raccord sûr), ADAPTATION (raccord à changer), CONFLIT (contredit un garde-fou ou le prompt lui-même), MANQUANT (absent du socle), NON VÉRIFIÉ (pas de preuve possible ici).
Risques : BLOQUANT, ÉLEVÉ, MOYEN, FAIBLE. « LOT 1 V2 » = déjà fait sur `dev/claude-cosmic-pack`.

### 0. Protocole

| ID | Exigence | Statut | Preuve | Risque | Correctif |
|---|---|---|---|---|---|
| B01 | Branche cible `dev/gemini-cosmic-ecosystems` | ADAPTATION | Branche : 82 fichiers et 5 459 lignes d'écart avec main, 15 commits de retard ; sa version publiée le 30/11 a été retirée de main le 01/12 | ÉLEVÉ | Nouvelle branche `dev/claude-cosmic-pack` depuis main `1088fdc` ; la branche Gemini reste une source, module par module, après relecture |
| B02 | Socle #1–#24 de `dev/gemini-cosmic-realism` préservé | CONFLIT | Cette branche est entièrement dans l'historique de main mais plus dans son arbre depuis la restauration ; `gemini-cosmic-manifest.mjs` absent de main | BLOQUANT | Le socle réel est la V10.0.7 ; chaque module Gemini repris est NOUVEAU et testé |
| B03 | Code ES6 / GLSL ES 3.00, zéro allocation, Safari | COMPATIBLE | Le socle n'est pas zéro allocation (référentiel ID 08) | FAIBLE | Règle limitée aux chemins chauds du pack (respectée par le LOT 1 V2) |
| B04 | Au plus 2 fichiers existants modifiés par lot | COMPATIBLE | LOT 1 V2 : `index.html` (3 lignes ajoutées, 1 modifiée) et `RELAIS.md` | FAIBLE | La documentation ne compte pas |
| B05 | Contrats figés dès le LOT 1 | EXISTANT (LOT 1 V2) | `cosmic-contracts.mjs`, `COSMIC_CONTRACT_VERSION = 1` | FAIBLE | Tout changement de taille = version 2 |
| B06 | Tranche verticale à 60 i/s sur iPhone en fin de LOT 2 | NON VÉRIFIÉ | Aucune mesure iPhone possible ici | ÉLEVÉ | LOT 2 V2 plus court (Blitz déplacé au LOT 4) ; mesure par la pastille de diagnostic |
| B07 | ShaderGuard : ligne exacte, secours, bouton « Copier » | EXISTANT + LOT 1 V2 | `pdCompile2` (L1342) garde `PDTX.shaderErr` et le repli ; `compileGuarded`, `describeShaderError`, `buildReport` | FAIBLE | Fait ; testé sur une vraie erreur WebGL2 (ligne 3 retrouvée) |
| B08 | `assertWorldHealth()` en moins de 0,2 ms | EXISTANT (LOT 1 V2) | 0,015 ms en Node | FAIBLE | À remesurer sur iPhone |
| B09 | Diagnostic par triple tap sur le nom de la planète | ADAPTATION | Le tap sur les noms sert déjà (référentiel ID 07 et 10) | MOYEN | `?diagnostics=1`, comme la branche Gemini du 01/12 |
| B10 | Ligne FPS, ms, palier, appels de dessin, VRAM, privé, santé | ADAPTATION | Pas d'API VRAM ni de détection fiable de la navigation privée sur Safari | MOYEN | Fait : i/s, ms, p95, palier, moteur, dessins V10, GPU suivi (partiel), stockage, santé |
| B11 | Rapport de fin de lot en 6 lignes | COMPATIBLE | | FAIBLE | |

### 1. Contrats

| ID | Exigence | Statut | Preuve | Risque | Correctif |
|---|---|---|---|---|---|
| B12 | `SharedWorldViews` < 62 Ko, alloué par `full-potential.mjs` | ADAPTATION | `full-potential.mjs` L1 : « helpers purs » | MOYEN | `allocateViews()` : un seul ArrayBuffer de 58 832 o, appelé par l'hôte seulement sous drapeau |
| B13 | `constellation6Buf` = 48 flottants pour 6 planètes en veille de ~280 o | CONFLIT | 48 × 4 = 192 o au total, pas 6 × 280 | MOYEN | 6 × 72 flottants (288 o par planète) |
| B14 | Habitants : positions, méta, emplacements 500–511 | COMPATIBLE | | FAIBLE | Contrat posé |
| B15 | Instances = vec4 position + échelle | ADAPTATION | Pas d'orientation : tout regarderait dans le même sens | MOYEN | `w` = échelle, cap, phase sur 24 bits (entier exact en float32) ; testé sur GPU |
| B16 | 32 bits par instance, 9 champs | EXISTANT (LOT 1 V2) | 4 096 instances décodées sur GPU à l'identique du JS | FAIBLE | |
| B17 | `uCosmicPack[24]` en un seul `uniform4fv` par image | ADAPTATION | Un uniform appartient à un programme : 3 programmes = 3 envois. Et un vertex highp + fragment mediump refusent de se lier (erreur reproduite sous WebGL2) | ÉLEVÉ | Bloc uniforme std140 partagé (1 envoi par image) en `highp` explicite ; repli tableau |
| B18 | `pack[3]` = uAudA (basses), uAudM, uAudB (aigus), uAudDrop | CONFLIT | `uAudA`/`uAudB` existent déjà en vec4 avec un autre sens (`planet-fragment.glsl` L22-25) | ÉLEVÉ | `pack[3]` = copie de uAudA.xyz et uAudB.x (`writePackAudio`) ; aucun renommage |
| B19 | Banque 16–23 selon `arbiterW_Clash` | COMPATIBLE | | FAIBLE | `isTacticalBank` |
| B20 | Énumérations (3 états, 7 doctrines, 4 organes) | ADAPTATION | `MAD_MAX_ROCHEUSE` = nom d'une licence | MOYEN | `ROCHEUSE_FERRAILLE` ; doctrines reliées aux familles V10 (`focused-host.mjs` L7) |
| B21 | Contrats copiés en tête de `RELAIS.md` | ADAPTATION | | FAIBLE | Contrats dans le code et `docs/pack-cosmique/` ; RELAIS y renvoie |

### 2. Moteur

| ID | Exigence | Statut | Preuve | Risque | Correctif |
|---|---|---|---|---|---|
| B22 | Hauteur 16 bits en RGBA8 (R + G), cuite en tranches de 2 ms | CONFLIT | La V10 cuit déjà le terrain (Natural World V2.2, `bake-worker.mjs`, `TIER_BAKE`) ; filtrer R et G séparément crée des marches | ÉLEVÉ | Aucun second générateur ; si 16 bits utiles : R16F (filtrable en WebGL2) ou lecture `texelFetch` + bilinéaire manuel ; cuisson dans le Worker existant |
| B23 | DPR ≤ 2, DRS 0,75–1, mini-CAS | EXISTANT | `perf()` L1268 (échelle de rendu, mode économie 30 Hz), `TIER` L1237 | FAIBLE | CAS : option du compositeur V10 (`scene-bridge.mjs`) quand l'échelle < 1 |
| B24 | Mega-VBO unique ≤ 1,7 Mio, ~40 briques procédurales | ADAPTATION | `living-cities.mjs` dessine déjà en instancié (L207, L252, L321) ; 192 GLB de l'extension V1.4 | ÉLEVÉ | Étendre ce chemin ; budget = part du budget V10 (`PACK_GPU_BUDGET_MIB` 0/1/2/3 Mio) |
| B25 | 3 shaders préchauffés | ADAPTATION | Préchauffage V10.0.6 existant | MOYEN | Compilés seulement sous drapeau, au premier gros plan, jamais au démarrage |
| B26 | Surface planète sans `discard` | EXISTANT | Shaders planète V9 et V10 sans `discard` (les 3 de `index.html` servent aux repères et orbites) | FAIBLE | Règle pour les nouveaux shaders opaques |
| B27 | Tramage Bayer 4×4 sur les instances | COMPATIBLE | | MOYEN | Variante compilée à part, utilisée seulement pendant un fondu |
| B28 | Passe PostCAS + tilt-shift + verrou OLED | ADAPTATION | Effet global interdit sans test isolé (référentiel §04) | ÉLEVÉ | Option du compositeur V10, éteinte par défaut |
| B29 | Cadences 60 / 15 / 2 / 0,2 Hz, < 1,2 ms CPU | EXISTANT (LOT 1 V2) | `tickRates()` dans la boucle existante | MOYEN | Budget CPU à mesurer sur iPhone |
| B30 | Détection automatique de la navigation privée | CONFLIT | Pas de méthode fiable sur Safari récent | MOYEN | Test d'écriture locale + `storage.persisted()` ; Code-Planète toujours proposé |
| B31 | Capteur thermique, ralenti au repos, mode sûr < 24 i/s | EXISTANT en partie | `perf()` : saccades, plafond 60/30, essais ; `ios-fluidity-governor.mjs` (Gemini) ferait doublon | MOYEN | Ajouter repos et mode sûr dans `perf()`, pas un second gouverneur |
| B32 | Musique native + MediaSession, écran verrouillé | EXISTANT | L6528, L6605-6609 | BLOQUANT si cassé | Intouchable |
| B33 | `AudioContext.suspend()` en veille | ADAPTATION | Aujourd'hui gain à 0 au masquage (L5302) | MOYEN | À tester sur iPhone : reprise sans geste après verrouillage |
| B34 | Perte de contexte WebGL sans perte des données | EXISTANT | `pdContextLost`, `PD10Host.contextLost()` (L4789) | FAIBLE | Vues CPU jamais réallouées |
| B35 | `dt = min(rawDt, 0,05)` et reprise au retour | EXISTANT | `frame()` L5265, `visibilitychange` L5302 | FAIBLE | |
| B36 | Zéro `Math.random()` | CONFLIT si global | 107 appels dans `index.html` | MOYEN | Nouveaux modules seulement (`mulberry32`, `rngNext`) ; terrain = hash de Natural World ; graines existantes intactes |
| B37 | Verrou gazeuse | EXISTANT | `archetypes.mjs` (gas sans modèle), villes V10 seulement sur `earth` (`app-adapter.mjs` L36) | FAIBLE | `civRules('gas')` : pas de sol, flotte et anneaux seulement |
| B38 | Opacité stricte des solides | COMPATIBLE | | FAIBLE | |
| B39 | Verrou OLED « #5B » et pont « #58 » | NON VÉRIFIÉ | Non définis dans le prompt (#58 = pont de textures sur la branche Gemini) | MOYEN | Décrire en clair dans le V2 |
| B40 | `applyOfflineStep` O(1) et bouclier familial | COMPATIBLE | Croissance V10 existante (`growth`, L4807) | MOYEN | S'appuyer dessus |
| B41 | Un moteur Blitz, une table 6 zones, un adaptateur Supabase, socle sur main | CONFLIT | Le socle n'est pas sur main ; Supabase = mandat distinct | BLOQUANT | Voir B02 et B63 |

### 3. Direction artistique

| ID | Exigence | Statut | Preuve | Risque | Correctif |
|---|---|---|---|---|---|
| B42 | Échelle humaine 1:1 | COMPATIBLE | | FAIBLE | `INSTANCE_SCALE` 0,25–4 u, adulte 1 u |
| B43 | 4 paliers, diorama voxel au seul P3 | ADAPTATION | Écart avec la ligne « photoréaliste » du 27/11 | MOYEN | Voxel P3 = drapeau à part, éteint ; transitions par `camera.mjs` et `transitions.mjs` |
| B44 | Véhicules à 4 organes, « War Rig » | ADAPTATION | Nom d'une œuvre protégée | MOYEN | « Porte-convoi » de dessin original |
| B45 | Flotte gazeuse, citadelle « Heroes V » | ADAPTATION | Licence de jeu | MOYEN | Monuments originaux |
| B46 | Bâtiments 3 strates, 4 stades, 7 mondes | ADAPTATION | `cities.mjs`, `living-cities.mjs`, GLB V1.4/V11 | MOYEN | Brancher sur la croissance existante |
| B47 | Matière « Forza/GT » au zoom | ADAPTATION | PBR V10 existant (`fp.pbr`) | FAIBLE | « Micro-détail photoréaliste » |

### 4. Vie et constellation

| ID | Exigence | Statut | Preuve | Risque | Correctif |
|---|---|---|---|---|---|
| B48 | 512 habitants en 3 cercles, ≥ 3 par foyer | COMPATIBLE | | ÉLEVÉ | Contrat posé ; perf à mesurer |
| B49 | IA « RDR2 × Tropico 3 » | ADAPTATION | Références de jeux | FAIBLE | Décrire les comportements (métiers, besoins, routines) |
| B50 | Héros par strates, dragons, tyrans | COMPATIBLE | | MOYEN | Choix de portée de Guillaume |
| B51 | Constellation de 6 planètes, 1 active, 5 en O(1) | ADAPTATION | Les systèmes existent déjà (`SYS.planets`), cache V10 `TIER_CACHE_WORLDS` | MOYEN | Pas de structure parallèle |
| B52 | Changement de planète < 150 ms | NON VÉRIFIÉ | Cuisson V10 ≈ 0,5 s à N = 64 | MOYEN | Seulement si la voisine est déjà cuite ; sinon fondu existant |
| B53 | Expéditions, routes orbitales | COMPATIBLE | | MOYEN | LOT 3 ou après |

### 5. Musique, ambiance, social

| ID | Exigence | Statut | Preuve | Risque | Correctif |
|---|---|---|---|---|---|
| B54 | FFT 64 bandes sur la musique | CONFLIT | Safari iPhone ne donne pas la musique native à un analyseur ; la brancher sur Web Audio coupe la lecture écran verrouillé ; référentiel ID 09 | BLOQUANT | Spectre précalculé existant (L6411-6419, `pdKickMap`, `pdSynthLevels`) |
| B55 | Lissage 0,08 / 0,45 s, oscillateur en pause | EXISTANT | `audioPacket` (40 / 220 ms), `audioEnvelope` de Natural World | FAIBLE | Réglage seulement |
| B56 | Le solide ne ramollit jamais | EXISTANT | Règle V10 : l'audio ne touche jamais le terrain | FAIBLE | |
| B57 | Tempo des habitants 70–135 BPM | COMPATIBLE | | FAIBLE | BPM du morceau ou kick |
| B58 | Musique baissée à 30 % pendant le Blitz | CONFLIT | Le volume d'un `<audio>` est en lecture seule sur iOS | MOYEN | Baisser ambiance et effets seulement |
| B59 | « Ocular Ambient Surround » (Web Audio, HRTF, ≤ 10 voix) | ADAPTATION | Ambiance existante : `SND`, `ambUpdate`, `radioSpatial`, HRTF dès le palier 1 (L1237), `createPanner` (L5175) | ÉLEVÉ | L'étendre, pas de second moteur |
| B60 | Ducking −6 dB sous la musique | ADAPTATION | | FAIBLE | L'ambiance baisse, jamais la musique |
| B61 | Micro-clics à la place de la vibration | COMPATIBLE | `tone()` existant | FAIBLE | |
| B62 | Suspension en veille, fondu au réveil | ADAPTATION | Voir B33 | MOYEN | |
| B63 | Table Supabase « Voyageurs de Piste » | CONFLIT | Mutation de la production (référentiel ID 03) ; texte public = modération obligatoire (App Store, règle 1.2 : signaler, bloquer) | BLOQUANT | V1 sans nouvelle table : `galaxy_transmissions` (types autorisés `signal`/`visit`, charge < 4 Ko, lisible seulement par l'auteur et le destinataire) vers le propriétaire du morceau ; version publique = accord de Guillaume + modération |
| B64 | Arrivée orbitale 3,2 s, départ 1,6 s, 12 emplacements | COMPATIBLE | | FAIBLE | |
| B65 | Fiche « @Pseudo (Planète) » | ADAPTATION | | MOYEN | Pseudonyme public seulement |
| B66 | Notes locales hors ligne | COMPATIBLE | | FAIBLE | |
| B67 | Code-Planète Base64URL < 4 Ko | COMPATIBLE | Aucun code de partage aujourd'hui | MOYEN | Versionné, somme de contrôle, sans `_la`/`_lt`/`_q` ni données privées ; restauré en nouvelle planète, jamais par écrasement |

### 6. Interface, caméra, Blitz

| ID | Exigence | Statut | Preuve | Risque | Correctif |
|---|---|---|---|---|---|
| B68 | Zones sûres, masquage 4 s, faux verre fumé, zéro `backdrop-filter` | CONFLIT si global | 45 `backdrop-filter` dans l'interface validée | MOYEN | Nouveaux éléments seulement (la pastille de diagnostic le fait déjà) |
| B69 | Caméra ressort ζ = 1, 6 plans | ADAPTATION | `camera.mjs`, `pdRelax`, glissé V10fp | MOYEN | Plans cinématiques en option |
| B70 | Blitz 60 s, grille 7 × 5, ATB, validation au relâchement, arrêt 50 ms | COMPATIBLE | `tactical-battle-60s-engine.mjs` (Gemini, prototype) | MOYEN | Respecter « réduire les animations » (`pd10ActStill`) |
| B71 | Mode « Tenir 60 s » sur planète de paix | COMPATIBLE | | FAIBLE | |

### 7. Lots

| ID | Exigence | Statut | Preuve | Risque | Correctif |
|---|---|---|---|---|---|
| B72 | LOT 1 = tout le socle + FFT + Ocular | ADAPTATION | Trop large, contient B54 et B59 | ÉLEVÉ | LOT 1 V2 : contrats, garde-fous, diagnostic (fait) |
| B73 | LOT 2 = tranche jouable avec Blitz | ADAPTATION | | ÉLEVÉ | Rendu P1 → P3 → P4, 1 foyer, 1 véhicule ; Blitz au LOT 4 |
| B74 | LOT 3 = « #25..#53 » | MANQUANT | Jamais définis dans le prompt ; le RELAIS de la branche Gemini dit « audit #25–53 restant » | BLOQUANT | Les écrire en clair avant de coder |
| B75 | Numéros #54–#77 | CONFLIT | Pas les mêmes que sur la branche (`ios-fluidity-governor.mjs` : #54 = événements rares, #69 = écotones) | MOYEN | Nommer les fonctions, pas des numéros |
| B76 | LOT 5 Supabase | CONFLIT | Voir B63 | BLOQUANT | |
| B77 | Test fumée « 60 i/s » dès le LOT 1 | NON VÉRIFIÉ | Chromium logiciel seulement | MOYEN | Mesure iPhone par Guillaume avec `?diagnostics=1` |

## B. Incompatibilités, ambiguïtés, dépendances absentes (par gravité)

1. **Musique** (B54, B58) : pas d'analyse FFT de la musique native sur iPhone sans casser l'écran verrouillé ; pas de volume réglable sur `<audio>` iOS. Le spectre précalculé existant suffit.
2. **Supabase** (B63, B76) : nouvelle table = production. Une V1 privée tient dans `galaxy_transmissions` sans rien changer.
3. **Socle** (B01, B02, B41) : le « #1–#24 sur main » n'existe pas ; la branche Gemini n'a jamais été validée sur iPhone.
4. **Numérotation** (B39, B74, B75) : #25–#53, #5B et #58 non définis ; #54–#77 différents de la branche.
5. **Contrats** (B13, B15, B17, B18) : constellation trop petite, instances sans orientation, uniform partagé non partageable et piège de précision, collision des noms audio. Corrigés dans `cosmic-contracts.mjs`.
6. **Doublons** (B22, B24, B31, B59) : générateur de terrain, rendu instancié, gouverneur, moteur d'ambiance existent déjà.
7. **Règles globales impossibles** (B36, B68) : zéro `Math.random` et zéro `backdrop-filter` toucheraient tout `index.html`.
8. **Noms protégés** (B20, B44, B45, B47, B49) : à remplacer par des créations originales (dépôt public, App Store).
9. **Choix de Guillaume** (B43, B50) : voxel au P3 face au « photoréaliste », et portée jeu (batailles, héros) face à « pas d'accumulation ». Proposé en option, pas tranché ici.

## C. Plan de raccordement (détail dans `MASTER_BUILD_V2.md`, section 7)

| Lot | Contenu | Fichiers existants touchés | Drapeau |
|---|---|---|---|
| 1 (fait) | Contrats, garde-fous, diagnostic | `index.html` (3 lignes ajoutées, 1 modifiée), `RELAIS.md` | `?diagnostics=1` |
| 2 | Bloc CosmicPack alimenté, rendu P1 → P3 → P4 sur la V10, 1 foyer, 1 véhicule | `focused-host.mjs`, `renderer.mjs` | `?world10=1&cosmic=1` |
| 3 | 7 familles et doctrines, 4 stades, régions = bassins versants, pas hors ligne, constellation | `living-cities.mjs`, `focused-host.mjs` | `cosmic=1` |
| 4 | Habitants, héros, Blitz 60 s | modules nouveaux + `focused-host.mjs` | `cosmicLife=1`, `cosmicBlitz=1` |
| 5 | Code-Planète, traces privées, ambiance étendue | `index.html` | `cosmicSocial=1` |

## D. Intouchables et retour arrière

Intouchables : main, Supabase (schéma, règles, comptes, données), musique native et écran verrouillé, MediaSession, SoundCloud, « ♫ Tester le son », graines et planètes existantes, sauvegardes (`_la`, `_lt`, `_q` exclus), titre 2 APOCALYPSE studio, ressources privées de Face cachée.
Retour arrière : chaque lot = commits séparés sur `dev/claude-cosmic-pack` ; `git revert` du lot ; sans drapeau, l'appli reste la V10.0.7 (vérifié pour le LOT 1). La branche entière peut être supprimée sans effet sur main.

## E. Tests

| Niveau | LOT 1 V2 (résultats du 02/12) |
|---|---|
| Statique | `node --test tests/cosmic-contracts.test.mjs` : 12/12 (tailles, bits, précision, verrou gazeuse, hasard, cadences, santé, rapport assaini, garde de `index.html`) |
| GLSL réel | `node tests/cosmic-lot1-browser.mjs` : bloc std140 de 384 o, 4 096 instances décodées comme en JS (transform feedback), écart max 5,3e-7 ; erreur de shader retrouvée à la bonne ligne |
| Fonctionnel | Même script : sans drapeau, aucun module du pack chargé, 0 erreur ; avec `?diagnostics=1`, pastille mesurée, rapport copié, 0 erreur |
| Non-régression | Tests V10 existants : 35/36 (le 36e lit un commit `37ed2e3` absent du dépôt ; vérifié à la main : 7 appels RAF en 10.0.6, sur main et sur la branche), audio 25/25, `world-v10/test.mjs`, `app-smoke.mjs` et `browser-test.mjs` verts |
| iPhone (à faire) | Ouvrir avec `?diagnostics=1`, noter la ligne de la pastille, verrouiller 2 min en musique, revenir, « Copier le rapport » |
