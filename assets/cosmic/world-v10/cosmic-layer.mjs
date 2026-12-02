// Pack cosmique · LOT 2 (Claude, 02/12/2026) : couche cosmique du gros plan V10, chargée seulement sous ?world10=1&cosmic=1.
// Elle enveloppe le rendu planète V10 (renderer.mjs reste intact) : même passe hors écran, même compositeur, même boucle.
// Rôle : plongée orbite (P1) → vue 3/4 (P3) → ras du sol (P4) sur une planète earth, une maison à 3 strates, un foyer de 3 habitants
// et un véhicule à 4 organes, éclairés jour et nuit, qui suivent la musique sans jamais toucher au sol.
// Aucune donnée écrite (ni sauvegarde, ni Supabase) ; tout se dérive de la graine et de la carte déjà cuite.
import {allocateViews, PACK, writePackAudio, packInstanceMeta, packPosW, civRules, seedHash, mulberry32, createRateClock, tickRates, RATE, packBudgetBytes} from './cosmic-contracts.mjs';
import {assertWorldHealth, healthText, describeShaderError} from './cosmic-guard.mjs';
import {createPackBuffer} from './cosmic-pack-gpu.mjs';
import {createInstanceRenderer, lampPosition, SLICE_INSTANCES} from './cosmic-instances.mjs';
import {createGroundRenderer, PATCH_RADIUS, MAX_CASTERS} from './cosmic-ground.mjs';
import {createDiveCamera, diveFromZoom, palierOf, UNIT, DIVE_PZ_MIN} from './cosmic-dive.mjs';
import {sliceMeshes} from './cosmic-meshes.mjs';
import {createPlanetRenderer} from './renderer.mjs';
export const cosmicFlag = search => { try { return new URLSearchParams(search || '').get('cosmic') === '1'; } catch (_){ return false; } };
// Teintes d'atmosphère du moteur (tableau privé de renderer.mjs, même ordre de familles), pour le ciel et la brume.
const TINTS = [[.18, .45, 1], [.12, .65, 1], [.45, .38, .3], [1, .25, .08], [.4, .7, 1], [.9, .65, .4], [.5, .3, 1]];
const WARM = [1, .62, .32], NIGHT_SKY = [.006, .008, .016], NIGHT_ZENITH = [.0015, .0025, .007], NIGHT_HORIZON = [.008, .01, .02], BOUNCE = [.16, .17, .1], WHITE = [1, 1, 1];
const clamp01 = x => x > 0 ? (x < 1 ? x : 1) : 0;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Disposition de la tranche (repère du site : x est, z nord, en u ; cap 0 = façade vers le nord) : la maison face au foyer,
// le véhicule garé de trois quarts entre le foyer et la maison. Le « nord » est le haut de l'écran au début de la plongée :
// la vue au ras du sol regarde la maison. Tout tient dans ±2,6 u de large, la largeur visible d'un téléphone en portrait.
export const SLICE_LAYOUT = Object.freeze([
  Object.freeze({kind: 0, x: -.4, z: 4.3, yaw: Math.PI, scale: 1, pose: 0}),
  Object.freeze({kind: 1, x: -1.15, z: .35, yaw: Math.PI - .35, scale: 1, pose: 0}),
  Object.freeze({kind: 1, x: .3, z: .05, yaw: Math.PI + .45, scale: .96, pose: 1}),
  Object.freeze({kind: 1, x: -.45, z: -.55, yaw: Math.PI + .1, scale: .62, pose: 2}),
  Object.freeze({kind: 2, x: 1.55, z: 1.95, yaw: -2.45, scale: 1, pose: 0})
]);
// Brume : seulement dans la couche d'air basse (80 u) ; vue de haut, le rayon n'en traverse qu'une tranche (pas de voile gris en approche).
const FOG_LAYER = 80, FOG_DENSITY = 1 / 700;
// Ombres portées (rayon au sol, hauteur) par maquette.
const CASTER = Object.freeze([[2.35, 6.0], [.22, 1.0], [1.0, 2.2]]);
// Carte cube cuite (faces +X,-X,+Y,-Y,+Z,-Z, comme bake.mjs) : texel sous une direction.
export function cubeTexel(d, size) {
  const x = d[0], y = d[1], z = d[2], ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let f, u, v;
  if (ax >= ay && ax >= az){ if (x > 0){ f = 0; u = -z / ax; v = -y / ax; } else { f = 1; u = z / ax; v = -y / ax; } }
  else if (ay >= az){ if (y > 0){ f = 2; u = x / ay; v = z / ay; } else { f = 3; u = x / ay; v = -z / ay; } }
  else if (z > 0){ f = 4; u = x / az; v = -y / az; } else { f = 5; u = -x / az; v = -y / az; }
  const px = Math.min(size - 1, Math.max(0, Math.floor((u + 1) / 2 * size))), py = Math.min(size - 1, Math.max(0, Math.floor((v + 1) / 2 * size)));
  return f * 1e8 + 4 * (py * size + px);
}
const isLandAt = (world, d) => {
  const t = cubeTexel(d, world.size), f = Math.floor(t / 1e8), i = t - f * 1e8, a = world.terrain[f];
  return a[i + 1] < 90 && a[i + 2] < 140;
};
// Site de la plongée : la terre ferme la plus proche du point visé (à l'intérieur des côtes, jusqu'à 0,3 rad), sinon aucun foyer.
export function findLand(world, P, out) {
  if (!world?.terrain?.length || !(world.size > 0)) return false;
  const t = [0, 0, 0], b = [0, 0, 0], q = [0, 0, 0];
  const ax = Math.abs(P[1]) < .9 ? [0, 1, 0] : [1, 0, 0];
  t[0] = ax[1] * P[2] - ax[2] * P[1]; t[1] = ax[2] * P[0] - ax[0] * P[2]; t[2] = ax[0] * P[1] - ax[1] * P[0];
  let l = Math.hypot(t[0], t[1], t[2]); t[0] /= l; t[1] /= l; t[2] /= l;
  b[0] = P[1] * t[2] - P[2] * t[1]; b[1] = P[2] * t[0] - P[0] * t[2]; b[2] = P[0] * t[1] - P[1] * t[0];
  const at = (rho, a, o) => { const c = Math.cos(rho), s = Math.sin(rho), ca = Math.cos(a), sa = Math.sin(a);
    for (let k = 0; k < 3; k++) o[k] = P[k] * c + (t[k] * ca + b[k] * sa) * s; l = Math.hypot(o[0], o[1], o[2]); o[0] /= l; o[1] /= l; o[2] /= l; return o; };
  const inland = d => { if (!isLandAt(world, d)) return false; let n = 0; const e = [0, 0, 0];
    // six voisins à 0,02 rad (≈ 12 u) : au moins cinq à terre, sinon la côte passerait sous la maison
    const c0 = d; for (let k = 0; k < 6; k++){ const a = k * Math.PI / 3; const tt = [0, 0, 0];
      const ca = Math.cos(a), sa = Math.sin(a); for (let j = 0; j < 3; j++) tt[j] = t[j] * ca + b[j] * sa;
      for (let j = 0; j < 3; j++) e[j] = c0[j] * Math.cos(.02) + tt[j] * Math.sin(.02); if (isLandAt(world, e)) n++; }
    return n >= 5; };
  if (inland(P)){ out[0] = P[0]; out[1] = P[1]; out[2] = P[2]; return true; }
  for (let ring = 1; ring <= 30; ring++) for (let k = 0; k < 24; k++){
    at(ring * .01, (k + (ring & 1) * .5) * Math.PI / 12, q);
    if (inland(q)){ out[0] = q[0]; out[1] = q[1]; out[2] = q[2]; return true; }
  }
  return false;
}
// Constructeur de maquettes : Worker module (comme la cuisson V10), repli sur le fil principal.
function defaultMeshes() {
  return new Promise((resolve, reject) => {
    let worker = null;
    try { worker = new Worker(new URL('./cosmic-mesh-worker.mjs', import.meta.url), {type: 'module'}); }
    catch (_){ try { resolve(sliceMeshes()); } catch (e){ reject(e); } return; }
    const done = () => { try { worker.terminate(); } catch (_){ /* rien */ } };
    worker.onmessage = ({data}) => { done(); if (data?.ok) resolve(data.meshes); else reject(Error(data?.error || 'maquettes indisponibles')); };
    worker.onerror = e => { done(); try { resolve(sliceMeshes()); } catch (err){ reject(err); } e.preventDefault?.(); };
    worker.postMessage(1);
  });
}
export function createCosmicLayer({search = '', buildMeshes = defaultMeshes} = {}) {
  const enabled = cosmicFlag(search);
  const views = enabled ? allocateViews() : null;
  const camera = createDiveCamera(), clock = createRateClock(), civ = {doctrine: -1, surfaceCiv: false, orbitalCiv: false};
  let gl = null, packGpu = null, objects = null, ground = null, res = 'idle', world = null, planet = null, planetType = null, planetSeed = null;
  let dive = 0, palier = 1, frameId = 0, health = 0, drawsLast = 0, placed = 0, hideMaquettes = false, siteKey = -1, closed = false;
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
  const lampTmp = [0, 0, 0], inst = {x: 0, z: 0, yaw: 0, scale: 1};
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
        const meshes = await buildMeshes();
        if (closed || res !== 'loading') return;
        objects.upload(meshes);
        res = 'ready';
      } catch (e){ if (!closed) fail('chargement', e); }
    })();
  }
  // Choix du site au début de la plongée (appelé par la caméra) et placement des 5 instances dans les vues partagées.
  function pickSite(P, out) {
    placed = 0; siteKey = -1;
    if (!views || !world || !civ.surfaceCiv) return -1;
    if (!findLand(world, P, out)) return -1;
    const lon = Math.atan2(out[2], out[0]), lat = Math.asin(Math.max(-1, Math.min(1, out[1])));
    const key = (Math.round((lon + Math.PI) * 2000) * 8192 + Math.round((lat + Math.PI / 2) * 2000)) >>> 0;
    const rnd = mulberry32(seedHash(planetSeed) ^ key);
    // Climat du site (chaleur, humidité de la carte cuite) → givre, mouillé, poussière (bits réservés aux lots suivants).
    const ti = cubeTexel(out, world.size), f = Math.floor(ti / 1e8), i = ti - f * 1e8, heat = world.climate[f][i] / 255, wet = world.climate[f][i + 1] / 255;
    const fx = (heat < .3 ? 1 : 0) | (wet > .7 ? 2 : 0) | (wet < .2 && heat > .6 ? 4 : 0);
    const doctrine = Math.max(0, civ.doctrine), roof = doctrine === 0 ? 2 : 0, P4 = views.instPos, M = views.instMeta;
    SLICE_LAYOUT.forEach((L, k) => {
      const j = L.kind === 1 ? .15 : 0, x = L.x + (rnd() - .5) * 2 * j, z = L.z + (rnd() - .5) * 2 * j;
      const yaw = L.yaw + (L.kind === 1 ? (rnd() - .5) * .4 : 0), sc = L.scale * (L.kind === 1 ? .97 + rnd() * .06 : 1);
      P4[k * 4] = x; P4[k * 4 + 1] = 0; P4[k * 4 + 2] = z; P4[k * 4 + 3] = packPosW(sc, yaw, L.kind === 1 ? rnd() * .25 : 0);
      const seed8 = Math.floor(rnd() * 256);
      M[k] = L.kind === 0 ? packInstanceMeta(1, roof, fx, doctrine, 0, 0, 2, 0, seed8)
        : L.kind === 1 ? packInstanceMeta(8, Math.floor(rnd() * 16), fx, doctrine, 0, L.pose, 1, 0, seed8)
        : packInstanceMeta(12, Math.floor(rnd() * 4), fx, doctrine, 0, 0, 3, 0, seed8);
    });
    objects?.setInstances(P4, M, SLICE_INSTANCES);
    placed = SLICE_INSTANCES; siteKey = key;
    // Ombres portées et lanterne : repère du site, calculés une fois par site.
    G.casterCount = 0;
    SLICE_LAYOUT.forEach((L, k) => { if (G.casterCount >= MAX_CASTERS) return; const c = G.casterCount * 4, sc = L.kind === 1 ? L.scale : 1;
      G.casters[c] = P4[k * 4]; G.casters[c + 1] = P4[k * 4 + 2]; G.casters[c + 2] = CASTER[L.kind][0] * sc; G.casters[c + 3] = CASTER[L.kind][1] * sc; G.casterCount++; });
    inst.x = P4[0]; inst.z = P4[2]; inst.yaw = SLICE_LAYOUT[0].yaw; inst.scale = 1;
    lampPosition(inst, lampTmp);
    return key;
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
    if (placed){
      for (let k = 0; k < 3; k++) U.lamp[k] = U.east[k] * lampTmp[0] + U.up[k] * lampTmp[1] + U.north[k] * lampTmp[2];
      U.lamp[3] = 1.7 * U.night * pulse;
    } else U.lamp[3] = 0;
    U.fog[3] = close * FOG_DENSITY * Math.min(1, FOG_LAYER / Math.max(1, out.altitude));
    const grow = smooth(.12, .3, st.dive);
    U.beat[0] = beatPhase; U.beat[1] = beatAmp * grow; U.beat[2] = turret; U.beat[3] = grow;
    const C = out.eye, cl = Math.hypot(C[0], C[1], C[2]);
    const reach = Math.acos(Math.min(1, 1 / cl)) + Math.acos(Math.max(-1, Math.min(1, (C[0] * s[0] + C[1] * s[1] + C[2] * s[2]) / cl)));
    const skipBase = patchA >= .999 && reach < .7 * PATCH_RADIUS, groundFirst = patchA >= .999;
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
      if (!groundFirst) groundPass(true);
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
      if (res === 'idle' && c.type === 'earth' && c.tier >= 1 && (c.lod === 2 || c.lod === null) && gl) startResources();
      const ok = res === 'ready' && c.type === 'earth' && planetType === 'earth' && civ.surfaceCiv && c.tier >= 1 && (c.lod === 2 || c.lod === null);
      layer.diveable = ok;
      const target = ok ? diveFromZoom(c.zoom) : 0;
      dive += (target - dive) * Math.min(1, dt * 7); if (Math.abs(target - dive) < 1e-4) dive = target;
      palier = palierOf(palier, c.lod, dive);
      hideMaquettes = hideMaquettes ? dive > .06 : dive > .12;
      beat(frame.fp?.aud?.u, dt, !!c.reducedMotion, t0);
      if (tickRates(clock, dt) & RATE.STATISTIC) health = assertWorldHealth(views, {surfaceCiv: civ.surfaceCiv, surfaceBuildings: placed ? 1 : 0, houses: placed ? 1 : 0, citizens: placed ? 3 : 0,
        gpuBytes: layer.bytes, budgetBytes: packBudgetBytes(c.tier)});
      st.active = false;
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
    minZoom: DIVE_PZ_MIN,
    get dive() { return dive; },
    get hidesMaquettes() { return hideMaquettes; },
    get bytes() { return (packGpu?.bytes || 0) + (objects?.bytes || 0) + (ground?.bytes || 0); },
    get stats() {
      return {state: closed ? 'closed' : res, palier, dive: Math.round(dive * 1000) / 1000, draws: drawsLast, bytes: layer.bytes, instances: placed, site: siteKey,
        triangles: (objects?.triangles || 0) + (ground?.triangles || 0), bpm: Math.round(bpm), health, healthText: res === 'ready' || res === 'loading' ? healthText(health) : res === 'error' ? 'pack en erreur' : 'pack éteint',
        errors: errors.slice(0, 4)};
    },
    contextLost() { res = 'error'; objects = ground = packGpu = null; layer.diveable = false; dive = 0; },
    dispose() { if (closed) return; closed = true; layer.diveable = false; disposeGL(); world = planet = null; }
  };
  return layer;
}
