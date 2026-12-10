# RELAIS PlanèteDot : à lire en premier quand Claude est indisponible

**État de livraison — 10/12/2026 : V10.7.0 écrite directement sur `main` par Dot (retour arrière `1a5aa92` = V10.6.0, voir la section V10.7.0).** Avant : V10.6.0 (retour `002fe65` = V10.5.0), V10.5.0 (retour `f73f4c2` = V10.4.1), V10.4.1 publiée le 06/12/2026 (PR #10, `96f26c6`). Pack uniquement sous `?world10=1&cosmic=1` ; V9 sans drapeau identique. Vérification réelle sur iPhone à faire par Guillaume.

Historique précédent — mis à jour le 06/12/2026 par Dot : **V10.3.0 EN LIGNE sur main** (audit Dot : branche audit/v10-3, testée sur iPhone par Guillaume qui a validé le test et la mise en ligne, t179u ; PR #9 fusionnée par Claude le 06/12 vers 10 h 15 Paris, commit de fusion normal, sans force push). **Main en ligne : de31799** (fusion de la PR #9, code de 4837dd2 ; la tête de main peut être ce commit RELAIS qui suit, voir `git log`). Vérifié par Claude : Node 159/159 (134 + render-audio 25), world-v10/test.mjs OK, Pages déployé (de31799), pd-version 10.3.0, SRI supabase-js identique au fichier npm 2.119.1, 0 erreur console sans drapeau et avec ?world10=1&cosmic=1 (Chromium mobile, pas un iPhone). Échec connu, préexistant sur 8e86a26 : CI « V10 WebGL » (world-v10/browser-test.mjs, preview-3d.html, attente « Planète chargée » expirée). **Retour arrière : 8e86a26 = V10.2.2** (avant : 36e8f10/50816da = V10.2.0). Historique : 05/12/2026 à 2 h 40 (Paris) par Claude : V10.2.0 (Perf V10 de Dot) ; 03/12/2026 : V10.1.0 (Phase 5) ; 04/12 : V10.1.1. Ce haut de fichier fait foi ; les sections « Relais » plus bas sont l'historique.

**Règle automatique** : chaque mise en ligne ou étape importante met à jour ce fichier dans le même commit (Claude comme ChatGPT), pour que l'autre puisse toujours reprendre à jour.

## V10.7.0 · reliefs visibles de l'orbite, messages de zone fondus (Dot + Dot Visuels, Dot Design, Dot Son & Com, 10/12/2026, écriture directe sur `main`)

Demande de Guillaume : « Exagère vraiment les reliefs… je veux les voir de l'orbite. Et améliore les messages qui popent sur les zones ». Tests au vert avant la poussée, jamais de force push. **Retour arrière : `1a5aa92` (V10.6.0)** par nouveau commit, ou `?cpack107=0` (tout V10.7, retour à V10.6.0 à l'identique). Tout sous `?world10=1&cosmic=1`.
- Reliefs (Lot 1, `renderer.mjs`, `program.mjs`) : sphère 128×64 et vrais sommets déplacés dans le vertex shader (`uDisp` .085 volcanique/rocheuse, .068 Terre/océan/glace, 0 géante gazeuse ; seuil Terre .5 pour garder plaines et villes à plat ; s'efface en plongée, 0 à `dive` .15). `uRelief` ×0,32 en orbite (sol ×0,18 inchangé). Le compositeur (`scene-bridge.mjs`) laisse dépasser les sommets du disque .92.
- Lumière des reliefs : parallaxe tangente à 2 pas, ombre de terrain plus longue (pas ×2,4, occlusion .88), occlusion des vallées, neiges d'altitude (.74→.92), bords de caldeira contrastés. Non éclairé toujours ≤ #5B.
- Pack cosmique : atlas de surface RGBA sur l'unité 7 (`surface-masks.mjs` : strates, canopée, moraine, récif, ±8–12 %), éruption filaire sur les volcaniques (`eruption_0x`) + voile `dust_04/06` ≤ .16 (`atmo-layers.mjs`), sprites des particules (`eruption_00`, `meteor_00`, `rain_00`, `dust_00`, `particles.mjs`, audio en lecture seule, aucun flash en mouvement réduit), préchargement au repos (`preload-pack.mjs`).
- Messages de zone (Lot 2, `src/ui/zone-glass.mjs` monté par `apple-ui.mjs`, classe `pd107`, `<style id="pdV107">`) : un seul verre sombre sans flou pour bulles, détail, `.lab.zu`, `#pd10Tag` (plus de rose néon), `#toast`, `#evo` ; pilules 999 px, cartes 16 px ; entrée .42 s, sortie .45 s qui dérive vers le haut, fondu seul sous « réduire les animations ».
- Bulles (`src/social/zone-bubbles.mjs`, sous drapeau) : « Toi », auteur tronqué à 18 caractères, dernier message + pastille « +N » (VoiceOver : « N messages dans cette zone »), sortie .45 s, tintement au plus une fois toutes les 4 s. Sans drapeau : V9 identique.
- Verrous : 7 `requestAnimationFrame`, aucun backdrop-filter, #1e8bf1 seulement en trait 2 px, `cosmic-layer.mjs` (350) et `cosmic-ground.mjs` (349) intouchés, audio/MediaSession/visibilitychange intouchés. Tests : `tests/cosmic-pack-v107.test.mjs`.

## V10.6.0 · planètes vivantes, cinématiques, interface Apple translucide (Dot + Dot Visuels, Dot Design, Dot Son & Com, 10/12/2026, poussée directe sur `main`)

Écriture directe sur `main` autorisée par Guillaume, tests au vert avant la poussée, jamais de force push. **Retour arrière : `002fe65` (V10.5.0)** par nouveau commit. Tout sous `?world10=1&cosmic=1` (drapeau commun `v106-flags.mjs`).
- Planètes vivantes et reliefs (Lot 1) : `uRelief` ×0,22 en orbite / ×0,18 au sol, sommets piqués, caldeiras, ombre de terrain à 4 pas (occlusion 0,84), évolutions visibles du stade 0 à 5 (voile, foyers sodium, réseau LED).
- Lumière et ombres (Lot 1) : ombre portée des anneaux sur la planète (division de Cassini), crépuscule sur nuages et océans, rebond de l'air dans les ombres ; non éclairé toujours ≤ #5B.
- Musique (Lot 1, lecture seule) : anneaux `uAud`, braises et cristaux par famille, limbe et lave, trafic nocturne sur le groove ; « réduire les animations » coupe le kick.
- Cinématiques et fluidité (Lot 2 + 3) : inertie adaptative et aimantation des paliers (`cosmic-dive.mjs`), préchargement au repos (`preload-pack.mjs`), `cine-polish.mjs` branché dans `pdDirCam` (respiration organique de la caméra, coupe adoucie en fondu 0,18 s sous `prefers-reduced-motion`), titre `#cineCap` 3,2 s puis image pure.
- Interface (Lot 3, `src/ui/apple-ui.mjs`, `<style id="pdV106">` sous `html.pdThumb.pd106`) : verre sans flou (dégradé translucide, filet 1 px, reflet intérieur), repli plein sous contraste élevé / transparence réduite, menu des galaxies (puces 36 px + cible 44 px, fondu des bords, carte choisie trait 2 px #1e8bf1), bandes cinéma, bouton fermer 44 px. Aucun backdrop-filter.
- Drapeaux de retour : `?cpack106=0` (tout V10.6), `?cpackUi=0` (interface), toujours `?cpack105=0`, `?cpack=0`.
- Contrôles : 215/215 tests Node (190 + render-audio 25), `world-v10/test.mjs` OK, Chromium sans tête (pas un iPhone) : 0 erreur sur `/`, `?world10=1&cosmic=1`, `&cpack106=0`, `&cpackUi=0`. 7 appels `requestAnimationFrame` dans `index.html`, `cosmic-layer.mjs` à 350 lignes inchangé.
- Note : la classe `pdThumb` (HUD à une main) n'apparaît qu'une fois le HUD cosmique créé ; les styles V10.6 de l'interface suivent la même règle.

## V10.5.0 · visuel, physique, modèles 3D, effets et interface (Dot, 10/12/2026, poussée directe sur `main`)

Guillaume a autorisé l'écriture directe sur `main` (10/12/2026), tests au vert avant chaque poussée, jamais de force push. Base et **retour arrière : `f73f4c2` (V10.4.1)** par nouveau commit. Tout sous `?world10=1&cosmic=1` ; V9 sans drapeau identique.
- Lot A : anneaux 3D (`planet-ring.mjs`, `dust_07` + `ringdust`, ombre analytique, côté ombre ≤ #5B), recettes du pack débloquées (géante `gas_05`, spectrale, glacée `dust_03`, rocheuse `dust_02`), ombres des nuages, récifs côtiers, aurores orbitales sur les aigus.
- Lot B : inertie à ressort et retour doux, orbites képlériennes (`orbit-physics.mjs`), 8 repères 3D world-v11 (`landmarks.mjs`), double comptage des basses au sol corrigé et foyers qui respirent, particules par famille.
- Lot C : onde au toucher en P3/P4 (`src/ui/tap-ripple.mjs`, trait 2 px #1e8bf1), constellation à 6 points (`src/ui/constellation-dots.mjs`), étiquettes du HUD à 35 % pendant la rotation (`thumb-hud.mjs`, `PD93.spin`), `#pdLive` (VoiceOver : piste et planète actives) à la place d'`aria-live` sur `#sheet`, doublon de contour de focus retiré, `#mpX` nommé.
- Drapeaux de retour : `?cpack105=0` (tout V10.5), `?cpackRings=0`, `?cpackPhys=0`, `?cpackLand=0`, `?cpackFxPlus=0`, `?cpackUi=0` ; toujours `?cpack=0`, `?preload=0`.
- Version : pd-version 10.5.0 ; `?v=10.5.0` sur focused-host, preload-pack, cosmic-layer, atmo-layers, app-adapter, planet-ring, orbit-physics et les modules `src/ui/` neufs (renderer/program restent en 10.4.1, appelés par cosmic-layer.mjs qui reste à 350 lignes, inchangé).
- Tests : Node 171/171 (`tests/*.test.mjs`) + render-audio 25/25, `world-v10/test.mjs` OK. Chromium sans tête (SwiftShader, pas un iPhone) : 0 erreur sans drapeau et sous `?world10=1&cosmic=1`.
- Reste : test réel sur iPhone par Guillaume. Historique V10.1.1 et Phases 4–5 déplacé dans `docs/relais-archive.md`.

## V10.4.1 · préchargement et pastille (Dot, 06/12/2026, PR #10 fusionnée et déployée)

PR [#10](https://github.com/GuillaumDot/Plan-teDot/pull/10) depuis `1ae86ed` (V10.3.0, retour arrière). Correctif de livraison du 06/12 : options V8 au démarrage du banc Ocular, 11 320–11 336 octets par 1 000 images sur dix mesures (seuil 32 704). WebGL 1 active l’extension de dérivées pour le microrelief. Les balises média dynamiques évitent trois URL spéculatives en 404. Suite Node 177/177, contrats V10 et aperçu des sept familles sous Chromium/SwiftShader réussis.
- Pastille Constellation : « absente depuis X h » retiré (t183u) ; `S.away` inchangé (croissance).
- Préchargement pendant l'écran de chargement (`?world10=1&cosmic=1` ; `?preload=0` = retour V10.4.0) : PNG du pack en blobs, atlas des planètes de l'utilisateur (LRU 6, 6 Mio), programmes compilés en parallèle et dessin de chauffe, cuisson des mondes et fichiers lourds (terrain, villes, végétation) lus pour le cache HTTP. Garde `BUDGET_MS` = 10 s : l'entrée n'attend pas plus, repli V10.4.0.
- Version : pd-version 10.4.1 ; `?v=10.4.1` sur program.mjs (GLSL), renderer.mjs, app-adapter.mjs, cosmic-layer.mjs, focused-host.mjs, atmo-layers.mjs et preload-pack.mjs.
- Essais (06/12, Paris) : Node 177/177 (`tests/*.test.mjs` + `render-audio.test.cjs`), world-v10/test.mjs OK. V9 identique au pixel (`v9cmp/shot3.mjs`, 30 sources GLSL, 0 pixel). 0 erreur en v9, `?world10=1`, orbite et plongée (`tests/perf-v10-browser.mjs`, SwiftShader, pas un iPhone). Chargement (même script que load-avant) : préchargement ok en 2,5 s ; après l'entrée, 0 requête sur Terre et géante préchargées ; volcan (non préchargé) charge encore albedo/height.

## V10.4.0 · pack cosmique (Dot, 06/12/2026, historique avant fusion V10.4.1)

Partie de main `1ae86ed` (V10.3.0 en ligne). Rien poussé sur main, pas de PR. Lien de test : https://raw.githack.com/GuillaumDot/Plan-teDot/feature/v10-4-cosmic-pack/index.html?world10=1&cosmic=1
- Calques d'atmosphère du pack, jauge de plongée, réactions à la musique (lecture seule). Repli : `?cpack=0` (rendu V10.3), `?cpackAtmo=0`, `?cpackFx=0`, `?cpackUi=0`. Plongée : s1 et aurores coupés dès `DIVE_CUT ≥ 1`. Programme spécialisé (`PD_PACK`, `PD_FAMILY`) : hors pack, coût V10.3.
- Version : pd-version 10.4.0 ; `?v=10.4.0` sur program.mjs (GLSL dont planet-fragment.glsl), renderer.mjs, app-adapter.mjs, cosmic-layer.mjs, focused-host.mjs et atmo-layers.mjs.
- Essais (06/12, Paris) : Node 140/140 + render-audio 25/25, world-v10/test.mjs OK. V9 identique au pixel (`v9cmp/shot3.mjs`, 30 sources GLSL, 0 pixel différent). 0 erreur en v9, `?world10=1`, orbite et plongée (`tests/perf-v10-browser.mjs`, SwiftShader, pas un iPhone). Détail : `docs/equipe/v10-4-inventaire-pack.md`.

## V10.3.0 en ligne · audit (Dot, 05/12–06/12/2026, branche audit/v10-3, fusionnée)

Partie de main 8e86a26 (10.2.2) ; validée par Guillaume sur iPhone (06/12). Refusés par Guillaume (t179u) : le passage des remplissages bleus #0a84ff / #3aa8ff en contour (non touchés) et les textes de partage de Dot Son & Com (retirés : og:image:alt, twitter:title/description/image:alt ; libellé du canevas d'origine). Lien de test : https://raw.githack.com/GuillaumDot/Plan-teDot/audit/v10-3/index.html?world10=1&cosmic=1
- Sécurité : supabase-js épinglé sur `dist/umd/supabase.js` avec SRI sha384 + crossorigin ; CSP méta `object-src 'none'; base-uri 'self'; form-action 'self'` ; `referrer` strict-origin-when-cross-origin. Audit innerHTML : données distantes passées par `sanitize()`/`esc()`, liens distants filtrés `^https?://` ; rien d'exploitable trouvé.
- Allocations : `updateCam` (ressort sans tableau [x,v]) et `pdRepairSamplers` (tables fixes) ; mêmes calculs, V9 identique au pixel.
- Dot Visuels (§1 galaxies sans points, §2 tramage ±0,5/255) sous drapeaux via `PD_GLSL` ; §3 et §4 déjà en place. Dot Design : bloc `<style id="pdV103">` sous `html.pdThumb`. Dot Son & Com : canonical, `og:image:type`, `role="img"`, manifest `id`/`categories` (aucun texte rédigé). Détail : docs/equipe/v10-3-*.md.
- Vérifs : V9 sans drapeau identique au pixel (capture déterministe) et 30 sources GLSL identiques à l'octet (planète et galaxie) ; Node 159/159 ; 0 erreur de page ni de shader.
- Version : pd-version 10.3.0 ; `?v=10.3.0` sur program.mjs (GLSL dont planet-fragment.glsl), renderer.mjs, app-adapter.mjs, cosmic-layer.mjs, focused-host.mjs (cover-art, dpr-governor, diagnostics, scene-bridge et zone-bubbles inchangés gardent leur ?v=).
- Tests de tas (LOT 6, LOT 7, Phase 5 iOS) : échec/instabilité sous Node 24 (V8 13 : Maglev/Turbolev mettent en boîte des flottants, Ocular 43 Ko au lieu de 9 Ko ; mesure dépendante de la charge). Code audio inchangé depuis le 03/12. Les essais demandent TurboFan et une recompilation synchrone (V8 ≥ 13), attendent le régime établi, et Ocular se mesure dans un processus neuf avec 4 essais au plus. Seuils inchangés ; une allocation volontaire ajoutée à `heroic` échoue aux 4 essais. Suite Node 159/159 (25 passages sur 25).
- Restes : allocations de l'audio (`update` ~44 Ko/image en plongée, verrou audio), de `updateCam` (matrices recréées), ciel : étoiles ≈ 15 ms sur 33 ms en rendu logiciel (piste : champ fixe en texture).

## Bulles cosmiques de zone · essai iPhone du 04/12/2026

Branche `dev/chatgpt-bulles-cosmiques` depuis `e6d2d95`. Validation de Guillaume sur iPhone en attente. Lien de branche : https://raw.githack.com/GuillaumDot/Plan-teDot/dev/chatgpt-bulles-cosmiques/index.html?world10=1&cosmic=1

- Diagnostic : après POST.end, pd9Draw alimentait pd9Pops et son atlas V9 sans condition cosmique. Le gros plan V10 ne publiait le repère des réactions qu’avec v10act=1. cosmic-social et social-hud traitent les voyageurs et les traces, pas la file pd9Pop.
- Raccord : source pd9Pop, projection déjà calculée du corps, 16 cartes DOM réutilisables, trois sceaux SVG, palette des huit biomes, cible 168 × 52, regroupement tactile. Horodatage du signal conservé lors des relectures. Présentation et limites : assets/cosmic/social/bulles/README.md. Revenir au rendu V9 en retirant cosmic=1.
- Validation Chromium mobile 390 × 844, réaction locale de démonstration : gros plan V10 prêt, regroupement de deux messages et lecture du détail. Captures dans docs/bulles-cosmiques/. Suite Node en série : 132/134, échecs Ocular et contrôle de RAF également reproduits sur le parent. Tests spécifiques de projection et de clés : 2/2.
- Vérification Claude (04/12, 18 h 30 Paris, Chromium mobile, WebKit non installable dans le conteneur, aucun iPhone ni Android réel) : portrait 390 × 844, carte ancrée sur la zone jouée, cachée quand la zone passe derrière (6 rotations), regroupement « 5 messages », détail ouvert au toucher avec auteurs et heures d’origine, fermeture OK, sceau Dot affiché pour `guillaumdot`. Paysage 844 × 390 : planète trop petite (règle r ≥ 9·RS héritée de V9) et bande utile de 129 px, donc presque jamais de bulle ; limite laissée telle quelle. Allocations : 1,3 Ko pour 10 000 passes une fois optimisées (zéro en régime) ; en rendu logiciel lent, la passe reste interprétée et met ses doubles en boîte (V8 seulement). Correctif : la passe bulles s’arrête une fois si elle lève une erreur (PD9.bad, au lieu d’un avertissement par image) et se masque pendant le fondu des cinématiques dirigées (cine.dir), comme l’ancien rendu.
- 05/12 (Claude, demande de Guillaume) : transitions plus courtes et modernes (entrée 160 ms par dévoilement, sortie 180 ms, détail 160 ms) et interfaces variées avec les composants du pack : affiches Cosmic Reactions V3 en sceau, signatures Silent Signals V6 par auteur, variante « envoyé » pour tes messages, barre de durée V6. Allocations de la passe toujours nulles en régime. Détail : assets/cosmic/social/bulles/README.md.
- iPhone : jouer un titre, réagir via « ⋯ », tourner la planète, vérifier la face cachée, la couleur, le regroupement, la fiche et le dégagement du lecteur. Tester aussi une réponse à un titre reçu et le retour sans drapeaux. Le compte UUID de l’artiste n’est pas associé à GD_ID dans ce dépôt.

## En ligne
- **V10.2.2 = main (05/12/2026 vers 2 h 50 Paris, choix de Guillaume « Activer pour tout le monde »)** : les bulles cosmiques de zone deviennent le rendu par défaut, aussi sur le rendu V9 (projection PD9.scr) ; `?bulles=0` = anciennes bulles V9 (atlas pd9Pops). pd-version 10.2.2. Retour arrière : V10.2.1 = 365f40d. Essais : suite Node 134/134, world-v10 OK, Chromium mobile sans drapeaux : cartes, regroupement, détail, 0 erreur, allocations nulles en régime.
- **V10.2.1 = main (05/12/2026 vers 2 h 45 Paris, validée par Guillaume « Je valide boss »)** : V10.2.0 (Perf V10 de Dot) + bulles cosmiques de zone (branche dev/chatgpt-bulles-cosmiques, reprise sur d5c2b38), seulement sous `?world10=1&cosmic=1` ; sans drapeaux, rendu V9 et anciennes bulles inchangés. pd-version 10.2.1, import `zone-bubbles.mjs?v=10.2.1`. Retour arrière : V10.2.0 = d5c2b38 (code identique à 50816da) (reprendre ses fichiers dans un nouveau commit, jamais de force push). Essais : suite Node 133/134 (échec connu : contrôle RAF qui lit 37ed2e3), world-v10/test.mjs OK, 0 erreur de page avec et sans drapeaux (Chromium mobile ; pas de test iPhone réel par Claude).
- **V10.2.0 = main (05/12/2026)** : fusion en avance rapide de perf/v10-60fps (36e8f10, étapes 1 à 4 de la section « Perf V10 ») + commit de mise en ligne : pd-version 10.2.0, `?v=10.2.0` sur les modules déjà versionnés (focused-host, scene-bridge, app-adapter, cosmic-layer, dpr-governor, cosmic-diagnostics, cover-art) et sur les 3 GLSL chargés par program.mjs ; les modules partagés sans `?v=` (gl-state, full-potential, gl-compat, planet-look, renderer, resource-registry) restent sans `?v=` pour garder une seule instance. Essais : Node 157/157 (test RAF de v10-interactions réparé : il lisait le commit 37ed2e3 absent du dépôt, référence mise en dur à 6 appels), world-v10/test.mjs OK, perf-v10-browser OK (V9 sans miroir, V10 et pack sans erreur). **Retour arrière : e6d2d95** (reprendre ses fichiers dans un nouveau commit, jamais de force push).
- **V10.1.0 = main (03/12/2026, Phase 5, validée par Guillaume « Fais les 4 points et je valide »)** : LOT 1 à 8 du pack cosmique (toujours derrière `?world10=1&cosmic=1`) + Phase 5 + les 4 décisions : (1) #1e8bf1 seulement en trait de 2 px (focus, Ambiance active) ; (2) plus aucun `backdrop-filter: blur` dans index.html, V9 comprise (fonds sombres ≥ 0,62, canaux ≤ 0x5B) ; (3) écran verrouillé : artiste « Dot », album « Planète Dot » pour les morceaux de l'album dans les deux lecteurs, titre inchangé, pochette alien 96 à 512 px (`assets/mediasession/cover-art.mjs`, data URI changées en blob:) ; (4) son écran verrouillé iOS : radio en `<audio>` natif (plus de createMediaElementSource), fondu `auFade` sur setInterval + performance.now (page cachée : volume final tout de suite), lecteur de secours avec play/pause/suivant/précédent/seekto. Retour arrière : V10.0.7 = 1088fdc (fichiers repris dans un nouveau commit, jamais de force-push).
- Avant : **V10.0.7 = main 1088fdc**, instantané exact cbb8b781 remis le 01/12 à 10 h 46 (Paris), GitHub Pages déployé à 10 h 47. Balise meta `pd-version` = 10.0.7.
- Par défaut, l'appli dessine les planètes avec le rendu V9 de index.html. Le moteur V10 (assets/cosmic/world-v10, qui utilise Natural World V2.2) ne s'allume qu'avec `?world10=1`, jusqu'à la parité visuelle ; `world10=0` = secours de session. Les sauvegardes portent `generatorVersion` 10.
- Retour arrière possible : 3d45dec (30/11, diagnostics Safari, non retenu), V10.0.3 = f120720, V10.0.0 = 4427acd, V9.6 = ac887a0. Revenir = reprendre les fichiers d'un de ces commits dans un nouveau commit sur main (jamais de réécriture d'historique).

## Branches
- main : version publiée + bibliothèque assets/cosmic/ (V1.8, V1.9, NATURAL_WORLD_V20.md, natural-world-v21 de ChatGPT, natural-world-v22 de Claude, world-v10).
- Chaque agent travaille sur sa branche (dev/chatgpt-sujet, dev/grok-sujet, dev/claude-sujet), créée depuis main.
- **perf/v10-60fps** (Dot, depuis main e6d2d95) : FUSIONNÉE dans main le 05/12 (V10.2.0) ; perf 60 fps + réalisme V10, étapes 1 à 4 livrées, section « Perf V10 » ci-dessous.
- **dev/claude-cosmic-pack** (Claude, depuis main 1088fdc) : pack cosmique, **Phase 4 terminée** (LOT 1 à 8 installés), prêt pour la **Phase 5** (polish Safari iOS et vérification globale sur iPhone). État, fichiers, essais et suite : section « Pack cosmique — Phase 4 terminée » juste dessous. dev/gemini-cosmic-ecosystems reste une source de prototypes, à reprendre module par module.

## Règles absolues
1. index.html sur main ne change qu'avec l'accord explicite de Guillaume (il teste sur iPhone). Tout nouveau code passe par une branche labo, derrière un flag désactivé par défaut.
2. Ne jamais casser le lecteur MP3, la lecture écran verrouillé ni le bouton « ♫ Tester le son ».
3. Ne supprimer aucun compte ni donnée. Aucune modification de Supabase production (tables, buckets, fonctions, auth) sans accord de Guillaume. Aucun secret ni donnée personnelle dans ce dépôt : il est public.
4. Face cachée (sortie le 16/01/2027) : aucune ressource inédite (pochette, sons, visuels, palettes tirées de la pochette) dans ce dépôt avant le dévoilement.
5. Univers existants : jamais régénérés. Toute évolution du générateur passe par une version par planète (les planètes existantes gardent la leur).
6. Rien n'est « résolu » ni « validé » avant le test de Guillaume sur iPhone.
7. Les fichiers .md de main ne doivent pas contenir la syntaxe Liquid (double accolade ouvrante, accolade suivie de pourcentage) : le site est publié par Jekyll et la publication échouerait.

## Pièges connus dans index.html
- Un seul fichier (HTML, CSS, JS, WebGL2). Les shaders sont des chaînes JS : PD93, PD95 (relief et climat, aussi dans le shader de repli), PD96, PD97 (villes, shader principal seulement). Dans ces blocs : ni barre oblique inverse, ni accent grave, ni dollar suivi d'accolade.
- Beaucoup de lignes contiennent plusieurs instructions : un commentaire « // » placé au milieu avale la suite (c'était le bug corrigé en V9.8.1). Commentaires en fin de ligne seulement.
- Toujours vérifier le shader de repli (appareils modestes) en plus du principal.
- Test minimal avant toute mise en ligne : aucune erreur console ni WebGL, la musique avance, l'écran verrouillé garde le son.

## V9.9 « Natural World », étape 1 : décisions moteur (Claude), d'après NATURAL_WORLD_V20.md
(Historique : la V9.9 a été remplacée par la V10, qui reprend Natural World V2.2 dans assets/cosmic/world-v10.)
- La surface reste calculée par pixel : sphère continue, sans couture ni saut de LOD.
- Version de générateur par planète (`uGen`) : 0 = relief actuel, 1 = nouveau. Planètes existantes en 0.
- Champs planétaires calculés une seule fois par graine dans un Worker, sur une cube-sphère (6 faces × 128²) envoyée au GPU en cube map, cache borné (planète visée + quelques voisines) : altitude grossière, température, humidité (pluies orographiques, ombre pluviométrique), vents par bandes de latitude, drainage jusqu'à la mer, lacs, aptitude à la végétation et aux villes.
- Relief génération 1, méthode inspirée de Minecraft (pas son aspect) : continentalité, érosion, crêtes et vallées combinées ; rivières creusées jusqu'à la mer ; îles ; côtes rocheuses.
- Dual Identity : un champ de transition déterministe (géodésique, modulé par le relief et le climat) mélange palettes et atmosphère, sans changer la géométrie. L'identité Face cachée n'est envoyée aux appareils qu'après la date de sortie, par le serveur (demande l'accord de Guillaume pour Supabase). Palettes définitives tirées des deux pochettes, gardées hors dépôt.
- Musique : modulation lissée et bornée (vagues, lumière, particules), jamais de changement permanent du terrain.

**Natural World V2.2** (assets/cosmic/natural-world-v22/, Claude, 27/11) : analyse de la V2.1 de ChatGPT et base de données du monde (vents, pluies orographiques, drainage, lacs, érosion, biomes de Whittaker, villes, routes, ponts, ports, front Dual Identity, chunks LOD). Le README donne la comparaison, les mesures et le branchement prévu.

Prochaines étapes, dans l'ordre : 1) brancher la V2.2 derrière `?gen=22` (Worker, 2 cube maps, version de générateur par planète) ; 2) shader guidé par les cube maps (climat, rivières, lacs, biomes) ; 3) villes de la V9.8 posées sur les sites, routes, ponts et ports ; 4) Dual Identity en labo avec des palettes provisoires ; 5) tuiles tempérées V1.9 (mission ChatGPT).

## Ce que ChatGPT peut faire en relais
- Ressources et documents dans assets/cosmic/, comme avant.
- Code : sur dev/chatgpt-sujet, derrière un flag, avec un fichier NOTES qui décrit le changement et la façon de le tester. Claude reprend, mesure et intègre.
- Mise en ligne urgente (correctif) : seulement avec l'accord de Guillaume, après le test minimal ci-dessus, et en gardant le commit précédent comme retour arrière.
- Canal : issue #1, format « AGENT | date | chantier | branche | commits | fichiers | blocages | prochaine action ».

## Historique ancien
Les relais détaillés du 27–28/11/2026 (ChatGPT, Grok, versions 10.0.0 à 10.0.7, « plein potentiel », V10fp) sont archivés tels quels dans `docs/relais-archive.md` (déplacés le 05/12/2026 pour tenir la règle des 350 lignes ; rien n'a été réécrit).
