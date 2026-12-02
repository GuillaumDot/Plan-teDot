// Pack cosmique · LOT 2 (Claude, 02/12/2026) : couche cosmique du gros plan V10, chargée seulement sous ?world10=1&cosmic=1.
// LOT 3 : plongée sur les 6 mondes à surface (site adapté à chaque monde), maquettes du monde par rôle (foyer, atelier, monument),
// 4 stades (campement, hameau, bourg, citadelle) tirés de l'ère V10 de la planète, croissance d'un stade en 1,8 s ;
// sur la géante gazeuse, flotte au-dessus des nuages (seulement si ses maquettes existent dans le tampon commun).
// Elle enveloppe le rendu planète V10 (renderer.mjs reste intact) : même passe hors écran, même compositeur, même boucle.
// Rôle : plongée orbite (P1) → vue 3/4 (P3) → ras du sol (P4) sur une planète earth, une maison à 3 strates, un foyer de 3 habitants
// et un véhicule à 4 organes, éclairés jour et nuit, qui suivent la musique sans jamais toucher au sol.
// Aucune donnée écrite (ni sauvegarde, ni Supabase) ; tout se dérive de la graine et de la carte déjà cuite.
import {allocateViews, PACK, writePackAudio, packInstanceMeta, packPosW, civRules, seedHash, mulberry32, createRateClock, tickRates, RATE, packBudgetBytes} from './cosmic-contracts.mjs';
import {assertWorldHealth, healthText, describeShaderError} from './cosmic-guard.mjs';
import {createPackBuffer} from './cosmic-pack-gpu.mjs';
import {createInstanceRenderer, MAX_INSTANCES} from './cosmic-instances.mjs';
import {createGroundRenderer, PATCH_RADIUS, MAX_CASTERS} from './cosmic-ground.mjs';
import {createDiveCamera, diveFromZoom, palierOf, UNIT, DIVE_PZ_MIN, DIVE_PZ_TOP, DIVE_P3} from './cosmic-dive.mjs';
import {buildMegaVBO, findModel, ANIM} from './mega-vbo-factory.mjs';
import {HOUSE_LAMP} from './cosmic-meshes.mjs';
import {SLICE_LAYOUT, STAGE_SLOTS, stageOfEra, STAGE_GROW_SEC, stageSlots, FLEET_SLOTS, SURFACE_FAMILIES, cubeTexel, VILLAGE_REACH, findLand, findSite, siteRule,
  stageParam, siteFrame, slotDirection} from './cosmic-village.mjs';
import {WORLD_MODELS} from './cosmic-world-models.mjs';
import {createPlanetRenderer} from './renderer.mjs';
// Réexport : le village (stades, sites) vit dans cosmic-village.mjs ; les essais du LOT 2 l'importent toujours d'ici.
export {SLICE_LAYOUT, STAGE_SLOTS, stageOfEra, STAGE_GROW_SEC, stageSlots, FLEET_SLOTS, SURFACE_FAMILIES, cubeTexel, VILLAGE_REACH, findLand, findSite, siteRule, stageParam};
export const cosmicFlag = search => { try { return new URLSearchParams(search || '').get('cosmic') === '1'; } catch (_){ return false; } };
// Teintes d'atmosphère du moteur (tableau privé de renderer.mjs, même ordre de familles), pour le ciel et la brume.
const TINTS = [[.18, .45, 1], [.12, .65, 1], [.45, .38, .3], [1, .25, .08], [.4, .7, 1], [.9, .65, .4], [.5, .3, 1]];
const WARM = [1, .62, .32], NIGHT_SKY = [.006, .008, .016], NIGHT_ZENITH = [.0015, .0025, .007], NIGHT_HORIZON = [.008, .01, .02], BOUNCE = [.16, .17, .1], WHITE = [1, 1, 1];
const clamp01 = x => x > 0 ? (x < 1 ? x : 1) : 0;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Brume : seulement dans la couche d'air basse (80 u) ; vue de haut, le rayon n'en traverse qu'une tranche (pas de voile gris en approche).
const FOG_LAYER = 80, FOG_DENSITY = 1 / 700;
// Géante gazeuse : la plongée s'arrête à la vue 3/4 (aucun sol sous les nuages) ; plancher du zoom de l'appli correspondant.
export const GAS_PZ_MIN = DIVE_PZ_TOP * Math.pow(DIVE_PZ_MIN / DIVE_PZ_TOP, DIVE_P3);
// Fabrique du tampon commun (maquettes du LOT 2 et des 7 mondes) : Worker module (comme la cuisson V10), repli sur le fil principal.
function defaultAtlas() {
  return new Promise((resolve, reject) => {
    let worker = null;
    const local = () => { try { resolve(buildMegaVBO(WORLD_MODELS)); } catch (e){ reject(e); } };
    try { worker = new Worker(new URL('./cosmic-models-worker.mjs', import.meta.url), {type: 'module'}); }
    catch (_){ local(); return; }
    const done = () => { try { worker.terminate(); } catch (_){ /* rien */ } };
    worker.onmessage = ({data}) => { done(); if (data?.ok) resolve(data.atlas); else reject(Error(data?.error || 'maquettes indisponibles')); };
    worker.onerror = e => { done(); local(); e.preventDefault?.(); };
    worker.postMessage(1);
  });
}
export function createCosmicLayer({search = '', buildMeshes = defaultAtlas} = {}) {
  const enabled = cosmicFlag(search), forcedStage = stageParam(search);
  const views = enabled ? allocateViews() : null;
  const camera = createDiveCamera(), clock = createRateClock(), civ = {doctrine: -1, surfaceCiv: false, orbitalCiv: false};
  let gl = null, packGpu = null, objects = null, ground = null, res = 'idle', world = null, planet = null, planetType = null, planetSeed = null;
  let dive = 0, palier = 1, frameId = 0, health = 0, drawsLast = 0, placed = 0, hideMaquettes = false, siteKey = -1, closed = false;
  // LOT 3 : table des maquettes du tampon commun, stade affiché et croissance, flotte gazeuse, bâtiments au sol (verrou gazeuse).
  let table = null, fleetReady = false, gasMode = false, stage = 0, stageWanted = 1, growT = STAGE_GROW_SEC, demoT = 0, builtOnGround = 0;
  const sitePoint = [0, 0, 1];
  const rise = new Float32Array(MAX_INSTANCES), lampModel = [0, 0, 0];
  let beatPhase = 0, beatAmp = 0, lastKick = 0, kickT = -1, bpm = 96, quietT = 0, turret = 0, t0 = 0;
  const intervals = new Float32Array(8), sorted = new Float32Array(8); let nInt = 0, iInt = 0, bpmTarget = 0, lastAu = null, auB = null;
  const errors = [];
  // État partagé avec la passe (objets et tableaux réutilisés : aucune allocation par image).
  const st = {active: false, dive: 0, p3: 0, p4: 0, out: null, hasSite: false};
  const eyeShade = new Float32Array(3);
  const U = {mvp: new Float32Array(16), east: new Float32Array(3), up: new Float32Array(3), north: new Float32Array(3), eye: new Float32Array(3), light: new Float32Array(3),
    sun: new Float32Array(3), sky: new Float32Array(3), bounce: new Float32Array(3), night: 0, lamp: new Float32Array(4), fog: new Float32Array(4), beat: new Float32Array(4)};
  const G = {mvp: U.mvp, site: new Float32Array(3), east: U.east, north: U.north, light: U.light, sunRad: new Float32Array(3), eyeObj: eyeShade, eyeU: U.eye,
    tint: new Float32Array(3), shadowQuality: 1, time: 0, audA: new Float32Array(4), audB: new Float32Array(4), view: new Float32Array(4), sky: U.sky, bounce: U.bounce,
    night: 0, lamp: U.lamp, fog: U.fog, casters: new Float32Array(MAX_CASTERS * 4), casterCount: 0, shadow: new Float32Array(3), micro: 1};
  const S = {rayR: new Float32Array(3), rayU: new Float32Array(3), rayF: new Float32Array(3), up: U.up, light: U.light, zenith: new Float32Array(3), horizon: new Float32Array(3),
    sunCol: new Float32Array(3), alpha: new Float32Array(2), night: 0};
  const lampTmp = [0, 0, 0];
  function fail(where, error) {
    errors.push(typeof error === 'string' ? where + ' : ' + error : error && error.label ? error : describeShaderError(where, 'js', String(error?.message ?? error), ''));
    res = 'error'; disposeGL();
    try { console.warn('[PlanèteDot cosmique] ' + where + ' indisponible, V10 continue sans le pack :', error?.message || error); } catch (_){ /* rien */ }
  }
  function disposeGL() { objects?.dispose?.(); ground?.dispose?.(); packGpu?.dispose?.(); objects = ground = packGpu = null; }
  // Ressources GPU au premier gros plan d'une planète earth (jamais au démarrage) : bloc uniforme, programmes, maquettes.
  function startResources() {
    if (res !== 'idle' || !gl || closed) return;
    res = 'loading';
    void (async () => {
      try {
        packGpu = createPackBuffer(gl);
        const o = createInstanceRenderer(gl, packGpu);
        if (o.error){ fail('objets', o.error); return; }
        objects = o;
        const g = await createGroundRenderer(gl, packGpu);
        if (closed || res !== 'loading'){ g.dispose?.(); return; }
        if (g.error){ fail('sol', g.error); return; }
        ground = g;
        const atlas = await buildMeshes();
        if (closed || res !== 'loading') return;
        objects.upload(atlas);
        table = atlas.table;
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
    else if (!civ.surfaceCiv || !findSite(world, P, out, planetType, VILLAGE_REACH)) return -1;
    // Terrain sous chaque emplacement (règle du monde : terre ferme sur earth, pas de lave sur volcanic…), dans le repère de la caméra.
    sitePoint[0] = out[0]; sitePoint[1] = out[1]; sitePoint[2] = out[2];
    siteOk = gasMode || !basisNow ? null : siteRule(world, planetType);
    if (siteOk) siteFrame(sitePoint, basisNow, frameN, frameE);
    const lon = Math.atan2(out[2], out[0]), lat = Math.asin(Math.max(-1, Math.min(1, out[1])));
    const key = (Math.round((lon + Math.PI) * 2000) * 8192 + Math.round((lat + Math.PI / 2) * 2000)) >>> 0;
    // Climat du site (chaleur, humidité de la carte cuite) → givre, mouillé, poussière (bits réservés aux lots suivants).
    const ti = cubeTexel(out, world.size), f = Math.floor(ti / 1e8), i = ti - f * 1e8, heat = world.climate[f][i] / 255, wet = world.climate[f][i + 1] / 255;
    siteFx = (heat < .3 ? 1 : 0) | (wet > .7 ? 2 : 0) | (wet < .2 && heat > .6 ? 4 : 0);
    stage = gasMode ? 1 : stageWanted;
    placeLayout(key, 0);   // au premier regard, le village est déjà là : pas de croissance
    return key;
  }
  let siteFx = 0, basisNow = null, siteOk = null;
  const frameN = [0, 0, 0], frameE = [0, 0, 0], slotDir = [0, 0, 0];
  const items = [], order = new Int32Array(MAX_INSTANCES), baseY = new Float32Array(MAX_INSTANCES), building = new Uint8Array(MAX_INSTANCES), ranges = [];
  const isBuildingRole = r => r === 'foyer' || r === 'atelier' || r === 'monument';
  // Disposition déterministe (graine de la planète ⊕ site) : les emplacements d'un stade gardent leur place au stade suivant ;
  // ceux qui apparaissent (stade > prev, prev > 0) sortent du sol en 1,8 s. Instances regroupées par maquette (une tranche chacune).
  function placeLayout(key, prev) {
    const rnd = mulberry32(seedHash(planetSeed) ^ key), P4 = views.instPos, M = views.instMeta;
    const slots = gasMode ? FLEET_SLOTS.map(S => ({stage: 1, pose: 0, ...S})) : stageSlots(stage);
    const doctrine = Math.max(0, civ.doctrine);
    items.length = 0;
    slots.forEach((S, n) => {
      const human = S.role === 'habitant', j = human ? .15 : 0;
      const x = S.x + (rnd() - .5) * 2 * j, z = S.z + (rnd() - .5) * 2 * j;
      const yaw = S.yaw + (human ? (rnd() - .5) * .4 : 0), sc = S.scale * (human ? .97 + rnd() * .06 : 1);
      const ph = rnd() * .25, outfit = Math.floor(rnd() * 16), seed8 = Math.floor(rnd() * 256);
      const model = findModel(table, gasMode ? 'gas' : planetType, S.role);
      if (model < 0 || items.length >= MAX_INSTANCES) return;
      if (siteOk && !siteOk(slotDirection(sitePoint, frameN, frameE, x, z, slotDir))) return;   // emplacement à l'eau, sur la lave…
      items.push({n, model, x, y: S.y || 0, z, yaw, sc, ph, outfit, seed8, role: S.role, pose: S.pose || 0, stage: S.stage});
    });
    // Foyers : au moins 3 habitants par maison (garde-fou HOUSEHOLDS) ; on retire d'abord les foyers ajoutés par les stades.
    for (;;){
      const homes = items.filter(it => it.role === 'foyer').length, people = items.filter(it => it.role === 'habitant').length;
      if (!homes || people >= 3 * homes) break;
      let k = -1; items.forEach((it, j) => { if (it.role === 'foyer' && (k < 0 || it.n > items[k].n)) k = j; });
      items.splice(k, 1);
    }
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
      P4[k * 4 + 3] = packPosW(it.sc, it.yaw, it.role === 'habitant' || gasMode ? it.ph : 0);
      const roof = doctrine === 0 ? 2 : it.outfit % 3;
      M[k] = it.role === 'habitant' ? packInstanceMeta(8, it.outfit, siteFx, doctrine, 0, it.pose, 1, 0, it.seed8)
        : building[k] ? packInstanceMeta(it.role === 'foyer' ? 1 : it.role === 'atelier' ? 2 : 3, roof, siteFx, doctrine, 0, 0, 2, 0, it.seed8)
        : packInstanceMeta(12, it.outfit & 3, siteFx, doctrine, 0, 0, 3, 0, it.seed8);
      if (building[k]) buildings++; if (it.role === 'foyer') houses++; if (it.role === 'habitant') citizens++;
      if (it.role === 'foyer' && it.stage === 1 && mainK < 0) mainK = k;
      order[k] = it.n;
    });
    objects?.setInstances(P4, M, items.length, ranges);
    placed = items.length; siteKey = key; builtOnGround = gasMode ? 0 : buildings; census.houses = houses; census.citizens = citizens;
    growT = prev > 0 && !reducedNow ? 0 : STAGE_GROW_SEC;
    // Ombres portées (repère du site) : la tranche d'abord (ordre des emplacements), puis le monument ; aucune pour la flotte.
    G.casterCount = 0;
    if (!gasMode) [...items.keys()].sort((a, b) => items[a].n - items[b].n).forEach(k => {
      const it = items[k]; if (G.casterCount >= MAX_CASTERS || !(it.stage === 1 || it.role === 'monument')) return;
      const t = table[it.model], c = G.casterCount * 4;
      G.casters[c] = it.x; G.casters[c + 1] = it.z; G.casters[c + 2] = .45 * ((t.max[0] - t.min[0]) + (t.max[2] - t.min[2])) / 2 * it.sc; G.casters[c + 3] = t.max[1] * it.sc;
      G.casterCount++;
    });
    // Lanterne près de la porte du foyer principal (celle de la maison du LOT 2, sinon devant la porte de la maquette du monde).
    lampOn = false;
    if (mainK >= 0){
      const it = items[mainK], t = table[it.model], Lm = t.key === 'maison' ? HOUSE_LAMP : [0, Math.min(2.1, .45 * t.max[1]), t.max[2] + .3];
      const c = Math.cos(it.yaw), sn = Math.sin(it.yaw), x = Lm[0] * it.sc, z = Lm[2] * it.sc;
      lampTmp[0] = it.x + c * x + sn * z; lampTmp[1] = Lm[1] * it.sc + .05; lampTmp[2] = it.z - sn * x + c * z; lampOn = true;
    }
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
  // Tempo des habitants : intervalles entre kicks (médiane), ramené entre 70 et 135 BPM ; sans musique, battement lent à 0,15 Hz.
  function beat(aud, dt, reduced, time) {
    const kick = aud ? aud[4] : 0, level = aud ? aud[3] : 0;
    if (kick > .55 && lastKick <= .35){
      if (kickT >= 0){ const iv = time - kickT; if (iv > .22 && iv < 1.6){ intervals[iInt] = iv; iInt = (iInt + 1) % 8; nInt = Math.min(8, nInt + 1);
        // médiane des derniers intervalles (au plus 8), seulement à chaque nouveau kick
        if (nInt >= 3){ sorted.set(intervals.subarray(0, nInt)); const v = sorted.subarray(0, nInt).sort(); let b = 60 / v[nInt >> 1]; while (b > 135) b /= 2; while (b < 70) b *= 2; bpmTarget = b; } } }
      kickT = time;
    }
    lastKick = kick;
    if (bpmTarget > 0) bpm += (bpmTarget - bpm) * Math.min(1, dt * 1.5);
    quietT = level > .02 ? 0 : quietT + dt;
    const playing = quietT < 1.2, rate = playing ? bpm / 60 : .15;
    beatPhase = (beatPhase + dt * rate) % 1024;
    const target = reduced ? 0 : playing ? .35 + .65 * Math.min(1, 1.2 * (aud ? aud[0] : 0) + .5 * kick) : .22;
    beatAmp += (target - beatAmp) * Math.min(1, dt * 6);
    if (!reduced) turret = (turret + dt * .35) % (2 * Math.PI);
  }
  // Ciel, soleil, brume et lanterne pour l'heure du site (le soleil suit la rotation de la planète).
  function lighting(frame, family, siteUp) {
    const L = frame.light, ll = Math.hypot(L[0], L[1], L[2]) || 1;
    U.light[0] = L[0] / ll; U.light[1] = L[1] / ll; U.light[2] = L[2] / ll;
    const elev = U.light[0] * siteUp[0] + U.light[1] * siteUp[1] + U.light[2] * siteUp[2];
    const day = smooth(-.08, .12, elev), night = 1 - smooth(-.15, .05, elev), dusk = Math.exp(-(((elev - .02) / .12) ** 2));
    const si = Math.max(0, Math.min(3, Number.isFinite(frame.sunIntensity) ? frame.sunIntensity : 1));
    const sc = frame.sunColor?.length === 3 ? frame.sunColor : WHITE, t = TINTS[family] || TINTS[0];
    for (let k = 0; k < 3; k++){
      const s = Math.max(0, Math.min(2, sc[k])) * si, warm = WARM[k];
      G.sunRad[k] = s; U.sun[k] = s * day * (1 - .35 * dusk + .35 * dusk * warm);
      U.sky[k] = (t[k] * .16 + .035) * day + NIGHT_SKY[k] * night + .05 * dusk * warm;
      U.bounce[k] = BOUNCE[k] * s * Math.max(0, elev) * .6;
      S.zenith[k] = (t[k] * .32 + .015) * day + NIGHT_ZENITH[k] * night;
      S.horizon[k] = (t[k] * .22 + .26) * day + NIGHT_HORIZON[k] * night + .25 * dusk * warm;
      S.sunCol[k] = s * (1 - .5 * dusk + .5 * dusk * warm);
      G.tint[k] = t[k];
      U.fog[k] = S.horizon[k] * .9;
    }
    U.night = night; S.night = night; G.night = night;
    S.alpha[0] = 1; S.alpha[1] = .35;
    return elev;
  }
  // Rayons du ciel tirés de la matrice finale (fenêtre comprise) : inverse 3×3 des lignes x, y, w de la projection.
  function skyRays(m) {
    const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[3], h = m[7], i = m[11];
    const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
    if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return false;
    const k = 1 / det;
    // colonnes de l'inverse
    S.rayR[0] = A * k; S.rayR[1] = B * k; S.rayR[2] = C * k;
    S.rayU[0] = -(b * i - c * h) * k; S.rayU[1] = (a * i - c * g) * k; S.rayU[2] = -(a * h - b * g) * k;
    S.rayF[0] = (b * f - c * e) * k; S.rayF[1] = -(a * f - c * d) * k; S.rayF[2] = (a * e - b * d) * k;
    return true;
  }
  function fillPack(frame, tier) {
    const p = views.pack, au = frame.fp?.aud?.u;
    p.fill(0);
    p[PACK.CAMERA * 4] = 1 - st.dive; p[PACK.CAMERA * 4 + 1] = st.p3; p[PACK.CAMERA * 4 + 2] = st.p4;
    const s = G.site;
    p[PACK.FOCUS * 4] = Math.atan2(s[2], s[0]); p[PACK.FOCUS * 4 + 1] = Math.asin(Math.max(-1, Math.min(1, s[1]))); p[PACK.FOCUS * 4 + 2] = PATCH_RADIUS; p[PACK.FOCUS * 4 + 3] = G.view[2];
    if (au){ if (au !== lastAu){ lastAu = au; auB = au.subarray(4); } writePackAudio(p, au, auB); }
    p[PACK.QUALITY * 4] = tier; p[PACK.QUALITY * 4 + 1] = 1; p[PACK.QUALITY * 4 + 3] = (frame.time || 0) % 3600;
    p[PACK.ARBITER * 4] = 1;
    p[PACK.CLIMATE * 4] = s[1] >= 0 ? 1 : -1; p[PACK.CLIMATE * 4 + 3] = au ? au[7] : 0;
    p[PACK.BODY * 4] = planetType === 'gas' ? 1 : 0;
    p[PACK.CLOUD_CONE * 4] = s[0]; p[PACK.CLOUD_CONE * 4 + 1] = s[1]; p[PACK.CLOUD_CONE * 4 + 2] = s[2]; p[PACK.CLOUD_CONE * 4 + 3] = PATCH_RADIUS;
    p[PACK.AMBIENT * 4] = U.bounce[0]; p[PACK.AMBIENT * 4 + 1] = U.bounce[1]; p[PACK.AMBIENT * 4 + 2] = U.bounce[2]; p[PACK.AMBIENT * 4 + 3] = U.night;
  }
  // État WebGL des passes du pack : relevé une seule fois par image (les requêtes d'état coûtent cher sur iPhone), remis tel quel
  // avant le dessin planète du moteur et à la fin : le compositeur et le moteur V10 ne voient aucune différence.
  const SV = {program: null, vao: null, array: null, unit: 0, blend: false, cull: false, depth: false, depthMask: true, depthFunc: 0, front: 0, cullMode: 0,
    srcRGB: 0, dstRGB: 0, srcA: 0, dstA: 0, eqRGB: 0, eqA: 0, tex: new Array(15).fill(null)};
  const UNITS = 5;
  function saveState() {
    SV.program = gl.getParameter(gl.CURRENT_PROGRAM); SV.vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING); SV.array = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    SV.unit = gl.getParameter(gl.ACTIVE_TEXTURE); SV.blend = gl.isEnabled(gl.BLEND); SV.cull = gl.isEnabled(gl.CULL_FACE); SV.depth = gl.isEnabled(gl.DEPTH_TEST);
    SV.depthMask = gl.getParameter(gl.DEPTH_WRITEMASK); SV.depthFunc = gl.getParameter(gl.DEPTH_FUNC); SV.front = gl.getParameter(gl.FRONT_FACE); SV.cullMode = gl.getParameter(gl.CULL_FACE_MODE);
    SV.srcRGB = gl.getParameter(gl.BLEND_SRC_RGB); SV.dstRGB = gl.getParameter(gl.BLEND_DST_RGB); SV.srcA = gl.getParameter(gl.BLEND_SRC_ALPHA); SV.dstA = gl.getParameter(gl.BLEND_DST_ALPHA);
    SV.eqRGB = gl.getParameter(gl.BLEND_EQUATION_RGB); SV.eqA = gl.getParameter(gl.BLEND_EQUATION_ALPHA);
    for (let i = 0; i < UNITS; i++){ gl.activeTexture(gl.TEXTURE0 + i); SV.tex[i * 3] = gl.getParameter(gl.TEXTURE_BINDING_2D); SV.tex[i * 3 + 1] = gl.getParameter(gl.TEXTURE_BINDING_CUBE_MAP); SV.tex[i * 3 + 2] = gl.getParameter(gl.SAMPLER_BINDING); }
  }
  function restoreState() {
    for (let i = 0; i < UNITS; i++){ gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, SV.tex[i * 3]); gl.bindTexture(gl.TEXTURE_CUBE_MAP, SV.tex[i * 3 + 1]); gl.bindSampler(i, SV.tex[i * 3 + 2]); }
    gl.activeTexture(SV.unit); gl.useProgram(SV.program); gl.bindVertexArray(SV.vao); gl.bindBuffer(gl.ARRAY_BUFFER, SV.array);
    SV.blend ? gl.enable(gl.BLEND) : gl.disable(gl.BLEND); SV.cull ? gl.enable(gl.CULL_FACE) : gl.disable(gl.CULL_FACE); SV.depth ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST);
    gl.depthMask(SV.depthMask); gl.depthFunc(SV.depthFunc); gl.frontFace(SV.front); gl.cullFace(SV.cullMode);
    gl.blendFuncSeparate(SV.srcRGB, SV.dstRGB, SV.srcA, SV.dstA); gl.blendEquationSeparate(SV.eqRGB, SV.eqA);
  }
  // Les passes du pack lisent leurs textures sans objet échantillonneur (ceux de l'appli ou du moteur ne s'appliquent pas).
  function packSamplers() { for (let i = 0; i < UNITS; i++) gl.bindSampler(i, null); }
  // Orientation à l'écran d'un triangle tourné vers le haut au site : fixe la face avant (le repère historique peut être miroir).
  function upFacingIsCCW(m) {
    // trois points du sol : le site, 1 u à l'est, 1 u au nord (colonnes 0 et 1 de m = est et nord, colonne 3 = site)
    const aw = m[15], ax = m[12] / aw, ay = m[13] / aw;
    const bw = m[3] + m[15], bx = (m[0] + m[12]) / bw - ax, by = (m[1] + m[13]) / bw - ay;
    const cw = m[7] + m[15], cx = (m[4] + m[12]) / cw - ax, cy = (m[5] + m[13]) / cw - ay;
    return bx * cy - by * cx > 0;
  }
  const tangent = new Float32Array(16);
  function drawPasses(base, p, frame) {
    const out = st.out, m = frame.mvp, s = out.site;
    // Matrice du site : axes de la planète, origine au site, unité u (précision float32 gardée au ras du sol).
    for (let k = 0; k < 4; k++){
      U.mvp[k] = m[k] * UNIT; U.mvp[4 + k] = m[4 + k] * UNIT; U.mvp[8 + k] = m[8 + k] * UNIT;
      U.mvp[12 + k] = m[k] * s[0] + m[4 + k] * s[1] + m[8 + k] * s[2] + m[12 + k];
    }
    for (let k = 0; k < 3; k++){ G.site[k] = s[k]; U.up[k] = s[k]; U.east[k] = out.east[k]; U.north[k] = out.north[k]; U.eye[k] = (out.eye[k] - s[k]) / UNIT; }
    const elev = lighting(frame, p.family, s);
    // Matrice « plan tangent » pour l'orientation : colonnes est et nord du site.
    for (let k = 0; k < 4; k++){ tangent[k] = U.mvp[k] * U.east[0] + U.mvp[4 + k] * U.east[1] + U.mvp[8 + k] * U.east[2]; tangent[4 + k] = U.mvp[k] * U.north[0] + U.mvp[4 + k] * U.north[1] + U.mvp[8 + k] * U.north[2]; tangent[12 + k] = U.mvp[12 + k]; }
    const ccw = upFacingIsCCW(tangent);
    const patchA = smooth(.05, .3, st.dive), close = st.p3;
    G.view[0] = close; G.view[1] = st.p4; G.view[2] = patchA; G.view[3] = PATCH_RADIUS;
    G.time = frame.time || 0; G.shadowQuality = frame.tier >= 2 ? 1 : .35; G.micro = frame.tier === 0 ? .25 : frame.tier === 1 ? .65 : 1;
    const au = frame.fp?.aud?.u;
    for (let k = 0; k < 4; k++){ G.audA[k] = au ? au[k] : 0; G.audB[k] = au ? au[4 + k] : 0; }
    const lx = U.light[0] * U.east[0] + U.light[1] * U.east[1] + U.light[2] * U.east[2], lz = U.light[0] * U.north[0] + U.light[1] * U.north[1] + U.light[2] * U.north[2], lh = Math.hypot(lx, lz);
    G.shadow[0] = lh > 1e-4 ? -lx / lh : 0; G.shadow[1] = lh > 1e-4 ? -lz / lh : 1; G.shadow[2] = Math.min(4, lh / Math.max(elev, .06));
    const cap = au ? Math.min(.2, au[7]) : 0, pulse = 1 + Math.min(.12 * (au ? au[0] : 0) + .08 * (au ? au[4] : 0), cap);
    if (placed && lampOn && !gasMode){
      for (let k = 0; k < 3; k++) U.lamp[k] = U.east[k] * lampTmp[0] + U.up[k] * lampTmp[1] + U.north[k] * lampTmp[2];
      U.lamp[3] = 1.7 * U.night * pulse;
    } else U.lamp[3] = 0;
    U.fog[3] = close * FOG_DENSITY * Math.min(1, FOG_LAYER / Math.max(1, out.altitude));
    const grow = smooth(.12, .3, st.dive);
    U.beat[0] = beatPhase; U.beat[1] = beatAmp * grow; U.beat[2] = turret; U.beat[3] = grow;
    const C = out.eye, cl = Math.hypot(C[0], C[1], C[2]);
    const reach = Math.acos(Math.min(1, 1 / cl)) + Math.acos(Math.max(-1, Math.min(1, (C[0] * s[0] + C[1] * s[1] + C[2] * s[2]) / cl)));
    // Gazeuse : aucun sol ; la planète (fond nuageux) est toujours dessinée derrière la flotte.
    const skipBase = !gasMode && patchA >= .999 && reach < .7 * PATCH_RADIUS, groundFirst = !gasMode && patchA >= .999;
    fillPack(frame, frame.tier);
    let n = 0;
    const groundPass = blended => {
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(ccw ? gl.CCW : gl.CW);
      if (blended){ gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
      n += ground.drawGround(G, p);
    };
    saveState();
    try {
      packGpu.bind(); packGpu.upload(views.pack, frameId); packSamplers();
      if (groundFirst) groundPass(false);
      if (!skipBase){ restoreState(); base.draw(p, frame); packSamplers(); }
      if (!groundFirst && !gasMode) groundPass(true);
      if (placed && grow > 0){
        gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(ccw ? gl.CW : gl.CCW);
        n += objects.draw(U);
      }
      if (st.dive > .35 && skyRays(m)){
        gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
        n += ground.drawSky(S);
      }
    } finally { packGpu.unbind(); restoreState(); }
    drawsLast = n;
    if (frame.fp) frame.fp.draws = (frame.fp.draws || 0) + n;
  }
  const layer = {
    enabled,
    // Remplace createPlanetRenderer pour l'adaptateur V10 : même objet planète, dessin du pack dans la même passe.
    async wrap(context, createBase = createPlanetRenderer) {
      const base = await createBase(context);
      gl = context;
      return {
        upload(w) {
          const pl = base.upload(w);
          world = w; planet = pl; planetType = w?.type ?? null; planetSeed = w?.seed ?? null;
          civRules(planetType, planetSeed, civ);
          camera.reset(); placed = 0; siteKey = -1; dive = 0;
          return pl;
        },
        draw(pl, frame) {
          const c = frame.cosmic;
          if (!c || !c.active || res !== 'ready' || pl !== planet || closed){ base.draw(pl, frame); return; }
          try { drawPasses(base, pl, frame); }
          catch (e){ fail('dessin', e); base.draw(pl, frame); }
        },
        dispose() { disposeGL(); base.dispose(); world = planet = null; }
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
      if (gas !== gasMode){ gasMode = gas; placed = 0; siteKey = -1; camera.reset(); }
      const ok = res === 'ready' && c.type === planetType && close && (gas ? fleetReady : surface && civ.surfaceCiv);
      layer.diveable = ok;
      reducedNow = !!c.reducedMotion;
      // Stade : ère V10 de la planète (ou ?cosmicStage) ; un stade de plus fait sortir du sol ses nouveaux bâtiments.
      if (forcedStage < 0){ if (placed && st.p3 > .5){ demoT += dt; if (demoT >= 7){ demoT = 0; stageWanted = stageWanted % 4 + 1; } } }
      else stageWanted = forcedStage > 0 ? forcedStage : stageOfEra(frame.fp?.era ?? 5);
      if (placed && !gasMode && stageWanted !== stage){ const prev = stage; stage = stageWanted; placeLayout(siteKey, stage > prev ? prev : 0); }
      growTick(dt);
      const target = ok ? Math.min(gasMode ? DIVE_P3 : 1, diveFromZoom(c.zoom)) : 0;   // gazeuse : pas de ras du sol
      dive += (target - dive) * Math.min(1, dt * 7); if (Math.abs(target - dive) < 1e-4) dive = target;
      palier = palierOf(palier, c.lod, dive);
      hideMaquettes = hideMaquettes ? dive > .06 : dive > .12;
      beat(frame.fp?.aud?.u, dt, !!c.reducedMotion, t0);
      if (tickRates(clock, dt) & RATE.STATISTIC) health = assertWorldHealth(views, {surfaceCiv: civ.surfaceCiv, surfaceBuildings: placed ? builtOnGround : 0,
        houses: placed ? census.houses : 0, citizens: placed ? census.citizens : 0, gpuBytes: layer.bytes, budgetBytes: packBudgetBytes(c.tier)});
      st.active = false;
      basisNow = Array.isArray(c.basis) && c.basis.length === 3 ? c.basis : null;
      const out = camera.update({basis: c.basis, win: c.win, dive: ok ? dive : 0, dt, gesture: !!c.gesture, reduced: !!c.reducedMotion, pick: pickSite});
      if (!out || !ok){ frame.cosmic = st; return frame; }
      st.active = true; st.dive = out.dive; st.p3 = out.p3; st.p4 = out.p4; st.out = out; st.hasSite = out.hasSite;
      frame.mvp = out.mvp;
      const e = out.eye, l = Math.hypot(e[0], e[1], e[2]), k = Math.min(1, 3 / l);
      eyeShade[0] = e[0] * k; eyeShade[1] = e[1] * k; eyeShade[2] = e[2] * k;
      frame.eye = eyeShade;
      frame.cosmic = st;
      return frame;
    },
    diveable: false,
    get minZoom() { return gasMode ? GAS_PZ_MIN : DIVE_PZ_MIN; },
    get dive() { return dive; },
    get hidesMaquettes() { return hideMaquettes; },
    get bytes() { return (packGpu?.bytes || 0) + (objects?.bytes || 0) + (ground?.bytes || 0); },
    get stats() {
      return {state: closed ? 'closed' : res, palier, dive: Math.round(dive * 1000) / 1000, draws: drawsLast, bytes: layer.bytes, instances: placed, site: siteKey,
        stage: placed && !gasMode ? stage : 0, growing: growT < STAGE_GROW_SEC, gas: gasMode, fleet: fleetReady, models: table ? table.length : 0, drawnTriangles: objects?.drawnTriangles || 0, drawnModels: objects?.drawnModels || 0,
        triangles: (objects?.triangles || 0) + (ground?.triangles || 0), bpm: Math.round(bpm), health, healthText: res === 'ready' || res === 'loading' ? healthText(health) : res === 'error' ? 'pack en erreur' : 'pack éteint',
        errors: errors.slice(0, 4)};
    },
    contextLost() { res = 'error'; objects = ground = packGpu = null; layer.diveable = false; dive = 0; },
    dispose() { if (closed) return; closed = true; layer.diveable = false; disposeGL(); world = planet = null; }
  };
  return layer;
}
