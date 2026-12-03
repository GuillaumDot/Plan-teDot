// Pack cosmique · LOT 8 (Claude, 03/12/2026) : Constellation des 6 planètes et Code-Planète (< 4 Ko), fin de la Phase 4.
// A. Boucle des 6 planètes, dans la vue partagée constellation (6 × 72 flottants, contrats du LOT 1) : 1 planète active (rendue ; sa vie
//    tourne dans cosmic-life.mjs) et 5 en veille, sans aucun calcul ni GPU. Au réveil, UN pas hors ligne en forme close (applyOfflineStep,
//    O(1) quelle que soit l'absence) : croissance, population, loyauté, impacts. Bascule = sleep (état vivant noté, horodaté) puis wake
//    (rattrapage) ; la 7e planète prend la place de la moins récemment vue. Enregistrements réécrits en place : aucune allocation à la
//    bascule ni dans la boucle ; persistance (pd.constellation.v1) seulement à la mise en veille, à l'adoption et au départ.
// B. Code-Planète : PD1.<base64url du JSON>.<fnv-1a 32 bits> (< 4 096 caractères) : descripteur de la planète (graine exacte, type, version
//    du générateur, couleurs, anneaux…), état de sa vie (stade, croissance, population, loyauté, traces, impacts) et résumé anonyme des
//    5 autres planètes de la constellation. Aucun identifiant, aucun morceau, aucun courriel. Décodage borné comme sanitize() de l'appli ;
//    déterministe (décoder puis réencoder redonne le même code). Copier-coller, navigation privée de Safari, zéro serveur.
// Pur calcul : aucun DOM, aucun GL, aucun minuteur, aucun tirage du navigateur.
import {seedHash} from '../../assets/cosmic/world-v10/cosmic-contracts.mjs';
import {populationTarget, loyaltyBase} from '../sim/demographics-512.mjs';
export const CONSTELLATION = 6, REC = 72, REC_USED = 18;
// Champs d'un enregistrement (les 54 suivants restent réservés) : clé = empreinte 24 bits de l'identifiant (exacte en float32), date en
// jours depuis le 01/01/2026 et secondes du jour, état de la vie, doctrine et famille du monde, graine (16 bits), active, reste d'impact, visites.
export const CR = Object.freeze({USED: 0, KEY: 1, DAY: 2, SEC: 3, STAGE: 4, GROWTH: 5, POP: 6, LOYALTY: 7, HOMES: 8, TRACES: 9, IMPACTS: 10,
  AWAY: 11, DOCTRINE: 12, FAMILY: 13, SEED: 14, ACTIVE: 15, CARRY: 16, VISITS: 17});
export const FAMILIES = Object.freeze(['earth', 'aquatic', 'rock', 'volcanic', 'ice', 'gas', 'spectralMetallic']);
export const EPOCH_MS = Date.UTC(2026, 0, 1);
// Progression passive : croissance vers 1 (τ 6 h), population vers la cible du stade (τ 2 h, jamais moins de 3), loyauté vers la base de
// la doctrine (τ 12 h), un impact toutes les 20 min d'absence ; première visite à 60 % de croissance ; absence comptée au plus 30 jours.
export const OFFLINE = Object.freeze({GROWTH_TAU: 6 * 3600, POP_TAU: 2 * 3600, LOYALTY_TAU: 12 * 3600, IMPACT_SEC: 1200, FIRST_GROWTH: .6, MAX_SEC: 30 * 86400});
export const STORE_KEY = 'pd.constellation.v1', CODE_PREFIX = 'PD1', CODE_MAX = 4096;
export const planetKey = id => (seedHash(String(id ?? '')) & 0xFFFFFF) || 1;
const clampN = (v, a, b, d) => typeof v === 'number' && Number.isFinite(v) ? (v < a ? a : v > b ? b : v) : d;
// Un pas hors ligne de dt secondes sur l'enregistrement i (O(1) : exponentielles fermées, aucun pas de temps). Renvoie dt retenu.
export function applyOfflineStep(C, i, dtSec) {
  const o = i * REC, dt = dtSec > 0 ? Math.min(dtSec, OFFLINE.MAX_SEC) : 0;
  if (!(C[o + CR.USED] > 0) || !(dt > 0)) return 0;
  const g = clampN(C[o + CR.GROWTH], 0, 1, OFFLINE.FIRST_GROWTH), g2 = 1 - (1 - g) * Math.exp(-dt / OFFLINE.GROWTH_TAU);
  const stage = Math.max(0, Math.min(4, C[o + CR.STAGE] | 0)), target = stage > 0 ? Math.max(3, populationTarget(stage, g2)) : 0;
  C[o + CR.GROWTH] = g2;
  C[o + CR.POP] = Math.max(stage > 0 ? 3 : 0, Math.round(target + (clampN(C[o + CR.POP], 0, 500, target) - target) * Math.exp(-dt / OFFLINE.POP_TAU)));
  const base = loyaltyBase(C[o + CR.DOCTRINE] | 0), L = clampN(C[o + CR.LOYALTY], 0, 1, base);
  C[o + CR.LOYALTY] = base + (L - base) * Math.exp(-dt / OFFLINE.LOYALTY_TAU);
  const carry = clampN(C[o + CR.CARRY], 0, 1, 0) + dt / OFFLINE.IMPACT_SEC, whole = Math.floor(carry);
  C[o + CR.IMPACTS] = Math.min(9999, C[o + CR.IMPACTS] + whole); C[o + CR.CARRY] = carry - whole;
  C[o + CR.AWAY] = dt / 3600;
  return dt;
}
// --- A. La constellation (vue partagée) : wake, sleep, note, step, adopt ; storage et clock injectables pour les essais. ---
export function createConstellation(views, {storage, clock = () => Date.now()} = {}) {
  const C = views.constellation;
  let store = storage; if (store === undefined){ try { store = globalThis.localStorage ?? null; } catch (_){ store = null; } }
  let mem = !store, active = -1, saves = 0, wakes = 0, evictions = 0, lastAway = 0;
  try {   // relecture bornée : 18 champs par planète, tout le reste à zéro ; aucune planète active au démarrage
    const v = JSON.parse(store?.getItem(STORE_KEY) || 'null');
    if (v && v.v === 1 && Array.isArray(v.r)) v.r.slice(0, CONSTELLATION).forEach((r, i) => {
      if (!Array.isArray(r) || !(r[0] > 0)) return;
      for (let k = 0; k < REC_USED; k++){ const x = +r[k]; C[i * REC + k] = Number.isFinite(x) ? x : 0; }
    });
  } catch (_){ C.fill(0); }
  for (let i = 0; i < CONSTELLATION; i++) C[i * REC + CR.ACTIVE] = 0;
  const timeOf = i => EPOCH_MS + (C[i * REC + CR.DAY] * 86400 + C[i * REC + CR.SEC]) * 1000;
  function stamp(i) { const ms = clock() - EPOCH_MS, d = Math.floor(ms / 864e5); C[i * REC + CR.DAY] = d; C[i * REC + CR.SEC] = Math.floor((ms - d * 864e5) / 1000); }
  function find(key) { for (let i = 0; i < CONSTELLATION; i++) if (C[i * REC] > 0 && C[i * REC + CR.KEY] === key) return i; return -1; }
  // Place d'une nouvelle planète : libre, sinon la moins récemment vue (jamais l'active).
  function slotFor() {
    let best = -1, bt = Infinity;
    for (let i = 0; i < CONSTELLATION; i++){ if (!(C[i * REC] > 0)) return i; if (i !== active && timeOf(i) < bt){ bt = timeOf(i); best = i; } }
    evictions++; return best;
  }
  function init(i, key, info) {
    const o = i * REC, stage = Math.max(0, Math.min(4, info?.stage | 0)), doctrine = Math.max(0, Math.min(6, info?.doctrine | 0));
    C.fill(0, o, o + REC);
    C[o] = 1; C[o + CR.KEY] = key; C[o + CR.STAGE] = stage; C[o + CR.GROWTH] = OFFLINE.FIRST_GROWTH; C[o + CR.DOCTRINE] = doctrine;
    C[o + CR.POP] = stage > 0 ? Math.max(3, populationTarget(stage, OFFLINE.FIRST_GROWTH)) : 0; C[o + CR.LOYALTY] = loyaltyBase(doctrine);
    C[o + CR.FAMILY] = Math.max(0, FAMILIES.indexOf(info?.family)); C[o + CR.SEED] = info?.seed != null ? seedHash(info.seed) & 0xFFFF : 0;
  }
  function persist() {
    if (mem) return false;
    try {
      const r = [];
      for (let i = 0; i < CONSTELLATION; i++){ const o = i * REC; r.push(C[o] > 0 ? Array.from(C.subarray(o, o + REC_USED), x => Math.round(x * 1000) / 1000) : 0); }
      store.setItem(STORE_KEY, JSON.stringify({v: 1, r})); saves++; return true;
    } catch (_){ mem = true; return false; }   // stockage refusé (navigation privée) : la constellation vit en mémoire
  }
  // État vivant de la planète active (objet réutilisé du raccord : stage, population, loyalty, homes, traces, impacts, doctrine, family), à 0,2 Hz.
  function note(live) {
    if (active < 0 || !live) return;
    const o = active * REC;
    if (live.stage > 0) C[o + CR.STAGE] = Math.min(4, live.stage | 0);
    if (live.population > 0) C[o + CR.POP] = Math.min(500, live.population | 0);
    if (live.loyalty > 0) C[o + CR.LOYALTY] = Math.min(1, live.loyalty);
    if (live.homes >= 0) C[o + CR.HOMES] = Math.min(99, live.homes | 0);
    if (live.doctrine >= 0) C[o + CR.DOCTRINE] = Math.min(6, live.doctrine | 0);
    if (live.family >= 0) C[o + CR.FAMILY] = Math.min(6, live.family | 0);
    if (live.traces > C[o + CR.TRACES]) C[o + CR.TRACES] = Math.min(9999, live.traces | 0);
    if (live.impacts > 0) C[o + CR.IMPACTS] = Math.min(9999, C[o + CR.IMPACTS] + (live.impacts | 0) - (live.impactsNoted | 0));
    live.impactsNoted = live.impacts | 0;
  }
  // Mise en veille de la planète active : dernier état noté, horodatage, persistance. Renvoie l'indice quitté (-1 si aucun).
  function sleep(live = null) {
    if (active < 0) return -1;
    note(live);
    const i = active; stamp(i); C[i * REC + CR.ACTIVE] = 0; active = -1; persist();
    return i;
  }
  // Réveil (bascule vers la planète key) : rattrapage O(1) de l'absence, ou nouvel enregistrement. info = {stage, doctrine, family, seed}.
  function wake(key, info = null) {
    if (active >= 0 && C[active * REC + CR.KEY] === key) return active;
    if (active >= 0) sleep(null);
    let i = find(key);
    lastAway = 0;
    if (i >= 0) lastAway = applyOfflineStep(C, i, (clock() - timeOf(i)) / 1000);
    else { i = slotFor(); init(i, key, info); }
    if (info && info.doctrine >= 0) C[i * REC + CR.DOCTRINE] = Math.min(6, info.doctrine | 0);
    stamp(i); C[i * REC + CR.ACTIVE] = 1; C[i * REC + CR.VISITS] = Math.min(9999, C[i * REC + CR.VISITS] + 1);
    active = i; wakes++;
    return i;
  }
  // Pendant la vie active (0,2 Hz) : seule la croissance avance (la population et la loyauté sont celles de la simulation, notées).
  function step(dtSec, live) {
    if (active < 0) return;
    const o = active * REC, dt = dtSec > 0 ? Math.min(dtSec, 60) : 0;
    C[o + CR.GROWTH] = 1 - (1 - clampN(C[o + CR.GROWTH], 0, 1, OFFLINE.FIRST_GROWTH)) * Math.exp(-dt / OFFLINE.GROWTH_TAU);
    note(live);
  }
  // Planète importée d'un Code-Planète : son état rejoint la constellation (sans devenir active), horodaté maintenant.
  function adopt(key, state, info = null) {
    let i = find(key); if (i < 0){ i = slotFor(); init(i, key, info); }
    const o = i * REC;
    if (state){ C[o + CR.STAGE] = state.stage; C[o + CR.GROWTH] = state.growth; C[o + CR.POP] = state.population; C[o + CR.LOYALTY] = state.loyalty;
      C[o + CR.TRACES] = state.traces; C[o + CR.IMPACTS] = state.impacts; }
    stamp(i); persist();
    return i;
  }
  // Résumé anonyme des autres planètes (famille, stade, croissance en %, population) pour le Code-Planète (au plus 5).
  function others(out) {
    out.length = 0;
    for (let i = 0; i < CONSTELLATION && out.length < CONSTELLATION - 1; i++){
      const o = i * REC; if (!(C[o] > 0) || i === active) continue;
      out.push([C[o + CR.FAMILY] | 0, C[o + CR.STAGE] | 0, Math.round(C[o + CR.GROWTH] * 100), C[o + CR.POP] | 0]);
    }
    return out;
  }
  // État de la planète active pour le Code-Planète (objet donné, réutilisé).
  function stateOf(out) {
    if (active < 0) return null;
    const o = active * REC;
    out.stage = C[o + CR.STAGE] | 0; out.growth = C[o + CR.GROWTH]; out.population = C[o + CR.POP] | 0; out.loyalty = C[o + CR.LOYALTY];
    out.traces = C[o + CR.TRACES] | 0; out.impacts = C[o + CR.IMPACTS] | 0;
    return out;
  }
  return {wake, sleep, note, step, adopt, others, stateOf, persist, find, timeOf,
    get active() { return active; }, get count() { let n = 0; for (let i = 0; i < CONSTELLATION; i++) if (C[i * REC] > 0) n++; return n; },
    get growth() { return active >= 0 ? C[active * REC + CR.GROWTH] : 1; }, get away() { return lastAway; },
    get record() { return active >= 0 ? C.subarray(active * REC, active * REC + REC_USED) : null; },
    get stats() {   // diagnostic (hors boucle)
      const a = active >= 0 ? active * REC : -1;
      return {count: this.count, active, wakes, evictions, saves, memoryOnly: mem, awayHours: Math.round(lastAway / 36) / 100,
        growth: a >= 0 ? Math.round(C[a + CR.GROWTH] * 1000) / 1000 : null, population: a >= 0 ? C[a + CR.POP] : null, impacts: a >= 0 ? C[a + CR.IMPACTS] : null,
        traces: a >= 0 ? C[a + CR.TRACES] : null};
    }};
}
// --- B. Code-Planète ---
const r4 = x => Math.round(x * 1e4) / 1e4, r3 = x => Math.round(x * 1e3) / 1e3;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n).trim();   // couper puis rogner : idempotent
export function fnv1a(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(16).padStart(8, '0'); }
function toB64u(s) {
  const b = new TextEncoder().encode(s); let bin = '';
  for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64u(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8', {fatal: true}).decode(b);
}
// Données normalisées du code (clés courtes, ordre fixe, bornes et arrondis idempotents : le même état donne toujours le même code).
// p = planète de l'appli (champs de makePlanet), state = {stage, growth, population, loyalty, traces, impacts}, others = résumés.
export function planetCodeData(p, state = null, others = null) {
  const col = c => Array.isArray(c) && c.length === 3 ? c.map(v => r4(clampN(v, 0, 1, .5))) : [.5, .5, .5];
  const d = {v: 1, n: text(p?.name, 40) || 'Planète', t: Math.round(clampN(p?.type, 0, 11, 0)), g: Math.round(clampN(p?.generatorVersion, 0, 99, 10)),
    s: clampN(p?.seed, 0, 100, 1), z: r4(clampN(p?.size, .5, 1.5, 1)), c1: col(p?.c1), c2: col(p?.c2), ah: r4(clampN(p?.atH, 0, 1, .6)), am: r4(clampN(p?.atmo, 0, 1, .4)),
    r: Math.round(clampN(p?.ring, 0, 2, 0)), rh: r4(clampN(p?.ringH, 0, 1, .6)), rt: r4(clampN(p?.ringTilt, -1, 1, .25)), rr: r4(clampN(p?.ringRoll, -1, 1, 0)),
    m: Math.round(clampN(p?.moons, 0, 3, 0)), cl: r4(clampN(p?.clouds, 0, 1, .4)), sp: r4(clampN(p?.spin, 0, 1, .2)), ti: r4(clampN(p?.tilt, -1, 1, .2)),
    e: Math.round(clampN(p?.emo, -1, 7, -1))};
  if (state) d.st = [Math.round(clampN(state.stage, 0, 4, 0)), r3(clampN(state.growth, 0, 1, OFFLINE.FIRST_GROWTH)), Math.round(clampN(state.population, 0, 500, 0)),
    r3(clampN(state.loyalty, 0, 1, .5)), Math.round(clampN(state.traces, 0, 9999, 0)), Math.round(clampN(state.impacts, 0, 9999, 0))];
  if (Array.isArray(others) && others.length) d.k = others.slice(0, CONSTELLATION - 1).filter(Array.isArray).map(o => [Math.round(clampN(o[0], 0, 6, 0)),
    Math.round(clampN(o[1], 0, 4, 0)), Math.round(clampN(o[2], 0, 100, 0)), Math.round(clampN(o[3], 0, 500, 0))]);
  return d;
}
export function encodePlanetCode(p, state = null, others = null) {
  const json = JSON.stringify(planetCodeData(p, state, others));
  return CODE_PREFIX + '.' + toB64u(json) + '.' + fnv1a(json);
}
// Champs de l'appli (makePlanet) depuis les données du code.
export const appPlanetOf = d => ({name: d.n, type: d.t, generatorVersion: d.g, seed: d.s, size: d.z, c1: d.c1.slice(), c2: d.c2.slice(), atH: d.ah, atmo: d.am, ring: d.r,
  ringH: d.rh, ringTilt: d.rt, ringRoll: d.rr, moons: d.m, clouds: d.cl, spin: d.sp, tilt: d.ti, emo: d.e});
// Décodage d'un texte collé (le code peut être entouré d'autres mots) : format, taille, empreinte, version, puis bornes de chaque champ.
export function decodePlanetCode(input) {
  const s = String(input ?? '');
  if (s.length > CODE_MAX * 4) return {ok: false, reason: 'long'};
  const m = /PD1\.([A-Za-z0-9_-]{8,4090})\.([0-9a-f]{8})/.exec(s);
  if (!m) return {ok: false, reason: 'format'};
  if (m[0].length >= CODE_MAX) return {ok: false, reason: 'long'};
  let json, raw;
  try { json = fromB64u(m[1]); } catch (_){ return {ok: false, reason: 'format'}; }
  if (fnv1a(json) !== m[2]) return {ok: false, reason: 'checksum'};
  try { raw = JSON.parse(json); } catch (_){ return {ok: false, reason: 'format'}; }
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return {ok: false, reason: 'version'};
  const st = Array.isArray(raw.st) ? {stage: raw.st[0], growth: raw.st[1], population: raw.st[2], loyalty: raw.st[3], traces: raw.st[4], impacts: raw.st[5]} : null;
  const col = c => Array.isArray(c) ? c : null;
  const d = planetCodeData({name: raw.n, type: raw.t, generatorVersion: raw.g, seed: raw.s, size: raw.z, c1: col(raw.c1), c2: col(raw.c2), atH: raw.ah, atmo: raw.am,
    ring: raw.r, ringH: raw.rh, ringTilt: raw.rt, ringRoll: raw.rr, moons: raw.m, clouds: raw.cl, spin: raw.sp, tilt: raw.ti, emo: raw.e}, st, Array.isArray(raw.k) ? raw.k : null);
  const state = d.st ? {stage: d.st[0], growth: d.st[1], population: d.st[2], loyalty: d.st[3], traces: d.st[4], impacts: d.st[5]} : null;
  return {ok: true, code: encodePlanetCode(appPlanetOf(d), state, d.k || null), data: d, planet: appPlanetOf(d), state, others: d.k || []};
}
