// Pack cosmique · LOT 8 · essais unitaires (Node, sans navigateur) : node --test tests/cosmic-lot8.test.mjs
// Maquettes des événements (capsule de 24 triangles, astéroïdes de 36 à 48, sens trigo vers l'extérieur, occlusion dans les creux) ;
// Voyageurs de Piste (vol de 3,2 s / 1,6 s, ordre d'arrivée, anneau de contact, visiteurs des slots 500..511 seulement, carte CM, quais
// de la Citadelle sur la Géante Gazeuse) ; astéroïdes (ceinture cachée derrière le disque, ombre, impacts au sol / dans l'eau / dans
// les nuages, jamais pendant le Blitz) ; synchro « 0 € » (piste obligatoire, 20 s, 12 par heure, signal lt = 1 de la transmission
// existante, 3 essais, écho dédoublonné, navigation privée) ; constellation (LRU des 6 planètes, réveil O(1), forme close exacte,
// persistance) ; Code-Planète (< 4 Ko, aller-retour exact, déterministe, aucun identifiant, bornes) ; raccord de la couche (visiteur
// dessiné avec les habitants, sub-thump, bascule de planète, passe d'orbite) ; règles des fichiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {allocateViews, TRAVELER_SLOT_FIRST, TRAVELER_FACTION, RATE, createRateClock, tickRates, unpackInstanceMeta, unpackPosW, seedHash, mulberry32}
  from '../assets/cosmic/world-v10/cosmic-contracts.mjs';
import {UNIT} from '../assets/cosmic/world-v10/cosmic-dive.mjs';
import {buildMegaVBO, findModel, MEGA_BUDGET_BYTES, ANIM} from '../assets/cosmic/world-v10/mega-vbo-factory.mjs';
import {WORLD_MODELS} from '../assets/cosmic/world-v10/cosmic-world-models.mjs';
import {stageSlots, slotLooks, FLEET_SLOTS} from '../assets/cosmic/world-v10/cosmic-village.mjs';
import {createLife} from '../assets/cosmic/world-v10/cosmic-life.mjs';
import {EVENT_FIRST, EVENT_MAX} from '../assets/cosmic/world-v10/cosmic-instances.mjs';
import {createSocialLink, frontIsCCW, BELT_SHARE} from '../assets/cosmic/world-v10/cosmic-social.mjs';
import {CM, FLAG, POSE, CIRCLE, populationTarget, loyaltyBase} from '../src/sim/demographics-512.mjs';
import {auditGeometry, AO_MIN, MAT} from '../src/vbo/geo-primitives.mjs';
import {EVENT_MODELS, EVENT_MAT, ROCK_POSE, ROCK_BUDGET, CAPSULE_TRIS, WAVE, SHOCK, createCapsuleEmissaire, createAsteroid, createEntryTrail,
  createRockAccumulator, addAsteroidRock, finishRock, writeWaves, addWave, createWaves} from '../src/vbo/orbital-events-vbo.mjs';
import {createTravelers, createTraceSync, readSocialHost, cleanTrace, TV, TSTATE, LINK, TRAVELERS, PADS, BELT_R, IMPACT, AIM, TRACE_KEY, TRACE_HOUR}
  from '../src/social/track-travelers.mjs';
import {createConstellation, applyOfflineStep, planetKey, encodePlanetCode, decodePlanetCode, fnv1a, CONSTELLATION, REC, REC_USED, CR, OFFLINE, STORE_KEY, CODE_MAX}
  from '../src/world/constellation-codec.mjs';
import {createOcularEngine} from '../src/audio/ocular-audio-engine.mjs';
const A = buildMegaVBO(WORLD_MODELS), T = A.table, EV = EVENT_MODELS.map(e => findModel(T, '*', e.role)), DT = 1 / 60;
// Disposition de la couche (placeLayout) sans GL, comme l'essai du LOT 5 : bloc statique (extras), puis habitants (populate).
function village(w, doctrine, stage, key = 808) {
  const views = allocateViews(), life = createLife(views), gas = w === 'gas', seed = seedHash('essai-lot8'), rnd = mulberry32(seed ^ key);
  life.measure(A);
  const items = [];
  (gas ? FLEET_SLOTS.map(S => ({stage: 1, pose: 0, ...S})) : stageSlots(stage)).forEach((S, n) => {
    const ph = rnd() * .25, seed8 = rnd() * 256 | 0;
    if (S.role === 'habitant' || S.role === 'heros') return;
    let model = -1; for (const r of slotLooks(S, gas ? 'gas' : w, doctrine)){ model = findModel(T, S.world || (gas ? 'gas' : w), r); if (model >= 0) break; }
    if (model < 0 || T[model].water) return;
    items.push({n, model, x: S.x, y: (S.y || 0) + (gas ? 0 : T[model].lift || 0), z: S.z, yaw: S.yaw, sc: S.scale, ph, outfit: 0, seed8, role: S.role, hero: false, lod: 2, pose: S.pose || 0, stage: S.stage});
  });
  const ctx = {table: T, key, world: w, gas, stage, doctrine, seed, fx: 0, natural: 0, era: 5, forced: true, lat: .3, lon: 1.2,
    site: [0, 0, 1], east: [1, 0, 0], north: [0, 1, 0], okAt: () => true, waterAt: () => false};
  life.extras(items, ctx);
  items.sort((a, b) => a.model - b.model || a.n - b.n);
  const ranges = T.map(() => [0, 0]);
  items.forEach((it, k) => { const r = ranges[it.model]; if (!r[1]) r[0] = k; r[1]++; });
  life.populate(items, ctx, items.length, ranges);
  return {views, life, ctx};
}
const trace = (id, ts, biome = 3, seed = 42, planet = 'p1') => cleanTrace({n: id, msg: 'Trace ' + id, planet, fromName: 'Ami', fromSys: 'Véga', track: ['PlanèteDot', 'GuillaumDot', 'sc'], look: [biome, seed], ts});
const camOf = (o = {}) => ({active: true, p3: 1, battle: false, eyeX: 0, eyeZ: -8, beat: 0, turret: 0, climate: 0, dive: 1, ortho: false,
  F0: Float64Array.of(0, 0, 1), eye: Float64Array.of(0, 0, 1.4), light: Float64Array.of(0, .6, .8), belt: 0, ...o});
function run(Tr, cam, t0, secs, on) { let time = t0; for (let f = 0, n = Math.round(secs * 60); f < n; f++){ time += DT; const code = Tr.frame(DT, time, cam); if (on) on(code, time); } return time; }
function travelersOn(V, gas = false) { const Tr = createTravelers(V.views), ranges = T.map(() => [0, 0]); Tr.bind(EV, ranges); Tr.layout(V.ctx, V.life.demo, V.life.fleet, gas); return {Tr, ranges}; }
const hasWave = (W, kind) => { for (let k = 0; k < SHOCK.MAX; k++) if (W[k * SHOCK.F + 3] >= 0 && W[k * SHOCK.F + 4] === kind) return true; return false; };
const memStore = (fail = false) => { const m = new Map(); return {m, getItem: k => m.has(k) ? m.get(k) : null, setItem(k, v){ if (fail) throw new Error('QuotaExceededError'); m.set(k, String(v)); }}; };
function socialHost(o = {}) {   // faux window.PDSocial (index.html)
  const S = {online: false, dest: '', name: 'Moi', sys: 'Mon système', inbox: null, sent: null, mine: true, track: {t: 'PlanèteDot', a: 'GuillaumDot', src: 'sc', type: 4}, sends: [], reply: true,
    now(){ return S.track; }, send(t){ S.sends.push(t); return S.reply === null ? null : Promise.resolve(S.reply); }, clean: s => s, importPlanet: () => ({ok: true, id: 'np1'}), ...o};
  return {S, H: readSocialHost(() => S)};
}
const settle = () => new Promise(r => setImmediate(r));

test('maquettes : capsule de 24 triangles, astéroïdes de 36 à 48, sens trigo vers l\'extérieur, normales facettées, occlusion au fond des cratères', () => {
  const cap = createCapsuleEmissaire(), a = auditGeometry(cap);
  assert.equal(cap.triCount, CAPSULE_TRIS); assert.equal(a.reversed, 0); assert.equal(a.degenerate, 0);
  assert.ok(a.aoMin >= AO_MIN - 1e-6 && a.aoMax <= 1 && a.aoMin < a.aoMax, 'occlusion ' + a.aoMin + '…' + a.aoMax);
  const outward = (m, c) => { const P = m.positions, N = m.normals, I = m.indices; let bad = 0;
    for (let t = 0; t < I.length; t += 3){ const [x, y, z] = [0, 1, 2].map(k => (P[I[t] * 3 + k] + P[I[t + 1] * 3 + k] + P[I[t + 2] * 3 + k]) / 3 - c[k]);
      if (x * N[I[t] * 3] + y * N[I[t] * 3 + 1] + z * N[I[t] * 3 + 2] <= 0) bad++; } return bad; };
  assert.equal(outward(cap, [0, 1, 0]), 0, 'capsule : faces vers l\'extérieur');
  for (const e of EVENT_MODELS.filter(x => x.anim === 'rock' && x.role !== 'trainee')){
    const m = e.build(), r = auditGeometry(m), N = m.normals, I = m.indices;
    assert.ok(m.triCount >= ROCK_BUDGET.min && m.triCount <= ROCK_BUDGET.max, e.key + ' : ' + m.triCount + ' triangles');
    assert.equal(r.reversed, 0, e.key); assert.equal(r.degenerate, 0, e.key); assert.equal(outward(m, [0, 0, 0]), 0, e.key + ' : vers l\'extérieur');
    for (let t = 0; t < I.length; t += 3) for (const v of [I[t + 1], I[t + 2]]) for (let k = 0; k < 3; k++) assert.equal(N[v * 3 + k], N[I[t] * 3 + k], e.key + ' : normales facettées');
    assert.ok(r.aoMin < .6 && r.aoMax > .85, e.key + ' : creux ' + r.aoMin + ', saillies ' + r.aoMax);
  }
  for (const [k, n] of [[0, 36], [8, 36], [11, 42], [14, 48], [99, 48]]){ const acc = createRockAccumulator(); assert.equal(addAsteroidRock(acc, {seed: 5, craters: k}), n, 'cratères ' + k); }
  const r1 = createAsteroid(77, 2), r2 = createAsteroid(77, 2), r3 = createAsteroid(78, 2);
  assert.deepEqual(r1.positions, r2.positions, 'même graine, même roche'); assert.notDeepEqual(r1.positions, r3.positions);
  assert.ok(EVENT_MODELS.find(e => e.role === 'meteore').build().materialIds.includes(MAT.LAVA), 'météore : faces chaudes');
  const tr = createEntryTrail(), ta = auditGeometry(tr);
  assert.equal(ta.reversed, 0); assert.ok(tr.partIds.every(p => p === 1), 'traînée : organe 1 (étirement)');
  const acc = createRockAccumulator(); addAsteroidRock(acc, {seed: 9, at: [3, -2, 1]}); const g = finishRock(acc);
  assert.equal(outward(g, [3, -2, 1]), 0, 'roche décalée : vers l\'extérieur de son centre');
});

test('tampon commun : 5 maquettes d\'événements (capsule = vaisseau, roches = ROCK), tranche après les 256 du village, < 1,6 Mio', () => {
  assert.equal(T.length, 60); assert.ok(A.bytes < MEGA_BUDGET_BYTES, A.bytes + ' octets');
  assert.ok(EV.every(i => i >= 0) && new Set(EV).size === 5);
  EVENT_MODELS.forEach((e, k) => { const t = T[EV[k]]; assert.equal(t.events, true); assert.equal(t.orbit, !!e.orbit); assert.equal(t.anim, e.anim === 'ship' ? ANIM.SHIP : ANIM.ROCK); });
  assert.equal(T.filter(t => t.orbit).length, 2, 'ceinture : astéroïdes a et b');
  assert.equal(EVENT_FIRST, 256); assert.equal(EVENT_MAX, 64);
  assert.ok(EVENT_FIRST + EVENT_MAX <= allocateViews().instMeta.length, 'dans la vue partagée des instances');
});

test('Voyageurs de Piste : vol de 3,2 s (1,6 s en rafale ou animations réduites), plus ancienne d\'abord, Blitz et orbite = attente, slots 500..511 seulement', () => {
  const V = village('earth', 4, 3), {Tr, ranges} = travelersOn(V), TP = V.views.travelers, P = V.views.citizensPos, M = V.views.citizensMeta, cam = camOf();
  assert.equal(Tr.pads, PADS);
  const keepP = P.slice(0, TRAVELER_SLOT_FIRST * 8), keepM = M.slice(0, TRAVELER_SLOT_FIRST * 32);
  let launch = -1, land = -1, time = 10;
  Tr.assign([trace('a', 1)], 1, time, false);
  assert.equal(TP[TV.STATE], TSTATE.WAIT); assert.equal(TP[TV.DUR], Math.fround(3.2));
  time = run(Tr, cam, time, 5, (code, t) => { if (launch < 0 && TP[TV.STATE] === TSTATE.FLIGHT) launch = t; if (code & 2) land = t; });
  assert.ok(launch >= 10.6 - 1e-6 && launch < 10.6 + DT + 1e-6, 'départ ' + launch);
  assert.ok(land - launch >= 3.2 - 1e-5 && land - launch <= 3.2 + DT + 1e-5, 'vol de ' + (land - launch) + ' s');
  const m = TRAVELER_SLOT_FIRST * 32;
  assert.equal(M[m + CM.FLAGS] & FLAG.USED, FLAG.USED); assert.equal(M[m + CM.FACTION], TRAVELER_FACTION); assert.equal(M[m + CM.OUTFIT], 3, 'tenue du biome d\'origine');
  assert.equal(M[m + LINK], 1); assert.equal(M[m + CM.CIRCLE], CIRCLE.HEROIC); assert.equal(M[m + CM.METIER], 4); assert.equal(M[m + CM.SEED], 42); assert.equal(M[m + CM.BODY], 0);
  assert.equal(Tr.visitors, 1); assert.equal(Tr.landings, 1); assert.equal(Tr.lastLanded.id, 'a'); assert.ok(hasWave(Tr.waves, WAVE.CONTACT), 'anneau de contact');
  assert.equal(Tr.last[3], .55, 'sub-thump d\'atterrissage');
  // Le visiteur descend, marche, salue (3,2 s) puis se repose, hors obstacles.
  time = run(Tr, cam, time, 4); assert.equal(M[m + CM.FLAGS] & FLAG.MOVING, 0); assert.equal(M[m + CM.POSE], POSE.WAVE);
  time = run(Tr, cam, time, 3.3); assert.equal(M[m + CM.POSE], POSE.IDLE);
  const at = V.life.demo.localOf(TRAVELER_SLOT_FIRST, [0, 0, 0]), d = Math.hypot(at[0] - TP[TV.X], at[2] - TP[TV.Z]);
  assert.ok(d > 1 && d < 3.2 && V.life.demo.clearAt(at[0], at[2]), 'à ' + d.toFixed(2) + ' u de sa capsule');
  // Rafale : 3 nouvelles traces → 1,6 s chacune, plus ancienne d'abord (la plus récente arrive en dernier), départs espacés de 0,45 s.
  Tr.assign([trace('d', 4), trace('c', 3), trace('b', 2), trace('a', 1)], 4, time, false);
  for (const k of [1, 2, 3]) assert.equal(TP[k * 8 + TV.DUR], Math.fround(1.6));
  assert.deepEqual([1, 2, 3].map(k => Tr.carry[k].id), ['b', 'c', 'd']);
  const L = []; time = run(Tr, cam, time, 5, (code, t) => { if (code & 2) L.push([Tr.lastLanded.id, t]); });
  assert.deepEqual(L.map(x => x[0]), ['b', 'c', 'd']); assert.ok(L[1][1] - L[0][1] >= .45 - DT - 1e-5 && L[2][1] - L[1][1] >= .45 - DT - 1e-5, 'départs espacés de 0,45 s (à une image près)');
  // Animations réduites : 1,6 s même seule. Blitz, orbite ou diorama lointain : la capsule attend.
  Tr.assign([trace('e', 5), trace('d', 4), trace('c', 3), trace('b', 2), trace('a', 1)], 5, time, true);
  assert.equal(TP[4 * 8 + TV.DUR], Math.fround(1.6));
  for (const o of [{battle: true}, {active: false}, {p3: .3}]){ time = run(Tr, camOf(o), time, 2); assert.equal(TP[4 * 8 + TV.STATE], TSTATE.WAIT, JSON.stringify(o)); }
  time = run(Tr, cam, time, 3); assert.equal(TP[4 * 8 + TV.STATE], TSTATE.LANDED);
  // Capsules posées : tranche des événements de la capsule, finie, au sol de la sphère.
  const n = Tr.writeEvents(time, cam), rc = ranges[EV[0]], u = {};
  assert.equal(rc[0], EVENT_FIRST); assert.equal(rc[1], 5); assert.ok(n >= 5);
  for (let k = 0; k < 5; k++){ const q = (rc[0] + k) * 4, I = V.views.instPos; assert.ok([0, 1, 2, 3].every(j => Number.isFinite(I[q + j])));
    assert.ok(Math.abs(I[q + 1] + (I[q] ** 2 + I[q + 2] ** 2) / 1200) < 1e-3, 'capsule posée au sol');
    unpackInstanceMeta(V.views.instMeta[rc[0] + k], u); assert.equal(u.materialId, EVENT_MAT.CAPSULE); assert.equal(u.factionCampId, TRAVELER_FACTION); }
  // Une trace disparue : sa capsule et son visiteur s'en vont. Slots 0..499 jamais touchés.
  Tr.assign([trace('e', 5), trace('d', 4)], 2, time, false);
  assert.equal(Tr.visitors, 2); assert.equal(M[m + CM.FLAGS], 0); assert.equal(TP[TV.STATE], TSTATE.FREE);
  assert.deepEqual(P.slice(0, TRAVELER_SLOT_FIRST * 8), keepP); assert.deepEqual(M.slice(0, TRAVELER_SLOT_FIRST * 32), keepM);
});

test('quais : jusqu\'à 32 au sol (4,5 à 22,5 u, place du foyer comprise, terre ferme, hors obstacles, à 2,8 u l\'un de l\'autre) ; verrou gazeuse : 12 quais de la Citadelle, visiteurs sur la coursive', () => {
  const q = [0, 0, 0];
  for (const [w, doctrine, stage] of [['earth', 4, 4], ['rock', 6, 2], ['volcanic', 6, 3], ['ice', 3, 1]]){
    const V = village(w, doctrine, stage), {Tr} = travelersOn(V), d = V.life.demo, xs = [];
    assert.ok(Tr.pads >= 24 && Tr.pads <= PADS, w + ' : ' + Tr.pads + ' emplacements');
    for (let k = 0; k < Tr.pads; k++){
      const [x, z, y] = Tr.padOf(k, q), r = Math.hypot(x, z);
      assert.ok(r >= 4.5 - 1e-4 && r <= 22.5 + 1e-4 && d.clearAt(x, z), w + ' : quai ' + k + ' à ' + r.toFixed(2));
      assert.ok(Math.abs(y + r * r / 1200) < 1e-4, w + ' : au sol de la sphère');
      for (const [a, b] of xs) assert.ok((a - x) ** 2 + (b - z) ** 2 >= 7.8 - 1e-3, w + ' : quais trop proches'); xs.push([x, z]);
    }
  }
  const V = village('gas', 5, 1), f = V.life.fleet, {Tr} = travelersOn(V, true), M = V.views.citizensMeta, P = V.views.citizensPos;
  assert.ok(f[2] > 0, 'Citadelle d\'Anneau posée'); assert.equal(Tr.pads, 12);
  for (let k = 0; k < 12; k++){ const [x, z, y] = Tr.padOf(k, q), r = Math.hypot(x - f[0], z - f[1]); assert.ok(Math.abs(r - 6.2 * f[2]) < 1e-3 && Math.abs(y - (f[6] - .9)) < 1e-4, 'quai ' + k + ' à ' + r); }
  Tr.assign(Array.from({length: 12}, (_, k) => trace('g' + k, 12 - k, k % 7, k * 19)), 12, 0, false);
  run(Tr, camOf(), 0, 14);
  assert.equal(Tr.landings, 12); assert.equal(Tr.visitors, 12);
  for (let k = 0; k < 12; k++){
    const i = TRAVELER_SLOT_FIRST + k, at = V.life.demo.localOf(i, [0, 0, 0]), r = Math.hypot(at[0] - f[0], at[2] - f[1]);
    assert.equal(M[i * 32 + CM.FLAGS] & FLAG.RING, FLAG.RING, 'visiteur ' + k + ' : sur la coursive (tourne avec l\'anneau)');
    assert.equal(P[i * 8 + 2], Math.fround(f[6]), 'hauteur de la coursive'); assert.ok(r >= 4.3 * f[2] && r <= 4.8 * f[2], 'visiteur ' + k + ' à ' + (r / f[2]).toFixed(2) + ' × échelle');
  }
});

test('dans le champ, sans la caméra de plongée (repli) : quai côté œil, entrée par l\'arrière-plan, impact derrière le foyer', () => {
  const V = village('earth', 4, 3), {Tr, ranges} = travelersOn(V), TP = V.views.travelers, q = [0, 0, 0];
  let time = 0;
  for (const [ex, ez] of [[0, -18], [18, 0], [-12.7, 12.7], [0, 18]]){
    const cam = camOf({eyeX: ex, eyeZ: ez}), D = Math.hypot(ex, ez), ux = ex / D, uz = ez / D, n0 = Tr.landings, id = 'v' + ex + ':' + ez;
    Tr.assign([trace(id, time)], 1, time, false); let k = -1, trail = null;
    time = run(Tr, cam, time, 1, () => { if (k < 0) for (let j = 0; j < TRAVELERS; j++) if (Tr.carry[j] && Tr.carry[j].id === id && TP[j * 8 + TV.STATE] === TSTATE.FLIGHT) k = j;
      if (k >= 0 && !trail && TP[k * 8 + TV.PHASE] > 0 && TP[k * 8 + TV.PHASE] < .2){ Tr.writeEvents(time, cam); const r = ranges[EV[0]]; for (let j = 0; j < r[1]; j++){ const o = (r[0] + j) * 4;
        if (V.views.instPos[o + 1] > 10) trail = [V.views.instPos[o], V.views.instPos[o + 2]]; } } });
    assert.ok(k >= 0, 'départ face à la caméra ' + [ex, ez]);
    const [x, z] = Tr.padOf(Tr.use[k], q), al = x * ux + z * uz, lat = x * uz - z * ux;
    assert.ok(al > 2 && Math.abs(lat) < 6, 'quai côté caméra, près de l\'axe : le long ' + al.toFixed(1) + ', de côté ' + lat.toFixed(1));
    assert.ok(trail && (trail[0] - x) * ux + (trail[1] - z) * uz < -10, 'la capsule arrive de l\'arrière-plan');
    time = run(Tr, cam, time, 4); assert.equal(Tr.landings, n0 + 1);
    Tr.forceImpact(time); time = run(Tr, cam, time, 1.5);
    const ia = Tr.last[0] * ux + Tr.last[2] * uz, il = Tr.last[0] * uz - Tr.last[2] * ux;
    assert.ok(ia <= -IMPACT.NEAR + 1e-6 && ia >= -19.5 - 1e-6 && Math.abs(il) <= 3.5 + 1e-6, 'impact derrière le foyer : ' + ia.toFixed(1) + ' / ' + il.toFixed(1));
  }
  assert.equal(new Set(Tr.use.filter(c => c >= 0)).size, Tr.visitors, 'un quai par capsule');
});

// Caméra de plongée en trou d'épingle bâtie dans le repère du site (œil ex, eh, ez ; vise le foyer à 1,1 u), exprimée comme cosmic-dive.mjs
// (repère de la planète : site au pôle, rayons de la fenêtre d'un téléphone en portrait 390 × 844).
function pinhole(ex, eh, ez, vfov) {
  const S = [0, 1, 0], E = [1, 0, 0], N = [0, 0, -1], nrm = v => { const l = Math.hypot(...v); return v.map(c => c / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const toP = (x, y, z) => [0, 1, 2].map(k => S[k] * (1 + y * UNIT) + (E[k] * x + N[k] * z) * UNIT), dir = v => [0, 1, 2].map(k => E[k] * v[0] + S[k] * v[1] + N[k] * v[2]);
  const f = nrm([-ex, 1.1 - eh, -ez]), r = nrm(cross(f, [0, 1, 0])), u = cross(r, f), ty = Math.tan(vfov * Math.PI / 360), tx = ty * 390 / 844;
  const view = {eye: toP(ex, eh, ez), site: S, east: E, north: N, rayF: dir(f), rayR: dir(r.map(c => c * tx)), rayU: dir(u.map(c => c * ty))};
  const project = (x, y, z) => { const d = [x - ex, y - eh, z - ez], t = dot(d, f); return [dot(d, r) / t / tx, dot(d, u) / t / ty]; };
  return {view, project};
}
test('dans le champ (vraie caméra du diorama) : contact projeté au bas du milieu de la fenêtre, au-dessus du HUD ; impact sur sol dégagé, dans la fenêtre', () => {
  const V = village('earth', 4, 3), {Tr} = travelersOn(V), TP = V.views.travelers, q = [0, 0, 0];
  let time = 0, hiddenN = 0;
  for (const [ex, eh, ez, fov] of [[0, 10, -17, 50], [15, 7, 9, 52], [-12, 4, 12, 53], [8, 2.4, -7, 55]]){
    const {view, project} = pinhole(ex, eh, ez, fov), cam = camOf({eyeX: ex, eyeZ: ez, view}), id = 'cam' + ex + ':' + ez;
    Tr.assign([trace(id, time)], 1, time, false); let k = -1;
    time = run(Tr, cam, time, 1, () => { if (k < 0) for (let j = 0; j < TRAVELERS; j++) if (Tr.carry[j] && Tr.carry[j].id === id && TP[j * 8 + TV.STATE] === TSTATE.FLIGHT) k = j; });
    assert.ok(k >= 0, 'départ ' + id);
    const [x, z, y] = Tr.padOf(Tr.use[k], q), [sx, sy] = project(x, y + .6, z);
    assert.ok(Math.abs(sx - Tr.seen[0]) < 2e-3 && Math.abs(sy - Tr.seen[1]) < 2e-3, 'projection du module = trou d\'épingle : ' + [sx, sy, Tr.seen[0], Tr.seen[1]].map(v => v.toFixed(3)));
    assert.ok(Math.abs(sx) < AIM.X && sy > AIM.LOW && sy < AIM.HIGH, id + ' : contact dans la fenêtre, au-dessus du HUD : ' + sx.toFixed(2) + ', ' + sy.toFixed(2));
    if (eh >= 4) assert.ok(Math.abs(sy - AIM.PAD) < .15 && Math.abs(sx) < .5, id + ' : quai déplacé au point visé (sol dégagé devant le village) : ' + sx.toFixed(2) + ', ' + sy.toFixed(2));
    time = run(Tr, cam, time, 4);
    Tr.forceImpact(time); time = run(Tr, cam, time, 1.5);
    const L = Tr.last, [ix, iy] = project(L[0], L[1], L[2]);
    assert.ok(Math.abs(ix - Tr.seen[2]) < .03 && Math.abs(iy - Tr.seen[3]) < .03, 'impact : point de la fenêtre ramené au sol (courbure du sol près)');
    assert.ok(Math.abs(ix) < .75 && iy > -.55 && iy < .6, id + ' : impact dans la fenêtre : ' + ix.toFixed(2) + ', ' + iy.toFixed(2));
    assert.ok(L[0] * L[0] + L[2] * L[2] >= 25 && L[0] * L[0] + L[2] * L[2] <= 676 && V.life.demo.clearAt(L[0], L[2]), 'impact entre 5 et 26 u du foyer, sol dégagé');
    let hid = false; for (let j = 1; j < 14 && !hid; j++){ const t = j / 16, h = L[1] + (eh - L[1]) * t; if (h > 6) break; hid = h > 2.5 && !V.life.demo.clearAt(L[0] + (ex - L[0]) * t, L[2] + (ez - L[2]) * t); }
    if (hid) hiddenN++;
    const W = Tr.waves; for (let o = 0; o < W.length; o += SHOCK.F) if (W[o + 3] >= 0 && W[o + 4] !== WAVE.CLOUD)
      assert.ok(Math.abs(W[o + 1]) < 1e-3, 'onde posée sur le sol courbé (le shader des ondes applique la courbure lui-même) : ' + W[o + 1]);
    for (const c of Tr.use) if (c >= 0){ Tr.padOf(c, q); assert.ok((q[0] - L[0]) ** 2 + (q[1] - L[2]) ** 2 >= 16, 'impact loin des capsules posées'); }
  }
  // Village d'essai dense et fenêtre de téléphone étroite : souvent, seul le village est en vue ; une vue au moins trouve du sol dégagé vu.
  assert.ok(hiddenN < 4, 'au moins un impact vu sans maison devant');
});

test('astéroïdes : impact au diorama seulement (jamais pendant le Blitz) : chute de 1,3 s, onde au sol / dans l\'eau / dans les nuages, roche refroidie 25 s', () => {
  for (const [w, water, kind] of [['earth', false, WAVE.GROUND], ['aquatic', true, WAVE.WATER], ['gas', false, WAVE.CLOUD]]){
    const V = village(w, w === 'gas' ? 5 : 2, w === 'gas' ? 1 : 2); V.ctx.waterAt = () => water;
    const {Tr, ranges} = travelersOn(V, w === 'gas'), cam = camOf({battle: true});
    let time = 0; Tr.forceImpact(time); time = run(Tr, cam, time, 2); assert.equal(Tr.falling, false, w + ' : rien pendant le Blitz');
    cam.battle = false; cam.p3 = .5; Tr.forceImpact(time); time = run(Tr, cam, time, 1); assert.equal(Tr.falling, false, w + ' : rien loin du diorama');
    cam.p3 = 1; Tr.forceImpact(time); let start = -1, hit = -1;
    time = run(Tr, cam, time, 2, (code, t) => { if (start < 0 && Tr.falling) start = t; if (code & 4) hit = t; });
    assert.ok(hit - start >= IMPACT.FALL - 1e-6 && hit - start <= IMPACT.FALL + DT + 1e-6, w + ' : chute de ' + (hit - start));
    assert.equal(Tr.impacts, 1); assert.ok(hasWave(Tr.waves, kind), w + ' : onde ' + kind); assert.equal(Tr.last[3], 1);
    const r = Math.hypot(Tr.last[0], Tr.last[2]); assert.ok(r >= IMPACT.NEAR - 1e-6 && r <= IMPACT.FAR + 1e-6, w + ' : à ' + r.toFixed(1) + ' u du foyer');
    if (w === 'gas') assert.ok(Math.abs(Tr.last[1] - (V.life.fleet[6] - 6)) < 1e-6, 'gazeuse : sous la flotte, dans les nuages');
    Tr.writeEvents(time, cam); const mr = ranges[EV[3]], u = {};
    if (kind === WAVE.GROUND){ assert.equal(mr[1], 1); unpackInstanceMeta(V.views.instMeta[mr[0]], u); assert.equal(u.animPoseId, ROCK_POSE.CRATER); }
    else assert.equal(mr[1], 0, w + ' : rien ne reste');
    time = run(Tr, cam, time, IMPACT.CRATER + 1); Tr.writeEvents(time, cam); assert.equal(ranges[EV[3]][1], 0, 'roche refroidie partie');
    assert.equal(Tr.impacts, 1, 'prochain impact 40 à 75 s plus tard');
  }
});

test('ondes : rayon qui s\'ouvre, fondu, durée par type, au plus 6 (la plus ancienne cède sa place)', () => {
  const W = createWaves(), out = new Float32Array(SHOCK.MAX * 4), dec = v => ({r: Math.floor(Math.floor(v) / 8) / 64, kind: Math.floor(v) % 8, a: (v - Math.floor(v)) / .95});
  addWave(W, 1, 2, 3, WAVE.GROUND, 1, 0);
  assert.equal(writeWaves(W, .1, out), 1); const a = dec(out[3]); assert.deepEqual([out[0], out[1], out[2], a.kind], [1, 2, 3, WAVE.GROUND]);
  writeWaves(W, .8, out); const b = dec(out[3]); assert.ok(b.r > a.r && b.a < a.a && b.r <= SHOCK.RADIUS[WAVE.GROUND], JSON.stringify([a, b]));
  assert.equal(writeWaves(W, 1.31, out), 0); assert.equal(W[3], -1, 'onde finie, place libérée');
  for (let k = 0; k < 8; k++) addWave(W, k, 0, 0, k % 4, 1, k * .01);
  assert.equal(writeWaves(W, .1, out), SHOCK.MAX); const xs = Array.from({length: 6}, (_, k) => out[k * 4]).sort();
  assert.deepEqual(xs, [2, 3, 4, 5, 6, 7], 'les deux plus anciennes ont cédé leur place');
});

test('ceinture : 28 à 36 roches entre 1,03 et 1,06 rayon, cachées derrière le disque (orthographique et plongée), ombre de la planète, 7 planètes sans anneaux sur 10', () => {
  const views = allocateViews(), Tr = createTravelers(views), ranges = T.map(() => [0, 0]), u = {}, w = {};
  Tr.bind(EV, ranges); Tr.beltSetup(seedHash('monde-ceinture') ^ 0x5B, true);
  assert.ok(Tr.belt >= 28 && Tr.belt <= 36, Tr.belt + ' roches');
  const rocks = () => { const out = []; for (const g of [1, 2]){ const r = ranges[EV[g]]; for (let k = 0; k < r[1]; k++){ const i = r[0] + k, q = i * 4;
    out.push({q: [views.instPos[q] * UNIT, views.instPos[q + 1] * UNIT, views.instPos[q + 2] * UNIT], meta: unpackInstanceMeta(views.instMeta[i], {}), w: unpackPosW(views.instPos[q + 3], {})}); } } return out; };
  const L = Float64Array.of(1, 0, 0), ortho = camOf({active: false, ortho: true, belt: 1, light: L, F0: Float64Array.of(0, 0, 1)});
  for (const time of [0, 400]){
    Tr.writeEvents(time, ortho); const R = rocks();
    assert.equal(R.length, Tr.beltShown); assert.ok(R.length > 8 && R.length < Tr.belt, R.length + ' visibles sur ' + Tr.belt);
    for (const {q, meta, w: pw} of R){
      const l = Math.hypot(...q), f = q[2], fl = q[0] * L[0] + q[1] * L[1] + q[2] * L[2], perp = l * l - fl * fl;
      assert.ok(l >= BELT_R[0] - .01 && l <= BELT_R[1] + .01, 'rayon ' + l);
      assert.ok(!(f < 0 && l * l - f * f < 1), 'roche visible derrière le disque');
      assert.equal(meta.materialId, EVENT_MAT.ROCK); assert.equal(meta.outfitOrRoofId, fl < 0 && perp < 1 ? 1 : 0, 'ombre de la planète');
      assert.ok(pw.scale >= 1.08 && pw.scale <= 2.32, 'échelle ' + pw.scale);
    }
  }
  const E = Float64Array.of(0, .3, 1.5), dive = camOf({belt: 1, eye: E}); Tr.writeEvents(0, dive);
  for (const {q} of rocks()){   // segment œil → roche : jamais à travers la planète
    const d = [q[0] - E[0], q[1] - E[1], q[2] - E[2]], a = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, b = 2 * (E[0] * d[0] + E[1] * d[1] + E[2] * d[2]), c = E[0] ** 2 + E[1] ** 2 + E[2] ** 2 - 1, D = b * b - 4 * a * c;
    assert.ok(!(D > 0 && (-b - Math.sqrt(D)) / (2 * a) > 0 && (-b - Math.sqrt(D)) / (2 * a) < 1), 'roche visible à travers la planète');
  }
  Tr.writeEvents(0, camOf({belt: 0})); assert.equal(Tr.beltShown, 0, 'effacée pendant la plongée (après 0,32)');
  Tr.beltSetup(1, false); assert.equal(Tr.belt, 0);
  let n = 0; for (let i = 0; i < 2000; i++) if (seedHash('monde-' + i) % 10 < BELT_SHARE) n++;
  assert.ok(n > 1300 && n < 1500, n + ' ceintures sur 2000 mondes');
  // Faces avant : projection GL non miroir → déterminant négatif → sens trigo ; miroir → sens horaire.
  const f = 1 / Math.tan(.5), N = .1, F = 50, Pm = [f / .6, 0, 0, 0, 0, f, 0, 0, 0, 0, (F + N) / (N - F), -1, 0, 0, 2 * F * N / (N - F), 0];
  assert.equal(frontIsCCW(Pm), true); assert.equal(frontIsCCW(Pm.map((v, i) => i < 4 ? -v : v)), false);
});

test('synchro 0 € : piste obligatoire, 20 s entre deux traces, 12 par heure, repli local (invité, sa planète) gardé au rechargement', () => {
  let now = Date.UTC(2026, 11, 3, 12); const {S, H} = socialHost(), st = memStore(), sync = createTraceSync({host: H, storage: st, clock: () => now});
  S.track = null; assert.equal(sync.compose('Bravo', 'p1').reason, 'track', 'jamais sans morceau');
  S.track = {t: 'PlanèteDot', a: 'GuillaumDot', src: 'sc', type: 4}; assert.equal(sync.compose('   ', 'p1').reason, 'empty');
  const r = sync.compose('  Bravo\u0007 !  ' + 'x'.repeat(200), 'p1', 'Terra');
  assert.ok(r.ok && r.local); assert.ok(r.trace.msg.startsWith('Bravo  !') && r.trace.msg.length === 140); assert.equal(S.sends.length, 0, 'aucun envoi sans destinataire');
  assert.deepEqual(r.trace.track, ['PlanèteDot', 'GuillaumDot', 'sc']); assert.equal(r.trace.biome, 3, 'biome du type de planète');
  const w = sync.compose('Encore', 'p1'); assert.equal(w.reason, 'wait'); assert.equal(w.wait, 20);
  for (let k = 1; k < TRACE_HOUR; k++){ now += 20000; assert.ok(sync.compose('Trace ' + k, 'p1').ok, 'trace ' + k); }
  now += 20000; assert.equal(sync.compose('Une de trop', 'p1').reason, 'hour');
  now += 3600e3; assert.ok(sync.compose('Une heure après', 'p1').ok);
  const saved = JSON.parse(st.m.get(TRACE_KEY)); assert.equal(saved.v, 1); assert.equal(saved.q.length, 13);
  const again = createTraceSync({host: H, storage: st, clock: () => now}), out = [];
  assert.equal(again.list('p1', out), TRAVELERS, 'au plus 12 capsules'); assert.equal(out[0].msg, 'Une heure après', 'la plus récente d\'abord');
  assert.equal(again.list('p2', out), 0);
});

test('synchro : envoi par la transmission existante (signal, lt = 1, nonce), réception, écho dédoublonné, 3 essais puis local, hors ligne', async () => {
  let now = Date.UTC(2026, 11, 3, 12); const {S, H} = socialHost({online: true, dest: 'proprietaire'}), sync = createTraceSync({host: H, storage: null, clock: () => now}), out = [];
  const r = sync.compose('Super titre', 'p9', 'Ailleurs'); assert.ok(r.ok && !r.local);
  assert.equal(S.sends.length, 1); const m = S.sends[0];
  assert.equal(m.lt, 1); assert.equal(m.n, r.trace.id); assert.equal(m.to, 'proprietaire'); assert.equal(m.msg, 'Super titre'); assert.equal(m.planet, 'p9');
  assert.deepEqual(m.track, ['PlanèteDot', 'GuillaumDot', 'sc']); assert.ok(!('email' in m) && !('user' in m));
  await settle(); assert.equal(sync.stats.sent, 1); assert.equal(sync.stats.local, 0, 'l\'appli la garde (MYSIG)'); assert.equal(sync.stats.memoryOnly, true);
  S.sent = [{...m, fromName: 'Moi', ts: now}];
  S.inbox = [{lt: 1, n: 'a1', msg: 'Salut', planet: 'p9', fromName: 'Lou', ts: now - 5}, {n: 'zz', msg: 'pas une trace', planet: 'p9'}, {lt: 1, n: 'b2', msg: 'Autre', planet: 'p3', ts: now}];
  let rev = sync.rev; sync.poll(); assert.ok(sync.rev > rev);
  assert.equal(sync.list('p9', out), 2); assert.deepEqual(out.map(t => t.id), [m.n, 'a1']); assert.ok(out[0].own && !out[1].own);
  rev = sync.rev; sync.poll(); assert.equal(sync.rev, rev, 'listes inchangées : rien n\'est relu');
  S.reply = false; now += 20000; const f = sync.compose('Deuxième', 'p9'); await settle();
  assert.equal(S.sends.length, 2); assert.equal(sync.stats.failed, 1);
  sync.poll(); await settle(); assert.equal(S.sends.length, 2, 'pas de nouvel essai avant 30 s');
  now += 30001; sync.poll(); await settle(); assert.equal(S.sends.length, 3);
  now += 60001; sync.poll(); await settle(); assert.equal(S.sends.length, 4); assert.equal(sync.stats.pending, 0, 'après 3 échecs, elle reste locale');
  now += 1e6; sync.poll(); await settle(); assert.equal(S.sends.length, 4);
  sync.list('p9', out); assert.ok(out.some(t => t.id === f.trace.id && t.local));
  S.online = false; S.reply = true; now += 20000; sync.compose('Hors ligne', 'p9'); assert.equal(S.sends.length, 4); assert.equal(sync.stats.pending, 1);
  S.online = true; sync.poll(); await settle(); assert.equal(S.sends.length, 5); assert.equal(sync.stats.pending, 0);
  S.reply = null; now += 20000; sync.compose('Sans appli', 'p9'); assert.equal(sync.stats.failed, 4, 'pas de promesse : échec immédiat, rien ne casse');
  assert.equal(cleanTrace({n: 'x', msg: '', planet: 'p'}), null); assert.equal(cleanTrace({msg: 'a', planet: 'p'}), null);
});

test('navigation privée : stockage refusé → mémoire seule, traces et constellation continuent', () => {
  let now = Date.UTC(2026, 11, 3); const st = memStore(true), {H} = socialHost(), sync = createTraceSync({host: H, storage: st, clock: () => now});
  assert.ok(sync.compose('Privé', 'p1').ok); assert.equal(sync.stats.memoryOnly, true); assert.equal(sync.list('p1', []), 1);
  const stars = createConstellation(allocateViews(), {storage: st, clock: () => now});
  stars.wake(5, {stage: 1}); assert.equal(stars.persist(), false); assert.equal(stars.stats.memoryOnly, true);
  now += 3600e3; stars.sleep(null); stars.wake(6); now += 3600e3; assert.equal(stars.wake(5), 0); assert.equal(stars.count, 2);
  const broken = {getItem(){ throw new Error('SecurityError'); }, setItem(){ throw new Error('SecurityError'); }};
  assert.equal(createTraceSync({host: H, storage: broken}).stats.local, 0); assert.equal(createConstellation(allocateViews(), {storage: broken}).count, 0);
});

test('constellation : 1 active + 5 en veille, la 7e remplace la moins récemment vue, réveil O(1) (< 0,5 ms), persistance', () => {
  let now = Date.UTC(2026, 11, 1); const clock = () => now, st = memStore(), views = allocateViews(), S = createConstellation(views, {storage: st, clock}), C = views.constellation;
  assert.equal(C.length, CONSTELLATION * REC);
  for (let k = 1; k <= 6; k++){ S.wake(k * 1000, {stage: 2, doctrine: 4, family: 'earth', seed: 'g' + k}); now += 3600e3; }
  assert.equal(S.count, 6); assert.equal(S.active, 5);
  let o = S.find(1000) * REC; assert.equal(C[o + CR.GROWTH], Math.fround(OFFLINE.FIRST_GROWTH)); assert.equal(C[o + CR.POP], Math.max(3, populationTarget(2, .6)));
  assert.equal(C[o + CR.LOYALTY], Math.fround(loyaltyBase(4)));
  S.wake(7000, {stage: 1}); assert.equal(S.count, 6); assert.equal(S.find(1000), -1, 'la moins récemment vue'); assert.ok(S.find(2000) >= 0); assert.equal(S.stats.evictions, 1);
  now += 10 * 3600e3; const i2 = S.wake(2000); o = i2 * REC;
  assert.ok(Math.abs(S.away - 14 * 3600) < 1, 'absence de ' + S.away + ' s (veille à 2 h, réveil à 16 h)');
  assert.ok(Math.abs(C[o + CR.GROWTH] - (1 - .4 * Math.exp(-S.away / OFFLINE.GROWTH_TAU))) < 1e-6); assert.equal(C[o + CR.IMPACTS], Math.floor(S.away / 1200));
  assert.equal(C[o + CR.VISITS], 2); assert.equal(C[o + CR.ACTIVE], 1);
  // Persistance : relue au démarrage, aucune planète active.
  S.note({stage: 2, population: 14, loyalty: .8, homes: 4, traces: 3, impacts: 2, impactsNoted: 0, doctrine: 4, family: 0}); S.sleep(null);
  const saved = JSON.parse(st.m.get(STORE_KEY)); assert.equal(saved.v, 1); assert.equal(saved.r.length, CONSTELLATION); assert.equal(saved.r[i2].length, REC_USED);
  const S2 = createConstellation(allocateViews(), {storage: st, clock}); assert.equal(S2.active, -1); assert.equal(S2.count, 6);
  now += 6 * 3600e3; S2.wake(2000); const s = S2.stats;
  assert.ok(Math.abs(S2.away - 6 * 3600) < 1); assert.equal(s.awayHours, undefined);   // V10.4.1 : l'absence n'est plus affichée (S2.away sert toujours à la croissance)
  assert.equal(s.traces, 3); assert.equal(s.impacts, Math.floor(S.away / 1200) + 2 + 18);
  // O(1) : 20 000 bascules entre 7 planètes (évictions comprises), absences de 1 s à 6 jours.
  const S3 = createConstellation(allocateViews(), {storage: null, clock}), t0 = performance.now();
  for (let n = 0; n < 20000; n++){ now += 1000 + (n % 7) * 86400e3; S3.wake(1 + n % 7, {stage: 3, doctrine: 2}); }
  const per = (performance.now() - t0) / 20000; assert.ok(per < .5, per.toFixed(4) + ' ms par réveil');
});

test('applyOfflineStep : forme close (deux absences = une seule), population jamais sous 3, loyauté vers la doctrine, 1 impact / 20 min, 30 jours au plus', () => {
  const C = new Float32Array(REC * 3), set = (i, f) => { C[i * REC + CR.USED] = 1; for (const k in f) C[i * REC + CR[k]] = f[k]; };
  for (const i of [0, 1]) set(i, {STAGE: 2, GROWTH: .6, POP: 5, LOYALTY: .95, DOCTRINE: 4});
  applyOfflineStep(C, 0, 7200); applyOfflineStep(C, 0, 5400); applyOfflineStep(C, 1, 12600);
  for (const k of ['GROWTH', 'LOYALTY', 'IMPACTS', 'CARRY']) assert.ok(Math.abs(C[CR[k]] - C[REC + CR[k]]) < 1e-5, k + ' : ' + C[CR[k]] + ' / ' + C[REC + CR[k]]);
  assert.equal(C[CR.IMPACTS], 10); assert.ok(Math.abs(C[CR.CARRY] - .5) < 1e-6);
  const base = loyaltyBase(4); assert.ok(C[CR.LOYALTY] < .95 && C[CR.LOYALTY] > base);
  const tg = Math.max(3, populationTarget(2, C[REC + CR.GROWTH]));
  assert.equal(C[REC + CR.POP], Math.round(tg + (5 - tg) * Math.exp(-12600 / OFFLINE.POP_TAU)), 'population vers la cible (τ 2 h)'); assert.ok(Math.abs(C[CR.POP] - C[REC + CR.POP]) <= 1);
  set(2, {STAGE: 1, GROWTH: .2, POP: 0, LOYALTY: .1, DOCTRINE: 0}); applyOfflineStep(C, 2, 1); assert.equal(C[2 * REC + CR.POP], 3, 'jamais de planète vide');
  applyOfflineStep(C, 2, 90 * 86400);
  assert.equal(C[2 * REC + CR.AWAY], 720, '30 jours au plus'); assert.ok(C[2 * REC + CR.GROWTH] > .999); assert.equal(C[2 * REC + CR.POP], populationTarget(1, C[2 * REC + CR.GROWTH]));
  assert.ok(Math.abs(C[2 * REC + CR.LOYALTY] - loyaltyBase(0)) < 1e-4);
  assert.equal(applyOfflineStep(C, 2, -5), 0); assert.equal(applyOfflineStep(new Float32Array(REC), 0, 100), 0, 'enregistrement libre : rien');
});

test('Code-Planète : < 4 Ko (nom de 40 caractères multioctets, 5 voisines), aller-retour exact, déterministe, aucun identifiant, bornes', () => {
  const p = {id: 'f3b2c1d0-uuid-secret', name: 'Éé'.repeat(20), type: 4, generatorVersion: 10, seed: 7.123456789012345, size: 1.25, c1: [.58, .7, .3], c2: [.25, .4, .3],
    atH: .58, atmo: .55, ring: 2, ringH: .4, ringTilt: -.3, ringRoll: .1, moons: 3, clouds: .45, spin: .22, tilt: .36, emo: 5,
    tracks: [{url: 'https://exemple.invalid/titre.mp3', title: 'inédit'}], email: 'quelquun@exemple.invalid', user: 'Pseudo', from: {user: 'A'}};
  const state = {stage: 4, growth: .987654, population: 432, loyalty: .91234, traces: 77, impacts: 1234}, others = [[0, 1, 60, 5], [1, 2, 70, 20], [5, 1, 99, 4], [6, 4, 100, 480], [3, 3, 81, 70]];
  const code = encodePlanetCode(p, state, others);
  assert.ok(code.length < CODE_MAX, code.length + ' caractères'); assert.match(code, /^PD1\.[A-Za-z0-9_-]+\.[0-9a-f]{8}$/);
  assert.equal(encodePlanetCode(p, state, others), code, 'déterministe');
  const d = decodePlanetCode(code); assert.ok(d.ok); assert.equal(d.code, code, 'décoder puis réencoder redonne le même code');
  assert.equal(d.planet.seed, p.seed, 'graine exacte'); assert.equal(d.planet.name, p.name); assert.equal(d.planet.type, 4); assert.equal(d.planet.ring, 2);
  assert.deepEqual(d.state, {stage: 4, growth: .988, population: 432, loyalty: .912, traces: 77, impacts: 1234}); assert.deepEqual(d.others, others);
  const json = Buffer.from(code.split('.')[1], 'base64url').toString('utf8');
  assert.deepEqual(Object.keys(JSON.parse(json)), ['v', 'n', 't', 'g', 's', 'z', 'c1', 'c2', 'ah', 'am', 'r', 'rh', 'rt', 'rr', 'm', 'cl', 'sp', 'ti', 'e', 'st', 'k']);
  assert.doesNotMatch(json, /uuid|secret|exemple|inédit|mp3|http|Pseudo|@/);
  assert.ok(decodePlanetCode('Regarde ma planète : ' + code + ' (PlanèteDot)').ok, 'code collé au milieu d\'un message');
  assert.equal(decodePlanetCode(code.slice(0, -1) + (code.endsWith('0') ? '1' : '0')).reason, 'checksum');
  const k = code.indexOf('.') + 10, swapped = code.slice(0, k) + (code[k] === 'A' ? 'B' : 'A') + code.slice(k + 1);
  assert.ok(['checksum', 'format'].includes(decodePlanetCode(swapped).reason), 'code abîmé');
  const raw = JSON.parse(json), pack = o => { const j = JSON.stringify(o); return 'PD1.' + Buffer.from(j).toString('base64url') + '.' + fnv1a(j); };
  assert.equal(decodePlanetCode(pack({...raw, v: 2})).reason, 'version');
  const h = decodePlanetCode(pack({v: 1, n: 'x\u0000y'.repeat(30), t: 99, g: -4, s: 1e9, z: 50, c1: [9, -1, 'a'], c2: 'rouge', r: 7, m: 12, e: 99,
    st: [9, 7, 1e6, 3, -1, 1e9], k: [[99, 9, 500, 1e5], 'x', [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1]], id: 'intrus'}));
  assert.ok(h.ok); assert.equal(h.planet.type, 11); assert.equal(h.planet.seed, 100); assert.equal(h.planet.size, 1.5); assert.equal(h.planet.generatorVersion, 0);
  assert.deepEqual(h.planet.c1, [1, 0, .5]); assert.deepEqual(h.planet.c2, [.5, .5, .5]); assert.equal(h.planet.ring, 2); assert.equal(h.planet.moons, 3); assert.equal(h.planet.emo, 7);
  assert.ok(h.planet.name.length <= 40 && !/\u0000/.test(h.planet.name)); assert.ok(!('id' in h.planet) && !h.code.includes('intrus'));
  assert.deepEqual(h.state, {stage: 4, growth: 1, population: 500, loyalty: 1, traces: 0, impacts: 9999});
  assert.ok(h.others.length <= 5); assert.deepEqual(h.others[0], [6, 4, 100, 500]);
  assert.equal(decodePlanetCode('x'.repeat(20000)).reason, 'long'); assert.equal(decodePlanetCode('PD1.' + 'A'.repeat(4100) + '.' + '0'.repeat(8)).ok, false);
  assert.equal(decodePlanetCode('bonjour').reason, 'format'); assert.equal(decodePlanetCode(null).reason, 'format');
  const minimal = encodePlanetCode({name: 'Mini', seed: 3}); assert.ok(decodePlanetCode(minimal).ok && decodePlanetCode(minimal).state === null);
  assert.equal(planetKey('p1'), planetKey('p1')); assert.ok(planetKey('p1') > 0 && planetKey('p1') < 2 ** 24 && planetKey('p1') !== planetKey('p2'));
});

test('raccord : trace reçue → capsule → atterrissage (anneau, sub-thump panoramique) → visiteur dessiné avec les habitants ; bascule de planète ; passe d\'orbite', () => {
  let now = Date.UTC(2026, 11, 3, 12);
  const V = village('earth', 4, 3), {views, life, ctx} = V, {S, H} = socialHost(), thumps = [], masks = [];
  const audio = {thumpAt: (p, s) => { thumps.push([p[0], p[1], p[2], s]); return true; }};
  const ev = {calls: 0, n: 0}, objects = {setEvents(pos, meta, ranges, n){ ev.calls++; ev.n = n; }, draw(u, mask){ masks.push(mask); return 1; }};
  const link = createSocialLink({views, life, audio, host: H, storage: memStore(), clock: () => now});
  const ws = Array.from({length: 60}, (_, i) => 'monde-' + i).find(s => seedHash(s) % 10 < BELT_SHARE);
  link.bind(T); link.attach({}, objects, null, null); link.world({seed: ws, type: 'earth'});
  const planet = {id: 'p-terra', name: 'Terra', ring: 0, isPublic: true}, c = {planet, reducedMotion: false};
  link.begin(c, ctx, 0); link.layout(ctx, false);
  assert.equal(link.travelers.pads, PADS); assert.equal(link.stars.count, 1); assert.equal(ctx.growth, Math.fround(OFFLINE.FIRST_GROWTH), 'croissance du réveil');
  S.inbox = [{lt: 1, n: 'tr1', msg: 'Ce morceau est fou', planet: 'p-terra', fromName: 'Ami', fromSys: 'Véga', track: ['PlanèteDot', 'GuillaumDot', 'sc'], look: [3, 42], ts: now}];
  const clk = createRateClock(), out = {p3: 1, dive: 1, eye: [0, .2, 1.3]}, fr = {light: [0, .5, .8], sunIntensity: 1, sunColor: [1, .95, .9], tier: 2, eye: [0, 0, 3]};
  const tempo = {phase: 0, turret: 0}, o = {night: 0, eyeX: 0, eyeZ: -8, phase: 0, turret: 0}, u = {};
  for (let f = 0; f < 60 * 8; f++){ const mask = tickRates(clk, DT) | (f === 0 ? RATE.STATISTIC : 0); link.begin(c, ctx, DT); life.tick(DT, mask, o); link.frame(DT, mask, out, true, c, fr, tempo); }
  assert.equal(link.stats.landings, 1); assert.equal(link.stats.visitors, 1); assert.equal(thumps.length, 1); assert.equal(thumps[0][3], .55);
  assert.ok(ev.calls > 0 && ev.n >= 1, 'tranche des événements envoyée'); assert.equal(link.stats.hud, null, 'sans document : pas de HUD');
  let seen = 0; for (let i = life.first; i < life.count; i++){ unpackInstanceMeta(views.instMeta[i], u); if (u.factionCampId === TRAVELER_FACTION){ seen++; assert.equal(u.materialId, 8); assert.equal(u.outfitOrRoofId, 3); } }
  assert.equal(seen, 1, 'le visiteur est dessiné avec les habitants (faction 7)');
  // Quitter la planète : constellation en veille avec les traces notées ; retour : réveil, la capsule revient se poser.
  link.away(); const rec = views.constellation.subarray(link.stars.find(planetKey('p-terra')) * REC);
  assert.equal(rec[CR.ACTIVE], 0); assert.equal(rec[CR.TRACES], 1);
  // Autre planète, à anneaux : pas de ceinture, visiteurs partis, 2 planètes dans la constellation.
  link.world({seed: 'autre', type: 'gas'}); link.begin({planet: {id: 'p-anneaux', name: 'Anneaux', ring: 1}}, ctx, DT);
  assert.equal(link.stats.visitors, 0); assert.equal(views.citizensMeta[TRAVELER_SLOT_FIRST * 32 + CM.FLAGS], 0); assert.equal(link.stats.belt.on, false); assert.equal(link.stars.count, 2);
  // Retour sur Terra en orbite : ceinture visible, passe d'orbite (ceinture seule, faces avant selon la matrice).
  link.world({seed: ws, type: 'earth'}); link.begin(c, ctx, DT); assert.equal(link.stats.belt.on, true);
  const calls = [], gl = new Proxy({}, {get: (t, k) => typeof k !== 'string' ? undefined : /^[A-Z_0-9]+$/.test(k) ? k : k === 'canvas' ? null : (...a) => { calls.push([k, ...a]); }});
  link.attach(gl, objects, {bind(){}, upload(){}, unbind(){}}, {save(){}, restore(){}, samplers(){}});
  const fo = {...fr, eye: [0, 0, 3], tier: 2, time: 12, mvp: Float32Array.from([1.6, 0, 0, 0, 0, 2.7, 0, 0, 0, 0, -1.004, -1, 0, 0, 2.8, 3])};
  link.frame(DT, RATE.FRAME | RATE.HEROIC, null, false, c, fo, tempo); assert.ok(link.stats.belt.shown > 0, 'ceinture visible en orbite');
  masks.length = 0; assert.equal(link.orbit(fo, 1), 1); assert.deepEqual(masks, [4], 'la ceinture seule');
  assert.ok(calls.some(x => x[0] === 'frontFace' && x[1] === 'CCW') && calls.some(x => x[0] === 'clear' && x[1] === 'DEPTH_BUFFER_BIT'));
  link.dispose(); assert.equal(link.stars.active, -1);
});

test('Ocular : sub-thump panoramique (droite / gauche) vers le bus d\'interface, centré sans panoramique', () => {
  const made = [], param = v => ({value: v, setValueAtTime(){}, linearRampToValueAtTime(){}, exponentialRampToValueAtTime(){}, setTargetAtTime(){}});
  const ctx = {state: 'running', currentTime: 1, sampleRate: 48000};
  const node = (kind, p = {}) => { const n = {kind, context: ctx, out: [], connect(t){ n.out.push(t); return t; }, start(){}, stop(){}}; for (const k in p) n[k] = param(p[k]); made.push(n); return n; };
  ctx.destination = node('destination'); ctx.createGain = () => node('gain', {gain: 1}); ctx.createOscillator = () => node('osc', {frequency: 440});
  ctx.createBufferSource = () => node('buffer'); ctx.createBiquadFilter = () => node('biquad', {frequency: 350, Q: 1}); ctx.createStereoPanner = () => node('stereo', {pan: 0});
  ctx.createBuffer = (ch, len) => { const d = new Float32Array(len); return {length: len, getChannelData: () => d}; };
  const ui = ctx.createGain(), eng = createOcularEngine({getContext: () => ctx, uiOutput: () => ui});
  assert.equal(eng.thump(.55, .8), true); const sp = made.filter(n => n.kind === 'stereo');
  assert.equal(sp.length, 1); assert.ok(Math.abs(sp[0].pan.value - .8) < 1e-9); assert.ok(sp[0].out.includes(ui), 'panoramique → bus d\'interface');
  assert.equal(eng.thump(1, -3), true); assert.equal(made.filter(n => n.kind === 'stereo')[1].pan.value, -1, 'borné à gauche');
  assert.equal(eng.thump(1, 0), true); assert.equal(made.filter(n => n.kind === 'stereo').length, 2, 'au centre : aucun panoramique');
});

test('règles des fichiers : ≤ 350 lignes, imports relatifs, aucun minuteur ni tirage du navigateur, aucun flou ; zéro allocation par image ; index.html : window.PDSocial', () => {
  const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), code = s => s.replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  const fresh = ['src/vbo/orbital-events-vbo.mjs', 'src/social/track-travelers.mjs', 'src/social/trace-sync.mjs', 'src/social/social-hud.mjs', 'src/world/constellation-codec.mjs', 'assets/cosmic/world-v10/cosmic-social.mjs'];
  const touched = ['assets/cosmic/world-v10/cosmic-layer.mjs', 'assets/cosmic/world-v10/cosmic-life.mjs', 'assets/cosmic/world-v10/cosmic-layer-kit.mjs', 'assets/cosmic/world-v10/cosmic-instances.mjs',
    'assets/cosmic/world-v10/cosmic-instances-glsl.mjs', 'assets/cosmic/world-v10/mega-vbo-factory.mjs', 'assets/cosmic/world-v10/cosmic-world-models.mjs', 'src/audio/ocular-audio-engine.mjs',
    'assets/cosmic/world-v10/cosmic-audio.mjs', 'src/combat/blitz-renderer-hud.mjs', 'assets/cosmic/world-v10/cosmic-blitz.mjs', 'src/sim/demographics-512.mjs', 'assets/cosmic/world-v10/focused-host.mjs'];
  for (const f of [...fresh, ...touched]){
    const src = read(f), lines = src.split('\n').length - (src.endsWith('\n') ? 1 : 0), c = code(src);
    assert.ok(lines <= 350, f + ' : ' + lines + ' lignes');
    for (const m of src.matchAll(/from\s+'([^']+)'/g)) assert.ok(m[1].startsWith('.'), f + ' importe ' + m[1]);
    assert.doesNotMatch(c, /requestAnimationFrame|setInterval|backdrop-filter|\.suspend\(|\.close\(\)/, f);
  }
  for (const f of fresh) assert.doesNotMatch(code(read(f)), /setTimeout|Math\.random|innerHTML|eval\(|new Function/, f);
  // Boucles chaudes : aucune allocation (ni new, ni fermeture, ni tableau ou objet littéral, ni copie).
  const hot = (f, a, b) => { const s = read(f), i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i > 0 && j > i, f + ' : ' + a); return code(s.slice(i, j)); };
  for (const [f, a, b] of [['src/social/track-travelers.mjs', 'function frame(dt, time, cam)', 'function aim('], ['src/social/track-travelers.mjs', 'function writeEvents(', 'function reset('],
    ['src/vbo/orbital-events-vbo.mjs', 'export function writeWaves(', 'export function addWave('], ['src/world/constellation-codec.mjs', 'export function applyOfflineStep(', '// --- A.'],
    ['src/social/social-hud.mjs', 'frame(time) {', 'refresh()']])
    assert.doesNotMatch(hot(f, a, b), /\bnew\s|=>|\[\s*\]|\{\s*\}|\.(?:map|filter|slice|concat|push|splice)\(|\.\.\./, f + ' : ' + a);
  const html = read('index.html'), a = html.indexOf('window.PDSocial = {'), b = html.indexOf('\n};', a), pd = html.slice(a, b);
  assert.ok(a > 0 && b > a, 'window.PDSocial');
  for (const s of ['lt: 1', 'pushSignal(', 'pd9Clean(', 'sanitize(', 'makePlanet(']) assert.ok(pd.includes(s), 'PDSocial : ' + s);
  assert.doesNotMatch(pd, /\.from\(|\.insert\(|\.upsert\(|\.delete\(|\.rpc\(|email|password/, 'PDSocial : aucune table ni donnée privée, seulement la transmission existante');
  assert.ok(a > html.indexOf('window.PDAudio = {'), 'après window.PDAudio (LOT 7 intact)');
  assert.equal((html.match(/\.suspend\(/g) || []).length, 1, 'une seule suspension du contexte : celle de l\'appli');
});
