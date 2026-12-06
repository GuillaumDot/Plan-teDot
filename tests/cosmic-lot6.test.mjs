// Pack cosmique · LOT 6 · essais unitaires (Node, sans navigateur) : node --test tests/cosmic-lot6.test.mjs
// Blitz 60 s : grille 7 × 5 (case en O(1), voisins, distances), chrono et barre ATB (5 à 6 s par coup), combos des 3 états, héros
// des strates, « Tenir 60 s » sans dégâts, verrou gazeuse (jamais de sol), arrêt sur image de 50 ms (aucun en « réduire les
// animations »), réactivité musicale à 30 %, déterminisme, aucune allocation dans les boucles ; pouce « zéro erreur » (aimantation
// 24 px, relâchement = action de l'aperçu, glissé hors grille = rien) ; Diorama Nord (ressort 0,65 s, grille dans la largeur) ;
// pont de la vie (piles dans le bloc dynamique, tranches par maquette, habitants à l'abri puis de retour, props inchangés).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import v8 from 'node:v8';
// Node ≥ 24 (V8 13) : Maglev/Turbolev mettent en boîte des flottants que TurboFan élimine (mesures du tas instables, 8 échecs sur 25 sans ce réglage,
// même code). Les mesures de tas de ce fichier se font avec le compilateur optimisant classique ; seuils inchangés.
if (parseInt(process.versions.v8) >= 13){ v8.setFlagsFromString('--no-maglev'); v8.setFlagsFromString('--no-turbolev'); v8.setFlagsFromString('--no-concurrent-recompilation'); }
import {allocateViews, VIEW_BYTES, VIEW_BYTES_LIMIT, createRateClock, tickRates, RATE, STATE, DOCTRINE, seedHash, mulberry32, unpackInstanceMeta} from '../assets/cosmic/world-v10/cosmic-contracts.mjs';
import {createDiveCamera, UNIT} from '../assets/cosmic/world-v10/cosmic-dive.mjs';
import {buildMegaVBO, findModel} from '../assets/cosmic/world-v10/mega-vbo-factory.mjs';
import {WORLD_MODELS} from '../assets/cosmic/world-v10/cosmic-world-models.mjs';
import {stageSlots, slotLooks, FLEET_SLOTS} from '../assets/cosmic/world-v10/cosmic-village.mjs';
import {createLife} from '../assets/cosmic/world-v10/cosmic-life.mjs';
import {createHeroes} from '../src/sim/heroes-strata.mjs';
import {createBlitzEngine, cellLocal, cellAtLocal, nearestCellLocal, hexDistance, NEIGHBORS, CELLS, COLS, ROWS, STACKS, HEX, GRID_HALF, GRID_GROUND, GRID_GAS,
  PHASE, ACT, COMBO, COMBO_MULT, SIDE, KIND, RESULT, BV, G, HIT_STOP_SEC, MUSIC_DUCK, INTRO_SEC, BLITZ_SEC} from '../src/combat/blitz-60s-engine.mjs';
import {createTouchView, screenToGrid, gridToScreen, createZeroMisclick, MAGNET_PX, CHANGE_SEE_SEC} from '../src/combat/zero-misclick-input.mjs';
import {createDioramaLock, DIORAMA, writeRings, tipText} from '../src/combat/blitz-renderer-hud.mjs';
const DT = 1 / 60;
// Partie sans navigateur : héros des strates (views.heroes), moteur, cadences du multi-rate (tick tactique à 15 Hz).
function game({world = 'earth', doctrine = DOCTRINE.TEMPEREE_ROYAUME, stage = 3, gas = false, cities = 4, loyalty = .6, reduced = false, terrain = null} = {}) {
  const views = allocateViews(), heroes = createHeroes(views);
  heroes.reset({world, doctrine, gas, biome: 0, lat: 0, lon: 0}); heroes.update(cities, loyalty);
  const E = createBlitzEngine(views), clock = createRateClock();
  E.start({gas, doctrine, world, stage, zonePower: heroes.zonePower, loyalty, protesters: 0, terrain, reduced});
  const step = (n = 1) => { let eff = 0; for (let i = 0; i < n; i++){ E.frame(DT, (tickRates(clock, DT) & RATE.HEROIC) !== 0); eff += E.eff; } return eff; };
  return {views, E, step, B: views.battle};
}
// Joueur automatique : attaque la meilleure cible (combo, dégâts), sinon avance vers le sud ; pouvoir du héros sur un Dissonant.
function play(g, frames = 75 * 60, watch = null) {
  const {E, step, B} = g;
  for (let f = 0; f < frames && E.phase !== PHASE.END; f++){
    step(); watch?.(f);
    if (E.phase !== PHASE.BATTLE) continue;
    if (E.powerReady && f % 30 === 0){
      E.armPower(true); let best = -1;
      for (let c = 0; c < CELLS && best < 0; c++) if (E.preview(c) === ACT.POWER && B[c * 4 + 1] >= 0 && E.side[B[c * 4 + 1]] === SIDE.DISSONANT) best = c;
      if (best >= 0) E.commit(best, E.preview(best)); else E.armPower(false);
      E.preview(-1);
    }
    if (E.active >= 0 && f % 20 === 0){
      let best = -1, bs = -1e9, ba = 0;
      for (let c = 0; c < CELLS; c++){
        const a = E.preview(c);
        if (a === ACT.ATTACK){ const s = 100 + E.info.mult * 10 + E.info.dmg * 50 + E.info.secs; if (s > bs){ bs = s; best = c; ba = a; } }
        else if (a === ACT.MOVE){ const s = 10 - (c / COLS | 0); if (s > bs){ bs = s; best = c; ba = a; } }
      }
      if (best < 0){ best = E.cell[E.active]; ba = ACT.GUARD; }
      E.preview(best); E.commit(best, ba);
    }
  }
  return E;
}
test('grille 7 × 5 : case sous un point en O(1), voisins symétriques, distances hexagonales', () => {
  assert.equal(CELLS, COLS * ROWS); assert.equal(CELLS, 35);
  const c = new Float64Array(2), rnd = mulberry32(6);
  for (let i = 0; i < CELLS; i++){ cellLocal(i, c); assert.equal(cellAtLocal(c[0], c[1]), i); }
  // Point au hasard dans la grille : la case rendue est celle dont le centre est le plus proche (définition d'un pavage hexagonal).
  for (let n = 0; n < 4000; n++){
    const x = (rnd() * 2 - 1) * GRID_HALF[0], z = (rnd() * 2 - 1) * GRID_HALF[1], k = cellAtLocal(x, z);
    let best = -1, bd = Infinity;
    for (let i = 0; i < CELLS; i++){ cellLocal(i, c); const d = (c[0] - x) ** 2 + (c[1] - z) ** 2; if (d < bd){ bd = d; best = i; } }
    if (k >= 0) assert.equal(k, best); else assert.ok(Math.sqrt(bd) > HEX * .85, 'point hors grille trop près d\'une case');
  }
  for (let i = 0; i < CELLS; i++) for (let d = 0; d < 6; d++){
    const j = NEIGHBORS[i * 6 + d]; if (j < 0) continue;
    assert.equal(hexDistance(i, j), 1); assert.ok(Array.from(NEIGHBORS.subarray(j * 6, j * 6 + 6)).includes(i), 'voisinage asymétrique');
    cellLocal(i, c); const a = [c[0], c[1]]; cellLocal(j, c); assert.ok(Math.abs(Math.hypot(c[0] - a[0], c[1] - a[1]) - HEX * Math.sqrt(3)) < 1e-9);
  }
  assert.ok(nearestCellLocal(-40, -40) >= 0 && nearestCellLocal(40, 40) >= 0);
});
test('chrono 60 s, ouverture de 0,65 s, barre ATB de 5 à 6 s par coup (terre ferme, sans brume ni racines)', () => {
  const g = game({stage: 4, cities: 6, loyalty: .8});
  assert.equal(g.E.phase, PHASE.INTRO);
  g.step(Math.ceil(INTRO_SEC / DT) + 1); assert.equal(g.E.phase, PHASE.BATTLE);
  assert.equal(Math.round(g.B[BV.G + G.TIME]), BLITZ_SEC);
  // Les Dissonants jouent seuls à ATB pleine : intervalles entre deux coups (retour de l'ATB à 0) pendant 25 s, au chrono tactique
  // (l'arrêt sur image de 50 ms suspend chrono et barres ; le tick à 15 Hz arrondit au 1/15 s supérieur), puis en temps réel.
  const last = new Float64Array(STACKS).fill(-1), lastReal = new Float64Array(STACKS).fill(-1), gaps = [], real = [];
  let t = 0;
  for (let f = 0; f < 25 * 60; f++){
    const before = Array.from(g.E.atb); g.step(); t += DT;
    const chrono = BLITZ_SEC - g.B[BV.G + G.TIME];
    for (let k = 0; k < STACKS; k++) if (g.E.side[k] === SIDE.DISSONANT && g.E.cell[k] >= 0 && before[k] > .9 && g.E.atb[k] < .1){
      if (last[k] >= 0){ gaps.push(chrono - last[k]); real.push(t - lastReal[k]); }
      last[k] = chrono; lastReal[k] = t;
    }
  }
  assert.ok(gaps.length >= 4, 'trop peu de coups mesurés : ' + gaps.length);
  for (const gap of gaps) assert.ok(gap >= 5 - 1e-3 && gap <= 6 + 1 / 15 + 1e-3, 'coup hors cadence : ' + gap.toFixed(3) + ' s');
  for (const r of real) assert.ok(r >= 5 - 1e-3 && r <= 6.5, 'coup hors cadence en temps réel : ' + r.toFixed(2) + ' s');
  assert.ok(g.B[BV.G + G.TIME] < BLITZ_SEC - 20);
});
test('combos des 3 états : aperçu = table de transition, multiplicateurs, Triple État ou Harmonie dans une vraie partie', () => {
  const g = game({stage: 4, cities: 6, loyalty: .8}), {E} = g, TRANS = [1, 2, 7, 5, 1, 3, 4, 6, 1];
  let checked = 0, triple = 0;
  play(g, 75 * 60, () => {
    if (E.phase !== PHASE.BATTLE || E.active < 0) return;
    for (let c = 0; c < CELLS; c++){
      if (E.preview(c) !== ACT.ATTACK) continue;
      const i = E.info, expect = TRANS[E.state[c] * 3 + E.elem[E.active]];
      if (i.combo < COMBO.TRIPLE){ assert.equal(i.combo, expect); assert.equal(i.mult, COMBO_MULT[expect]); checked++; } else triple++;
    }
    E.preview(-1);
  });
  assert.ok(checked > 20, 'aperçus vérifiés : ' + checked);
  assert.ok(E.combos > 0);
  assert.deepEqual([COMBO_MULT[COMBO.FUSION], COMBO_MULT[COMBO.VAPORISATION], COMBO_MULT[COMBO.CONDENSATION], COMBO_MULT[COMBO.SOLIDIFICATION], COMBO_MULT[COMBO.TRIPLE]], [1.5, 1.5, 1.5, .8, 2]);
  const p = game({doctrine: DOCTRINE.PAIX_NATURE, stage: 4, cities: 6, loyalty: .8}); let harmonie = false;
  play(p, 75 * 60, () => { if (p.E.lastCombo === COMBO.HARMONIE) harmonie = true; });
  assert.ok(harmonie || triple > 0, 'aucun Triple État ni Harmonie en deux parties');
});
test('héros des strates (heroStateBuf) et pouvoir à recharge ; victoire du joueur, brèche sans joueur', () => {
  const g = game({stage: 4, cities: 6, loyalty: .8});
  assert.ok(g.E.hero >= 0 && g.E.kind[g.E.hero] === KIND.HEROS && g.E.heroKind[g.E.hero] >= 0);
  assert.equal([0, 1, 2].filter(s => g.views.heroes[s * 8] > 0).length, [...g.E.kind].filter(k => k === KIND.HEROS).length);
  assert.equal(g.E.armPower(true), 0, 'pouvoir armé avant sa recharge');
  const won = play(g); assert.ok(won.result === RESULT.VICTOIRE, 'résultat ' + won.result);
  const idle = game({stage: 3}); idle.step(75 * 60); assert.equal(idle.E.result, RESULT.BRECHE);
});
test('« Tenir 60 s » (Paix-Nature) : aucune armée offensive, contrôle sans dégâts ; jamais sur la géante gazeuse', () => {
  const g = game({doctrine: DOCTRINE.PAIX_NATURE, stage: 4, cities: 6, loyalty: .8}), {E} = g;
  assert.equal(E.mode, 1);
  assert.ok([...E.kind].every((k, i) => E.side[i] !== SIDE.VILLAGE || k === KIND.GARDIEN || k === KIND.HEROS || k < 0));
  let controls = 0;
  g.step(Math.ceil(INTRO_SEC / DT) + 1);
  for (let f = 0; f < 60 * 60 && E.phase === PHASE.BATTLE; f++){
    g.step();
    if (E.active < 0 || f % 15) continue;
    for (let c = 0; c < CELLS; c++){
      if (E.preview(c) !== ACT.ATTACK) continue;
      const o = E.info.target, hp = E.hp[o], combo = E.info.combo;
      assert.equal(E.info.dmg, 0); assert.ok(E.info.secs > 0 || combo === COMBO.HARMONIE);
      E.commit(c, ACT.ATTACK); controls++;
      if (combo !== COMBO.HARMONIE) assert.equal(E.hp[o], hp, 'un gardien de paix a blessé un Dissonant');
      break;
    }
  }
  assert.ok(controls > 0);
  assert.equal(game({world: 'gas', gas: true, doctrine: DOCTRINE.PAIX_NATURE}).E.mode, 0);
});
test('verrou gazeuse : formation aérienne, cases de gaz ou de pluie, jamais de sol solide de toute la partie', () => {
  const g = game({world: 'gas', gas: true, doctrine: DOCTRINE.GAZEUSE_ANNEAUX, cities: 2}), {E} = g;
  assert.equal(g.B[BV.G + G.GAS], 1); assert.equal(g.B[BV.G + G.GY], GRID_GAS[1]);
  play(g, 75 * 60, () => { for (let i = 0; i < CELLS; i++) assert.notEqual(E.state[i], STATE.SOLID); });
  for (let k = 0; k < STACKS; k++) if (E.kind[k] >= 0) assert.notEqual(E.elem[k], STATE.SOLID);
});
test('arrêt sur image de 50 ms à l\'impact (aucune secousse), aucun en « réduire les animations » ; réactivité musicale à 30 %', () => {
  for (const reduced of [false, true]){
    const g = game({stage: 4, cities: 6, loyalty: .8, reduced}), {E} = g;
    let seen = false;
    for (let f = 0; f < 70 * 60 && !seen; f++){
      const imp = E.impacts; g.step(); if (E.phase === PHASE.BATTLE && E.active >= 0){ for (let c = 0; c < CELLS; c++) if (E.preview(c) === ACT.ATTACK){ E.commit(c, ACT.ATTACK); break; } E.preview(-1); }
      if (E.impacts > imp){
        seen = true;
        if (reduced){ assert.equal(E.stopping, false); E.frame(.01, false); assert.ok(Math.abs(E.eff - .01) < 1e-9); }
        else {
          assert.equal(E.stopping, true); assert.ok(Math.abs(g.B[BV.G + G.STOP] - HIT_STOP_SEC) < 1e-6);
          let frozen = 0; for (let i = 0; i < 5; i++){ E.frame(.01, false); frozen += E.eff; }
          assert.ok(frozen < 1e-9, 'le temps a avancé pendant l\'arrêt sur image'); assert.equal(E.stopping, false);
          E.frame(.01, false); assert.ok(Math.abs(E.eff - .01) < 1e-9);
        }
      }
    }
    assert.ok(seen, 'aucun impact');
    assert.ok(Math.abs(E.duck - MUSIC_DUCK) < .01, 'réactivité ' + E.duck);
    E.exit(); for (let i = 0; i < 90; i++) E.frame(DT, false);
    assert.ok(Math.abs(E.duck - 1) < .01);
  }
});
test('déterminisme et aucune allocation dans start, frame, tick, preview, commit (tas stable sur 30 000 images)', () => {
  const a = game({stage: 4, cities: 6, loyalty: .8}), b = game({stage: 4, cities: 6, loyalty: .8});
  play(a); play(b);
  assert.deepEqual(Array.from(a.B), Array.from(b.B));
  const g = game({stage: 4, cities: 6, loyalty: .8}), {E} = g;
  const opts = {gas: false, doctrine: 4, world: 'earth', stage: 4, zonePower: .3, loyalty: .6, protesters: 0, terrain: null, reduced: false}, clk = createRateClock();
  const run = n => { for (let i = 0; i < n; i++){ if (E.phase === PHASE.END) E.start(opts);
    E.frame(DT, (tickRates(clk, DT) & RATE.HEROIC) !== 0); if (E.active >= 0){ const c = (i * 7) % CELLS, act = E.preview(c); if (act > 0) E.commit(c, act); } } };
  // Octets alloués par image : tas mesuré par tranches de 1 000 images (médiane : une tranche où passe le ramasse-miettes est écartée).
  // Les scalaires du moteur vivent dans un Float64Array : aucun nombre mis en boîte par image (avant : 48 à 64 octets par image).
  run(3000);
  // Régime établi : sur une machine chargée, le compilateur optimisant finit parfois après les 3 000 premières images ; on attend (60 000 images au plus)
  // une tranche sous le seuil. Un vrai allocateur ne l'atteint jamais et échoue à la mesure ci-dessous, seuil inchangé.
  for (let r = 0; r < 60; r++){ const h = v8.getHeapStatistics().used_heap_size; run(1000); if (v8.getHeapStatistics().used_heap_size - h < 16 * 1000) break; }
  const per = [];
  for (let c = 0; c < 30; c++){ const h = v8.getHeapStatistics().used_heap_size; run(1000); per.push(v8.getHeapStatistics().used_heap_size - h); }
  per.sort((x, y) => x - y);
  assert.ok(per[15] < 16 * 1000, 'tas : +' + per[15] + ' octets pour 1 000 images');
});
// Caméra de plongée verrouillée en Diorama Nord sur un écran de téléphone (390 × 844 px, planète en gros plan) + vue tactile.
function diorama(gas = false) {
  const W = 390, H = 844, body = {x: 195, y: 422, r: 900}, R = body.r / .92, win = [-body.x / R, (body.y - H) / R, (W - body.x) / R, body.y / R];
  const cam = createDiveCamera(), dio = createDioramaLock(), basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], C = gas ? GRID_GAS : GRID_GROUND;
  let out = null;
  for (let f = 0; f < 120; f++){ dio.update(DT, true, false, C, gas); out = cam.update({basis, win, dive: .6, dt: DT, lock: dio.lock}); }
  const V = createTouchView();
  V.bx = body.x; V.by = body.y; V.R = R; V.cx = (win[0] + win[2]) / 2; V.cy = (win[1] + win[3]) / 2; V.hx = (win[2] - win[0]) / 2; V.hy = (win[3] - win[1]) / 2;
  for (let k = 0; k < 3; k++){ V.eye[k] = out.eye[k]; V.rayR[k] = out.rayR[k]; V.rayU[k] = out.rayU[k]; V.rayF[k] = out.rayF[k]; V.site[k] = out.site[k]; V.east[k] = out.east[k]; V.north[k] = out.north[k]; V.grid[k] = C[k]; }
  for (let k = 0; k < 16; k++) V.mvp[k] = out.mvp[k];
  V.unit = UNIT; V.px = 1; V.ok = true;
  return {V, out, W, H, dio};
}
test('Diorama Nord : ressort critique (98 % en 0,65 s), coupe franche en « réduire les animations », grille entière dans la largeur', () => {
  const d = createDioramaLock(); let t = 0;
  while (t < DIORAMA.sec - 1e-9){ d.update(DT, true, false, GRID_GROUND, false); t += DT; }
  assert.ok(d.lock.w >= .98 && d.lock.w <= 1, 'w à 0,65 s : ' + d.lock.w);
  const r = createDioramaLock(); r.update(DT, true, true, GRID_GROUND, false); assert.equal(r.lock.w, 1);
  for (const gas of [false, true]){
    const {V, W, H} = diorama(gas), s = new Float64Array(2), c = new Float64Array(2);
    for (let i = 0; i < CELLS; i++){
      cellLocal(i, c); assert.ok(gridToScreen(V, c[0], c[1], 0, s));
      assert.ok(s[0] > 12 && s[0] < W - 12 && s[1] > H * .3 && s[1] < H - 160, 'case ' + i + ' hors cadre : ' + s[0].toFixed(0) + ', ' + s[1].toFixed(0));
    }
    // Le village (et le monument) restent au-dessus de la grille, en toile de fond au nord.
    gridToScreen(V, -V.grid[0], -V.grid[2], 0, s); cellLocal(31, c); const top = new Float64Array(2); gridToScreen(V, c[0], c[1], 0, top);
    assert.ok(s[1] < top[1], 'le village n\'est pas au nord de la grille à l\'écran');
  }
});
test('pouce « zéro erreur » : aimantation 24 px, relâchement = action de l\'aperçu, glissé hors grille = rien, changement vu 0,25 s', () => {
  const g = game({stage: 4, cities: 6, loyalty: .8}), {E} = g, {V} = diorama(), I = createZeroMisclick(E, V);
  const s = new Float64Array(2), c = new Float64Array(2), q = new Float64Array(2);
  for (let i = 0; i < CELLS; i++){ cellLocal(i, c); gridToScreen(V, c[0], c[1], 0, s); screenToGrid(V, s[0], s[1], q); assert.equal(cellAtLocal(q[0], q[1]), i); }
  g.step(Math.ceil(INTRO_SEC / DT) + 1);
  while (E.active < 0) g.step();
  // Aimantation : juste sous la rangée sud (dans les 24 px), la case la plus proche est visée ; 60 px plus bas, plus rien.
  cellLocal(3, c); gridToScreen(V, c[0], c[1] - HEX * .9, 0, s);
  assert.ok(I.down(1, s[0], s[1] + 10)); assert.equal(I.cell, 3); assert.equal(I.off, false);
  I.move(1, s[0], s[1] + 10 + MAGNET_PX * 2.5); assert.equal(I.cell, -1); assert.equal(I.off, true);
  const moves = E.moves, B0 = Array.from(g.B.subarray(0, 140));
  assert.equal(I.up(1, s[0], s[1] + 10 + MAGNET_PX * 2.5), ACT.RIEN, 'un relâchement hors grille a joué');
  assert.equal(E.moves, moves);
  assert.deepEqual(Array.from(g.B.subarray(0, 140)).map((v, i) => i % 4 === 2 ? 0 : v), B0.map((v, i) => i % 4 === 2 ? 0 : v));
  // Relâchement sur une case de déplacement : exécution immédiate de l'action montrée.
  let target = -1; for (let i = 0; i < CELLS && target < 0; i++) if (E.preview(i) === ACT.MOVE) target = i;
  E.preview(-1); assert.ok(target >= 0);
  cellLocal(target, c); gridToScreen(V, c[0], c[1], 0, s);
  I.down(2, s[0], s[1]); assert.equal(I.act, ACT.MOVE); assert.equal(I.up(2, s[0], s[1]), ACT.MOVE); assert.equal(E.moves, moves + 1);
  // Action changée sous le doigt (le terrain bouge) : refus tant qu'elle n'a pas été vue 0,25 s.
  while (E.active < 0) g.step();
  let t2 = -1; for (let i = 0; i < CELLS && t2 < 0; i++) if (E.preview(i) === ACT.MOVE) t2 = i;
  E.preview(-1); cellLocal(t2, c); gridToScreen(V, c[0], c[1], 0, s);
  I.down(3, s[0], s[1]); I.state.board = true; I.state.seen = 0; I.frame(CHANGE_SEE_SEC / 2);
  assert.equal(I.up(3, s[0], s[1]), ACT.RIEN);
  // Second pouce sur la grille ignoré pendant la visée ; pointercancel annule.
  I.down(4, s[0], s[1]); assert.equal(I.down(5, s[0], s[1]), false); I.cancel(4); assert.equal(I.aiming, false);
  assert.ok(I.state.cancels >= 3 && I.state.plays >= 1);
});
test('HUD et rendu : aperçu en texte, anneaux des piles, aucun backdrop-filter, fichiers ≤ 350 lignes, vues < 62 Ko', () => {
  const g = game({stage: 4, cities: 6, loyalty: .8}), rings = new Float32Array(STACKS * 4);
  g.step(Math.ceil(INTRO_SEC / DT) + 1); while (g.E.active < 0) g.step();
  writeRings(g.E, g.B, rings);
  for (let k = 0; k < STACKS; k++) assert.equal(rings[k * 4 + 3] < 0, !(g.B[BV.STACK + k * 8] >= 0 && g.B[BV.STACK + k * 8 + 3] > 0));
  let shown = false; for (let c = 0; c < CELLS && !shown; c++) if (g.E.preview(c) > 0){ assert.ok(tipText(g.E).length > 3); shown = true; }
  assert.ok(shown);
  const files = ['src/combat/blitz-60s-engine.mjs', 'src/combat/zero-misclick-input.mjs', 'src/combat/blitz-renderer-hud.mjs', 'assets/cosmic/world-v10/cosmic-blitz.mjs',
    'assets/cosmic/world-v10/cosmic-life.mjs', 'assets/cosmic/world-v10/cosmic-layer.mjs', 'assets/cosmic/world-v10/cosmic-layer-kit.mjs', 'assets/cosmic/world-v10/cosmic-dive.mjs',
    'assets/cosmic/world-v10/cosmic-instances-glsl.mjs', 'assets/cosmic/world-v10/cosmic-ground.mjs'];
  for (const f of files){
    const txt = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.ok(txt.split('\n').length - 1 <= 350, f + ' dépasse 350 lignes');
    assert.ok(!/backdrop-filter\s*:/.test(txt), f + ' : backdrop-filter');
    assert.ok(!/from ['"](?!\.)/.test(txt), f + ' : dépendance externe');
  }
  assert.ok(VIEW_BYTES < VIEW_BYTES_LIMIT);
});
// Pont de la vie : disposition de la couche sans GL (bloc statique, extras, populate) avant, pendant et après le Blitz.
const A = buildMegaVBO(WORLD_MODELS), T = A.table;
function layout(life, w, doctrine, ctx) {
  const gas = w === 'gas', rnd = mulberry32(ctx.seed ^ ctx.key), items = [];
  (gas ? FLEET_SLOTS.map(S => ({stage: 1, pose: 0, ...S})) : stageSlots(ctx.stage)).forEach((S, n) => {
    const ph = rnd() * .25, seed8 = rnd() * 256 | 0;
    if (S.role === 'habitant' || S.role === 'heros') return;
    let model = -1; for (const r of slotLooks(S, gas ? 'gas' : w, doctrine)){ model = findModel(T, S.world || (gas ? 'gas' : w), r); if (model >= 0) break; }
    if (model < 0 || T[model].water) return;
    items.push({n, model, x: S.x, y: S.y || 0, z: S.z, yaw: S.yaw, sc: S.scale, ph, outfit: 0, seed8, role: S.role, hero: false, lod: 2, pose: S.pose || 0, stage: S.stage});
  });
  life.extras(items, ctx);
  items.sort((a, b) => a.model - b.model || a.n - b.n);
  const ranges = T.map(() => [0, 0]);
  items.forEach((it, k) => { const r = ranges[it.model]; if (!r[1]) r[0] = k; r[1]++; });
  return {items, ranges, total: life.populate(items, ctx, items.length, ranges)};
}
test('pont de la vie : startBlitzBattle / exitBlitzBattle, piles dans le bloc dynamique (tranches par maquette), habitants à l\'abri', () => {
  for (const [w, doctrine] of [['earth', DOCTRINE.TEMPEREE_ROYAUME], ['earth', DOCTRINE.PAIX_NATURE], ['gas', DOCTRINE.GAZEUSE_ANNEAUX], ['aquatic', DOCTRINE.OCEANIQUE]]){
    const views = allocateViews(), life = createLife(views), gas = w === 'gas';
    life.measure(A);
    const ctx = {table: T, key: 777, world: w, gas, stage: 4, doctrine, seed: seedHash('essai-lot6'), fx: 0, natural: 0, era: 5, forced: true, lat: .3, lon: 1.2,
      site: [0, 0, 1], east: [1, 0, 0], north: [0, 1, 0], okAt: () => true, waterAt: (x, z) => w === 'aquatic' && z < -11};
    const before = layout(life, w, doctrine, ctx), props = before.items.filter(i => i.role === 'prop').map(i => [i.model, i.sc, i.seed8]);
    assert.ok(life.startBlitzBattle(ctx, false)); assert.equal(life.battle, true); assert.equal(life.peace, w === 'earth' && doctrine === DOCTRINE.PAIX_NATURE);
    const during = layout(life, w, doctrine, ctx);
    assert.deepEqual(during.items.filter(i => i.role === 'prop').map(i => [i.model, i.sc, i.seed8]), props, 'props changés par le Blitz');
    assert.equal(during.items.filter(i => i.hero || T[i.model].role === 'escorteur').length, 0, 'héros ou escorteurs restés hors de la grille');
    if (w === 'aquatic') assert.ok([...life.blitz.state].includes(STATE.LIQUID));
    const clock = createRateClock(), eye = {eye: [0, 0, 1.05], site: [0, 0, 1], east: [1, 0, 0], north: [0, 1, 0]}, tempo = {phase: 0, turret: 0};
    for (let f = 0; f < 120; f++){ life.blitzStep(DT, tickRates(clock, DT), false); assert.equal(life.frame(DT, RATE.FRAME, eye, 0, tempo, UNIT), 1); }
    const P = views.instPos, M = views.instMeta, o = {}, C = gas ? GRID_GAS : GRID_GROUND, used = [];
    during.ranges.forEach((r, m) => { if (r[1] > 0) used.push([r[0], r[1], m]); });
    used.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < used.length; i++) assert.ok(used[i][0] >= used[i - 1][0] + used[i - 1][1], 'tranches qui se chevauchent');
    assert.equal(used.reduce((n, r) => n + r[1], 0), life.count, 'instances hors tranche');
    let shown = 0;
    for (let i = life.first; i < life.count; i++){
      unpackInstanceMeta(M[i], o);
      assert.ok(o.materialId === 8 || o.materialId === 20 || o.materialId === 21 || (o.materialId === 9 && o.isHero === 1), 'matière ' + o.materialId);
      if (P[i * 4 + 1] < -30) continue;
      shown++;
      assert.ok(Math.abs(P[i * 4] - C[0]) <= GRID_HALF[0] + .6 && Math.abs(P[i * 4 + 2] - C[2]) <= GRID_HALF[1] + .6, 'figurine hors de la grille');
      if (gas) assert.ok(P[i * 4 + 1] >= C[1] - 1e-6, 'verrou gazeuse : une pile touche un sol');
    }
    assert.ok(shown >= 6, 'figurines visibles : ' + shown);
    assert.ok(life.blitzStats.lock > .99 && Math.abs(life.blitzStats.duck - MUSIC_DUCK) < .02);
    assert.ok(life.exitBlitzBattle()); assert.equal(life.battle, false);
    const after = layout(life, w, doctrine, ctx);
    assert.equal(after.items.length, before.items.length); assert.equal(after.total, before.total, 'habitants non revenus');
    // Phase 5 (Dot Visuels) : retour du Diorama Nord plus doux (ω 4,5 au lieu de 9) : 98 % en ≈ 1,3 s au lieu de 0,65 s.
    for (let f = 0; f < 80; f++) life.blitzStep(DT, tickRates(clock, DT), false);
    assert.ok(life.lock.w < .02);
  }
});
