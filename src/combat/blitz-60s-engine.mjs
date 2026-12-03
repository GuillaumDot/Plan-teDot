// Pack cosmique · LOT 6 (Claude, 03/12/2026) : cœur tactique du Blitz de 60 s (fin de Phase 3, MASTER_BUILD_V2 §6).
// Pur calcul : aucun DOM, aucun GL, aucune allocation après createBlitzEngine (tableaux typés fixes ; ni fermeture, ni tableau,
// ni chaîne créés dans start, tick, frame, preview ou commit). Déterministe : aucun tirage, même partie pour les mêmes gestes.
// - Grille hexagonale 7 × 5 (pointe en haut, rangées impaires décalées vers l'est), coordonnées axiales précalculées, case sous un
//   point en O(1) (arrondi cubique). Rangée 0 au sud (arrivée des Dissonants), rangée 4 au nord (remparts, village en toile de fond).
// - Chrono 60 s et barre ATB : chaque pile agit toutes les 5 à 6 s selon sa vitesse (plus lente sur l'eau ou dans la brume) ; les
//   Dissonants jouent seuls à ATB pleine, les piles du village attendent l'ordre du pouce (la pile prête la plus ancienne d'abord).
// - Combos des 3 états : l'élément d'un coup fait passer la case visée à son état (fusion, vaporisation, condensation × 1,5 ;
//   sens inverse × 0,8 ; même état : résonance) ; trois états sur la même case en 8 s = Triple État (× 2, éclats autour).
// - Héros des strates (views.heroes du LOT 5) : fiche heroBlitzStats, moral, puissance de zone, pouvoir à recharge (bouton du HUD).
// - Mode « Tenir 60 s » (doctrine Paix-Nature) : aucune armée offensive ; racines, sortilèges et brumes contrôlent sans blesser ;
//   un Triple État y devient Harmonie (le Dissonant se dissipe).
// - Verrou gazeuse : formation aérienne, cases de gaz ou de pluie, jamais de sol. Arrêt sur image de 50 ms à chaque impact (aucune
//   secousse ; aucun en « réduire les animations »), réactivité musicale à 30 %.
// Sortie : vue partagée views.battle (grille 35 × 4, 12 piles × 8, 20 globaux), lue par le rendu, l'entrée tactile et le HUD.
import {STATE, DOCTRINE} from '../../assets/cosmic/world-v10/cosmic-contracts.mjs';
import {heroBlitzStats} from '../sim/heroes-strata.mjs';
export const COLS = 7, ROWS = 5, CELLS = 35, STACKS = 12;
export const BLITZ_SEC = 60, INTRO_SEC = .65, HIT_STOP_SEC = .05, MUSIC_DUCK = .3, COMBO_SEC = 8, RAMPARTS = 3, MOVE_SEC = .35, POWER_RANGE = 3;
export const HEX = 1.5, HEX_W = HEX * Math.sqrt(3), ROW_H = HEX * 1.5;       // rayon d'une case (u) : 2,6 u d'est en ouest
export const GRID_HALF = Object.freeze([HEX_W * 3.75, ROW_H * 2 + HEX]);        // demi-largeur, demi-profondeur de la grille (u)
// Centre de la grille (repère du site, u : x est, y haut, z nord) : au sud du village, le monument au nord en toile de fond ;
// sur la géante gazeuse, plan de formation à 3 u au-dessus des nuages, au sud de la Citadelle d'Anneau.
export const GRID_GROUND = Object.freeze([0, 0, -9.5]), GRID_GAS = Object.freeze([0, 3, -16]);
// views.battle : cases (état, occupant, marque, impact), piles (case, camp, sorte, PV, ATB, riposte, élément, pas), globaux.
export const BV = Object.freeze({CELL: 0, CELL_F: 4, STACK: 140, STACK_F: 8, G: 236});
export const G = Object.freeze({TIME: 0, PHASE: 1, ACTIVE: 2, STOP: 3, DUCK: 4, MODE: 5, RESULT: 6, COMBOS: 7, LAST_COMBO: 8, POWER: 9, ARMED: 10,
  WAVE: 11, DOWN: 12, MOVES: 13, RAMPARTS: 14, GAS: 15, GX: 16, GY: 17, GZ: 18, HERO: 19});
export const SIDE = Object.freeze({VILLAGE: 0, DISSONANT: 1});
export const KIND = Object.freeze({GARDE: 0, GARDIEN: 1, HEROS: 2, DISSONANT: 3, MENEUR: 4});
export const ABILITY = Object.freeze({FRAPPE: 0, RACINES: 1, SORTILEGE: 2, BRUME: 3});   // racines = solide, sortilège = liquide, brume = gaz
export const RIPOSTE = Object.freeze({CIVIL: 0, PRET: 1, BRULE: 2, SELECTION: 3});
export const PHASE = Object.freeze({OFF: 0, INTRO: 1, BATTLE: 2, END: 3});
export const RESULT = Object.freeze({NONE: 0, VICTOIRE: 1, TENU: 2, BRECHE: 3, DEFAITE: 4});
export const ACT = Object.freeze({REFUS: -1, RIEN: 0, MOVE: 1, ATTACK: 2, GUARD: 3, SELECT: 4, POWER: 5});
export const MARK = Object.freeze({NONE: 0, MOVE: 1, RANGE: 2, AIM: 3, REFUS: 4, AREA: 5, ACTIVE: 6});
export const COMBO = Object.freeze({NONE: 0, RESONANCE: 1, FUSION: 2, VAPORISATION: 3, CONDENSATION: 4, SOLIDIFICATION: 5, LIQUEFACTION: 6,
  SUBLIMATION: 7, TRIPLE: 8, HARMONIE: 9, TEMPETE: 10});
export const COMBO_NAMES = Object.freeze(['', 'Résonance', 'Fusion', 'Vaporisation', 'Condensation', 'Solidification', 'Liquéfaction', 'Sublimation',
  'Triple État', 'Harmonie', 'Tempête']);
const TRANS = Int8Array.of(1, 2, 7, 5, 1, 3, 4, 6, 1);                       // [état de la case × 3 + élément du coup] → combo
export const COMBO_MULT = Object.freeze([1, 1, 1.5, 1.5, 1.5, .8, .8, .8, 2, 2, 2]);
// Fiches : PV, attaque, défense, vitesse (1 → 6 s par coup, 1,6 → 5 s), portée, déplacement (gardiens : contrôle, aucune attaque).
const SHEET = Object.freeze([[36, 10, 10, 1.15, 1, 2], [30, 0, 9, 1.2, 3, 2], [0, 0, 0, 1, 1, 2], [26, 9, 7, 1, 1, 2], [44, 12, 10, 1.05, 2, 1]]);
const HERO_ELEMENT = Int8Array.of(0, 0, 2, 2, 1, 2, 1);   // royaume, brigand, bébé dragon, dragon ancien, convoi, tisseur de brume, amiral
const WORLD_ELEMENT = Object.freeze({earth: 0, aquatic: 1, rock: 0, volcanic: 1, ice: 0, spectralMetallic: 2, gas: 2});
const GARDES = Int8Array.of(2, 2, 3, 3, 4), FOES = Int8Array.of(4, 4, 5, 6, 7), WAVE_AT = Float32Array.of(0, 20, 40);
// Places de départ : héros au centre des remparts, piles du village devant eux ; Dissonants par la lisière sud.
const HOME = Int8Array.of(31, 30, 32, 22, 26, 24, 29, 33, 21, 27), SPAWN = Int8Array.of(3, 1, 5, 0, 6, 2, 4, 10, 8, 12);
// Géométrie (calculée une fois au chargement) : coordonnées axiales et 6 voisins de chaque case (-1 hors grille).
const AQ = new Int8Array(CELLS), AR = new Int8Array(CELLS), NB = new Int8Array(CELLS * 6).fill(-1), DQ = [1, 1, 0, -1, -1, 0], DR = [0, -1, -1, 0, 1, 1];
export const cellOf = (col, row) => col >= 0 && col < COLS && row >= 0 && row < ROWS ? row * COLS + col | 0 : -1;
for (let i = 0; i < CELLS; i++){ const r = i / COLS | 0; AQ[i] = i - r * COLS - (r - (r & 1)) / 2; AR[i] = r; }
for (let i = 0; i < CELLS; i++) for (let d = 0; d < 6; d++){ const q = AQ[i] + DQ[d], r = AR[i] + DR[d]; NB[i * 6 + d] = r < 0 || r >= ROWS ? -1 : cellOf(q + (r - (r & 1)) / 2, r); }
export const NEIGHBORS = NB;
export const rowOf = i => AR[i];
export const hexDistance = (a, b) => { const dq = AQ[a] - AQ[b], dr = AR[a] - AR[b]; return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2; };
// Centre d'une case dans le repère de la grille (u, x est, z nord, origine au centre de la grille).
export function cellLocal(i, out) { const r = i / COLS | 0, c = i - r * COLS; out[0] = (c + .5 * (r & 1) - 3.25) * HEX_W; out[1] = (r - 2) * ROW_H; return out; }
const X0 = -3.25 * HEX_W, Z0 = -2 * ROW_H, S3 = Math.sqrt(3) / 3;
const QT = 0, QI = 1, QE = 2, QS = 3, QD = 4, QP = 5, QM = 6, QA = 7, QC = 8, QF = 9;   // scalaires du moteur (Float64Array Q, aucun nombre en boîte)
// Case sous un point du repère de la grille, en O(1) : axial fractionnaire puis arrondi cubique ; -1 hors de la grille.
export function cellAtLocal(x, z) {
  const X = x - X0, Y = z - Z0, qf = (S3 * X - Y / 3) / HEX, rf = 2 / 3 * Y / HEX, sf = -qf - rf;
  let q = Math.round(qf), r = Math.round(rf); const s = Math.round(sf), dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s;
  return r < 0 || r >= ROWS ? -1 : cellOf(q + (r - (r & 1)) / 2, r);
}
// Case de la grille la plus proche d'un point extérieur (bord le plus proche), pour l'aimantation.
export function nearestCellLocal(x, z) {
  const r = Math.max(0, Math.min(ROWS - 1, Math.round((z - Z0) / ROW_H)));
  return cellOf(Math.max(0, Math.min(COLS - 1, Math.round((x - X0) / HEX_W - .5 * (r & 1)))), r);
}
export function createBlitzEngine(views) {
  const V = views.battle, H = views.heroes;
  const cell = new Int8Array(STACKS).fill(-1), from = new Int8Array(STACKS).fill(-1), side = new Int8Array(STACKS), kind = new Int8Array(STACKS),
    heroKind = new Int8Array(STACKS).fill(-1), strata = new Int8Array(STACKS), elem = new Int8Array(STACKS), abil = new Int8Array(STACKS),
    range = new Int8Array(STACKS), steps = new Int8Array(STACKS), rip = new Int8Array(STACKS), guard = new Int8Array(STACKS), spawnWave = new Int8Array(STACKS);
  const hp = new Float32Array(STACKS), hpMax = new Float32Array(STACKS), atk = new Float32Array(STACKS), def = new Float32Array(STACKS),
    turn = new Float32Array(STACKS), atb = new Float32Array(STACKS), rootT = new Float32Array(STACKS), slowT = new Float32Array(STACKS),
    moveT = new Float32Array(STACKS).fill(1), hitT = new Float32Array(STACKS), readyAt = new Float32Array(STACKS);
  const state = new Int8Array(CELLS), occ = new Int8Array(CELLS).fill(-1), mark = new Int8Array(CELLS), seen = new Int8Array(CELLS), trans = new Int8Array(CELLS),
    impact = new Float32Array(CELLS), comboT = new Float32Array(CELLS), dist = new Int8Array(CELLS), queue = new Int8Array(CELLS);
  // Aperçu du pouce (objet réutilisé, lu par le HUD) : action, pile, cible, case, dégâts (part des PV), riposte, combo, multiplicateur.
  const info = {act: 0, unit: -1, target: -1, cell: -1, dmg: 0, riposte: 0, combo: 0, mult: 1, ability: 0, secs: 0}, stats = {}, grid = new Float32Array(3), Q = Float64Array.of(BLITZ_SEC, 0, 0, 0, 1, 0, 1, 0, 0, 0);
  let phase = 0, active = -1, mode = 0, result = 0, combos = 0, lastCombo = 0, armed = 0, wave = 0, downs = 0, moves = 0, ramparts = RAMPARTS,
    gas = false, hero = -1, reduced = false, zone = 0, n = 0, aim = -1, impacts = 0;
  // --- Mise en place ---
  function unit(k, sd, kd, e, hpv, a, d, speed, rg, st, c) {
    side[k] = sd; kind[k] = kd; elem[k] = gas && e === STATE.SOLID ? STATE.LIQUID : e; hp[k] = hpMax[k] = hpv; atk[k] = a; def[k] = d;
    turn[k] = Math.max(5, Math.min(6, 6 - (speed - 1) / .6)); range[k] = rg; steps[k] = st; rip[k] = RIPOSTE.PRET; guard[k] = 0;
    atb[k] = 0; rootT[k] = slowT[k] = hitT[k] = 0; moveT[k] = 1; readyAt[k] = 0; abil[k] = kd === KIND.GARDIEN ? 1 + e : 0;
    if (c >= 0 && occ[c] < 0){ cell[k] = from[k] = c; occ[c] = k; }
  }
  // o = {gas, doctrine, world, stage, zonePower, loyalty, protesters, terrain (Int8Array 35 : état initial des cases, ou null), reduced, center}
  function start(o) {
    for (let k = 0; k < STACKS; k++){ cell[k] = from[k] = heroKind[k] = kind[k] = -1; hp[k] = hpMax[k] = 0; spawnWave[k] = -1; }   // kind -1 : pile inutilisée
    occ.fill(-1); mark.fill(0); seen.fill(0); trans.fill(0); impact.fill(0); comboT.fill(0);
    gas = !!o.gas; reduced = !!o.reduced; mode = !gas && o.doctrine === DOCTRINE.PAIX_NATURE ? 1 : 0;
    zone = Math.max(0, Math.min(.8, +o.zonePower || 0));
    const stage = Math.max(1, Math.min(4, o.stage | 0)), g0 = WORLD_ELEMENT[gas ? 'gas' : o.world] ?? 0, C = o.center || (gas ? GRID_GAS : GRID_GROUND);
    grid[0] = C[0]; grid[1] = C[1]; grid[2] = C[2];
    for (let i = 0; i < CELLS; i++) state[i] = gas ? STATE.GAS : o.terrain ? Math.max(0, Math.min(2, o.terrain[i])) : STATE.SOLID;
    // Village : héros des strates (heroStateBuf : strate, héros, moral, recharge), puis gardes (ou gardiens de paix), 3 états en main.
    n = 0; hero = -1; let h = 0;
    for (let s = 0; s < 3; s++){
      const o8 = s * 8; if (!(H[o8] > 0) || H[o8 + 1] < 0) continue;
      const S = heroBlitzStats(H[o8 + 1] | 0, H[o8] | 0, stats), m = .8 + .4 * Math.max(0, Math.min(1, H[o8 + 2]));
      unit(n, SIDE.VILLAGE, KIND.HEROS, HERO_ELEMENT[H[o8 + 1] | 0] ?? 0, 30 + 1.5 * S.defense, S.attack * m, S.defense, S.speed, S.kind.includes('dragon') ? 2 : 1,
        S.speed >= 1.3 ? 3 : 2, HOME[h++]);
      heroKind[n] = H[o8 + 1]; strata[n] = H[o8]; if (hero < 0 || strata[n] > strata[hero]){ hero = n; Q[QM] = Math.max(4, S.cooldown); }
      n++;
    }
    const g = Math.min(STACKS - 7, GARDES[stage]), kd = mode ? KIND.GARDIEN : KIND.GARDE, sh = SHEET[kd];
    for (let k = 0; k < g; k++, n++) unit(n, SIDE.VILLAGE, kd, gas ? (g0 + k) % 2 === 0 ? STATE.GAS : STATE.LIQUID : (g0 + k) % 3, sh[0], sh[1], sh[2], sh[3], sh[4], sh[5], HOME[3 + k]);
    // Dissonants : 4 à 7 selon le stade, + 1 meneur quand la loyauté s'effrite (manifestants) ; trois vagues (0, 20, 40 s).
    const foes = Math.min(STACKS - n, FOES[stage] + ((o.protesters | 0) >= 8 || (+o.loyalty || 1) < .25 ? 1 : 0)), w1 = Math.ceil(foes / 2), w2 = Math.ceil((foes - w1) / 2);
    for (let k = 0; k < foes; k++){ const j = n + k; side[j] = SIDE.DISSONANT; spawnWave[j] = k < w1 ? 0 : k < w1 + w2 ? 1 : 2; kind[j] = stage >= 3 && k === foes - 1 || k >= FOES[stage] ? KIND.MENEUR : KIND.DISSONANT; elem[j] = k % 3; }
    Q[QT] = BLITZ_SEC; Q[QI] = Q[QE] = 0; active = -1; Q[QS] = 0; result = 0; combos = lastCombo = 0; Q[QP] = 0; armed = 0; wave = 0; downs = moves = 0;
    ramparts = RAMPARTS; Q[QA] = 0; aim = -1; impacts = 0; Q[QC] = 0; phase = reduced ? PHASE.BATTLE : PHASE.INTRO;
    for (let k = 0; k < STACKS; k++) if (cell[k] >= 0) atb[k] = side[k] === SIDE.VILLAGE ? .55 - .07 * k : 0;   // départs décalés
    if (phase === PHASE.BATTLE) waves();
    write(); return n;
  }
  function spawn(k) {
    for (let s = 0; s < SPAWN.length; s++){
      const c = SPAWN[s]; if (occ[c] >= 0) continue;
      const kd = kind[k], sh = SHEET[kd]; unit(k, SIDE.DISSONANT, kd, elem[k], sh[0], sh[1], sh[2], sh[3], sh[4], sh[5], c);
      atb[k] = .2 * (k % 3); from[k] = c; return true;
    }
    return false;
  }
  // Vagues : à 0, 20 et 40 s, ou tout de suite quand le terrain est vide ; une arrivée bloquée (lisière occupée) réessaie au tick suivant.
  function waves() {
    for (const el = BLITZ_SEC - Q[QT];;){
      let live = 0;
      for (let k = 0; k < STACKS; k++) if (cell[k] >= 0 && side[k] === SIDE.DISSONANT || spawnWave[k] >= 0 && spawnWave[k] < wave) live++;
      if (wave < 3 && (el >= WAVE_AT[wave] || live === 0)) wave++; else break;
    }
    for (let k = 0; k < STACKS; k++) if (spawnWave[k] >= 0 && spawnWave[k] < wave && spawn(k)) spawnWave[k] = -1;
  }
  // --- Règles ---
  function transition(c, e, sd, apply) {
    const to = gas && e === STATE.SOLID ? STATE.LIQUID : e, fr = state[c];
    let combo = TRANS[fr * 3 + to], sn = comboT[c] > 0 ? seen[c] : 1 << fr, tr = comboT[c] > 0 ? trans[c] : 0;
    if (to !== fr){ sn |= 1 << to; tr++; }
    if (tr >= 2 && sn === (gas ? 6 : 7)){ combo = sd === SIDE.VILLAGE && mode === 1 ? COMBO.HARMONIE : gas ? COMBO.TEMPETE : COMBO.TRIPLE; sn = 1 << to; tr = 0; }
    if (apply){ seen[c] = sn; trans[c] = tr; state[c] = to; if (to !== fr || combo >= COMBO.TRIPLE) comboT[c] = COMBO_SEC; }
    return combo;
  }
  function damage(a, b, m) {
    const c = cell[b], d = def[b] * (guard[b] ? 1.5 : 1) * (side[b] === SIDE.VILLAGE ? 1 + .5 * zone : 1) * (state[c] === STATE.SOLID ? 1.1 : 1);
    return atk[a] * m * 22 / (22 + d) * (!gas && state[c] === STATE.GAS ? .85 : 1);
  }
  function down(b) {
    if (cell[b] >= 0) occ[cell[b]] = -1;
    cell[b] = -1; hp[b] = 0; atb[b] = 0; if (active === b) active = -1; if (side[b] === SIDE.DISSONANT) downs++;
  }
  function stop() { impacts++; if (!reduced) Q[QS] = HIT_STOP_SEC; }
  // Coup (ou contrôle) de la pile a sur la case c ; power : pouvoir héroïque (zone, sans riposte).
  function hit(a, c, power) {
    const b = occ[c], combo = transition(c, elem[a], side[a], true);
    impact[c] = 1; lastCombo = combo; if (combo >= COMBO.FUSION && combo !== COMBO.SOLIDIFICATION && combo !== COMBO.LIQUEFACTION && combo !== COMBO.SUBLIMATION) combos++;
    if (b < 0 || side[b] === side[a]) return combo;
    if (mode === 1 && side[a] === SIDE.VILLAGE){   // Tenir 60 s : racines, sortilège, brume ; Harmonie dissipe
      if (combo === COMBO.HARMONIE){ down(b); return combo; }
      const k = COMBO_MULT[combo], ab = power ? ABILITY.RACINES : abil[a] || 1 + elem[a];
      if (ab === ABILITY.RACINES) rootT[b] = Math.max(rootT[b], (power ? 5 : 6) * k);
      else if (ab === ABILITY.SORTILEGE){ push(b); slowT[b] = Math.max(slowT[b], 3 * k); }
      else { for (let d = 0; d < 6; d++){ const m = NB[c * 6 + d]; if (m >= 0) state[m] = STATE.GAS; } slowT[b] = Math.max(slowT[b], 4 * k); }
      hitT[b] = 1; return combo;
    }
    hp[b] -= damage(a, b, COMBO_MULT[combo] * (power ? 1.2 : 1)); hitT[b] = 1;
    if (combo === COMBO.TRIPLE || combo === COMBO.TEMPETE) for (let d = 0; d < 6; d++){
      const m = NB[c * 6 + d], o = m >= 0 ? occ[m] : -1;
      if (o >= 0 && side[o] !== side[a]){ hp[o] -= .5 * damage(a, o, 1); hitT[o] = 1; impact[m] = .6; if (hp[o] <= 0) down(o); }
    }
    if (hp[b] <= 0){ down(b); return combo; }
    if (!power && rip[b] === RIPOSTE.PRET && hexDistance(cell[a], c) === 1 && atk[b] > 0){   // riposte (une par tour)
      hp[a] -= .5 * damage(b, a, 1); rip[b] = RIPOSTE.BRULE; hitT[a] = 1; if (hp[a] <= 0) down(a);
    }
    return combo;
  }
  function push(b) {   // sortilège : recule d'une rangée vers le sud si la case est libre
    const c = cell[b];
    for (let d = 0; d < 6; d++){ const m = NB[c * 6 + d]; if (m >= 0 && AR[m] < AR[c] && occ[m] < 0){ moveTo(b, m); return; } }
  }
  function moveTo(k, c) { occ[cell[k]] = -1; from[k] = cell[k]; cell[k] = c; occ[c] = k; moveT[k] = reduced ? 1 : 0; moves++; }
  // Cases atteignables (parcours en largeur sur les cases libres, au plus s pas) : dist[i] = pas, -1 sinon.
  function reach(c, s) {
    dist.fill(-1); dist[c] = 0; let h = 0, e = 0; queue[e++] = c;
    while (h < e){ const i = queue[h++]; if (dist[i] >= s) continue; for (let d = 0; d < 6; d++){ const m = NB[i * 6 + d]; if (m >= 0 && dist[m] < 0 && occ[m] < 0){ dist[m] = dist[i] + 1; queue[e++] = m; } } }
  }
  const stepsOf = k => rootT[k] > 0 ? 0 : !gas && state[cell[k]] === STATE.GAS && side[k] === SIDE.DISSONANT ? 1 : steps[k];   // brume : désorienté
  // Dissonant à ATB pleine : frappe le village le plus faible à portée, sinon avance vers les remparts (brèche en rangée 4).
  function actFoe(k) {
    atb[k] = 0; let best = -1;
    for (let j = 0; j < STACKS; j++) if (cell[j] >= 0 && side[j] === SIDE.VILLAGE && hexDistance(cell[k], cell[j]) <= range[k] && (best < 0 || hp[j] < hp[best])) best = j;
    if (best >= 0){ hit(k, cell[best], false); stop(); return; }
    const s = stepsOf(k); if (s <= 0) return;
    reach(cell[k], s); let goal = -1, gs = -1e9;
    for (let i = 0; i < CELLS; i++){
      if (dist[i] <= 0) continue; let near = 9;
      for (let j = 0; j < STACKS; j++) if (cell[j] >= 0 && side[j] === SIDE.VILLAGE) near = Math.min(near, hexDistance(i, cell[j]));
      const sc = AR[i] * 10 - near - .01 * i; if (sc > gs){ gs = sc; goal = i; }
    }
    if (goal >= 0 && AR[goal] >= AR[cell[k]]) moveTo(k, goal);
    if (AR[cell[k]] === ROWS - 1){ impact[cell[k]] = 1; ramparts--; down(k); downs--; stop(); }   // brèche : le Dissonant passe les remparts
  }
  function nextActive() {
    active = -1;
    for (let k = 0; k < STACKS; k++) if (cell[k] >= 0 && side[k] === SIDE.VILLAGE && atb[k] >= 1 && (active < 0 || readyAt[k] < readyAt[active])) active = k;
    for (let k = 0; k < STACKS; k++) if (cell[k] >= 0 && side[k] === SIDE.VILLAGE) rip[k] = k === active ? RIPOSTE.SELECTION : rip[k] === RIPOSTE.SELECTION ? RIPOSTE.PRET : rip[k];
  }
  function finish(r) { phase = PHASE.END; result = r; Q[QE] = 0; active = -1; armed = 0; aim = -1; mark.fill(0); }
  // --- Décision du pouce (aperçu et validation partagent la même règle : jamais d'action différente de l'aperçu) ---
  function decide(c) {
    info.act = ACT.RIEN; info.cell = c; info.unit = active; info.target = -1; info.dmg = info.riposte = 0; info.combo = 0; info.mult = 1; info.ability = 0; info.secs = 0;
    if (phase !== PHASE.BATTLE || c < 0 || c >= CELLS) return info.act;
    const o = occ[c];
    if (armed){
      info.unit = hero;
      if (hero < 0 || cell[hero] < 0 || hexDistance(cell[hero], c) > POWER_RANGE) return info.act = ACT.REFUS;
      info.combo = transition(c, elem[hero], SIDE.VILLAGE, false); info.mult = COMBO_MULT[info.combo] * 1.2;
      if (o >= 0 && side[o] === SIDE.DISSONANT){ info.target = o; if (mode === 0) info.dmg = Math.min(1, damage(hero, o, info.mult) / hpMax[o]); else info.secs = 5 * COMBO_MULT[info.combo]; }
      return info.act = ACT.POWER;
    }
    const a = active;
    if (a < 0) return info.act = o >= 0 && side[o] === SIDE.VILLAGE && atb[o] >= 1 ? (info.unit = o, ACT.SELECT) : ACT.REFUS;
    if (o === a) return info.act = ACT.GUARD;
    if (o >= 0 && side[o] === SIDE.VILLAGE) return info.act = atb[o] >= 1 ? (info.unit = o, ACT.SELECT) : ACT.REFUS;
    if (o >= 0){
      if (hexDistance(cell[a], c) > range[a] || mode === 0 && atk[a] <= 0) return info.act = ACT.REFUS;
      info.target = o; info.combo = transition(c, elem[a], side[a], false); info.mult = COMBO_MULT[info.combo];
      info.ability = mode === 1 ? abil[a] || 1 + elem[a] : 0;
      if (mode === 0){
        info.dmg = Math.min(1, damage(a, o, info.mult) / hpMax[o]);
        if (rip[o] === RIPOSTE.PRET && hexDistance(cell[a], c) === 1 && info.dmg < 1) info.riposte = Math.min(1, .5 * damage(o, a, 1) / hpMax[a]);
      } else info.secs = info.combo === COMBO.HARMONIE ? 0 : (info.ability === ABILITY.RACINES ? 6 : info.ability === ABILITY.SORTILEGE ? 3 : 4) * info.mult;
      return info.act = ACT.ATTACK;
    }
    reach(cell[a], stepsOf(a));
    return info.act = dist[c] > 0 ? ACT.MOVE : ACT.REFUS;
  }
  function marks() {
    mark.fill(0);
    if (phase !== PHASE.BATTLE) return;
    if (armed && hero >= 0 && cell[hero] >= 0){ for (let i = 0; i < CELLS; i++) if (hexDistance(cell[hero], i) <= POWER_RANGE) mark[i] = MARK.RANGE; }
    else if (active >= 0){
      reach(cell[active], stepsOf(active));
      for (let i = 0; i < CELLS; i++){
        const o = occ[i];
        if (dist[i] > 0) mark[i] = MARK.MOVE;
        else if (o >= 0 && side[o] === SIDE.DISSONANT && hexDistance(cell[active], i) <= range[active] && (mode === 1 || atk[active] > 0)) mark[i] = MARK.RANGE;
      }
      mark[cell[active]] = MARK.ACTIVE;
    }
    if (aim >= 0){
      const act = decide(aim);
      if (act === ACT.POWER){ mark[aim] = MARK.AREA; for (let d = 0; d < 6; d++){ const m = NB[aim * 6 + d]; if (m >= 0) mark[m] = MARK.AREA; } }
      mark[aim] = act > 0 ? (act === ACT.POWER ? MARK.AREA : MARK.AIM) : MARK.REFUS;
    }
  }
  // Pouce posé sur la case c (-1 : hors grille) : marque l'aperçu ; renvoie l'action prévue (info détaille dégâts, combo, riposte).
  function preview(c) { aim = phase === PHASE.BATTLE ? c : -1; marks(); return aim >= 0 ? decide(aim) : (decide(-1), info.act); }
  // Relâchement : exécute l'action de l'aperçu, seulement si elle n'a pas changé entre-temps (sinon rien).
  function commit(c, expected) {
    const act = decide(c), a = info.unit;
    aim = -1;
    if (act <= 0 || act !== expected){ marks(); return ACT.RIEN; }
    if (act === ACT.SELECT){ readyAt[a] = -1; nextActive(); }
    else if (act === ACT.POWER){
      hit(hero, c, true); for (let d = 0; d < 6; d++){ const m = NB[c * 6 + d]; if (m >= 0 && occ[m] >= 0 && side[occ[m]] === SIDE.DISSONANT) hit(hero, m, true); }
      stop(); armed = 0; Q[QP] = 0;
    } else {
      if (act === ACT.GUARD) guard[a] = 1;
      else if (act === ACT.MOVE) moveTo(a, c);
      else { hit(a, c, false); stop(); }
      atb[a] = 0; rip[a] = RIPOSTE.PRET; nextActive();
    }
    marks(); end(); write(); return act;
  }
  function armPower(on) { armed = on && phase === PHASE.BATTLE && hero >= 0 && cell[hero] >= 0 && Q[QP] >= Q[QM] ? 1 : 0; marks(); write(); return armed; }
  function end() {
    let v = 0, f = 0; for (let k = 0; k < STACKS; k++) if (cell[k] >= 0) side[k] === SIDE.VILLAGE ? v++ : f++; else if (spawnWave[k] >= 0) f++;
    if (phase !== PHASE.BATTLE) return;
    if (ramparts <= 0) finish(RESULT.BRECHE);
    else if (v === 0) finish(RESULT.DEFAITE);
    else if (f === 0 && wave >= 3) finish(RESULT.VICTOIRE);
    else if (Q[QT] <= 0) finish(mode === 1 ? RESULT.TENU : RESULT.VICTOIRE);
  }
  // --- Cadences : tick à 15 Hz (temps effectif accumulé par frame), frame à chaque image ---
  function tick(step) {   // step : temps en plus du temps accumulé par frame (appel direct)
    if (phase === PHASE.OFF) return;
    const dt = Q[QA] + (step > 0 ? step : 0); Q[QA] = 0; Q[QC] += dt;
    if (phase === PHASE.INTRO){ Q[QI] += dt; if (Q[QI] >= INTRO_SEC){ phase = PHASE.BATTLE; waves(); } }
    else if (phase === PHASE.END) Q[QE] += dt;
    else {
      Q[QT] = Math.max(0, Q[QT] - dt); waves();
      if (hero >= 0 && cell[hero] >= 0) Q[QP] = Math.min(Q[QM], Q[QP] + dt);
      for (let i = 0; i < CELLS; i++) if (comboT[i] > 0) comboT[i] = Math.max(0, comboT[i] - dt);
      for (let k = 0; k < STACKS && phase === PHASE.BATTLE; k++){
        if (cell[k] < 0) continue;
        rootT[k] = Math.max(0, rootT[k] - dt); slowT[k] = Math.max(0, slowT[k] - dt);
        if (atb[k] >= 1) continue;
        const f = (!gas && state[cell[k]] === STATE.LIQUID ? 1.15 : 1) * (slowT[k] > 0 ? 1.4 : 1);
        atb[k] = Math.min(1, atb[k] + dt / (turn[k] * f));
        if (atb[k] < 1) continue;
        guard[k] = 0; readyAt[k] = Q[QC];
        if (rip[k] === RIPOSTE.BRULE) rip[k] = RIPOSTE.PRET;
        if (side[k] === SIDE.DISSONANT){ actFoe(k); end(); }
      }
      if (active < 0 || cell[active] < 0 || atb[active] < 1) nextActive();
      end(); marks();
    }
    write();
  }
  function frame(dt, tickNow) {
    const d = Math.max(0, Math.min(.1, dt || 0)), target = phase === PHASE.OFF ? 1 : MUSIC_DUCK;
    Q[QD] += (target - Q[QD]) * Math.min(1, d / .2); if (Math.abs(target - Q[QD]) < .002) Q[QD] = target;
    if (phase === PHASE.OFF){ Q[QF] = 0; return; }
    let eff = d;
    if (Q[QS] > 0){ const s = Math.min(Q[QS], d); Q[QS] -= s; eff = d - s; }
    Q[QA] += eff;
    for (let k = 0; k < STACKS; k++){ if (moveT[k] < 1) moveT[k] = Math.min(1, moveT[k] + eff / MOVE_SEC); if (hitT[k] > 0) hitT[k] = Math.max(0, hitT[k] - eff / .35); }
    for (let i = 0; i < CELLS; i++) if (impact[i] > 0) impact[i] = Math.max(0, impact[i] - eff / .4);
    Q[QF] = eff; if (tickNow) tick(0); else write();
  }
  function exit() { phase = PHASE.OFF; active = -1; armed = 0; aim = -1; result = 0; mark.fill(0); occ.fill(-1); cell.fill(-1); V.fill(0); }
  function write() {
    for (let i = 0; i < CELLS; i++){ const o = i * 4; V[o] = state[i]; V[o + 1] = occ[i]; V[o + 2] = mark[i]; V[o + 3] = impact[i]; }
    for (let k = 0; k < STACKS; k++){
      const o = BV.STACK + k * 8;
      V[o] = cell[k]; V[o + 1] = side[k]; V[o + 2] = kind[k]; V[o + 3] = hpMax[k] > 0 ? Math.max(0, hp[k]) / hpMax[k] : 0; V[o + 4] = atb[k];
      V[o + 5] = cell[k] >= 0 ? rip[k] : 0; V[o + 6] = elem[k]; V[o + 7] = moveT[k];
    }
    const g = BV.G;
    V[g] = Q[QT]; V[g + 1] = phase; V[g + 2] = active; V[g + 3] = Q[QS]; V[g + 4] = Q[QD]; V[g + 5] = mode; V[g + 6] = result; V[g + 7] = combos; V[g + 8] = lastCombo;
    V[g + 9] = hero >= 0 ? Q[QP] / Q[QM] : 0; V[g + 10] = armed; V[g + 11] = wave; V[g + 12] = downs; V[g + 13] = moves; V[g + 14] = ramparts; V[g + 15] = gas ? 1 : 0;
    V[g + 16] = grid[0]; V[g + 17] = grid[1]; V[g + 18] = grid[2]; V[g + 19] = hero;
  }
  return {start, tick, frame, preview, commit, armPower, exit, info,
    cell, from, side, kind, heroKind, strata, elem, hp, hpMax, atb, rip, moveT, hitT, rootT, state, grid,
    get phase() { return phase; }, get active() { return active; }, get timeLeft() { return Q[QT]; }, get result() { return result; },
    get duck() { return Q[QD]; }, get stopping() { return Q[QS] > 0; }, get mode() { return mode; }, get gas() { return gas; }, get hero() { return hero; },
    get powerReady() { return phase === PHASE.BATTLE && hero >= 0 && cell[hero] >= 0 && Q[QP] >= Q[QM]; }, get armed() { return armed; },
    get impacts() { return impacts; }, get endTime() { return Q[QE]; }, get introTime() { return Q[QI]; }, get units() { return n; }, get eff() { return Q[QF]; },
    get combos() { return combos; }, get lastCombo() { return lastCombo; }, get downs() { return downs; }, get ramparts() { return ramparts; }, get moves() { return moves; }};
}
