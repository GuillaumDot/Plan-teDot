// Pack cosmique · LOT 2 (Claude, 02/12/2026) : couche cosmique du gros plan V10, chargée seulement sous ?world10=1&cosmic=1.
// LOT 3 : plongée sur les 6 mondes à surface (site adapté à chaque monde), maquettes du monde par rôle (foyer, atelier, monument),
// 4 stades (campement, hameau, bourg, citadelle) tirés de l'ère V10 de la planète, croissance d'un stade en 1,8 s ;
// sur la géante gazeuse, flotte au-dessus des nuages (seulement si ses maquettes existent dans le tampon commun).
// LOT 5 : vie du village (cosmic-life.mjs) : 512 PNJ (la famille du LOT 2 devient le premier foyer), héros par strates, micro-props.
// LOT 6 : Blitz 60 s (pont de la vie + cosmic-blitz.mjs) : Diorama Nord, grille 7 × 5, HUD OLED, pouce « zéro erreur ».
// LOT 7 : musique à 4 signaux (CosmicPack[3]) et ambiance Ocular (cosmic-audio.mjs) ; lecteur <audio> et écran verrouillé intacts.
// LOT 8 : social (cosmic-social.mjs) : Voyageurs de Piste, astéroïdes (ceinture en orbite, impacts), constellation des 6 planètes, Code-Planète.
// Elle enveloppe le rendu planète V10 (renderer.mjs reste intact) : même passe hors écran, même compositeur, même boucle.
// Rôle : plongée orbite (P1) → vue 3/4 (P3) → ras du sol (P4) sur une planète earth, une maison à 3 strates, un foyer de 3 habitants
// et un véhicule à 4 organes, éclairés jour et nuit, qui suivent la musique sans jamais toucher au sol.
// Aucune donnée écrite (ni sauvegarde, ni Supabase) ; tout se dérive de la graine et de la carte déjà cuite.
import {allocateViews, packInstanceMeta, packPosW, civRules, seedHash, mulberry32, createRateClock, tickRates, RATE, packBudgetBytes} from './cosmic-contracts.mjs';
import {assertWorldHealth, healthText, describeShaderError} from './cosmic-guard.mjs';
import {createPackBuffer} from './cosmic-pack-gpu.mjs';
import {createInstanceRenderer, MAX_INSTANCES} from './cosmic-instances.mjs?v=10.10.0';
import {createGroundRenderer, groundNoise, NOISE_SIZE, PATCH_RADIUS, MAX_CASTERS} from './cosmic-ground.mjs?v=10.10.0';
import {createDiveCamera, pointUnderWindow, diveFromZoom, palierOf, UNIT, DIVE_PZ_MIN, DIVE_PZ_TOP, DIVE_P3} from './cosmic-dive.mjs?v=10.10.0';
import {findModel} from './mega-vbo-factory.mjs';
import {SLICE_LAYOUT, STAGE_SLOTS, stageOfEra, STAGE_GROW_SEC, stageSlots, FLEET_SLOTS, SURFACE_FAMILIES, cubeTexel, VILLAGE_REACH, findLand, findSite, siteRule, slotLooks, isWaterAt,
  stageParam, siteFrame, slotDirection} from './cosmic-village.mjs';
import {loadWorldAtlas} from './cosmic-world-models.mjs'; import {createPhotoLink} from './photo-link.mjs?v=10.10.1'; import {leanMode, createLeanRenderer, createLeanGround} from './photo-lean.mjs?v=10.10.6';   // V10.10 : descente sur la planète photo
import {smooth, createTempo, siteLighting, skyRays, upFacingIsCCW, createStateGuard, createPackFiller, placeLights} from './cosmic-layer-kit.mjs';
import {createBlitzLink} from './cosmic-blitz.mjs';
import {createAudioLink} from './cosmic-audio.mjs';
import {createSocialLink} from './cosmic-social.mjs';
import {createSprings, springStep, springFlag, DIVE_OMEGA, DIVE_OMEGA_FREE, SP} from './cosmic-spring.mjs';   // Phase 5 : ressort critique (?cosmicSpring=0 : retour)
import {createThumbHud, thumbFlag, TH} from '../../../src/ui/thumb-hud.mjs';   // Phase 5 : HUD à une main, Pochette Vivante (?cosmicHud=0 : retour)
import {createDiveGauge} from '../../../src/ui/dive-gauge.mjs'; import {atmoFlags} from './atmo-layers.mjs';   // V10.4 : jauge de plongée (Dot Design, ?cpackUi=0 : retour)
import {createPlanetRenderer} from './renderer.mjs?v=10.4.1';
import {createLife} from './cosmic-life.mjs';
// Réexport : le village (stades, sites) vit dans cosmic-village.mjs ; les essais du LOT 2 l'importent toujours d'ici.
export {SLICE_LAYOUT, STAGE_SLOTS, stageOfEra, STAGE_GROW_SEC, stageSlots, FLEET_SLOTS, SURFACE_FAMILIES, cubeTexel, VILLAGE_REACH, findLand, findSite, siteRule, stageParam};
export const cosmicFlag = search => { try { return new URLSearchParams(search || '').get('cosmic') === '1'; } catch (_){ return false; } };
// Brume : seulement dans la couche d'air basse (80 u) ; vue de haut, le rayon n'en traverse qu'une tranche (pas de voile gris en approche).
const FOG_LAYER = 80, FOG_DENSITY = 1 / 700;
// Géante gazeuse : la plongée s'arrête à la vue 3/4 (aucun sol sous les nuages) ; plancher du zoom de l'appli correspondant.
export const GAS_PZ_MIN = DIVE_PZ_TOP * Math.pow(DIVE_PZ_MIN / DIVE_PZ_TOP, DIVE_P3);
export function createCosmicLayer({search = '', buildMeshes = loadWorldAtlas} = {}) {
  const enabled = cosmicFlag(search), forcedStage = stageParam(search), springOn = springFlag(search), hudOn = thumbFlag(search), gaugeOn = hudOn && atmoFlags(search).ui;
  const views = enabled ? allocateViews() : null, life = views ? createLife(views) : null;   // LOT 5 : habitants, héros, props
  const audio = life ? createAudioLink({views, life}) : null;   // LOT 7 : 4 signaux musicaux, ambiance Ocular, sons du Blitz
  const blitz = life ? createBlitzLink(life, views, () => { if (placed) placeLayout(siteKey, 0); }, name => !!audio?.sfx(name)) : null;   // LOT 6 : Blitz 60 s
  const social = life ? createSocialLink({views, life, audio, blitz}) : null;   // LOT 8 : Voyageurs de Piste, astéroïdes, constellation, Code-Planète
  const camera = createDiveCamera({spring: springOn}), clock = createRateClock(), civ = {doctrine: -1, surfaceCiv: false, orbitalCiv: false};
  let lean = false, gl = null, packGpu = null, objects = null, ground = null, res = 'idle', world = null, planet = null, planetType = null, planetSeed = null;
  let dive = 0, palier = 1, frameId = 0, health = 0, drawsLast = 0, placed = 0, hideMaquettes = false, siteKey = -1, closed = false;
  // LOT 3 : table des maquettes du tampon commun, stade affiché et croissance, flotte gazeuse, bâtiments au sol (verrou gazeuse).
  let table = null, fleetReady = false, gasMode = false, stage = 0, stageWanted = 1, growT = STAGE_GROW_SEC, demoT = 0, builtOnGround = 0;
  const sitePoint = [0, 0, 1], photo = createPhotoLink({search, pointUnderWindow});
  const rise = new Float32Array(MAX_INSTANCES), lampModel = [0, 0, 0];
  let t0 = 0;
  const tempo = createTempo(), guard = createStateGuard();   // tempo des habitants et garde de l'état WebGL (cosmic-layer-kit.mjs)
  const errors = [];
  // État partagé avec la passe (objets et tableaux réutilisés : aucune allocation par image).
  const st = {active: false, dive: 0, p3: 0, p4: 0, out: null, hasSite: false};
  // Phase 5 · zéro allocation : entrée de la caméra et compteurs de santé réutilisés (avant : un objet neuf par image et toutes les 5 s).
  const DS = createSprings(1, DIVE_OMEGA), camIn = {basis: null, win: null, dive: 0, dt: 0, gesture: false, reduced: false, pick: null, lock: null};
  const healthCtx = {surfaceCiv: false, surfaceBuildings: 0, houses: 0, citizens: 0, gpuBytes: 0, budgetBytes: 0}; let thumb = null, gauge = null;
  const eyeShade = new Float32Array(3);
  const U = {mvp: new Float32Array(16), east: new Float32Array(3), up: new Float32Array(3), north: new Float32Array(3), eye: new Float32Array(3), light: new Float32Array(3),
    sun: new Float32Array(3), sky: new Float32Array(3), bounce: new Float32Array(3), night: 0, lamp: new Float32Array(4), fog: new Float32Array(4), beat: new Float32Array(4)};
  const G = {mvp: U.mvp, site: new Float32Array(3), east: U.east, north: U.north, light: U.light, sunRad: new Float32Array(3), eyeObj: eyeShade, eyeU: U.eye,
    tint: new Float32Array(3), shadowQuality: 1, time: 0, audA: new Float32Array(4), audB: new Float32Array(4), view: new Float32Array(4), sky: U.sky, bounce: U.bounce,
    night: 0, lamp: U.lamp, fog: U.fog, casters: new Float32Array(MAX_CASTERS * 4), casterCount: 0, shadow: new Float32Array(3), micro: 1, clear: 0};
  const S = {rayR: new Float32Array(3), rayU: new Float32Array(3), rayF: new Float32Array(3), up: U.up, light: U.light, zenith: new Float32Array(3), horizon: new Float32Array(3),
    sunCol: new Float32Array(3), alpha: new Float32Array(2), night: 0};
  const lampTmp = [0, 0, 0];
  function fail(where, error) {
    errors.push(typeof error === 'string' ? where + ' : ' + error : error && error.label ? error : describeShaderError(where, 'js', String(error?.message ?? error), ''));
    res = 'error'; disposeGL();
    try { console.warn('[PlanèteDot cosmique] ' + where + ' indisponible, V10 continue sans le pack :', error?.message || error); } catch (_){ /* rien */ }
  }
  function disposeGL() { objects?.dispose?.(); ground?.dispose?.(); packGpu?.dispose?.(); blitz?.disposeGL(); social?.attach(null); objects = ground = packGpu = null; }
  // Ressources GPU au premier gros plan d'une planète earth (V10.4.1 : ou au chargement, warm()) : bloc uniforme, programmes, maquettes.
  function startResources() {
    if (res !== 'idle' || !gl || closed) return;
    res = 'loading'; void (async () => {
      try {
        packGpu = createPackBuffer(gl);
        const o = createInstanceRenderer(gl, packGpu); if (o.error){ fail('objets', o.error); return; }
        objects = o;
        await globalThis.PDPause?.('village 1'); const g = lean ? createLeanGround(gl, packGpu, groundNoise(), NOISE_SIZE) : await createGroundRenderer(gl, packGpu);
        if (closed || res !== 'loading'){ g.dispose?.(); return; }
        if (g.error){ fail('sol', g.error); return; }
        ground = g;
        await globalThis.PDPause?.('village 2'); const atlas = await buildMeshes();
        if (closed || res !== 'loading') return;
        objects.upload(atlas);
        table = atlas.table; life?.measure(atlas); social?.bind(table); social?.attach(gl, objects, packGpu, guard);
        fleetReady = table.some(t => t.world === 'gas' && t.role === 'citadelle');   // la flotte commence par sa Citadelle d'Anneau
        res = 'ready';
      } catch (e){ if (!closed) fail('chargement', e); }
    })();
  }
  // Choix du site au début de la plongée (appelé par la caméra), puis disposition du village du stade courant (ou de la flotte).
  function pickSite(P, out) {
    placed = 0; siteKey = -1;
    if (!views || !world || !table) return -1;
    if (gasMode){ if (!fleetReady) return -1; out[0] = P[0]; out[1] = P[1]; out[2] = P[2]; }   // la flotte se tient au-dessus du point visé
    else if (photo.on){ if (!photo.site(out) || !civ.surfaceCiv) return -1; }   // V10.10 : terre ferme de la planète photo
    else if (!civ.surfaceCiv || !findSite(world, P, out, planetType, VILLAGE_REACH)) return -1;
    // Terrain sous chaque emplacement (règle du monde : terre ferme sur earth, pas de lave sur volcanic…), dans le repère de la caméra.
    sitePoint[0] = out[0]; sitePoint[1] = out[1]; sitePoint[2] = out[2];
    siteOk = gasMode || photo.on || !basisNow ? null : siteRule(world, planetType);
    siteFrame(sitePoint, basisNow || BASIS0, frameN, frameE);   // aussi sur la gazeuse : repère des habitants (LOT 5)
    const lon = Math.atan2(out[2], out[0]), lat = Math.asin(Math.max(-1, Math.min(1, out[1])));
    lifeCtx.lat = lat; lifeCtx.lon = lon;
    const key = (Math.round((lon + Math.PI) * 2000) * 8192 + Math.round((lat + Math.PI / 2) * 2000)) >>> 0;
    // Climat du site (chaleur, humidité de la carte cuite) → givre, mouillé, poussière (bits réservés aux lots suivants).
    const ti = cubeTexel(out, world.size), f = Math.floor(ti / 1e8), i = ti - f * 1e8, heat = world.climate[f][i] / 255, wet = world.climate[f][i + 1] / 255;
    siteFx = (heat < .3 ? 1 : 0) | (wet > .7 ? 2 : 0) | (wet < .2 && heat > .6 ? 4 : 0);
    stage = gasMode ? 1 : stageWanted;
    placeLayout(key, 0);   // au premier regard, le village est déjà là : pas de croissance
    return key;
  }
  let siteFx = 0, basisNow = null, siteOk = null;
  const frameN = [0, 0, 0], frameE = [0, 0, 0], slotDir = [0, 0, 0], BASIS0 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // LOT 5 : contexte du site pour le pont de la vie (objet réutilisé ; terrain sous un point du repère du site).
  const lifeCtx = {table: null, key: 0, world: '', gas: false, stage: 1, doctrine: 0, seed: 0, fx: 0, natural: 0, era: 5, forced: forcedStage !== 0, lat: 0, lon: 0,
    site: sitePoint, east: frameE, north: frameN, okAt: (x, z) => !siteOk || siteOk(slotDirection(sitePoint, frameN, frameE, x, z, slotDir)),
    waterAt: (x, z) => !gasMode && !photo.on && !!world && isWaterAt(world, slotDirection(sitePoint, frameN, frameE, x, z, slotDir))};
  let eraNow = 5, castStatic = 0;
  const items = [], order = new Int32Array(MAX_INSTANCES), baseY = new Float32Array(MAX_INSTANCES), building = new Uint8Array(MAX_INSTANCES), ranges = [];
  const isBuildingRole = r => r === 'foyer' || r === 'atelier' || r === 'monument';
  // Disposition déterministe (graine de la planète ⊕ site) : les emplacements d'un stade gardent leur place au stade suivant ;
  // ceux qui apparaissent (stade > prev, prev > 0) sortent du sol en 1,8 s. Instances regroupées par maquette (une tranche chacune).
  function placeLayout(key, prev) {
    const rnd = mulberry32(seedHash(planetSeed) ^ key), P4 = views.instPos, M = views.instMeta;
    const slots = gasMode ? FLEET_SLOTS.map(S => ({stage: 1, pose: 0, ...S})) : stageSlots(stage);
    const doctrine = Math.max(0, civ.doctrine);
    items.length = 0;
    const W = gasMode ? 'gas' : planetType;
    slots.forEach((S, n) => {
      const human = S.role === 'habitant', j = human ? .15 : 0;
      const x = S.x + (rnd() - .5) * 2 * j, z = S.z + (rnd() - .5) * 2 * j;
      const yaw = S.yaw + (human ? (rnd() - .5) * .4 : 0), jit = human ? .97 + rnd() * .06 : 1;
      const ph = rnd() * .25, outfit = Math.floor(rnd() * 16), seed8 = Math.floor(rnd() * 256);
      if (life && (human || S.role === 'heros')) return;   // LOT 5 : habitants de la démographie, héros des strates (cosmic-life.mjs)
      // LOT 4 : maquette selon l'aspect de l'emplacement (habitant à sa taille réelle, héros de la strate, véhicule du monde)
      let model = -1; for (const r of slotLooks(S, W, doctrine)){ model = findModel(table, S.world || W, r); if (model >= 0) break; }
      if (model < 0 || items.length >= MAX_INSTANCES) return;
      const t = table[model], real = t.role !== S.role && (human || S.role === 'heros');   // maquette à sa taille réelle : échelle 1
      if (siteOk && !S.air && !siteOk(slotDirection(sitePoint, frameN, frameE, x, z, slotDir))) return;   // emplacement à l'eau, sur la lave…
      if (t.water && photo.on || t.water && siteOk && !isWaterAt(world, slotDirection(sitePoint, frameN, frameE, x, z, slotDir))) return;   // la barge reste sur l'eau
      const lod = human ? (t.role === 'ambiance' ? 1 : 0) : S.role === 'heros' ? 0 : isBuildingRole(S.role) ? 2 : 3;
      items.push({n, model, x, y: (S.y || 0) + (gasMode ? 0 : t.lift || 0), z, yaw, sc: (real ? 1 : S.scale) * jit, ph, outfit, seed8, role: S.role,
        hero: S.role === 'heros', lod, pose: S.pose || 0, stage: S.stage});
    });
    // LOT 5 : chaque foyer est habité (3 à 5 habitants, démographie) ; héros des strates et props du stade ajoutés par le pont.
    if (life){ Object.assign(lifeCtx, {table, key, world: planetType, gas: gasMode, stage, doctrine, seed: seedHash(planetSeed), fx: siteFx,
      natural: world?.natural?.cities?.length || 0, era: eraNow}); life.extras(items, lifeCtx); }
    items.sort((a, b) => a.model - b.model || a.n - b.n);
    ranges.length = 0; for (let k = 0; k < table.length; k++) ranges.push([0, 0]);
    let buildings = 0, houses = 0, citizens = 0, mainK = -1;
    items.forEach((it, k) => {
      const r = ranges[it.model]; if (!r[1]) r[0] = k; r[1]++;
      const grows = prev > 0 && it.stage > prev;
      building[k] = isBuildingRole(it.role) ? 1 : 0;
      baseY[k] = it.y;
      rise[k] = grows ? (building[k] ? (table[it.model].max[1] + .3) * it.sc : 1) : 0;
      P4[k * 4] = it.x; P4[k * 4 + 1] = it.y - (grows ? (building[k] ? rise[k] : 60) : 0); P4[k * 4 + 2] = it.z;
      P4[k * 4 + 3] = packPosW(it.sc, it.yaw, building[k] && !gasMode ? 0 : it.ph);
      const roof = doctrine === 0 ? 2 : it.outfit % 3;
      // 32 bits par instance (contrat LOT 1) : cercle 0 héroïque, 1 ambiance, 2 monument, 3 véhicule ; bit 23 = héros.
      M[k] = it.meta ?? (it.role === 'habitant' || it.hero ? packInstanceMeta(it.hero ? 9 : 8, it.outfit, siteFx, doctrine, 0, it.pose, it.lod, it.hero ? 1 : 0, it.seed8)
        : building[k] ? packInstanceMeta(it.role === 'foyer' ? 1 : it.role === 'atelier' ? 2 : 3, roof, siteFx, doctrine, 0, 0, 2, 0, it.seed8)
        : packInstanceMeta(12, it.outfit & 3, siteFx, doctrine, 0, it.pose, 3, 0, it.seed8));
      if (building[k]) buildings++; if (it.role === 'foyer') houses++; if (it.role === 'habitant') citizens++;
      if (it.role === 'foyer' && it.stage === 1 && mainK < 0) mainK = k;
      order[k] = it.n;
    });
    const total = life ? life.populate(items, lifeCtx, items.length, ranges) : items.length;   // bloc des habitants après le bloc statique
    social?.layout(lifeCtx, gasMode);   // LOT 8 : emplacements des capsules, visiteurs rattachés (avant l'envoi des instances)
    objects?.setInstances(P4, M, total, ranges);
    placed = items.length; siteKey = key; builtOnGround = gasMode ? 0 : buildings; census.houses = life ? life.homes : houses; census.citizens = life ? life.demo.residents : citizens;
    growT = prev > 0 && !reducedNow ? 0 : STAGE_GROW_SEC;
    lampOn = placeLights(items, table, G, gasMode, mainK, lampTmp, MAX_CASTERS); castStatic = G.casterCount;   // ombres portées et lanterne (kit)
  }
  const census = {houses: 0, citizens: 0};
  let lampOn = false, reducedNow = false;
  // Croissance d'un stade : les bâtiments nouveaux sortent du sol (1,8 s, départ rapide, arrivée douce), les habitants arrivent ensuite.
  function growTick(dt) {
    if (growT >= STAGE_GROW_SEC || !placed) return;
    growT = Math.min(STAGE_GROW_SEC, growT + dt);
    const t = growT / STAGE_GROW_SEC, e = 1 - (1 - t) * (1 - t) * (1 - t), P4 = views.instPos;
    for (let k = 0; k < placed; k++) if (rise[k] > 0) P4[k * 4 + 1] = baseY[k] - (building[k] ? rise[k] * (1 - e) : t < 1 ? 60 : 0);
    if (t >= 1) rise.fill(0);
    objects?.updatePositions(P4);
  }
  const fillPack = createPackFiller();   // CosmicPack de l'image (cosmic-layer-kit.mjs)
  const tangent = new Float32Array(16);
  // Passe du sol (opaque d'abord quand il couvre l'écran, sinon fondue sur la planète) : fonction fixe, aucune fermeture par image.
  function groundPass(blended, ccw, p) { groundState(blended, ccw); return ground.drawGround(G, p); } function groundState(blended, ccw) {
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(ccw ? gl.CCW : gl.CW);
    if (blended){ gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
  }
  function drawPasses(base, p, frame) {
    const out = st.out, m = frame.mvp, s = out.site;
    // Matrice du site : axes de la planète, origine au site, unité u (précision float32 gardée au ras du sol).
    for (let k = 0; k < 4; k++){
      U.mvp[k] = m[k] * UNIT; U.mvp[4 + k] = m[4 + k] * UNIT; U.mvp[8 + k] = m[8 + k] * UNIT;
      U.mvp[12 + k] = m[k] * s[0] + m[4 + k] * s[1] + m[8 + k] * s[2] + m[12 + k];
    }
    for (let k = 0; k < 3; k++){ G.site[k] = s[k]; U.up[k] = s[k]; U.east[k] = out.east[k]; U.north[k] = out.north[k]; U.eye[k] = (out.eye[k] - s[k]) / UNIT; }
    const elev = siteLighting(frame, p.family, s, U, G, S);
    // Matrice « plan tangent » pour l'orientation : colonnes est et nord du site.
    for (let k = 0; k < 4; k++){ tangent[k] = U.mvp[k] * U.east[0] + U.mvp[4 + k] * U.east[1] + U.mvp[8 + k] * U.east[2]; tangent[4 + k] = U.mvp[k] * U.north[0] + U.mvp[4 + k] * U.north[1] + U.mvp[8 + k] * U.north[2]; tangent[12 + k] = U.mvp[12 + k]; }
    const ccw = upFacingIsCCW(tangent);
    const patchA = smooth(.05, .3, st.dive), close = st.p3;
    G.view[0] = close; G.view[1] = st.p4; G.view[2] = patchA; G.view[3] = PATCH_RADIUS;
    G.time = frame.time || 0; G.shadowQuality = frame.tier >= 2 ? 1 : .35; G.micro = frame.tier === 0 ? .25 : frame.tier === 1 ? .65 : 1;
    const au = frame.fp?.aud?.u;
    for (let k = 0; k < 4; k++){ G.audA[k] = au ? au[k] : 0; G.audB[k] = au ? au[4 + k] : 0; }
    const lx = U.light[0] * U.east[0] + U.light[1] * U.east[1] + U.light[2] * U.east[2], lz = U.light[0] * U.north[0] + U.light[1] * U.north[1] + U.light[2] * U.north[2], lh = Math.sqrt(lx * lx + lz * lz);
    G.shadow[0] = lh > 1e-4 ? -lx / lh : 0; G.shadow[1] = lh > 1e-4 ? -lz / lh : 1; G.shadow[2] = Math.min(4, lh / Math.max(elev, .06));
    const cap = au ? Math.min(.2, au[7]) : 0, pulse = 1 + Math.min(.12 * (au ? au[0] : 0) + .08 * (au ? au[4] : 0), cap);
    if (placed && lampOn && !gasMode){
      for (let k = 0; k < 3; k++) U.lamp[k] = U.east[k] * lampTmp[0] + U.up[k] * lampTmp[1] + U.north[k] * lampTmp[2];
      U.lamp[3] = 1.7 * U.night * pulse;
    } else U.lamp[3] = 0;
    U.fog[3] = close * FOG_DENSITY * Math.min(1, FOG_LAYER / Math.max(1, out.altitude));
    const grow = smooth(.12, .3, st.dive);
    U.beat[0] = tempo.phase; U.beat[1] = tempo.amp * grow; U.beat[2] = tempo.turret; U.beat[3] = grow;
    const C = out.eye, cl = Math.sqrt(C[0] * C[0] + C[1] * C[1] + C[2] * C[2]);
    const reach = Math.acos(Math.min(1, 1 / cl)) + Math.acos(Math.max(-1, Math.min(1, (C[0] * s[0] + C[1] * s[1] + C[2] * s[2]) / cl)));
    // Gazeuse : aucun sol ; la planète (fond nuageux) est toujours dessinée derrière la flotte.
    const ph = photo.on && ground.photo ? photo.maps : null, skipBase = !gasMode && patchA >= .999 && reach < .7 * PATCH_RADIUS, groundFirst = !ph && !gasMode && patchA >= .999;
    fillPack(views.pack, frame, st, G, U, planetType === 'gas', PATCH_RADIUS, audio?.signals); blitz?.pack(views.pack, G);
    let n = 0;
    guard.save(gl);
    try {
      packGpu.bind(); packGpu.upload(views.pack, frameId); guard.samplers(gl);
      if (groundFirst) n += groundPass(false, ccw, p);
      if (ph){ groundState(false, ccw); n += ground.photo.drawGround(G, ph, st.dive, gasMode); } else if (!skipBase){ guard.restore(gl); base.draw(p, frame); guard.samplers(gl); }
      if (!ph && !groundFirst && !gasMode) n += groundPass(true, ccw, p);
      if (placed && grow > 0){
        gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(ccw ? gl.CW : gl.CCW);
        n += objects.draw(U, blitz?.on ? 1 : 3);   // LOT 8 : capsules, météores et traînées du site avec le village (cachés pendant le Blitz)
      }
      if (blitz?.on) n += blitz.draw(U, G.time);   // LOT 6 : grille 7 × 5 et anneaux, après les objets opaques (profondeur lue)
      if ((ph || st.dive > .35) && skyRays(m, S)){
        gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
        n += ph ? ground.photo.drawSky(S, ph, st.dive, out.eye, G.time, gasMode) : ground.drawSky(S);
      }
      if (social) n += social.dive(U, G.time, m);   // LOT 8 : ondes de choc et de contact, puis ceinture jusqu'à la plongée 0,32 (dernière passe)
    } finally { packGpu.unbind(); guard.restore(gl); }
    drawsLast = n;
    if (frame.fp) frame.fp.draws = (frame.fp.draws || 0) + n;
  }
  const layer = {
    enabled, get lean() { return lean; },
    // Remplace createPlanetRenderer pour l'adaptateur V10 : même objet planète, dessin du pack dans la même passe.
    async wrap(context, createBase = createPlanetRenderer) {
      lean = createBase === createPlanetRenderer && await leanMode(search); photo.lean = lean; const base = lean ? createLeanRenderer() : await createBase(context, {pack: atmoFlags(search).atmo});   // V10.10.1 : chargement léger
      gl = context;
      return {
        prewarm: () => base.prewarm?.(),   // V10.4.1 : écran de chargement
        upload(w) {
          const pl = base.upload(w);
          world = w; planet = pl; planetType = w?.type ?? null; planetSeed = w?.seed ?? null; social?.world(w);
          civRules(planetType, planetSeed, civ);
          camera.reset(); placed = 0; siteKey = -1; dive = 0; DS[SP.X] = DS[SP.V] = 0; life?.reset();
          return pl;
        },
        draw(pl, frame) {
          const c = frame.cosmic;
          if (!c || !c.active || res !== 'ready' || pl !== planet || closed){ base.draw(pl, frame); if (res === 'ready' && pl === planet && !closed) social?.orbit(frame, frameId); return; }
          try { drawPasses(base, pl, frame); }
          catch (e){ fail('dessin', e); base.draw(pl, frame); }
        },
        dispose() { disposeGL(); blitz?.away(); audio?.away(); social?.away(); base.dispose(); world = planet = null; }   // repli V9 : HUD du Blitz caché, ambiance éteinte
      };
    },
    // Appelé par l'hôte après sceneFrame : décide de la plongée et, si elle a lieu, remplace la caméra orthographique.
    prepare(frame, c) {
      frameId++;
      const dt = Math.max(0, Math.min(.05, Number(c.delta) || 0));
      t0 += dt;
      if (!enabled || closed) return frame;
      const surface = SURFACE_FAMILIES.includes(c.type), close = c.tier >= 1 && (c.lod === 2 || c.lod === null);
      if (res === 'idle' && (surface || c.type === 'gas') && close && gl) startResources();
      // Géante gazeuse : flotte au-dessus des nuages, seulement si ses maquettes sont dans le tampon commun (sinon verrouillée comme au LOT 2).
      const gas = c.type === 'gas' && planetType === 'gas' && civ.orbitalCiv;
      if (gas !== gasMode){ gasMode = gas; placed = 0; siteKey = -1; camera.reset(); life?.reset(); }
      const ok = res === 'ready' && c.type === planetType && close && (gas ? fleetReady : surface && civ.surfaceCiv);
      layer.diveable = ok;
      reducedNow = !!c.reducedMotion;
      // Stade : ère V10 de la planète (ou ?cosmicStage) ; un stade de plus fait sortir du sol ses nouveaux bâtiments.
      if (forcedStage < 0){ if (placed && st.p3 > .5 && !life?.battle){ demoT += dt; if (demoT >= 7){ demoT = 0; stageWanted = stageWanted % 4 + 1; } } }
      else stageWanted = forcedStage > 0 ? forcedStage : stageOfEra(frame.fp?.era ?? 5);
      eraNow = frame.fp?.era ?? 5;
      if (placed && !gasMode && stageWanted !== stage && !life?.battle){ const prev = stage; stage = stageWanted; placeLayout(siteKey, stage > prev ? prev : 0); }
      growTick(dt);
      const go = photo.step(ok && !!ground?.photo, c, frame.light, dive, dt); camera.out.pad = photo.on ? 95 : 6;   /* V10.10 : la plongée attend les cartes photo */ const target = ok && go ? (life?.battle ? DIVE_P3 : Math.min(gasMode ? DIVE_P3 : 1, diveFromZoom(c.zoom))) : 0;   // gazeuse : pas de ras du sol ; Blitz : vue 3/4
      if (springOn){   // ressort critique : la plongée suit le pincement sans saut de vitesse, ni dépassement depuis le repos
        DS[SP.TARGET] = target; DS[SP.DT] = dt; DS[SP.OMEGA] = c.gesture ? DIVE_OMEGA : DIVE_OMEGA_FREE; springStep(DS, 0); if (photo.on) photo.pace(DS, dive, dt, !!c.gesture); if (DS[SP.X] < 0 || DS[SP.X] > 1){ DS[SP.X] = DS[SP.X] < 0 ? 0 : 1; DS[SP.V] = 0; } dive = DS[SP.X];
      } else { dive += (target - dive) * Math.min(1, dt * 7); if (Math.abs(target - dive) < 1e-4) dive = target; }
      palier = palierOf(palier, c.lod, dive);
      hideMaquettes = hideMaquettes ? dive > .06 : dive > .12;
      const mask = tickRates(clock, dt);   // cadences partagées : chaque image, 15 Hz, 2 Hz, 0,2 Hz (rôle du multi-rate-scheduler)
      audio?.music(dt, frame.fp?.aud?.u, c); social?.begin(c, lifeCtx, dt);   // LOT 7 : 4 signaux, avant le Blitz (paquet V10 à 30 %) ; LOT 8 : bascule de planète
      blitz?.step(dt, mask, ok && placed > 0, frame.fp?.aud?.u, reducedNow, lifeCtx, !!c.gesture);   // LOT 6 : Blitz (tick 15 Hz, Diorama Nord), musique à 30 %
      tempo.update(frame.fp?.aud?.u, dt, !!c.reducedMotion, t0);
      if (mask & RATE.STATISTIC){ const h = healthCtx; h.surfaceCiv = civ.surfaceCiv; h.surfaceBuildings = placed ? builtOnGround : 0; h.houses = placed ? census.houses : 0;
        h.citizens = placed ? census.citizens : 0; h.gpuBytes = layer.bytes; h.budgetBytes = packBudgetBytes(c.tier); health = assertWorldHealth(views, h); }
      st.active = false;
      basisNow = Array.isArray(c.basis) && c.basis.length === 3 ? c.basis : null;
      camIn.basis = c.basis; camIn.win = c.win; camIn.dive = ok ? dive : 0; camIn.dt = dt; camIn.gesture = !!c.gesture; camIn.reduced = !!c.reducedMotion;
      camIn.pick = pickSite; camIn.lock = life?.lock; const out = camera.update(camIn);
      blitz?.frame(gl, ok ? out : null, c, ok && !!out && placed > 0 && out.p3 > .9);   // LOT 6 : bouton, HUD, vue du pouce
      audio?.scene(mask, ok ? out : null, placed, lifeCtx, c, U);   // LOT 7 : ambiance Ocular (15 Hz recensement et voix, niveaux en tourniquet)
      social?.frame(dt, mask, ok ? out : null, ok && placed > 0, c, frame, tempo);   // LOT 8 : capsules, visiteurs, ceinture, impacts, HUD social
      if (hudOn && !thumb && social?.hudShown) thumb = createThumbHud({doc: gl?.canvas?.ownerDocument || globalThis.document});   // Phase 5
      if (thumb){ thumb.io[TH.DT] = dt; thumb.frame(!!social?.hudShown, !!life?.battle || !!social?.sheetOpen || !!c.gesture); }
      if (gaugeOn && !gauge && ok) gauge = createDiveGauge({doc: gl?.canvas?.ownerDocument || globalThis.document}); gauge?.frame(palier, gasMode, ok && !!c.gesture && !life?.battle);   // V10.4
      if (!out || !ok){ frame.cosmic = st; return frame; }
      st.active = true; st.dive = out.dive; st.p3 = out.p3; st.p4 = out.p4; st.out = out; st.hasSite = out.hasSite;
      frame.mvp = out.mvp;
      if (life && placed){   // LOT 5 : vie du village (cercles autour de l'œil), ombres des plus proches ; renvois au GPU selon le code rendu
        const code = life.frame(dt, mask, out, U.night, tempo, UNIT); G.casterCount = life.casters(G.casters, castStatic, MAX_CASTERS);
        if (code & 8) placeLayout(siteKey, 0);   // un héros émerge ou s'éteint
        else if (code & 4) objects?.setInstances(views.instPos, views.instMeta, life.count, ranges);
        else if (code & 1) objects?.updatePositions(views.instPos, views.instMeta, life.first);
      }
      const e = out.eye, l = Math.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]), k = Math.min(1, 3 / l);
      eyeShade[0] = e[0] * k; eyeShade[1] = e[1] * k; eyeShade[2] = e[2] * k;
      frame.eye = eyeShade;
      frame.cosmic = st;
      return frame;
    },
    diveable: false,
    warm() { startResources(); return closed ? 'closed' : res; }, get resState() { return closed ? 'closed' : res; },   // V10.4.1 : charge le pack à l'écran de chargement (preload-pack.mjs attend resState)
    get minZoom() { return gasMode ? GAS_PZ_MIN : DIVE_PZ_MIN; },
    get dive() { return dive; }, get covers() { return photo.on && st.active && res === 'ready' && drawsLast > 0 && Math.min(dive, st.dive) > .6; }, get photoFade() { return photo.on && st.active ? photo.fade(st.dive) : -1; }, get photoMag() { return camera.out.mag; }, get photoPin() { return photo.pin(camera.out); },
    get hidesMaquettes() { return hideMaquettes; },
    get bytes() { return (packGpu?.bytes || 0) + (objects?.bytes || 0) + (ground?.bytes || 0) + (blitz?.bytes || 0); },
    get stats() {
      return {state: closed ? 'closed' : res, palier, dive: Math.round(dive * 1000) / 1000, draws: drawsLast, bytes: layer.bytes, instances: life && placed ? life.count : placed, statics: placed, site: siteKey,
        stage: placed && !gasMode ? stage : 0, growing: growT < STAGE_GROW_SEC, gas: gasMode, fleet: fleetReady, models: table ? table.length : 0, drawnTriangles: objects?.drawnTriangles || 0, drawnModels: objects?.drawnModels || 0,
        triangles: (objects?.triangles || 0) + (ground?.triangles || 0), bpm: Math.round(tempo.bpm), health, healthText: res === 'ready' || res === 'loading' ? healthText(health) : res === 'error' ? 'pack en erreur' : 'pack éteint',
        life: life && placed ? life.stats : null, blitz: life ? life.blitzStats : null, audio: audio ? audio.stats : null, social: social ? social.stats : null, hud: thumb ? thumb.stats : null, gauge: gauge ? gauge.stats : null, spring: springOn, errors: errors.slice(0, 4)};
    },
    // LOT 6 : Blitz 60 s lancé ou quitté à l'image suivante (même chemin que les boutons du HUD).
    startBlitzBattle() { return !!blitz && blitz.request(1); }, exitBlitzBattle() { return !!blitz && blitz.request(-1); }, away() { blitz?.away(); audio?.away(); social?.away(); thumb?.wake(); gauge?.frame(palier, gasMode, false); },
    contextLost() { res = 'error'; objects = ground = packGpu = null; layer.diveable = false; dive = 0; DS[SP.X] = DS[SP.V] = 0; blitz?.contextLost(); social?.contextLost(); },
    dispose() { if (closed) return; closed = true; layer.diveable = false; blitz?.dispose(); audio?.dispose(); social?.dispose(); thumb?.dispose(); thumb = null; gauge?.dispose(); gauge = null; disposeGL(); world = planet = null; }
  };
  return layer;
}
