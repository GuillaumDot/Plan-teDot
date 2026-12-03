// Pack cosmique · LOT 8 (Claude, 03/12/2026) : maquettes des événements orbitaux pour le tampon commun (mega-vbo-factory.mjs).
// - Capsule-Émissaire des Voyageurs de Piste : 24 triangles (nez, ceinture à 6 pans dont un hublot et une bande peinte, bouclier),
//   CCW vu de l'extérieur, occlusion cuite par sommet (sol + dégradé de hauteur). Classe d'animation « vaisseau » (hublots la nuit).
// - Astéroïde : addAsteroidRock = icosaèdre déformé par un bruit déterministe (rayon par sommet), 8 à 14 faces creusées en cratère
//   (centre enfoncé, 3 triangles) : 36 à 48 triangles, normales facettées, occlusion basse au fond des cratères. Instancié avec une
//   échelle non uniforme et une culbute tirées de la graine (classe ROCK du shader des instances) pour toute la ceinture orbitale.
// - Météore : petit astéroïde dont un tiers des faces sont chaudes (LAVA, émission plafonnée OLED dans le shader).
// - Traînée d'entrée atmosphérique : cône effilé (organe 1, s'étire avec la phase de l'instance), chaleur dans l'occlusion (1 à la
//   tête, 0,35 à la queue) ; ambre-orangé plafonné par le verrou OLED (#5B, CLIMATE.w) dans le shader ; inclinée à l'angle d'entrée fixe.
// - Onde de choc et anneau de contact : aucune géométrie ni aucun shader nouveau. Le programme d'anneaux du Blitz (blitz-renderer-hud.mjs,
//   passe 2, quad unité de 48 o) les dessine ; ce module fixe leurs durées, rayons et teintes (SHOCK) et remplit ses uniformes (writeWaves).
// Pur calcul : aucun DOM, aucun GL, aucun tirage du navigateur (bruit entier à graine). Dessins originaux.
import {MAT as M, AO_MIN, createGeo, solid, finish} from './geo-primitives.mjs';
export const ENTRY_ELEV = 32 * Math.PI / 180;                 // angle d'entrée au-dessus de l'horizon (capsules et météores)
export const ENTRY_PITCH = Math.PI / 2 - ENTRY_ELEV;          // rotation de la traînée (+y du modèle → arrière de la trajectoire)
export const TRAIL_LENGTH = 8, CAPSULE_HEIGHT = 2.1, CAPSULE_RADIUS = .8;
export const ROCK_BUDGET = Object.freeze({min: 36, max: 48}), CAPSULE_TRIS = 24;
// Matières d'instance (32 bits, bits 0-4) des événements : capsule (bande peinte = biome d'origine), roche, météore, traînée.
export const EVENT_MAT = Object.freeze({CAPSULE: 22, ROCK: 23, METEOR: 24, TRAIL: 25});
// Poses de la classe ROCK : 0 ceinture (culbute lente), 1 météore (culbute rapide), 2 traînée, 3 roche refroidie (immobile).
export const ROCK_POSE = Object.freeze({BELT: 0, METEOR: 1, TRAIL: 2, CRATER: 3});
// Bruit entier à graine (aucun tirage du navigateur) : même graine, même roche.
function rngOf(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crossV = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
// --- Capsule-Émissaire (24 triangles) : nez à 6 pans, ceinture (4 pans de coque, 1 hublot, 1 bande peinte), bouclier presque plat. ---
export function createCapsuleEmissaire() {
  const g = createGeo(), N = 6, ring = (r, y) => Array.from({length: N}, (_, k) => { const a = (k + .5) * 2 * Math.PI / N; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
  const A = ring(.5, 1.45), B = ring(CAPSULE_RADIUS, .38), top = [0, CAPSULE_HEIGHT, 0], bottom = [0, .04, 0];
  const mid = (...p) => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length, s[2] + q[2] / p.length], [0, 0, 0]);
  const side = k => [B[k], B[(k + 1) % N], A[(k + 1) % N], A[k]];
  solid(g, {mat: M.HULL, occlude: false}, F => { for (let k = 0; k < N; k++){ const t = [A[k], A[(k + 1) % N], top]; F(t, mid(...t)); } });
  solid(g, {mat: M.HULL, occlude: false}, F => { for (const k of [1, 2, 4, 5]){ const q = side(k); F(q, mid(...q)); } });
  solid(g, {mat: M.GLASS, occlude: false}, F => { const q = side(0); F(q, mid(...q)); });     // hublot vers l'avant (+z) : il luit la nuit
  solid(g, {mat: M.PAINT, occlude: false}, F => { const q = side(3); F(q, mid(...q)); });     // bande peinte : couleur du biome d'origine
  solid(g, {mat: M.OBSIDIAN, occlude: false}, F => { for (let k = 0; k < N; k++){ const t = [B[(k + 1) % N], B[k], bottom]; F(t, [t[0][0] + t[1][0], -1, t[0][2] + t[1][2]]); } });
  const m = finish(g, {ao: {length: .9, ground: true}});
  for (let i = 0; i < m.ao.length; i++){ const y = m.positions[i * 3 + 1]; m.ao[i] = Math.max(AO_MIN, Math.min(1, m.ao[i] * (.72 + .28 * Math.min(1, y / 1.4)))); }
  return m;
}
// --- Astéroïde : icosaèdre (12 sommets, 20 faces), rayon par sommet (bruit), cratères (centre enfoncé), occlusion dans les creux. ---
const PHI = (1 + Math.sqrt(5)) / 2;
const ICO_V = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]].map(norm);
const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
// Accumulateur de l'interface standard (facettes : 3 sommets propres par triangle).
export const createRockAccumulator = () => ({pos: [], nrm: [], ao: [], mat: [], part: [], idx: []});
function tri(acc, a, b, c, aoA, aoB, aoC, mat, part, center) {
  let n = crossV(sub(b, a), sub(c, a)); const l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-9) return;
  n = [n[0] / l, n[1] / l, n[2] / l];
  const g = [(a[0] + b[0] + c[0]) / 3 - center[0], (a[1] + b[1] + c[1]) / 3 - center[1], (a[2] + b[2] + c[2]) / 3 - center[2]];
  if (dot3(n, g) < 0){ const t = b; b = c; c = t; const u = aoB; aoB = aoC; aoC = u; n = [-n[0], -n[1], -n[2]]; }   // CCW vu de l'extérieur
  const base = acc.pos.length / 3;
  for (const [p, o] of [[a, aoA], [b, aoB], [c, aoC]]){ acc.pos.push(p[0], p[1], p[2]); acc.nrm.push(n[0], n[1], n[2]); acc.ao.push(o); acc.mat.push(mat); acc.part.push(part); }
  acc.idx.push(base, base + 1, base + 2);
}
// o = {at, radius, seed, craters (8 à 14), stretch [x, y, z], mat, hot (part des faces chaudes), part}. Renvoie le nombre de triangles.
export function addAsteroidRock(acc, {at = [0, 0, 0], radius = 1, seed = 1, craters = 10, stretch = [1, .86, .94], mat = M.STONE, hot = 0, part = 0} = {}) {
  const rnd = rngOf(seed), k = Math.max(8, Math.min(14, craters | 0)), before = acc.idx.length / 3;
  const r = ICO_V.map(() => radius * (.8 + .32 * rnd()));
  const V = ICO_V.map((d, i) => [at[0] + d[0] * r[i] * stretch[0], at[1] + d[1] * r[i] * stretch[1], at[2] + d[2] * r[i] * stretch[2]]);
  const rMin = Math.min(...r), rMax = Math.max(...r), lit = i => .86 + .14 * (r[i] - rMin) / (rMax - rMin || 1);   // sommets saillants plus clairs
  const order = ICO_F.map((_, f) => f).sort((a, b) => ((a * 7919 + seed) % 97) - ((b * 7919 + seed) % 97));   // faces creusées : tirage à graine
  const crater = new Set(order.slice(0, k)), hotSet = new Set(order.slice(20 - Math.round(hot * 20)));
  ICO_F.forEach((F, f) => {
    const [a, b, c] = F, m = hotSet.has(f) ? M.LAVA : mat;
    if (!crater.has(f)){ tri(acc, V[a], V[b], V[c], lit(a), lit(b), lit(c), m, part, at); return; }
    const depth = .26 + .2 * rnd(), rm = (r[a] + r[b] + r[c]) / 3 * (1 - depth);
    const d = norm([V[a][0] + V[b][0] + V[c][0] - 3 * at[0], V[a][1] + V[b][1] + V[c][1] - 3 * at[1], V[a][2] + V[b][2] + V[c][2] - 3 * at[2]]);
    const C = [at[0] + d[0] * rm * stretch[0], at[1] + d[1] * rm * stretch[1], at[2] + d[2] * rm * stretch[2]], floor = .42 + .12 * rnd(), rim = .8;
    const cm = m === M.LAVA ? M.LAVA : M.BASALT;   // fond du cratère plus sombre
    tri(acc, V[a], V[b], C, rim, rim, floor, cm, part, at); tri(acc, V[b], V[c], C, rim, rim, floor, cm, part, at); tri(acc, V[c], V[a], C, rim, rim, floor, cm, part, at);
  });
  return acc.idx.length / 3 - before;
}
export function finishRock(acc) {
  return {positions: new Float32Array(acc.pos), normals: new Float32Array(acc.nrm), ao: Float32Array.from(acc.ao, v => Math.max(AO_MIN, Math.min(1, v))),
    partIds: Uint8Array.from(acc.part), materialIds: Uint8Array.from(acc.mat), indices: Uint16Array.from(acc.idx), triCount: acc.idx.length / 3};
}
export function createAsteroid(seed, radius, {craters = 10, hot = 0, stretch} = {}) {
  const acc = createRockAccumulator(); addAsteroidRock(acc, {seed, radius, craters, hot, ...(stretch ? {stretch} : {})}); return finishRock(acc);
}
// --- Traînée d'entrée : cône à 8 pans le long de +y (tête en 0, queue en TRAIL_LENGTH), tête fermée ; organe 1 (étirement). ---
export function createEntryTrail() {
  const acc = createRockAccumulator(), S = 8, R = .55, P = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
  for (let i = 0; i < S; i++){
    const a = i * 2 * Math.PI / S, b = (i + 1) * 2 * Math.PI / S;
    tri(acc, P(R, a, 0), P(R, b, 0), [0, TRAIL_LENGTH, 0], 1, 1, AO_MIN, M.LAVA, 1, [0, TRAIL_LENGTH * .35, 0]);   // flanc : chaleur de la tête à la queue
    tri(acc, P(R, b, 0), P(R, a, 0), [0, -.18, 0], 1, 1, 1, M.LAVA, 1, [0, .5, 0]);                               // tête (dans le météore)
  }
  return finishRock(acc);
}
// Catalogue (cosmic-world-models.mjs) : rôle, clé, classe d'animation ('ship' ou 'rock'), fabrique ; valables sur tous les mondes.
// orbit : roches de la ceinture, posées dans le repère de la planète (passe d'orbite) ; les autres vivent dans le repère du site.
export const EVENT_MODELS = Object.freeze([
  Object.freeze({role: 'capsule', key: 'capsule-emissaire', anim: 'ship', build: createCapsuleEmissaire}),
  Object.freeze({role: 'asteroide-a', key: 'asteroide-a', anim: 'rock', orbit: true, build: () => createAsteroid(0xA57E01, 9, {craters: 12})}),
  Object.freeze({role: 'asteroide-b', key: 'asteroide-b', anim: 'rock', orbit: true, build: () => createAsteroid(0x0B5E17, 7, {craters: 9, stretch: [1, .74, 1.1]})}),
  Object.freeze({role: 'meteore', key: 'meteore', anim: 'rock', build: () => createAsteroid(0x3E7E02, .9, {craters: 8, hot: .35})}),
  Object.freeze({role: 'trainee', key: 'trainee', anim: 'rock', build: createEntryTrail})
]);
// --- Ondes : choc au sol, éclaboussure, souffle dans les nuages (géante gazeuse), contact d'une capsule. Durée (s), rayon final (u),
// force. Écriture des uniformes du programme d'anneaux : (x, y, z, rayon × 64 × 8 + type + alpha × 0,95), au plus SHOCK.MAX ondes. ---
export const WAVE = Object.freeze({GROUND: 0, WATER: 1, CLOUD: 2, CONTACT: 3});
export const SHOCK = Object.freeze({MAX: 6, SEC: Float32Array.of(1.3, 1.5, 1.6, .9), RADIUS: Float32Array.of(7.5, 6, 10, 3.2), LIFT: .15, F: 6});
// src : Float32Array(SHOCK.MAX × 6) = x, y, z, départ (s), type, force (départ < 0 : libre). Renvoie le nombre d'ondes écrites.
export function writeWaves(src, time, out) {
  let n = 0;
  for (let k = 0; k < SHOCK.MAX; k++){
    const o = k * SHOCK.F, t0 = src[o + 3]; if (t0 < 0) continue;
    const kind = src[o + 4] | 0, u = (time - t0) / SHOCK.SEC[kind];
    if (u >= 1 || u < 0){ src[o + 3] = -1; continue; }
    const e = 1 - (1 - u) * (1 - u) * (1 - u), radius = Math.max(.05, SHOCK.RADIUS[kind] * e), a = Math.min(1, src[o + 5]) * (1 - u) * (1 - u);
    const q = n * 4; out[q] = src[o]; out[q + 1] = src[o + 1]; out[q + 2] = src[o + 2];
    out[q + 3] = Math.floor(radius * 64) * 8 + kind + .95 * a; n++;
  }
  return n;
}
// Nouvelle onde (événement : jamais à chaque image) ; la plus ancienne cède sa place si tout est pris.
export function addWave(src, x, y, z, kind, strength, time) {
  let best = 0, bt = Infinity;
  for (let k = 0; k < SHOCK.MAX; k++){ const t0 = src[k * SHOCK.F + 3]; if (t0 < 0){ best = k; break; } if (t0 < bt){ bt = t0; best = k; } }
  const o = best * SHOCK.F; src[o] = x; src[o + 1] = y; src[o + 2] = z; src[o + 3] = time; src[o + 4] = kind; src[o + 5] = strength;
  return best;
}
export const createWaves = () => new Float32Array(SHOCK.MAX * SHOCK.F).fill(-1);
