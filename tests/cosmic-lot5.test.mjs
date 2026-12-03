// Pack cosmique · LOT 5 · essais unitaires (Node, sans navigateur) : node --test tests/cosmic-lot5.test.mjs
// Démographie des 512 PNJ (zéro maison vide, 3 cercles, slots 500..511 libres, verrou gazeuse, 4 couches de tenue), héros par
// strates (2 / 4 / 6 villes, bit 23, heroStateBuf, fiche du Blitz), micro-props (12 à 30 triangles, sens trigo, occlusion cuite,
// caisse de 0,42 u), tampon commun (60 maquettes depuis le LOT 8, < 1,6 Mio), marche autour des obstacles (aucun PNJ coincé, aucun saut).
import test from 'node:test';
import assert from 'node:assert/strict';
import {allocateViews, VIEW_BYTES, VIEW_BYTES_LIMIT, TRAVELER_SLOT_FIRST, createRateClock, tickRates, unpackInstanceMeta, seedHash, mulberry32} from '../assets/cosmic/world-v10/cosmic-contracts.mjs';
import {UNIT} from '../assets/cosmic/world-v10/cosmic-dive.mjs';
import {buildMegaVBO, findModel, MEGA_BUDGET_BYTES} from '../assets/cosmic/world-v10/mega-vbo-factory.mjs';
import {WORLD_MODELS} from '../assets/cosmic/world-v10/cosmic-world-models.mjs';
import {stageSlots, slotLooks, FLEET_SLOTS} from '../assets/cosmic/world-v10/cosmic-village.mjs';
import {createLife} from '../assets/cosmic/world-v10/cosmic-life.mjs';
import {CM, FLAG, CIRCLE, UNIT_U, CITIZEN_SLOTS, HEROIC_MAX, AMBIENT_MAX, SHOWN_MAX, householdSize} from '../src/sim/demographics-512.mjs';
import {createHeroes, cityCount, strataOf, heroBlitzStats, HERO, POWER_CAP} from '../src/sim/heroes-strata.mjs';
import {PROP_MODELS, PROP_BUDGET, CRATE_SIZE} from '../src/vbo/micro-props.mjs';
import {auditGeometry} from '../src/vbo/geo-primitives.mjs';
const A = buildMegaVBO(WORLD_MODELS), T = A.table, SURFACE = ['earth', 'aquatic', 'rock', 'volcanic', 'ice', 'spectralMetallic'];
// Disposition de la couche (cosmic-layer.mjs, placeLayout) sans GL : bloc statique, héros et props (extras), puis habitants (populate).
function village(w, doctrine, stage, key = 777, forced = true) {
  const views = allocateViews(), life = createLife(views), gas = w === 'gas', seed = seedHash('essai-lot5'), rnd = mulberry32(seed ^ key);
  life.measure(A);
  const items = [];
  (gas ? FLEET_SLOTS.map(S => ({stage: 1, pose: 0, ...S})) : stageSlots(stage)).forEach((S, n) => {
    const ph = rnd() * .25, seed8 = rnd() * 256 | 0;
    if (S.role === 'habitant' || S.role === 'heros') return;   // LOT 5 : habitants de la démographie, héros des strates
    let model = -1; for (const r of slotLooks(S, gas ? 'gas' : w, doctrine)){ model = findModel(T, S.world || (gas ? 'gas' : w), r); if (model >= 0) break; }
    if (model < 0 || T[model].water) return;
    items.push({n, model, x: S.x, y: (S.y || 0) + (gas ? 0 : T[model].lift || 0), z: S.z, yaw: S.yaw, sc: S.scale, ph, outfit: 0, seed8, role: S.role, hero: false, lod: 2, pose: S.pose || 0, stage: S.stage});
  });
  const ctx = {table: T, key, world: w, gas, stage, doctrine, seed, fx: 0, natural: 0, era: 5, forced, lat: .3, lon: 1.2,
    site: [0, 0, 1], east: [1, 0, 0], north: [0, 1, 0], okAt: () => true, waterAt: () => false};
  life.extras(items, ctx);
  items.sort((a, b) => a.model - b.model || a.n - b.n);
  const ranges = T.map(() => [0, 0]);
  items.forEach((it, k) => { const r = ranges[it.model]; if (!r[1]) r[0] = k; r[1]++; });
  const total = life.populate(items, ctx, items.length, ranges);
  return {views, life, items, total, M: views.citizensMeta, P: views.citizensPos};
}
const clamp = (v, h) => v < -h ? -h : v > h ? h : v;
const obsOf = d => Array.from({length: d.obstacleCount}, (_, k) => Array.from(d.obstacle(k)));
const rd = (o, x, z) => { const ex = x - o[0], ez = z - o[1], lx = o[4] * ex - o[5] * ez, lz = o[5] * ex + o[4] * ez; return Math.hypot(lx - clamp(lx, o[2]), lz - clamp(lz, o[3])); };
function gap(a, b) {   // plus petit écart entre deux rectangles orientés (bords échantillonnés)
  let g = Infinity;
  for (const [o, q] of [[a, b], [b, a]]) for (let k = 0; k < 160; k++){
    const t = k / 40, e = Math.floor(t), f = t - e, lx = e === 0 ? -o[2] + 2 * o[2] * f : e === 1 ? o[2] : e === 2 ? o[2] - 2 * o[2] * f : -o[2];
    const lz = e === 0 ? -o[3] : e === 1 ? -o[3] + 2 * o[3] * f : e === 2 ? o[3] : o[3] - 2 * o[3] * f;
    g = Math.min(g, rd(q, o[0] + o[4] * lx + o[5] * lz, o[1] - o[5] * lx + o[4] * lz));
  }
  return g;
}
const perHome = (M, life) => { const c = new Array(life.homes).fill(0); for (let i = 0; i < CITIZEN_SLOTS; i++){ const m = i * 32; if (M[m + CM.FLAGS] & FLAG.RESIDENT) c[M[m + CM.HOME]]++; } return c; };
test('contrats : vues partagées < 62 Ko, 1 u identique, 500 citoyens + 12 voyageurs', () => {
  assert.ok(VIEW_BYTES <= VIEW_BYTES_LIMIT && VIEW_BYTES < 62 * 1024, VIEW_BYTES + ' octets');
  assert.equal(UNIT_U, UNIT); assert.equal(CITIZEN_SLOTS, TRAVELER_SLOT_FIRST); assert.equal(TRAVELER_SLOT_FIRST, 500);
  assert.equal(HEROIC_MAX, 24); assert.equal(SHOWN_MAX, 80, 'ambiance du 25e au 80e'); assert.equal(AMBIENT_MAX, 56);
  for (let h = 0; h < 64; h++){ const n = householdSize(seedHash('x') + h, h); assert.ok(n >= 3 && n <= 5, 'foyer ' + h + ' : ' + n); }
});
test('micro-props : 12 à 30 triangles, sens trigo, occlusion cuite, ancrés au sol, caisse de 0,42 u', () => {
  for (const p of PROP_MODELS){
    const m = p.build(), a = auditGeometry(m);
    assert.ok(m.triCount >= PROP_BUDGET.min && m.triCount <= PROP_BUDGET.max, p.key + ' : ' + m.triCount + ' triangles');
    assert.equal(a.reversed, 0, p.key + ' : faces retournées'); assert.equal(a.degenerate, 0, p.key + ' : triangles dégénérés');
    assert.ok(a.aoMin >= .35 - 1e-6 && a.aoMax <= 1 && a.aoMin < a.aoMax, p.key + ' : occlusion ' + a.aoMin + '…' + a.aoMax);
    assert.ok(m.indices instanceof Uint16Array);
    let y0 = Infinity; for (let i = 1; i < m.positions.length; i += 3) y0 = Math.min(y0, m.positions[i]);
    assert.ok(y0 > -.05 && y0 < (p.role === 'pont' ? .1 : .01), p.key + ' : ancré au sol (' + y0 + ')');   // éclats de cristal enfouis de 5 cm au plus ; pont au-dessus de l'eau
  }
  const c = PROP_MODELS.find(p => p.key === 'caisse').build(), ext = [0, 1, 2].map(k => { let lo = Infinity, hi = -Infinity; for (let i = k; i < c.positions.length; i += 3){ lo = Math.min(lo, c.positions[i]); hi = Math.max(hi, c.positions[i]); } return hi - lo; });
  assert.ok(Math.abs(ext[1] - CRATE_SIZE) < 1e-6 && ext[0] < CRATE_SIZE + .02 && ext[0] > CRATE_SIZE - 1e-6, 'caisse : ' + ext.map(v => v.toFixed(3)).join(' × '));
});
test('tampon commun : 60 maquettes (16 micro-props, LOT 8 : 5 événements), < 1,6 Mio, indices 16 bits, props de chaque monde', () => {
  assert.equal(T.length, 60); assert.ok(A.bytes < MEGA_BUDGET_BYTES && A.bytes < 1.6 * 1048576, A.bytes + ' octets');
  assert.ok(A.indices instanceof Uint16Array && A.vertexCount < 65536);
  for (const w of SURFACE) for (const r of ['arbre', 'rocher', 'feu', 'caisse']) assert.ok(findModel(T, w, r) >= 0, w + ' : ' + r);
  assert.ok(findModel(T, 'aquatic', 'pont') >= 0);
});
test('zéro maison vide : chaque foyer loge au moins 3 habitants (6 mondes, stades 1 à 4)', () => {
  for (const w of SURFACE) for (let stage = 1; stage <= 4; stage++){
    const {life, M} = village(w, 4, stage), c = perHome(M, life), s = life.demo.stats;
    assert.ok(life.homes >= 1 && c.length === life.homes, w + ' stade ' + stage + ' : foyers ' + life.homes);
    assert.ok(c.every(n => n >= 3 && n <= 5), w + ' stade ' + stage + ' : habitants par foyer ' + c);
    assert.ok(s.residents >= 3 * s.homes && s.population <= CITIZEN_SLOTS, w + ' stade ' + stage + ' : ' + JSON.stringify({res: s.residents, pop: s.population}));
  }
});
// Passages : fermés quand les marges (0,2 u) se recouvrent nettement (< 0,25 u), ouverts avec au moins 5 cm de couloir (≥ 0,45 u) ;
// entre les deux, closeGaps (steer-obb.mjs) grossit le plus petit obstacle, sinon le détour estimé (pas de 0,35 u) pourrait sauter
// un passage que la marche trouve fermé.
test('lieux hors des obstacles, aucun passage ambigu (0,25 à 0,45 u) entre deux obstacles', () => {
  for (const w of SURFACE) for (const doctrine of [0, 4, 6]) for (let stage = 1; stage <= 4; stage++){
    const {life} = village(w, doctrine, stage), d = life.demo, obs = obsOf(d), out = [0, 0, 0];
    assert.ok(obs.length > 0 && obs.length <= 40, w + ' : obstacles ' + obs.length);
    for (let s = 0; s < d.spotCount; s++){ const S = d.spot(s); if (S[5] >= 5) continue;
      for (let j = 0; j < S[6]; j++){ d.spotTarget(s, j, out); for (const o of obs) assert.ok(rd(o, out[0], out[2]) >= .21, `${w} d${doctrine} stade ${stage} : place ${s}.${j} (${out[0].toFixed(2)}, ${out[2].toFixed(2)}) contre un obstacle`); } }
    for (let a = 0; a < obs.length; a++) for (let b = a + 1; b < obs.length; b++){ const g = gap(obs[a], obs[b]); assert.ok(!(g >= .25 && g < .45), `${w} d${doctrine} stade ${stage} : passage de ${g.toFixed(2)} u`); }
  }
});
// Simulation à 60 images/s : sauts (> 0,25 u d'une image à l'autre), PNJ coincés (moins de 1 u en 8 s de marche dessinée), cercles, slots 500..511.
function simulate(w, doctrine, stage, secs) {
  const V = village(w, doctrine, stage), {life, M, P} = V, d = life.demo, clock = createRateClock(), o = {night: 0, eyeX: 0, eyeZ: -8.4, phase: 0, turret: 0};
  const before = [Array.from(P.subarray(TRAVELER_SLOT_FIRST * 8)), Array.from(M.subarray(TRAVELER_SLOT_FIRST * 32))];
  const last = new Float64Array(1000).fill(NaN), win = new Float64Array(1500).fill(NaN), out = [0, 0, 0], r = {jumps: 0, stuck: 0, nan: 0, circles: 0, seen: 0};
  for (let f = 0, dt = 1 / 60; f < secs * 60; f++){
    const t = f * dt; o.night = t % 240 < 150 ? 0 : t % 240 < 180 ? .45 : .9; o.phase = (o.phase + dt * 2.4) % 1024; o.turret = (o.turret + dt * .35) % (40 * Math.PI);
    if (life.tick(dt, tickRates(clock, dt), o) & 8) village(w, doctrine, stage);
    if (d.stats.heroic > HEROIC_MAX || d.stats.ambient > AMBIENT_MAX) r.circles++;
    for (let i = 0; i < CITIZEN_SLOTS; i++){
      const m = i * 32, fl = M[m + CM.FLAGS];
      if (!(fl & FLAG.USED)) continue;
      if (fl & FLAG.HIDDEN || M[m + CM.CIRCLE] === CIRCLE.STATISTIC){ last[i * 2] = win[i * 3] = NaN; continue; }
      d.localOf(i, out); r.seen++; if (!Number.isFinite(out[0] + out[2])) r.nan++;
      if (Number.isFinite(last[i * 2]) && Math.hypot(out[0] - last[i * 2], out[2] - last[i * 2 + 1]) > .25) r.jumps++;
      last[i * 2] = out[0]; last[i * 2 + 1] = out[2];
      if (!(fl & FLAG.MOVING)){ win[i * 3] = NaN; continue; }   // fenêtre de 8 s de marche dessinée : (x, z, début)
      if (!Number.isFinite(win[i * 3])){ win[i * 3] = out[0]; win[i * 3 + 1] = out[2]; win[i * 3 + 2] = t; }
      if (t - win[i * 3 + 2] >= 8){ if (Math.hypot(out[0] - win[i * 3], out[2] - win[i * 3 + 1]) < 1) r.stuck++; win[i * 3] = out[0]; win[i * 3 + 1] = out[2]; win[i * 3 + 2] = t; }
    }
  }
  r.travelers = JSON.stringify(before) === JSON.stringify([Array.from(P.subarray(TRAVELER_SLOT_FIRST * 8)), Array.from(M.subarray(TRAVELER_SLOT_FIRST * 32))]);
  return {...V, r};
}
test('marche : aucun PNJ coincé, aucun saut, cercles ≤ 24 et du 25e au 80e, voyageurs 500..511 intacts', () => {
  for (const [w, doctrine] of [['earth', 4], ['rock', 6], ['aquatic', 2]]){
    const {r, views, life} = simulate(w, doctrine, 4, 150);
    assert.ok(r.seen > 0 && r.nan === 0, w + ' : positions ' + JSON.stringify(r));
    assert.equal(r.jumps, 0, w + ' : sauts'); assert.equal(r.stuck, 0, w + ' : PNJ coincés'); assert.equal(r.circles, 0, w + ' : cercles');
    assert.equal(r.travelers, true, w + ' : slots 500..511 touchés');
    // Bloc dessiné : homme, femme, enfant (cercle héroïque, taille réelle), puis silhouettes ; 32 bits sans isHero, 4 couches de tenue.
    const u = {}, M4 = views.instMeta;
    for (let k = life.first; k < life.count; k++){
      unpackInstanceMeta(M4[k], u);
      assert.equal(u.isHero, 0, w + ' : un habitant n\'est pas un héros'); assert.equal(u.materialId, 8);
      assert.ok(u.circleLodId <= 1 && u.riposteState <= 3 && u.climateFXMask <= 7 && u.outfitOrRoofId <= 13, w + ' : couches ' + JSON.stringify(u));
    }
    assert.ok(life.count - life.first >= 3 && life.count - life.first <= SHOWN_MAX && life.count <= 256, w + ' : dessinés ' + (life.count - life.first));
  }
});
test('verrou gazeuse : foyers sur la coursive et la navette-foyer, personne au sol, Amiral d\'Anneau seul', () => {
  const {life, M, items} = village('gas', 5, 1), d = life.demo;
  assert.equal(d.obstacleCount, 0); assert.equal(life.homes, 5);
  assert.deepEqual([1, 2, 3].map(s => life.heroes.kindOf(s)), ['amiral-anneau', null, null]);
  assert.equal(items.filter(it => it.prop).length, 0, 'aucun prop sur la géante gazeuse');
  const c = perHome(M, life); assert.ok(c.every(n => n >= 3), 'habitants par foyer ' + c);
  for (let i = 0; i < CITIZEN_SLOTS; i++){ const f = M[i * 32 + CM.FLAGS]; if (f & FLAG.USED) assert.ok(f & (FLAG.RING | FLAG.DECK), 'PNJ ' + i + ' au sol'); }
  assert.equal(d.stats.population, d.stats.residents, 'gazeuse : aucun passant');
});
test('héros par strates : 2 / 4 / 6 villes, loyauté, bit 23, heroStateBuf, fiche du Blitz', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(strataOf), [0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual([1, 2, 3, 4].map(stage => cityCount({stage, forced: true})), [1, 2, 4, 6]);
  assert.equal(cityCount({gas: true}), 2); assert.equal(cityCount({natural: 6, era: 2}), 3);
  const views = allocateViews(), h = createHeroes(views), H = views.heroes, u = {};
  h.reset({world: 'earth', doctrine: 4, biome: 0, lat: .3, lon: 1.2});
  h.update(6, .8); assert.deepEqual([1, 2, 3].map(h.kindOf), ['chef-convoi', 'heros-royaume', 'dragon-ancien']);
  assert.equal(H[0], 1); assert.equal(H[8], 2); assert.equal(H[16], 3); assert.equal(H[17], HERO['dragon-ancien']);
  assert.ok(H[24] === 0 && H.subarray(24).every(v => v === 0), 'lignes 3..5 réservées');
  assert.ok(h.zonePower > 0 && h.zonePower <= POWER_CAP);
  unpackInstanceMeta(h.metaOf(3, 0, 77), u); assert.equal(u.isHero, 1); assert.equal(u.animPoseId, 1, 'dragon ancien en vol');
  h.update(6, .25); assert.equal(h.strata, 1, 'loyauté basse : strate I seule'); assert.equal(h.kindOf(1), 'chef-brigand');
  h.update(2, .9); assert.equal(h.strata, 1); h.update(1, .9); assert.equal(h.strata, 0, 'une ville : aucun héros');
  h.reset({world: 'volcanic', doctrine: 6, biome: 3}); h.update(4, .8); assert.equal(h.kindOf(2), 'bebe-dragon');
  h.update(6, .8); assert.equal(h.kindOf(3), 'dragon-ancien'); assert.notEqual(h.kindOf(2), 'bebe-dragon', 'le bébé dragon a grandi');
  const b1 = heroBlitzStats(HERO['heros-royaume'], 1), b3 = heroBlitzStats(HERO['heros-royaume'], 3);
  assert.ok(b3.attack > b1.attack && b3.defense > b1.defense && b3.cooldown < b1.cooldown && b3.power > b1.power, 'gains de strate');
});
