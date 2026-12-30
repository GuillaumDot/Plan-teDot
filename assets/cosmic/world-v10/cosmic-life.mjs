// Pack cosmique · LOT 5 (Claude, 02/12/2026) : pont de la vie du gros plan (rôle du « PlaneteDotBridge » du MASTER_BUILD) entre la
// couche cosmique et les trois modules du LOT 5 : démographie des 512 PNJ (src/sim/demographics-512.mjs), héros par strates
// (src/sim/heroes-strata.mjs), micro-props d'ambiance (src/vbo/micro-props.mjs). Cadences : tickRates des contrats (rôle du
// « multi-rate-scheduler » : chaque image, 15 Hz, 2 Hz, 0,2 Hz). Pur calcul : aucun DOM, aucun GL, aucune allocation par image
// (lieux, obstacles et listes ne se refont qu'à la disposition d'un site, d'un stade ou à l'émergence d'un héros).
// Instances : bloc statique de la couche (bâtiments, véhicules, flotte, héros, props), puis bloc dynamique des habitants dessinés
// (cercle héroïque : homme, femme, enfant à leur taille ; cercle d'ambiance : silhouettes), seul renvoyé à chaque image.
// Verrou gazeuse : aucun lieu au sol ; les foyers vivent sur la coursive de la Citadelle d'Anneau (qui tourne : ses habitants
// tournent avec elle) et sur le pont de la navette-foyer, qui flottent tous deux au tempo.
// LOT 6 : Blitz 60 s branché ici (startBlitzBattle / exitBlitzBattle) : moteur src/combat/blitz-60s-engine.mjs (tick tactique à 15 Hz
// sur la cadence HEROIC), piles dessinées dans le bloc dynamique pendant que les habitants s'abritent, verrou Diorama Nord de la caméra.
// LOT 8 : visiteurs des Voyageurs de Piste (slots 500..511, src/social/track-travelers.mjs, attach) dessinés au cercle héroïque avec les
// habitants (homme, femme) ; croissance de la constellation (c.growth) pour la cible de population ; coursive et cap de la Citadelle (fleet).
import {createDemographics, SPOT, CM, FLAG, loyaltyBase} from '../../../src/sim/demographics-512.mjs';
import {createHeroes, cityCount, HERO_KINDS} from '../../../src/sim/heroes-strata.mjs';
import {PROP_INSTANCE_MAT, biomeIndex} from '../../../src/vbo/micro-props.mjs';
import {packInstanceMeta, packPosW, RATE, mulberry32, STATE, DOCTRINE} from './cosmic-contracts.mjs';
import {createBlitzEngine, cellLocal, CELLS, STACKS, KIND, SIDE, GRID_GROUND, GRID_GAS} from '../../../src/combat/blitz-60s-engine.mjs';
import {createDioramaLock, unitLocal} from '../../../src/combat/blitz-renderer-hud.mjs';
import {findModel} from './mega-vbo-factory.mjs';
import {MAX_INSTANCES} from './cosmic-instances.mjs?v=10.10.0';
import {SLICE_LAYOUT, STAGE_SLOTS, FLEET_SLOTS} from './cosmic-village.mjs';
const TAU = 2 * Math.PI;
// Lisière (départs et arrivées des gens de passage, resserrée au campement), feu de camp, place du hameau (repère du site, u).
export const EDGES = Object.freeze([[-17, -2], [17, -2], [-16, 20], [16, 21], [0, 24]]), EDGE_SCALE = Object.freeze([0, .6, .8, 1, 1]);
export const PLAZA = Object.freeze({x: 7.0, z: -2.6, stage: 2, cap: 12, spread: 1.2});
// Props par stade : [stade, rôle, x, z, cap, échelle], hors des emprises du LOT 4 sur les six mondes (cristal → rocher là où le
// monde n'en a pas ; pont seulement sur l'eau de l'Océanique ; rien sur l'eau ni sur la lave ; aucun prop sur la géante gazeuse).
export const PROP_SLOTS = Object.freeze([
  [1, 'feu', 2.8, -2.8, 0, 1], [1, 'arbre', -5.6, -1.2, .4, 1.5], [1, 'arbre', -7.4, 1.4, 1.9, 1.3], [1, 'rocher', -3.6, -3.0, .7, 1.1],
  [1, 'caisse', 5.2, -.1, .3, 1], [2, 'caisse', 4.6, .2, -.2, 1], [2, 'caisse', 5.25, .5, .5, 1], [2, 'arbre', -15, 9, 0, 1.4],
  [2, 'arbre', -11.8, 11.6, 1.1, 1.2], [2, 'cristal', 10.6, -3.4, .3, 1.2], [3, 'arbre', 6.2, 20.6, 2.2, 1.5], [3, 'arbre', -3.2, 21.2, .9, 1.3],
  [3, 'rocher', 15, 7.4, 1.4, 1.3], [3, 'cristal', -9.4, -2.8, 2.4, 1.1], [3, 'pont', 0, -9.5, 0, 1], [3, 'pont', -12, -6, 1, 1],
  [4, 'arbre', 12.6, 19.6, .3, 1.4], [4, 'arbre', 15.6, 12, 2.7, 1.3], [4, 'arbre', -14.6, 16.4, 1.6, 1.5], [4, 'arbre', -8.4, 19.8, .8, 1.2]
].map(r => Object.freeze(r)));
const HERO_SLOTS = Object.freeze([1, 2, 3].map(s => STAGE_SLOTS.find(S => S.role === 'heros' && S.strata === s))), GAS_HERO = FLEET_SLOTS.find(S => S.role === 'heros');
// Métiers servis (masque de bits de METIERS) : atelier = cultivateur, artisan, pêcheur, marchand ; monument = garde, érudit.
const WORK_ATELIER = 1 | 2 | 4 | 16, WORK_MONUMENT = 8 | 32;
// Coursive de la Citadelle (anneau de 4,2 à 4,8 u, dessus à 0,25 u) : 4 arcs entre les perles, foyer au rayon de l'arc et 4 places
// de part et d'autre ; pont de la navette-foyer (dessus à 0,95 u, centre à z = -0,2 du repère de la maquette).
const RING_R = 4.5, RING_TOP = .25, RING_STEPS = Object.freeze([[-30, 0], [-15, 1], [15, 3], [30, 4]]), DECK_TOP = .95, DECK_Z = -.2;
// Intempéries : cycle de 4 min, plus fréquentes sur un site humide ; givre, pluie ou poussière sur les tenues pendant l'orage.
const STORM_PERIOD = 240;
// Blitz : figurines par pile (garde 3, gardien 2, héros 1, Dissonant 3, meneur 1 ; un escorteur par pile sur la géante gazeuse),
// formation dans la case (repère de la pile, u), largeur maximale d'une pile dans une case de 2,6 u.
export const BLITZ_FIGS = Int8Array.of(3, 2, 1, 3, 1);
const FORM = Object.freeze([null, Float32Array.of(0, 0), Float32Array.of(-.3, 0, .3, 0), Float32Array.of(0, .34, -.36, -.22, .36, -.22)]);
export function createLife(views) {
  const demo = createDemographics(views), heroes = createHeroes(views);
  const P = views.citizensPos, CMETA = views.citizensMeta;
  const env = {night: 0, storm: 0, eyeX: 0, eyeZ: -8, climate: 0, aura: heroes.aura}, v3 = new Float64Array(3), cit = new Int16Array(4).fill(-1);
  const fleet = new Float64Array(8), bx = new Float64Array(4);   // Citadelle : centre x, z, échelle, phase ; navette : échelle, phase ; dessus de la coursive, cap
  const lifeIn = {night: 0, eyeX: 0, eyeZ: -8, phase: 0, turret: 0};   // entrée de tick() remplie par frame()
  let foot = null;   // emprises au sol des maquettes (x0, z0, x1, z1), mesurées une fois au chargement du tampon commun
  let site = -1, world = '', fresh = true, gas = false, ring = false, fx = 0, doctrine = 0, seedN = 0, cities = 0, first = 0, count = 0, rg = null;
  let t = 0, stormAt = .97, stormBit = 2, stormPh = 0, beat = 0, turret = 0, homes = 0;
  // LOT 6 : moteur du Blitz, verrou de caméra, terrain des 35 cases ; pour chaque pile : maquette, première instance, figurines,
  // échelle, décollement, 32 bits de base (riposte, pose et graine ajoutées à chaque image).
  const blitz = createBlitzEngine(views), dio = createDioramaLock(), terrain = new Int8Array(CELLS), ca = new Float64Array(2), cb = new Float64Array(2), pt = new Float64Array(2);
  const bModel = new Int16Array(STACKS).fill(-1), bSlot = new Int16Array(STACKS), bFigs = new Int8Array(STACKS), bScale = new Float32Array(STACKS),
    bLift = new Float32Array(STACKS), bMeta = new Uint32Array(STACKS);
  let battle = false, vis = null;   // LOT 8 : visiteurs (vue des Voyageurs de Piste : counts homme/femme, order des slots, dirty)
  // Point (mx, mz) d'une maquette posée (repère de la maquette, u) → repère du site.
  function at(it, mx, mz, k = 1) {
    const c = Math.cos(it.yaw), s = Math.sin(it.yaw), sc = it.sc * k;
    v3[0] = it.x + (c * mx + s * mz) * sc; v3[2] = it.z + (-s * mx + c * mz) * sc; return v3;
  }
  // Emprises au sol : sommets sous 1,6 u (ni toits qui débordent, ni grues, ni ailes) ; atlas = {vertices, table} du tampon commun.
  function measure(atlas) {
    const T = atlas.table, f = new Float32Array(atlas.vertices), W = 5;   // 20 octets par sommet : position en tête
    foot = new Float32Array(T.length * 4);
    T.forEach((t, k) => {   // arbres : le tronc seul (on passe sous le houppier), le reste jusqu'à 1,6 (toits et grues en surplomb exclus)
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; const top = t.role === 'arbre' ? .95 : 1.6;
      for (let v = t.firstVertex; v < t.firstVertex + t.vertexCount; v++){
        if (f[v * W + 1] > top) continue; const x = f[v * W], z = f[v * W + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      if (!(x1 > x0 && z1 > z0)){ x0 = t.min[0]; z0 = t.min[2]; x1 = t.max[0]; z1 = t.max[2]; }
      foot[k * 4] = x0; foot[k * 4 + 1] = z0; foot[k * 4 + 2] = x1; foot[k * 4 + 3] = z1;
    });
  }
  function footOf(it, T) {
    const o = it.model * 4, t = T[it.model];
    if (foot && o + 3 < foot.length){ bx[0] = foot[o]; bx[1] = foot[o + 1]; bx[2] = foot[o + 2]; bx[3] = foot[o + 3]; }
    else { bx[0] = t.min[0]; bx[1] = t.min[2]; bx[2] = t.max[0]; bx[3] = t.max[2]; }
    return bx;
  }
  // Emprise au sol (rectangle orienté) d'une maquette posée ; balayage le long de son axe (véhicule qui manœuvre).
  function block(it, T, k = 1, sweep = 0) {
    const b = footOf(it, T); at(it, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, k);
    demo.addObstacle(v3[0], v3[2], (b[2] - b[0]) / 2 * it.sc * k, (b[3] - b[1]) / 2 * it.sc * k + sweep * it.sc, it.yaw);
  }
  // Lieu devant la façade (cap de la maquette = regard du lieu), à d u du devant de son emprise au sol.
  function front(it, T, kind, d, cap, spread, param = 0, tag = -1, mx = 0) {
    at(it, mx, footOf(it, T)[3] + d / it.sc);
    return demo.addSpot(kind, v3[0], 0, v3[2], it.yaw, cap, spread, param, tag);
  }
  // --- Disposition (appelée par la couche avant le tri des instances) : héros des strates et props du stade. c = contexte du site :
  // {table, key, world, gas, stage, doctrine, seed, fx, natural, era, forced, lat, lon, site, east, north, okAt(x, z), waterAt(x, z)}. ---
  function extras(items, c) {
    const W = c.gas ? 'gas' : c.world, biome = biomeIndex(W), rnd = mulberry32(((c.seed >>> 0) ^ c.key ^ 0x5EED) >>> 0);
    if (c.key !== site || W !== world){   // nouveau site : héros remis à zéro, foyers repeuplés de zéro
      site = c.key; world = W; fresh = true; t = 0;
      heroes.reset({world: W, doctrine: c.doctrine, gas: !!c.gas, biome, lat: c.lat, lon: c.lon});
      for (let s = 1; s <= 3; s++){ const S = c.gas ? GAS_HERO : HERO_SLOTS[s - 1]; heroes.setSlot(s, S.x, S.z); }
    }
    gas = !!c.gas; fx = c.fx & 7; doctrine = Math.max(0, c.doctrine | 0); seedN = ((c.seed >>> 0) ^ c.key) >>> 0;
    stormAt = fx & 2 ? .8 : fx & 5 ? .9 : .97; stormBit = fx & 1 ? 1 : fx & 4 ? 4 : 2; stormPh = (c.key % 997) / 997 * TAU;
    cities = cityCount({stage: c.stage, natural: c.natural, era: c.era, forced: c.forced, gas});
    if (battle){   // Blitz : héros et escorteurs sont sur la grille (bloc dynamique) ; une seule tranche par maquette
      for (let k = items.length - 1; k >= 0; k--) if (c.table[items[k].model].role === 'escorteur') items.splice(k, 1);
    } else heroes.update(cities, !fresh && demo.stats.population ? demo.stats.loyalty : loyaltyBase(doctrine));
    for (let s = 1; s <= 3; s++){
      const k = heroes.kinds[s], S = gas ? GAS_HERO : HERO_SLOTS[s - 1], seed8 = rnd() * 256 | 0, ph = rnd() * .25;
      if (battle || k < 0 || !S || items.length >= MAX_INSTANCES || (!S.air && !gas && !c.okAt(S.x, S.z))) continue;   // tirages gardés : props identiques
      const model = findModel(c.table, '*', HERO_KINDS[k]); if (model < 0) continue;
      items.push({n: 900 + s, model, x: S.x, y: S.y || 0, z: S.z, yaw: S.yaw, sc: 1, ph, outfit: biome, seed8, role: 'heros', hero: true, lod: 0,
        pose: 0, stage: gas ? 1 : s + 1, air: !!S.air, meta: heroes.metaOf(s, fx, seed8)});
    }
    if (gas) return;
    let bridged = false;
    for (let k = 0; k < PROP_SLOTS.length; k++){
      const R = PROP_SLOTS[k], role = R[1], seed8 = rnd() * 256 | 0, jit = .9 + .2 * rnd(), ph = rnd();
      if (R[0] > c.stage || items.length >= MAX_INSTANCES) continue;
      let model = findModel(c.table, W, role); if (model < 0 && role === 'cristal') model = findModel(c.table, W, 'rocher');
      if (model < 0 || (role === 'pont' ? bridged || !c.waterAt(R[2], R[3]) : !c.okAt(R[2], R[3]))) continue;
      if (role === 'pont') bridged = true;
      items.push({n: 800 + k, model, x: R[2], y: 0, z: R[3], yaw: R[4], sc: R[5] * (role === 'feu' || role === 'caisse' || role === 'pont' ? 1 : jit), ph, outfit: biome,
        seed8, role: 'prop', prop: role, hero: false, lod: 2, pose: 0, stage: R[0], meta: packInstanceMeta(PROP_INSTANCE_MAT, biome, fx, doctrine, 0, 0, 2, 0, seed8)});
    }
  }
  // --- Peuplement (après le bloc statique de la couche, first = nombre d'instances statiques ; ranges = tranches par maquette) :
  // lieux et obstacles du site, puis démographie (même site : ceux qui étaient là restent, les nouveaux arrivent par la lisière). ---
  function populate(items, c, firstIndex, ranges) {
    const T = c.table;
    rg = ranges; first = Math.min(MAX_INSTANCES, firstIndex); count = first;
    ['homme', 'femme', 'enfant', 'ambiance'].forEach((r, b) => { cit[b] = findModel(T, '*', r); });
    if (battle){ battleSlots(T); writeBattle(); return count; }   // Blitz : les piles à la place des habitants (à l'abri, démographie en pause)
    demo.setSite(c.site, c.east, c.north); demo.clear(); ring = false; homes = 0;
    if (gas) fleetSpots(items);
    else groundSpots(items, c);
    demo.populate({seed: seedN, stage: c.stage, doctrine, growth: c.growth ?? 1, climate: fx, grow: !fresh, env});   // LOT 8 : croissance de la constellation
    fresh = false;
    write(); return count;
  }
  // Géante gazeuse : 4 arcs de coursive (foyers 0 à 3) sur la Citadelle, le pont de la navette-foyer (foyer 4). Aucun obstacle :
  // on ne quitte jamais la coursive ni le pont.
  function fleetSpots(items) {
    const it = items.find(o => o.role === 'citadelle'), nv = items.find(o => o.role === 'navette');
    fleet.fill(0); if (!it) return;
    ring = true; homes = 4; fleet[0] = it.x; fleet[1] = it.z; fleet[2] = it.sc; fleet[3] = Math.round(it.ph * 255) / 255;
    const y = it.y + RING_TOP * it.sc; fleet[6] = y; fleet[7] = it.yaw;
    for (let k = 0; k < 4; k++) for (const [deg, tag] of [[0, -1], ...RING_STEPS]){
      const a = k * Math.PI / 2 + deg * Math.PI / 180; at(it, RING_R * Math.cos(a), RING_R * Math.sin(a));
      demo.addSpot(tag < 0 ? SPOT.HOME : SPOT.RING, v3[0], y, v3[2], Math.atan2(v3[0] - it.x, v3[2] - it.z), tag < 0 ? 3 : 2, tag < 0 ? .4 : .25, k, tag);   // regard vers le large
    }
    if (!nv) return;
    homes = 5; fleet[4] = nv.sc; fleet[5] = Math.round(nv.ph * 255) / 255; at(nv, 0, DECK_Z);
    demo.addSpot(SPOT.DECK, v3[0], nv.y + DECK_TOP * nv.sc, v3[2], nv.yaw + Math.PI / 2, 3, .42, 4, -1);
  }
  // Mondes à surface : lisière, feu de camp, place, foyers (la maison de la tranche garde la famille du LOT 2 à ses places),
  // ateliers (travail, abri météo), monument (garde, érudit) ; obstacles : bâtiments, véhicules au sol, héros au sol, feu, props.
  function groundSpots(items, c) {
    const T = c.table, es = EDGE_SCALE[Math.max(1, Math.min(4, c.stage | 0))];
    for (const [ex, ez] of EDGES) for (const k of [es, es * .75, es * .5]) if (c.okAt(ex * k, ez * k)){ demo.addSpot(SPOT.EDGE, ex * k, 0, ez * k, 0, 1, 0); break; }
    if (c.stage >= PLAZA.stage && c.okAt(PLAZA.x, PLAZA.z)) demo.addSpot(SPOT.SQUARE, PLAZA.x, 0, PLAZA.z, Math.PI, PLAZA.cap, PLAZA.spread);
    const foyers = items.filter(it => it.role === 'foyer').sort((a, b) => a.n - b.n);
    foyers.forEach((it, h) => {
      if (it.n === 0 && it.stage === 1){   // maison de la tranche : homme, femme, enfant du LOT 2 à leurs places, autres à la porte
        let r = 0; for (const L of SLICE_LAYOUT) if (L.kind === 1) demo.addSpot(SPOT.HOME, L.x, 0, L.z, L.yaw, 1, 0, h, r++);
        front(it, T, SPOT.HOME, .55, 2, .6, h, -1, 1.8);
      } else front(it, T, SPOT.HOME, .8, 4, .6, h);
    });
    homes = foyers.length;
    for (const it of items){
      if (it.role === 'atelier'){ front(it, T, SPOT.WORK, .95, 3, .6, WORK_ATELIER); front(it, T, SPOT.SHELTER, .45, 4, .5); }
      else if (it.role === 'monument') front(it, T, SPOT.WORK, .9, 3, .7, WORK_MONUMENT);
      else if (it.prop === 'feu') demo.addSpot(SPOT.CAMPFIRE, it.x, 0, it.z, 0, 8, 1.2);
    }
    // Obstacles par ordre d'importance (40 au plus) : bâtiments, véhicules, héros, feu, props.
    for (const pass of [0, 1, 2, 3]) for (const it of items){
      const t = T[it.model], kind = it.role === 'foyer' || it.role === 'atelier' || it.role === 'monument' ? 0 : it.role === 'heros' ? 2 : it.role === 'prop' ? 3 : 1;
      if (kind !== pass || it.air || t.lift > 0 || it.prop === 'pont') continue;
      block(it, T, it.hero ? 1.25 : 1, it.pose === 1 && t.anim === 2 ? 1.2 : 0);
    }
  }
  // Bloc dynamique : habitants dessinés (regroupés par maquette), positions locales, cap, pas, 32 bits ; sur la coursive, rotation
  // de l'anneau autour du centre de la Citadelle (angle lent du tempo × 0,5) et flottaison de la coque (comme le vertex shader).
  // LOT 8 : les visiteurs (vis.order, hommes puis femmes) suivent les habitants de leur tranche (homme, femme).
  function write() {
    const P4 = views.instPos, M = views.instMeta;
    const th = turret * .5, ct = Math.cos(th), st = Math.sin(th);
    const hr = .06 * fleet[2] * Math.sin(Math.PI * (beat * .25 + fleet[3])), hd = .06 * fleet[4] * Math.sin(Math.PI * (beat * .25 + fleet[5]));
    let o = first, s = 0, w = 0;
    for (let b = 0; b < 4; b++){
      const c = Math.max(0, Math.min(demo.counts[b], MAX_INSTANCES - o)), e = b < 2 && vis ? Math.max(0, Math.min(vis.counts[b], MAX_INSTANCES - o - c)) : 0;
      if (cit[b] >= 0 && rg[cit[b]]){ rg[cit[b]][0] = o; rg[cit[b]][1] = c + e; }
      for (let k = 0; k < c + e; k++, o++){
        const i = k < c ? demo.shown[s + k] : vis.order[w + k - c], q = o * 4, f = CMETA[i * 32 + CM.FLAGS];
        demo.localOf(i, v3);
        let x = v3[0], z = v3[2], y = v3[1], yaw = P[i * 8 + 3];
        if (f & FLAG.RING){ const dx = x - fleet[0], dz = z - fleet[1]; x = fleet[0] + ct * dx - st * dz; z = fleet[1] + st * dx + ct * dz; yaw -= th; y += hr; }
        else if (f & FLAG.DECK) y += hd;
        P4[q] = x; P4[q + 1] = y; P4[q + 2] = z;
        P4[q + 3] = packPosW(demo.scaleOf(i), yaw, f & FLAG.MOVING ? P[i * 8 + 7] : CMETA[i * 32 + CM.SEED] / 255);
        M[o] = demo.metaOf(i);
      }
      s += demo.counts[b]; if (b < 2 && vis) w += vis.counts[b];
    }
    count = o;
  }
  // --- Boucle (après la caméra) : o = {night, eyeX, eyeZ, phase, turret} (objet de la couche, réutilisé). Renvoie 1 = bloc dynamique
  // à renvoyer, 4 = tranches des habitants changées (renvoi complet), 8 = un héros émerge ou s'éteint (nouvelle disposition). ---
  function tick(dt, mask, o) {
    if (site < 0 || !rg) return 0;
    t += dt; beat = o.phase; turret = o.turret;
    if (battle){ writeBattle(); return 1; }   // Blitz : démographie et héros en pause, piles réécrites à chaque image
    env.night = o.night; env.eyeX = o.eyeX; env.eyeZ = o.eyeZ;
    env.storm = !gas && .5 + .5 * Math.sin(TAU * t / STORM_PERIOD + stormPh) > stormAt ? 1 : 0;
    env.climate = fx | (env.storm ? stormBit : 0);
    let code = demo.tick(dt, mask, env);
    if (mask & RATE.STATISTIC && heroes.update(cities, demo.stats.loyalty)) code |= 8;
    if (gas && demo.shownCount) code |= 1;
    if (vis && vis.dirty){ code |= vis.dirty & 5; vis.dirty = 0; }   // LOT 8 : visiteurs posés, en marche ou partis
    if (code & 5) write();
    return code;
  }
  // Image de la couche : œil de la caméra de plongée (out ; unit = 1 u en rayons) dans le repère du site, nuit, tempo ; puis tick.
  function frame(dt, mask, out, night, tempo, unit) {
    const e = out.eye, s = out.site, E = out.east, N = out.north, dx = e[0] - s[0], dy = e[1] - s[1], dz = e[2] - s[2];
    lifeIn.eyeX = (dx * E[0] + dy * E[1] + dz * E[2]) / unit; lifeIn.eyeZ = (dx * N[0] + dy * N[1] + dz * N[2]) / unit;
    lifeIn.night = night; lifeIn.phase = tempo.phase; lifeIn.turret = tempo.turret;
    return tick(dt, mask, lifeIn);
  }
  // Ombres portées (x, z, rayon, hauteur) des habitants du cercle héroïque les plus proches de l'œil, après les from ombres fixes ;
  // renvoie le nouveau compte (aucune sur la géante gazeuse : pas de sol).
  function casters(C, from, max) {
    const P4 = views.instPos, heroic = battle ? count - first : demo.counts[0] + demo.counts[1] + demo.counts[2] + (vis ? vis.counts[0] + vis.counts[1] : 0);
    let n = from, last = -1;
    for (; !gas && n < max; n++){
      let best = -1, bd = Infinity;
      for (let k = 0; k < heroic; k++){ const q = (first + k) * 4, d = (P4[q] - env.eyeX) ** 2 + (P4[q + 2] - env.eyeZ) ** 2; if (d > last && d < bd && P4[q + 1] > -30){ bd = d; best = q; } }
      if (best < 0) break;
      last = bd; C[n * 4] = P4[best]; C[n * 4 + 1] = P4[best + 2]; C[n * 4 + 2] = .2; C[n * 4 + 3] = .9;
    }
    return n;
  }
  // --- Blitz 60 s (LOT 6). La couche refait la disposition juste après : extras retire héros et escorteurs, populate pose les piles.
  // Terrain des 35 cases sous la grille : terre ferme → solide, eau ou sol interdit (lave) → liquide, géante gazeuse → gaz. ---
  function startBlitzBattle(c, reduced) {
    if (site < 0 || battle) return false;
    const C = gas ? GRID_GAS : GRID_GROUND, st = demo.stats;
    for (let i = 0; i < CELLS; i++){ cellLocal(i, ca); const x = C[0] + ca[0], z = C[2] + ca[1]; terrain[i] = gas ? STATE.GAS : !c.waterAt(x, z) && c.okAt(x, z) ? STATE.SOLID : STATE.LIQUID; }
    blitz.start({gas, doctrine, world, stage: c.stage, zonePower: heroes.zonePower, loyalty: st.population ? st.loyalty : loyaltyBase(doctrine), protesters: st.protesters,
      terrain, reduced, center: C});
    battle = true; return true;
  }
  function exitBlitzBattle() { if (!battle) return false; battle = false; blitz.exit(); return true; }
  // Chaque image (avant la caméra) : moteur (temps effectif, tick tactique sur la cadence HEROIC à 15 Hz du multi-rate) et verrou
  // Diorama Nord (0,65 s) ; la réactivité musicale (1 → 0,3 pendant le Blitz) se lit ensuite dans blitz.duck.
  function blitzStep(dt, mask, reduced, touch) {
    blitz.frame(dt, battle && (mask & RATE.HEROIC) !== 0);
    dio.update(dt, battle, reduced, blitz.grid, gas, !!touch);
  }
  function battleModel(T, k) {
    const kd = blitz.kind[k];
    if (kd === KIND.HEROS) return findModel(T, '*', HERO_KINDS[blitz.heroKind[k]] || HERO_KINDS[0]);
    return gas ? findModel(T, 'gas', 'escorteur') : findModel(T, '*', kd === KIND.GARDE ? 'homme' : kd === KIND.GARDIEN ? 'femme' : 'ambiance');
  }
  // Disposition : une tranche par maquette (piles regroupées), places fixes pour toute la partie (les piles absentes sous le sol).
  function battleSlots(T) {
    bModel.fill(-1); let o = first;
    for (let k = 0; k < STACKS; k++) if (blitz.kind[k] >= 0) bModel[k] = battleModel(T, k);
    for (let k = 0; k < STACKS; k++){
      const m = bModel[k]; if (m < 0 || bModel.indexOf(m) < k || !rg[m]) continue;
      const r0 = o;
      for (let j = k; j < STACKS; j++){
        if (bModel[j] !== m) continue;
        const kd = blitz.kind[j], hero = kd === KIND.HEROS, village = blitz.side[j] === SIDE.VILLAGE, t = T[m], hs = hero ? 1.25 : 1;
        const span = Math.max(t.max[0] - t.min[0], t.max[2] - t.min[2]) * hs, fit = gas && !hero ? (kd === KIND.MENEUR ? 2.4 : village ? 2 : 1.8) : 2.4;
        bFigs[j] = Math.max(0, Math.min(gas ? 1 : BLITZ_FIGS[kd], MAX_INSTANCES - o)); bSlot[j] = o; o += bFigs[j];
        bScale[j] = Math.max(.25, Math.min(kd === KIND.MENEUR && !gas ? 1.45 : 1, fit / span)); bLift[j] = Math.max(0, -t.min[1]) * bScale[j] * hs;
        bMeta[j] = hero ? (heroes.metaOf(blitz.strata[j], fx, 0) & ~(15 << 17 | 3 << 15 | 255 << 24)) >>> 0
          : packInstanceMeta(village ? (gas ? 20 : 8) : 21, gas ? 1 : kd === KIND.GARDE ? 6 : kd === KIND.GARDIEN ? 10 : 0, fx, doctrine, 0, 0, 0, 0, 0);
      }
      rg[m][0] = r0; rg[m][1] = o - r0;
    }
    count = o;
  }
  // Chaque image : figurines (autant que la part de PV restante), pas en cours, cap (vers le pas, sinon face à l'adversaire), pose
  // (3 marche, 4 frappe, 6 coup reçu), riposte (bits 15-16 : liseré du shader), sol courbe suivi comme la grille.
  function writeBattle() {
    const P4 = views.instPos, M = views.instMeta, E = blitz, g = E.grid;
    for (let k = 0; k < STACKS; k++){
      const f = bFigs[k]; if (bModel[k] < 0 || f <= 0) continue;
      const alive = E.cell[k] >= 0, moving = alive && E.moveT[k] < 1, F = FORM[f], hp = E.hpMax[k] > 0 ? Math.max(0, E.hp[k]) / E.hpMax[k] : 0;
      const shown = alive ? Math.max(1, Math.ceil(f * hp - 1e-6)) : 0;
      let yaw = E.side[k] === SIDE.VILLAGE ? Math.PI : 0;
      if (alive){ unitLocal(E, k, pt); if (moving && E.from[k] >= 0 && E.from[k] !== E.cell[k]){ cellLocal(E.from[k], ca); cellLocal(E.cell[k], cb); yaw = Math.atan2(cb[0] - ca[0], cb[1] - ca[1]); } }
      const pose = moving ? 3 : E.hitT[k] > .5 ? 6 : alive && E.atb[k] < .06 ? 4 : 0, c = Math.cos(yaw), s = Math.sin(yaw);
      const meta = (bMeta[k] | (alive ? E.rip[k] & 3 : 0) << 15 | pose << 17) >>> 0;
      for (let i = 0; i < f; i++){
        const q = (bSlot[k] + i) * 4, ox = F[i * 2], oz = F[i * 2 + 1], x = g[0] + pt[0] + c * ox + s * oz, z = g[2] + pt[1] - s * ox + c * oz;
        P4[q] = x; P4[q + 1] = i < shown ? g[1] + bLift[k] - (gas ? 0 : (x * x + z * z) / 1200) : -60; P4[q + 2] = z;
        P4[q + 3] = packPosW(bScale[k], yaw, moving ? (E.moveT[k] * 2 + i * .5) % 1 : (k * .37 + i * .21) % 1);
        M[bSlot[k] + i] = (meta | ((k * 13 + i * 29) & 63) << 24) >>> 0;
      }
    }
  }
  function reset() { site = -1; world = ''; rg = null; first = count = 0; fresh = true; fleet.fill(0); battle = false; blitz.exit(); dio.lock.w = dio.lock.v = 0; }
  return {measure, extras, populate, tick, frame, casters, reset, write, demo, heroes, env, blitz, lock: dio.lock, startBlitzBattle, exitBlitzBattle, blitzStep, fleet,
    attach(v) { vis = v; },   // LOT 8 : vue des visiteurs (track-travelers.mjs)
    get battle() { return battle; }, get gas() { return gas; }, get peace() { return !gas && doctrine === DOCTRINE.PAIX_NATURE; },
    get first() { return first; }, get count() { return count; }, get homes() { return homes; }, get cities() { return cities; },
    get blitzStats() {   // diagnostic (hors boucle)
      const E = blitz;
      return {on: battle, phase: E.phase, time: Math.round(E.timeLeft * 10) / 10, mode: E.mode, result: E.result, units: E.units, impacts: E.impacts, combos: E.combos,
        downs: E.downs, ramparts: E.ramparts, moves: E.moves, active: E.active, duck: Math.round(E.duck * 100) / 100, lock: Math.round(dio.lock.w * 1000) / 1000, drawn: battle ? count - first : 0};
    },
    get stats() {   // diagnostic (hors boucle)
      const s = demo.stats;
      return {population: s.population, residents: s.residents, homes: s.homes, present: s.present, away: s.away, heroic: s.heroic, ambient: s.ambient,
        loyalty: Math.round(s.loyalty * 100) / 100, protesters: s.protesters, cities, strata: heroes.strata, heroes: [1, 2, 3].map(k => heroes.kindOf(k)),
        zonePower: Math.round(heroes.zonePower * 100) / 100, storm: env.storm, drawn: count - first};
    }};
}
