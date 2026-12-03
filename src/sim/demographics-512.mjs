// Pack cosmique · LOT 5 (Claude, 02/12/2026) : démographie 1:1 des 512 PNJ — règle « zéro maison vide », budget à 3 cercles. Feuille (imports :
// contrats gelés, pas de marche steer-obb.mjs), sans DOM ni GL, aucune allocation après createDemographics. État dans les vues partagées : citizensPos (512 × 8 f32 :
// lat, lon, hauteur u, cap, lat cible, lon cible, vitesse u/s, phase du pas), citizensMeta (512 × 32 octets, carte CM ; 28 à 31 libres). Slots 0..499 =
// site (résidents depuis 0, gens de passage depuis 499) ; 500..511 = voyageurs de piste (LOT 8), jamais touchés. Cadences (tickRates) : chaque image =
// marche des PNJ dessinés ; 15 Hz = cercle héroïque (≤ 24) ; 2 Hz = ambiance (du 25e au 80e), répartition ; 0,2 Hz = statistique, besoins, loyauté.
import {TRAVELER_SLOT_FIRST, RATE, rngNext, packInstanceMeta} from '../../assets/cosmic/world-v10/cosmic-contracts.mjs';
import {steer, clearOf, closeGaps, OB_F} from './steer-obb.mjs';
export const CITIZEN_SLOTS = TRAVELER_SLOT_FIRST, HEROIC_MAX = 24, AMBIENT_MAX = 56, SHOWN_MAX = HEROIC_MAX + AMBIENT_MAX;   // ambiance : du 25e au 80e
export const UNIT_U = 1 / 600, CIRCLE = Object.freeze({HEROIC: 0, AMBIENT: 1, STATISTIC: 2});   // 1 u en rayons planétaires (UNIT de cosmic-dive.mjs)
export const BODY_HEIGHT = Object.freeze([1, .94, .62]), METIERS = Object.freeze(['cultivateur', 'artisan', 'pêcheur', 'garde', 'marchand', 'érudit', 'enfant']);   // tailles : homme, femme, enfant (u)
export const ACT = Object.freeze({HOME: 0, WORK: 1, SQUARE: 2, CAMPFIRE: 3, SHELTER: 4, AWAY: 5, STROLL: 6});   // STROLL : flâner, ronde des gardes
export const POSE = Object.freeze({IDLE: 0, WAVE: 1, JUMP: 2, WALK: 3, WORK: 4, WARM: 5, SHELTER: 6, PROTEST: 7});
export const SPOT = Object.freeze({HOME: 0, WORK: 1, SQUARE: 2, CAMPFIRE: 3, SHELTER: 4, EDGE: 5, RING: 6, DECK: 7});   // HOME..SHELTER = ACT
export const CM = Object.freeze({BODY: 0, METIER: 1, FACTION: 2, NEED: 3 /* 3 faim, 4 repos, 5 social, 6 sécurité */, POSE: 7, OBJECT: 8,
  OUTFIT: 9, CLIMATE: 10, LOYALTY: 11, WEAR: 12, ACT: 13, CIRCLE: 14, HOME: 15, SPOT: 16, DWELL: 17 /* 17-18 : uint16, 1/60 s */,
  SEED: 19, FLAGS: 20, BAND: 21, RANK: 22, SLOT: 23, WALL: 24 /* 24-27 : contournement (steer-obb.mjs), uint32 */});
export const FLAG = Object.freeze({USED: 1, RESIDENT: 2, HIDDEN: 4, MOVING: 8, RING: 16, DECK: 32, WAVE: 64, ENTER: 128});
export const STAGE_POP = Object.freeze([[0, 0], [3, 9], [12, 36], [39, 96], [99, 500]]);   // campement, hameau, bourg, citadelle (borné à 500)
// gens de passage présents en journée (le reste vit hors champ) ; probabilité de départ par décision
export const NO_HOME = 255, NO_SPOT = 255, PRESENT_TARGET = 85, LEAVE = .12;
// Doctrines (ordre de DOCTRINES) : métier favori, loyauté de base ; usure des tenues par métier.
const METIER_OF_DOCTRINE = [0, 5, 2, 2, 3, 4, 1], LOYALTY_BASE = [.78, .62, .66, .64, .68, .6, .5], METIER_WEAR = [1, 2, 1, 1, 0, 0, 0];
const TOWN_BODY = [0, 0, 1, 1, 2], BAND_EDGE = [.7, .45, .25], FALLBACK = [-1, ACT.SQUARE, ACT.STROLL, ACT.STROLL, ACT.HOME, -1, -1];
const DWELL_MIN = [12, 15, 10, 20, 8, 20, 6], DWELL_SPAN = [18, 25, 15, 25, 4, 20, 10];   // secondes d'attente par activité
const MAX_SPOTS = 48, SPOT_F = 9, MAX_OBST = 40, TAU = 2 * Math.PI;
// Hachage entier (identité stable d'un habitant : même graine, même foyer, même rang = même personne).
export const mix = (a, b) => { let h = Math.imul((a ^ Math.imul(b + 1, 0x9E3779B1)) >>> 0, 0x85EBCA77); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE3D); return (h ^ h >>> 16) >>> 0; };
export const householdSize = (seed, home) => 3 + mix(seed, 7919 + home) % 3;   // 3 à 5 : jamais moins de 3 (zéro maison vide)
export const populationTarget = (stage, growth, r = STAGE_POP[Math.max(1, Math.min(4, stage | 0))]) => Math.round(r[0] + (r[1] - r[0]) * (Number.isFinite(growth) ? Math.max(0, Math.min(1, growth)) : 1));
export const loyaltyBase = doctrine => LOYALTY_BASE[Math.max(0, Math.min(6, doctrine | 0))];
export function createDemographics(views) {
  const P = views.citizensPos, M = views.citizensMeta;
  const sp = new Float32Array(MAX_SPOTS * SPOT_F), occ = new Uint16Array(MAX_SPOTS), ob = new Float32Array(MAX_OBST * OB_F);
  const F = new Float64Array(9), loc = new Float64Array(4), tg = new Float64Array(3), rs = new Uint32Array(1);
  const top = new Int16Array(SHOWN_MAX), topD = new Float32Array(SHOWN_MAX), shown = new Int16Array(SHOWN_MAX), counts = new Int32Array(4);
  const stats = {population: 0, residents: 0, homes: 0, present: 0, home: 0, away: 0, heroic: 0, ambient: 0, loyalty: 0, protesters: 0,
    needs: new Float32Array(4), acts: new Int32Array(7)};
  let nSpots = 0, nOb = 0, nAnchors = 0, hasFire = false, residents = 0, townStart = CITIZEN_SLOTS, homes = 0, nShown = 0, doctrine = 0;
  let backChance = 1, share = 1, touched = 0, reassign = false, E = {night: 0, storm: 0, eyeX: 0, eyeZ: -6, climate: 0, aura: null};
  F[1] = 1; F[3] = 1; F[8] = 1;   // repère par défaut : site au pôle, est = x, nord = z
  // --- Repère du site (S, est, nord) : (x, z) ↔ (lat, lon) par projection gnomonique ---
  function setSite(S, Ea, N) { for (let k = 0; k < 3; k++){ F[k] = S[k]; F[3 + k] = Ea[k]; F[6 + k] = N[k]; } }
  function toLatLon(x, z, o) {
    const dx = F[0] + (F[3] * x + F[6] * z) * UNIT_U, dy = F[1] + (F[4] * x + F[7] * z) * UNIT_U, dz = F[2] + (F[5] * x + F[8] * z) * UNIT_U;
    P[o] = Math.asin(Math.max(-1, Math.min(1, dy / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1)))); P[o + 1] = Math.atan2(dz, dx); }
  function toLocal(o, k) {
    const c = Math.cos(P[o]), dx = c * Math.cos(P[o + 1]), dy = Math.sin(P[o]), dz = c * Math.sin(P[o + 1]);
    const ds = (dx * F[0] + dy * F[1] + dz * F[2]) * UNIT_U || UNIT_U;
    loc[k] = (dx * F[3] + dy * F[4] + dz * F[5]) / ds; loc[k + 1] = (dx * F[6] + dy * F[7] + dz * F[8]) / ds; }
  // --- Lieux et obstacles (déclarés par le pont à chaque disposition) ---
  function clear() { nSpots = nOb = nAnchors = 0; hasFire = false; occ.fill(0); }
  // param : foyer (HOME, RING, DECK) ou masque des métiers (WORK, 0 = tous) ; tag : rang de la famille de la tranche (ancres du
  // LOT 2) sur HOME, ordre le long de l'arc sur RING (le foyer de l'arc compte pour 2).
  function addSpot(kind, x, y, z, yaw, cap, spread, param = 0, tag = -1) {
    if (nSpots >= MAX_SPOTS) return -1; const o = nSpots * SPOT_F;
    sp[o] = x; sp[o + 1] = y; sp[o + 2] = z; sp[o + 3] = yaw; sp[o + 4] = spread; sp[o + 5] = kind; sp[o + 6] = Math.max(1, Math.min(16, cap)); sp[o + 7] = param; sp[o + 8] = tag;
    occ[nSpots] = 0; if (kind === SPOT.CAMPFIRE) hasFire = true; if (kind === SPOT.HOME && tag >= 0 && param === 0) nAnchors++;
    return nSpots++;
  }
  // obstacle = rectangle orienté : centre (x, z), demi-côtés (hx, hz) dans le repère de la maquette tournée de yaw
  function addObstacle(x, z, hx, hz = hx, yaw = 0) { if (nOb < MAX_OBST){ const o = nOb++ * OB_F; ob[o] = x; ob[o + 1] = z; ob[o + 2] = hx; ob[o + 3] = hz; ob[o + 4] = Math.cos(yaw); ob[o + 5] = Math.sin(yaw); } }
  function slotPos(s, j) {   // place j : en cercle (feu de camp ; place : deux rangs) ou en ligne perpendiculaire au regard du lieu
    const o = s * SPOT_F, kind = sp[o + 5], yaw = sp[o + 3], cap = sp[o + 6], r0 = sp[o + 4];
    let ox, oz;
    if (kind === SPOT.CAMPFIRE || kind === SPOT.SQUARE){
      const outer = kind === SPOT.SQUARE && j >= 6, n = kind === SPOT.SQUARE ? 6 : cap, a = yaw + TAU * ((outer ? j - 5.5 : j) / n), r = r0 + (outer ? .9 : 0);
      ox = Math.sin(a) * r; oz = Math.cos(a) * r;
    } else { const t = (j - (cap - 1) / 2) * r0; ox = Math.cos(yaw) * t; oz = -Math.sin(yaw) * t; }
    tg[0] = sp[o] + ox; tg[1] = sp[o + 1]; tg[2] = sp[o + 2] + oz;
  }
  const hasRoom = s => { const full = (1 << sp[s * SPOT_F + 6]) - 1; return (occ[s] & full) !== full; };
  function take(s) { const cap = sp[s * SPOT_F + 6]; for (let j = 0; j < cap; j++) if (!(occ[s] & 1 << j)){ occ[s] |= 1 << j; return j; } return -1; }
  function free(i) { const m = i * 32, s = M[m + CM.SPOT]; if (s < nSpots) occ[s] &= ~(1 << M[m + CM.SLOT]); M[m + CM.SPOT] = NO_SPOT; }
  // Lieu d'un type pour l'habitant i : tirage parmi les lieux permis qui ont une place (any = sans regarder les places).
  function pick(i, kind, any, cur = M[i * 32 + CM.SPOT]) {   // cur : lieu quitté (voisinage sur la coursive)
    if (kind === SPOT.EDGE) return nearestEdge(i);
    const m = i * 32, home = M[m + CM.HOME], met = M[m + CM.METIER];
    const anchor = home === 0 && M[m + CM.RANK] < nAnchors ? M[m + CM.RANK] : -1;
    const curTag = cur >= nSpots ? -9 : sp[cur * SPOT_F + 5] === SPOT.RING ? sp[cur * SPOT_F + 8] : 2;
    let n = 0, k = -1;
    for (let pass = 0; pass < 2; pass++){
      if (pass){ if (!n) return -1; k = Math.floor(rngNext(rs) * n); }
      for (let s = 0; s < nSpots; s++){
        const o = s * SPOT_F, param = sp[o + 7], tag = sp[o + 8];
        if (sp[o + 5] !== kind || (!any && !hasRoom(s))) continue;
        if ((kind === SPOT.HOME || kind === SPOT.DECK || kind === SPOT.RING) && param !== home) continue;
        if (kind === SPOT.HOME && !any && tag !== anchor) continue;   // famille de la tranche : chacun sa place (poses du LOT 2)
        if (kind === SPOT.RING && curTag > -9 && Math.abs(tag - curTag) > 1) continue;   // coursive : un voisin à la fois
        if (kind === SPOT.WORK && param > 0 && !(param & 1 << met)) continue;
        if (!pass) n++; else if (k-- === 0) return s;
      }
    }
    return -1; }
  function nearestEdge(i) {   // départ par le bord du village le plus proche (le bord n'a pas de places : on y disparaît)
    toLocal(i * 8, 0); let best = -1, bd = Infinity;
    for (let s = 0; s < nSpots; s++){ const o = s * SPOT_F; if (sp[o + 5] !== SPOT.EDGE) continue; const d = (sp[o] - loc[0]) ** 2 + (sp[o + 2] - loc[1]) ** 2; if (d < bd){ bd = d; best = s; } }
    return best;
  }
  // --- Routines (« RDR2 × Tropico 3 » légères) : travail, place centrale, feu de camp, abri météo, maison, départ ---
  function want(i) { const a = routine(i); return a !== ACT.HOME || M[i * 32 + CM.FLAGS] & FLAG.RESIDENT ? a : ACT.AWAY; }   // logés hors champ : « rentrer » = partir
  function routine(i) {
    const m = i * 32, res = M[m + CM.FLAGS] & FLAG.RESIDENT, child = M[m + CM.BODY] === 2, r = rngNext(rs), night = E.night;
    if (E.storm > .5) return res || r < .5 ? ACT.SHELTER : ACT.AWAY;
    if (M[m + CM.BAND] === 3 && night < .62 && !child) return ACT.SQUARE;   // manifestation (loyauté < 0,25)
    if (night >= .62) return res ? (M[m + CM.RANK] === 0 && hasFire && r < .35 ? ACT.CAMPFIRE : ACT.HOME) : hasFire && r < .12 ? ACT.CAMPFIRE : ACT.AWAY;
    if (night >= .3) return hasFire && r < .45 ? ACT.CAMPFIRE : res ? (r < .75 ? ACT.HOME : ACT.SQUARE) : r < .55 ? ACT.AWAY : ACT.SQUARE;
    if (M[m + CM.NEED] < 64 || M[m + CM.NEED + 1] < 56) return res ? ACT.HOME : ACT.AWAY;   // faim, fatigue
    if (!res && r < LEAVE) return ACT.AWAY;
    const q = rngNext(rs), met = M[m + CM.METIER];
    if (child || M[m + CM.NEED + 2] < 72) return q < .5 ? ACT.SQUARE : q < .8 ? ACT.STROLL : ACT.HOME;
    if (M[m + CM.HOME] === 0 && q < .55) return ACT.HOME;   // la famille de la tranche reste près de sa maison
    if (met === 3) return q < .45 ? ACT.STROLL : q < .75 ? ACT.WORK : ACT.SQUARE;   // garde : ronde, faction au monument
    return q < .3 ? ACT.STROLL : met === 4 ? (q < .7 ? ACT.SQUARE : ACT.WORK) : met === 5 ? (q < .5 ? ACT.SQUARE : q < .8 ? ACT.WORK : ACT.HOME) : q < .75 ? ACT.WORK : ACT.SQUARE;
  }
  const kindOf = (f, act) => f & FLAG.DECK ? SPOT.DECK : f & FLAG.RING ? (act === ACT.HOME || act === ACT.SHELTER ? SPOT.HOME : SPOT.RING) : act === ACT.AWAY ? SPOT.EDGE : act === ACT.STROLL ? -1 : act;
  const inside = (i, act) => act === ACT.AWAY || act === ACT.HOME && (E.night >= .62 || M[i * 32 + CM.NEED + 1] < 56);
  function actPose(i) {   // famille de la tranche : poses du LOT 2 (0 debout, 1 salut, 2 sauts)
    const m = i * 32, act = M[m + CM.ACT], child = M[m + CM.BODY] === 2;
    if (M[m + CM.FLAGS] & FLAG.MOVING) return POSE.WALK;
    if (act === ACT.HOME && M[m + CM.HOME] === 0 && M[m + CM.RANK] < nAnchors) return M[m + CM.RANK];
    return act === ACT.WORK ? POSE.WORK : act === ACT.CAMPFIRE ? POSE.WARM : act === ACT.SHELTER ? POSE.SHELTER
      : act === ACT.SQUARE && M[m + CM.BAND] === 3 && !child ? POSE.PROTEST : child ? POSE.JUMP : POSE.IDLE;
  }
  const getDwell = m => M[m + CM.DWELL] | M[m + CM.DWELL + 1] << 8, setDwell = (m, v) => { const d = Math.max(0, Math.min(65535, Math.round(v))); M[m + CM.DWELL] = d & 255; M[m + CM.DWELL + 1] = d >> 8; };
  function hide(m, act) { M[m + CM.FLAGS] = (M[m + CM.FLAGS] & ~(FLAG.MOVING | FLAG.ENTER | FLAG.WAVE)) | FLAG.HIDDEN; M[m + CM.ACT] = act; M[m + CM.POSE] = POSE.IDLE; setDwell(m, 60 * (20 + 20 * rngNext(rs))); reassign = true; }
  // Départ vers une activité. Repli quand aucun lieu n'a de place : atelier → place → flânerie, feu → flânerie, abri → maison
  // (gens de passage : départ) ; maison pleine : on rentre quand même (porte). teleport = déjà sur place (première disposition).
  function go(i, act, teleport) {
    const m = i * 32, p = i * 8, f = M[m + CM.FLAGS], res = f & FLAG.RESIDENT, cur = M[m + CM.SPOT];
    free(i);
    if (act === ACT.STROLL && f & (FLAG.RING | FLAG.DECK)) act = ACT.WORK;
    let s = act === ACT.STROLL ? (stroll(i) ? -2 : -1) : pick(i, kindOf(f, act), false, cur);
    while (s === -1){
      const next = act === ACT.HOME || act === ACT.AWAY ? -1 : FALLBACK[act]; if (next < 0) break;
      act = !res && next === ACT.HOME ? ACT.AWAY : next; s = act === ACT.STROLL ? (stroll(i) ? -2 : -1) : pick(i, kindOf(f, act), false, cur);
    }
    const j = s >= 0 ? take(s) : -1;
    if (s === -1) s = act === ACT.STROLL ? -1 : pick(i, kindOf(f, act), true, cur);
    if (s === -1){ hide(m, res ? ACT.HOME : ACT.AWAY); return; }
    if (j >= 0) slotPos(s, j); else if (s >= 0){ const o = s * SPOT_F; tg[0] = sp[o]; tg[1] = sp[o + 1]; tg[2] = sp[o + 2]; }
    M[m + CM.ACT] = act; M[m + CM.SPOT] = j >= 0 ? s : NO_SPOT; M[m + CM.SLOT] = Math.max(0, j); M.fill(0, m + CM.WALL, m + CM.WALL + 4);
    M[m + CM.FLAGS] = (f & ~(FLAG.ENTER | FLAG.WAVE | FLAG.HIDDEN)) | (inside(i, act) || (j < 0 && s >= 0) ? FLAG.ENTER : 0) | FLAG.MOVING;
    toLatLon(tg[0], tg[2], p + 4); P[p + 2] = tg[1];
    P[p + 6] = (M[m + CM.BODY] === 2 ? .95 : .8) * (.9 + .2 * M[m + CM.SEED] / 255) * (M[m + CM.BAND] === 3 ? .75 : 1);
    if (teleport){ P[p] = P[p + 4]; P[p + 1] = P[p + 5]; arrive(i); }
    else { toLocal(p, 0); setDwell(m, 60 * (15 + 2 * Math.sqrt((tg[0] - loc[0]) ** 2 + (tg[2] - loc[1]) ** 2) / P[p + 6])); M[m + CM.POSE] = POSE.WALK; }   // garde-fou : 2 × le trajet direct + 15 s
    if (M[m + CM.CIRCLE] !== CIRCLE.STATISTIC) touched = 1;
  }
  function stroll(i) {   // flâner : un point au hasard autour d'un lieu public (atelier, place, feu, abri), hors des bâtiments, sans réserver
    let n = 0; for (let s = 0; s < nSpots; s++){ const kd = sp[s * SPOT_F + 5]; if (kd >= SPOT.WORK && kd <= SPOT.SHELTER) n++; }
    for (let s = 0, k = Math.floor(rngNext(rs) * n); n && s < nSpots; s++){ const o = s * SPOT_F, kd = sp[o + 5]; if (kd < SPOT.WORK || kd > SPOT.SHELTER || k-- > 0) continue;
      for (let t = 0; t < 4; t++){ const a = TAU * rngNext(rs), r = sp[o + 4] + 1 + 1.5 * rngNext(rs);
        tg[0] = sp[o] + Math.sin(a) * r; tg[1] = sp[o + 1]; tg[2] = sp[o + 2] + Math.cos(a) * r; if (clearAt(tg[0], tg[2])) return true; }
      return false; }
    return false;
  }
  const clearAt = (x, z) => clearOf(ob, nOb, x, z, .35);
  function arrive(i) {
    const m = i * 32, p = i * 8, s = M[m + CM.SPOT], o = s * SPOT_F, act = M[m + CM.ACT];
    P[p] = P[p + 4]; P[p + 1] = P[p + 5]; M[m + CM.FLAGS] &= ~FLAG.MOVING;
    if (M[m + CM.FLAGS] & FLAG.ENTER){ free(i); hide(m, act); return; }
    if (s < nSpots && (sp[o + 5] === SPOT.CAMPFIRE || sp[o + 5] === SPOT.SQUARE)){ toLocal(p, 0); P[p + 3] = Math.atan2(sp[o] - loc[0], sp[o + 2] - loc[1]); }   // face au centre
    else if (s < nSpots) P[p + 3] = sp[o + 3] + (M[m + CM.SEED] / 255 - .5) * .5;
    M[m + CM.POSE] = actPose(i); setDwell(m, 60 * (DWELL_MIN[act] + DWELL_SPAN[act] * rngNext(rs)));
    if (M[m + CM.CIRCLE] !== CIRCLE.STATISTIC) touched = 1;
  }
  function decide(i) {   // fin d'attente : un habitant caché (chez lui, hors champ) ressort ou reste ; les autres changent d'activité
    const m = i * 32, act = want(i);
    if (M[m + CM.FLAGS] & FLAG.HIDDEN){   // ressortir seulement s'il y a de la place pour l'activité voulue
      const k = kindOf(M[m + CM.FLAGS], act), back = M[m + CM.FLAGS] & FLAG.RESIDENT || E.night >= .3 || rngNext(rs) < backChance;
      if (!back || inside(i, act) || k >= 0 && pick(i, k, false) < 0){ setDwell(m, 60 * (20 + 20 * rngNext(rs))); return; }
      M[m + CM.FLAGS] &= ~FLAG.HIDDEN; reassign = true;
    }
    go(i, act, false);
  }
  // Marche vers la cible : pas libre ou contournement des obstacles (steer-obb.mjs ; aucun sur la coursive ni sur le pont), cap lissé, pas.
  function walk(i, dt) {
    const p = i * 8, m = i * 32; toLocal(p, 0); toLocal(p + 4, 2);
    const x = loc[0], z = loc[1], d = Math.sqrt((loc[2] - x) * (loc[2] - x) + (loc[3] - z) * (loc[3] - z)), step = P[p + 6] * dt;
    if (d <= step + .01){ arrive(i); return; }
    const w = steer(ob, M[m + CM.FLAGS] & (FLAG.RING | FLAG.DECK) ? 0 : nOb, x, z, loc[2], loc[3], step,
      M[m + CM.WALL] | M[m + CM.WALL + 1] << 8 | M[m + CM.WALL + 2] << 16 | M[m + CM.WALL + 3] << 24, tg, Math.max(1, Math.round(dt * 60)));
    for (let b = 0; b < 4; b++) M[m + CM.WALL + b] = w >>> 8 * b & 255;
    const mx = tg[0] - x, mz = tg[1] - z, ml = Math.sqrt(mx * mx + mz * mz); toLatLon(tg[0], tg[1], p);
    if (ml > 1e-5){ let a = Math.atan2(mx, mz) - P[p + 3]; a -= TAU * Math.round(a / TAU); P[p + 3] += a * Math.min(1, dt * 9); } P[p + 3] -= TAU * Math.floor(P[p + 3] / TAU);
    P[p + 7] = (P[p + 7] + ml / (M[m + CM.BODY] === 2 ? .55 : .8)) % 1;
  }
  // --- Population (au choix du site, à chaque stade). o = {seed, stage, doctrine, growth, climate, grow, env} ; grow = le village a
  // grandi sur le même site : ceux qui étaient là restent (ils repensent leur activité), les nouveaux arrivent à pied par le bord. ---
  function initCitizen(i, home, rank, o) {
    const m = i * 32, p = i * 8, town = home === NO_HOME, h = mix(o.seed, town ? 4096 + i : home * 16 + rank);
    const sex0 = home === 0 ? 0 : mix(o.seed, home * 16 + 15) & 1;
    const body = town ? TOWN_BODY[h % 5] : rank < 2 ? (rank ? 1 - sex0 : sex0) : rank === 2 ? 2 : (h >>> 3) % 3, seed8 = h >>> 16 & 255;
    const keep = o.grow && (M[m + CM.FLAGS] & FLAG.USED) && M[m + CM.HOME] === home && M[m + CM.BODY] === body && M[m + CM.SEED] === seed8;
    if (keep){ M[m + CM.SPOT] = NO_SPOT; M[m + CM.FLAGS] &= ~(FLAG.MOVING | FLAG.ENTER | FLAG.WAVE); setDwell(m, 0); return; }
    P.fill(0, p, p + 8); M.fill(0, m, m + 32);
    const met = body === 2 ? 6 : (h >>> 8) % 10 < 4 ? METIER_OF_DOCTRINE[doctrine] : (h >>> 12) % 6;
    M[m + CM.BODY] = body; M[m + CM.METIER] = met; M[m + CM.FACTION] = doctrine; M[m + CM.OUTFIT] = met * 2 + (h >>> 20 & 1);
    for (let k = 0; k < 4; k++) M[m + CM.NEED + k] = 190 + (h >>> (4 + k * 3) & 63);
    M[m + CM.LOYALTY] = Math.round(255 * Math.max(0, Math.min(1, LOYALTY_BASE[doctrine] + ((h >>> 24) / 255 - .5) * .2)));
    M[m + CM.CLIMATE] = o.climate & 7; M[m + CM.HOME] = home; M[m + CM.RANK] = rank; M[m + CM.SEED] = seed8; M[m + CM.SPOT] = NO_SPOT;
    M[m + CM.FLAGS] = FLAG.USED | (town ? 0 : FLAG.RESIDENT) | homeFlags(home); M[m + CM.CIRCLE] = CIRCLE.STATISTIC; bandOf(m); wearOf(m);
    P[p + 7] = (h & 1023) / 1024; toLatLon(0, 0, p);
    const e = town || o.grow ? pick(i, SPOT.EDGE, true) : -1, s = e >= 0 ? e : o.grow ? pick(i, kindOf(M[m + CM.FLAGS], ACT.HOME), true) : -1;
    if (s >= 0){ const q = s * SPOT_F; toLatLon(sp[q], sp[q + 2], p); P[p + 2] = sp[q + 1]; }
    P[p + 4] = P[p]; P[p + 5] = P[p + 1];
    if (town && rngNext(rs) >= share) hide(m, ACT.AWAY);   // la plupart des gens de passage vivent hors champ, au-delà du bord
    else go(i, want(i), !(o.grow && s >= 0));   // nouveaux venus d'un village qui grandit : à pied depuis le bord ou la porte
  }
  function homeFlags(home) {   // foyers de la géante gazeuse : coursive de la Citadelle (RING) ou pont de la navette (DECK)
    for (let s = 0; s < nSpots && home !== NO_HOME; s++){ const o = s * SPOT_F; if (sp[o + 7] === home && sp[o + 5] >= SPOT.RING) return sp[o + 5] === SPOT.DECK ? FLAG.DECK : FLAG.RING; }
    return 0;
  }
  function populate(o) {
    doctrine = Math.max(0, Math.min(6, o.doctrine | 0)); rs[0] = (o.seed >>> 0) || 1; homes = 0; if (o.env) E = o.env; closeGaps(ob, nOb);
    for (let s = 0; s < nSpots; s++){ const q = s * SPOT_F; if (sp[q + 5] === SPOT.HOME || sp[q + 5] === SPOT.DECK) homes = Math.max(homes, sp[q + 7] + 1); }
    let nRes = 0;
    for (let h = 0; h < homes; h++) nRes += householdSize(o.seed, h);
    residents = nRes = Math.min(CITIZEN_SLOTS, nRes);
    const target = homeFlags(0) ? nRes : Math.max(nRes, populationTarget(o.stage, o.growth));   // gazeuse : les foyers seulement
    townStart = CITIZEN_SLOTS - (target - nRes);
    const towns = CITIZEN_SLOTS - townStart, present = Math.min(PRESENT_TARGET, .85 * towns);
    share = towns > 0 ? present / towns : 1;   // retours d'un caché : équilibre départs / retours autour de PRESENT_TARGET
    backChance = towns > 0 ? Math.max(.02, Math.min(1, present * LEAVE * 3 / (towns - present + 1))) : 1;
    P.fill(0, residents * 8, townStart * 8); M.fill(0, residents * 32, townStart * 32);   // slots libérés (jamais au-delà de 499)
    let i = 0;
    for (let h = 0; h < homes; h++) for (let r = 0, n = householdSize(o.seed, h); r < n && i < CITIZEN_SLOTS; r++) initCitizen(i++, h, r, o);
    for (let t = CITIZEN_SLOTS - 1; t >= townStart; t--) initCitizen(t, NO_HOME, 0, o);
    nShown = 0; counts.fill(0); assign(); statistic(false); touched = 1;
    return stats;
  }
  // --- Cercles. Répartition (2 Hz) : les 24 plus proches de l'œil au cercle héroïque, du 25e au 80e à l'ambiance, le reste statistique.
  // Liste dessinée regroupée par maquette : héroïques homme, femme, enfant, puis silhouettes. Hystérésis contre le va-et-vient. ---
  function assign() {
    let n = 0;
    for (let i = 0; i < CITIZEN_SLOTS; i++){
      const m = i * 32, f = M[m + CM.FLAGS];
      if (!(f & FLAG.USED)) continue;
      const was = M[m + CM.CIRCLE]; M[m + CM.CIRCLE] = CIRCLE.STATISTIC;
      if (f & FLAG.HIDDEN) continue;
      toLocal(i * 8, 0);
      const dx = loc[0] - E.eyeX, dz = loc[1] - E.eyeZ, d = (dx * dx + dz * dz) * (was === CIRCLE.HEROIC ? .8 : was === CIRCLE.AMBIENT ? .9 : 1);
      if (n === SHOWN_MAX && d >= topD[n - 1]) continue;
      let k = n < SHOWN_MAX ? n++ : n - 1;
      while (k > 0 && topD[k - 1] > d){ top[k] = top[k - 1]; topD[k] = topD[k - 1]; k--; }
      top[k] = i; topD[k] = d;
    }
    let changed = 0, w = 0;
    for (let b = 0; b < 4; b++){
      let c = 0;
      for (let k = b < 3 ? 0 : HEROIC_MAX; k < (b < 3 ? Math.min(n, HEROIC_MAX) : n); k++){
        const i = top[k]; if (b < 3 && M[i * 32 + CM.BODY] !== b) continue;
        M[i * 32 + CM.CIRCLE] = b < 3 ? CIRCLE.HEROIC : CIRCLE.AMBIENT;
        if (shown[w] !== i) changed |= 1; shown[w++] = i; c++;
      }
      if (counts[b] !== c) changed |= 2; counts[b] = c;
    }
    if (nShown !== w) changed |= 2; nShown = w; stats.heroic = counts[0] + counts[1] + counts[2]; stats.ambient = counts[3];
    return changed;
  }
  function circleTick(circle, units) {   // une cadence : l'attente s'écoule (unités 1/60 s), décision quand elle est finie
    for (let i = 0; i < CITIZEN_SLOTS; i++){ const m = i * 32; if (M[m + CM.FLAGS] & FLAG.USED && M[m + CM.CIRCLE] === circle) wait(i, units); }
  }
  function wait(i, units) {   // fin d'attente : garde-fou de marche (arrivée forcée) ou nouvelle activité
    const m = i * 32, d = getDwell(m) - units; setDwell(m, d);
    if (d <= 0){ if ((M[m + CM.FLAGS] & (FLAG.MOVING | FLAG.HIDDEN)) === FLAG.MOVING) arrive(i); else decide(i); }
  }
  function greet() {   // salut : au cercle héroïque, un adulte sur quatre, immobile, à moins de 3,6 u de l'œil, salue la caméra
    for (let k = 0; k < counts[0] + counts[1]; k++){
      const i = shown[k], m = i * 32;
      if (M[m + CM.FLAGS] & FLAG.MOVING || (M[m + CM.SEED] & 3) !== 1) continue; toLocal(i * 8, 0);
      const near = (loc[0] - E.eyeX) ** 2 + (loc[1] - E.eyeZ) ** 2 < 13, act = M[m + CM.ACT];
      const pose = near && act !== ACT.WORK && act !== ACT.SHELTER && M[m + CM.BAND] < 3 ? POSE.WAVE : actPose(i);
      if (pose !== M[m + CM.POSE]){ M[m + CM.POSE] = pose; touched = 1; }
    }
  }
  const bump = (m, k, d) => { M[m + CM.NEED + k] = Math.max(0, Math.min(255, M[m + CM.NEED + k] + d)); };
  function bandOf(m) {   // loyauté → bande (0 fidèle, 1 neutre, 2 mécontent, 3 manifestant) ; on ne change qu'à 0,03 au-delà du seuil
    const L = M[m + CM.LOYALTY] / 255, b = M[m + CM.BAND];
    let nb = L >= .7 ? 0 : L >= .45 ? 1 : L >= .25 ? 2 : 3;
    if (nb < b && L < BAND_EDGE[nb] + .03) nb = Math.min(b, nb + 1); else if (nb > b && L > BAND_EDGE[b] - .03) nb = b;
    M[m + CM.BAND] = nb;
  }
  function wearOf(m) { M[m + CM.WEAR] = Math.min(3, METIER_WEAR[M[m + CM.METIER]] + (M[m + CM.NEED] < 64 ? 1 : 0) + (M[m + CM.BAND] >= 2 ? 1 : 0)); }
  // Cercle statistique (0,2 Hz) : besoins, loyauté (base de la doctrine + aura des héros + besoins − intempéries), bande, usure, climat ;
  // habitants hors champ : attente et décisions ; bilan pour le diagnostic et les héros.
  function statistic(live) {
    const st = stats, base = LOYALTY_BASE[doctrine], A = E.aura, storm = E.storm > .5;
    let used = 0, present = 0, hidden = 0, away = 0, loy = 0, prot = 0;
    st.needs.fill(0); st.acts.fill(0);
    for (let i = 0; i < CITIZEN_SLOTS; i++){
      const m = i * 32, f = M[m + CM.FLAGS];
      if (!(f & FLAG.USED)) continue;
      if (live){
        const act = M[m + CM.ACT], hid = f & FLAG.HIDDEN;
        bump(m, 0, act === ACT.HOME ? 26 : -7); bump(m, 1, hid ? 30 : E.night > .6 ? -10 : -4);
        bump(m, 2, act === ACT.SQUARE || act === ACT.CAMPFIRE ? 24 : -6); bump(m, 3, storm && !hid && act !== ACT.SHELTER ? -40 : 12);
        let aura = 0;
        if (A){ toLocal(i * 8, 0); for (let k = 0; k < A.length; k += 4) if (A[k + 2] > 0 && (loc[0] - A[k]) ** 2 + (loc[1] - A[k + 1]) ** 2 < A[k + 2] * A[k + 2]) aura += A[k + 3]; }
        const needs = (M[m + 3] + M[m + 4] + M[m + 5] + M[m + 6]) / 1020, L = M[m + CM.LOYALTY] / 255;
        const target = Math.max(0, Math.min(1, base + (M[m + CM.SEED] / 255 - .5) * .2 + aura + .2 * (needs - .6) - (storm ? .05 : 0)));
        M[m + CM.LOYALTY] = Math.round(255 * Math.max(0, Math.min(1, L + (target - L) * .1)));
        bandOf(m); wearOf(m); M[m + CM.CLIMATE] = E.climate & 7;
        if (M[m + CM.CIRCLE] === CIRCLE.STATISTIC){ if ((M[m + CM.FLAGS] & (FLAG.MOVING | FLAG.HIDDEN)) === FLAG.MOVING) walk(i, 5); wait(i, 300); }
      }
      used++; loy += M[m + CM.LOYALTY]; if (M[m + CM.BAND] === 3) prot++;
      for (let k = 0; k < 4; k++) st.needs[k] += M[m + CM.NEED + k];
      if (M[m + CM.FLAGS] & FLAG.HIDDEN){ if (M[m + CM.ACT] === ACT.AWAY) away++; else hidden++; } else { present++; st.acts[M[m + CM.ACT]]++; }
    }
    st.population = used; st.residents = residents; st.homes = homes; st.present = present; st.home = hidden; st.away = away;
    st.loyalty = used ? loy / used / 255 : 0; st.protesters = prot; if (live) touched = 1;
    for (let k = 0; k < 4; k++) st.needs[k] = used ? st.needs[k] / used / 255 : 0;
  }
  // --- Boucle : env = {night, storm, eyeX, eyeZ, climate, aura} (objet du pont). Renvoie 1 = instances à renvoyer, 4 = liste dessinée changée. ---
  function tick(dt, mask, env) {
    E = env; touched = 0;
    if (mask & RATE.HEROIC){ circleTick(CIRCLE.HEROIC, 4); greet(); }
    if (mask & RATE.AMBIENT) circleTick(CIRCLE.AMBIENT, 30);
    if (mask & RATE.STATISTIC) statistic(true);
    let code = touched ? 1 : 0;
    for (let k = 0; k < nShown; k++){ const i = shown[k]; if (M[i * 32 + CM.FLAGS] & FLAG.MOVING){ walk(i, dt); code |= 1; } }
    if ((mask & RATE.AMBIENT) || reassign){ reassign = false; const a = assign(); code |= a & 2 ? 5 : a; }
    return code;
  }
  // Pour le pont : position locale (x, hauteur, z), échelle, 32 bits (4 couches : métier = tenue, loyauté = riposteState, climat, usure = 2 bits hauts de la graine).
  function localOf(i, out) { toLocal(i * 8, 0); out[0] = loc[0]; out[1] = P[i * 8 + 2]; out[2] = loc[1]; return out; }
  const scaleOf = i => (M[i * 32 + CM.CIRCLE] === CIRCLE.HEROIC ? 1 : BODY_HEIGHT[M[i * 32 + CM.BODY]]) * (.97 + .06 * M[i * 32 + CM.SEED] / 255);
  const metaOf = (i, m = i * 32) => packInstanceMeta(8, M[m + CM.OUTFIT], M[m + CM.CLIMATE], M[m + CM.FACTION], M[m + CM.BAND], M[m + CM.POSE],
    M[m + CM.CIRCLE] === CIRCLE.HEROIC ? 0 : 1, 0, (M[m + CM.WEAR] & 3) << 6 | M[m + CM.SEED] & 63);
  // LOT 8 : toLatLon (repère du site → slot de citizensPos) et clearAt (point hors des obstacles) servent aussi aux Voyageurs de Piste (slots 500..511).
  return {setSite, clear, addSpot, addObstacle, populate, tick, localOf, scaleOf, metaOf, toLatLon, clearAt, stats, counts, shown, get shownCount() { return nShown; },
    get spotCount() { return nSpots; }, get obstacleCount() { return nOb; }, get residents() { return residents; }, get homes() { return homes; }, get townStart() { return townStart; },
    spotTarget(s, j, out) { slotPos(s, j); out[0] = tg[0]; out[1] = tg[1]; out[2] = tg[2]; return out; },
    spot: s => sp.subarray(s * SPOT_F, s * SPOT_F + SPOT_F), obstacle: k => ob.subarray(k * OB_F, k * OB_F + OB_F),
    // octets privés (en plus des vues partagées) : lieux, obstacles, repère, tri des cercles
    get bytes() { return sp.byteLength + occ.byteLength + ob.byteLength + F.byteLength + loc.byteLength + tg.byteLength + 4 + top.byteLength + topD.byteLength + shown.byteLength + counts.byteLength; }};
}
