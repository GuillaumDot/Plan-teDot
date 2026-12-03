// Pack cosmique · LOT 8 (Claude, 03/12/2026) : Social « Voyageurs de Piste » et astéroïdes, fin de la Phase 4. Pur calcul : aucun DOM,
// aucun GL, aucun minuteur ; tout avance dans la boucle existante (cadences de tickRates). Trois parties :
// A. Capsules-Émissaires : une par trace (commentaire lié à la piste en cours). Vue des voyageurs (12 × 8) : départ, durée, phase, quai,
//    allure, x, z, état. Vol de 3,2 s (1,6 s en rafale, dès 3 arrivées en attente) : entrée à 32° avec traînée, freinage, descente verticale ;
//    anneau de contact et sub-thump à l'atterrissage, puis un habitant visiteur dans les slots 500..511 (faction 7, tenue au biome de sa
//    planète d'origine, carte CM complète) qui descend de la capsule, marche et salue. Au départ, la vraie caméra du diorama (qui tourne
//    autour du village) choisit le point de contact : au bas du milieu de l'écran, au-dessus du HUD ; entrée par l'arrière-plan. Verrou
//    gazeuse : rien au sol ; les capsules accostent aux quais de la Citadelle d'Anneau, les visiteurs se tiennent sur sa coursive (FLAG.RING).
// B. Astéroïdes : ceinture en orbite basse (28 à 36 roches, plan incliné tiré de la graine, rotation lente, ombre de la planète, roches
//    cachées derrière le disque), seulement sans anneaux ; impacts pendant le diorama, dans le champ (sol dégagé et vu, météore venu du côté) :
//    météore et traînée, onde de choc (sol, eau ou nuages ; hauteur au-dessus du sol courbé, que le shader des ondes applique), sub-thump.
// C. Synchro « 0 € » (trace-sync.mjs) : transmission existante de l'appli (signal lt = 1) via window.PDSocial, repli local.
// Instances : tranche « événements » (EVENT_FIRST..+64 de instPos/instMeta), par maquette. Aucune allocation par image : tout est préalloué.
import {TRAVELER_SLOT_FIRST, TRAVELER_SLOT_LAST, TRAVELER_FACTION, packInstanceMeta, packPosW, rngNext, seedHash} from '../../assets/cosmic/world-v10/cosmic-contracts.mjs';
import {EVENT_FIRST, EVENT_MAX} from '../../assets/cosmic/world-v10/cosmic-instances.mjs';
import {UNIT} from '../../assets/cosmic/world-v10/cosmic-dive.mjs';
import {CM, FLAG, POSE, ACT} from '../sim/demographics-512.mjs';
import {EVENT_MAT, ROCK_POSE, WAVE, ENTRY_ELEV, addWave, createWaves} from '../vbo/orbital-events-vbo.mjs';
export const TRAVELERS = TRAVELER_SLOT_LAST - TRAVELER_SLOT_FIRST + 1, FLIGHT_SEC = Object.freeze([3.2, 1.6]), RUSH = 3;
export const TV = Object.freeze({START: 0, DUR: 1, PHASE: 2, PAD: 3, STYLE: 4, X: 5, Z: 6, STATE: 7});
export const TSTATE = Object.freeze({FREE: 0, WAIT: 1, FLIGHT: 2, LANDED: 3});
export const LINK = 28;   // octet libre de la carte CM (28..31) des slots 500..511 : 1 + indice de la capsule
export const PADS = 32;   // emplacements au sol, place du foyer comprise (12 quais sur la Citadelle d'Anneau) ; le plus en vue est pris au départ
// Vol : ligne d'entrée de 80 u, freinage jusqu'au palier de 5 u (78 % du vol), descente verticale ; écart entre deux départs (normal, rafale).
const ENTRY_LEN = 80, HOVER = 5, BRAKE = .78, GAP = Float32Array.of(1.2, .45), WALK_SPEED = .7, WAVE_SEC = 3.2, CE = Math.cos(ENTRY_ELEV), SE = Math.sin(ENTRY_ELEV);
// Ceinture entre 1,03 et 1,06 rayon : dans le carré de la planète du compositeur (1 / 0,92) ; effacée entre les plongées 0,2 et 0,32.
export const BELT_MAX = 36, BELT_R = Object.freeze([1.03, 1.06]), BELT_FADE = Object.freeze([.2, .32]);
// Impacts : un météore toutes les 40 à 75 s pendant le diorama, chute de 1,3 s sur 75 u, à 13..26 u du foyer, roche refroidie 25 s.
export const IMPACT = Object.freeze({MIN: 40, SPAN: 35, FALL: 1.3, LEN: 75, CRATER: 25, NEAR: 13, FAR: 26});
// Visées à l'écran (fenêtre −1..1, y vers le haut) : contact d'une capsule (bas du milieu, au-dessus du HUD) et point d'impact.
export const AIM = Object.freeze({PAD: -.3, IMPACT: -.1, X: .8, LOW: -.62, HIGH: .55});
export {APP_TYPE_BIOME, TRACE_TEXT, TRACE_KEEP, TRACE_KEY, TRACE_GAP_SEC, TRACE_HOUR, TRACE_TRIES, cleanTrace, readSocialHost, createTraceSync} from './trace-sync.mjs';
// --- A + B. Capsules, visiteurs, ceinture, impacts. cam (objet du raccord, réutilisé) : active (site posé, caméra de plongée), p3, battle,
// eyeX, eyeZ (repère du site), beat, turret, climate, dive, ortho (vue orthographique : F0), eye (plongée, repère planète), light, belt,
// view (caméra de plongée : œil, rayons de l'écran, site, est, nord ; null hors diorama). ---
export function createTravelers(views) {
  const TP = views.travelers, P = views.citizensPos, CMETA = views.citizensMeta, IP = views.instPos, IM = views.instMeta;
  const carry = new Array(TRAVELERS).fill(null), pad = new Float32Array(PADS * 3), use = new Int8Array(TRAVELERS).fill(-1), yawT = new Float32Array(TRAVELERS), walk = new Float32Array(TRAVELERS * 5);
  const order = new Int16Array(TRAVELERS), counts = new Int16Array(2), belt = new Float32Array(BELT_MAX * 6), bAx = new Float64Array(9), met = new Float64Array(8);
  const waves = createWaves(), rs = new Uint32Array(1), rb = new Uint32Array(1), v3 = new Float64Array(4), models = new Int16Array(5).fill(-1), last = new Float64Array(4);
  const scr = new Float64Array(3), seen = new Float32Array(4), eye = new Float64Array(3), gp = new Float64Array(2), clk = new Float64Array(2);   // point projeté ; visées (contact, impact) ; œil (site) ; heure de l'image, prochain départ
  const vis = {counts, order, dirty: 0};
  let demo = null, ctx = null, fleet = null, gas = false, nPads = 0, nBelt = 0, omega = 0, ranges = null, landings = 0, impacts = 0, beltShown = 0, evN = 0, lastK = -1;
  met[0] = -1; met[1] = -1; met[7] = -1;
  // Modèles du tampon commun (capsule, astéroïde a, b, météore, traînée) et tranches de la vue des événements (ranges[k] = [première, nombre]).
  function bind(m, r) { for (let k = 0; k < 5; k++) models[k] = m[k] ?? -1; ranges = r; }
  // Emplacements : au sol, spirale (angle d'or) autour du foyer, terre ferme hors obstacles ; gazeuse, quais autour de la Citadelle.
  function layout(c, d, f, isGas) {
    ctx = c; demo = d; fleet = f; gas = !!isGas; nPads = 0; rs[0] = ((c.key ^ c.seed ^ 0x8E7E0) >>> 0) || 1; met[0] = -1;
    if (gas){
      if (f && f[2] > 0) for (let k = 0; k < TRAVELERS; k++){
        const a = (k % 4) * Math.PI / 2 + Math.PI / 4 + ((k >> 2) - 1) * .22 - f[7], R = (4.5 + 1.7) * f[2], o = k * 3;
        pad[o] = f[0] + R * Math.cos(a); pad[o + 1] = f[1] + R * Math.sin(a); pad[o + 2] = f[6] - .9; nPads++;
      }
    } else {
      const phi = (c.key % 628) / 100;
      for (let j = 0; j < 192 && nPads < PADS; j++){   // de 4,5 à 16,5 u (place du foyer comprise), puis (village dense, eau, lave) de 16,5 à 22,5 u
        const a = phi + j * 2.39996, r = (j < 96 ? 4.5 : 16.5) + ((j * .61803) % 1) * (j < 96 ? 12 : 6), x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (!spotOk(x, z)) continue;
        let near = false; for (let q = 0; q < nPads && !near; q++) near = (pad[q * 3] - x) ** 2 + (pad[q * 3 + 1] - z) ** 2 < 7.8;
        if (near) continue;
        const o = nPads++ * 3; pad[o] = x; pad[o + 1] = z; pad[o + 2] = -(x * x + z * z) / 1200;   // le sol suit la sphère (600 u)
      }
    }
    for (let k = 0; k < TRAVELERS; k++){   // nouvelle disposition : capsules parties ou posées gardent leur quai (sinon un libre), visiteurs aussi
      if (!carry[k] || TP[k * 8 + 7] < TSTATE.FLIGHT) continue;
      if (use[k] >= nPads){ use[k] = -1; const q = freePad(null); if (q < 0){ release(k); continue; } use[k] = q; }
      const o = use[k] * 3, x = TP[k * 8 + 5], z = TP[k * 8 + 6];   // au sol, la capsule reste où elle est (son quai l'y suit)
      if (!gas){ pad[o] = x; pad[o + 1] = z; pad[o + 2] = -(x * x + z * z) / 1200; }
      TP[k * 8 + 3] = use[k]; TP[k * 8 + 5] = pad[o]; TP[k * 8 + 6] = pad[o + 1];
      if (CMETA[(TRAVELER_SLOT_FIRST + k) * 32 + CM.FLAGS] & FLAG.USED) spawn(k, 0, true);
    }
  }
  // Terre ferme hors obstacles (1,1 u de marge autour du point).
  function spotOk(x, z) {
    return ctx.okAt(x, z) && !ctx.waterAt(x, z) && demo.clearAt(x, z) && demo.clearAt(x + 1.1, z) && demo.clearAt(x - 1.1, z) && demo.clearAt(x, z + 1.1) && demo.clearAt(x, z - 1.1);
  }
  // Au sol, avec la caméra de plongée : le quai c est déplacé au plus près du point de l'écran visé (AIM.PAD, au-dessus du HUD), sur
  // terre ferme dégagée, hors du foyer (3 u), à 2,8 u au moins des autres capsules et dans la fenêtre ; sinon il reste où il est.
  function place(c, V) {
    if (!rayGround(V, 0, AIM.PAD, 0)) return; const gx = gp[0], gz = gp[1];
    for (let j = 0; j < 32; j++){
      const r = .8 * Math.sqrt(j), a = j * 2.39996, x = gx + Math.sin(a) * r, z = gz + Math.cos(a) * r;
      if (x * x + z * z < 9 || !spotOk(x, z) || !toScreen(V, x, .6, z) || Math.abs(scr[0]) > .7 || scr[1] < AIM.LOW + .05 || scr[1] > AIM.HIGH) continue;
      let near = false; for (let q = 0; q < TRAVELERS && !near; q++){ const u = use[q]; near = u >= 0 && u !== c && (pad[u * 3] - x) ** 2 + (pad[u * 3 + 1] - z) ** 2 < 7.8; }
      if (!near){ pad[c * 3] = x; pad[c * 3 + 1] = z; pad[c * 3 + 2] = -(x * x + z * z) / 1200; return; }
    }
  }
  // Point de la fenêtre (qx, qy) → rayon de la caméra de plongée → sol du site (courbé ; gazeuse : plan y = Y) : gp = x, z (0 si le rayon
  // monte) ; œil → eye.
  function rayGround(V, qx, qy, Y) {
    const S = V.site, E = V.east, N = V.north, sl = Math.sqrt(S[0] * S[0] + S[1] * S[1] + S[2] * S[2]) || 1;
    let dx = 0, dy = 0, dz = 0; eye[0] = eye[1] = eye[2] = 0;
    for (let i = 0; i < 3; i++){
      const w = (V.eye[i] - S[i]) / UNIT, d = V.rayF[i] + qx * V.rayR[i] + qy * V.rayU[i];
      eye[0] += w * E[i]; eye[1] += w * S[i] / sl; eye[2] += w * N[i]; dx += d * E[i]; dy += d * S[i] / sl; dz += d * N[i];
    }
    if (!(dy < 0) || !(eye[1] > Y)) return 0;
    for (let k = 0, y = Y; k < (gas ? 1 : 2); k++){ const t = (y - eye[1]) / dy; gp[0] = eye[0] + t * dx; gp[1] = eye[2] + t * dz; y = -(gp[0] * gp[0] + gp[1] * gp[1]) / 1200; }
    return 1;
  }
  // Ligne de vue de l'œil (eye, déjà calculé) au point (x, y, z) : cachée si elle passe entre 2,5 et 6 u du sol (au-dessus des véhicules,
  // des props et des héros) sur une emprise : une maison.
  function hidden(x, y, z) {
    if (gas || !demo) return false;
    for (let j = 1; j < 14; j++){ const t = j / 16, h = y + (eye[1] - y) * t; if (h > 6) return false; if (h > 2.5 && !demo.clearAt(x + (eye[0] - x) * t, z + (eye[2] - z) * t)) return true; }
    return false;
  }
  // Écran de la fenêtre (x à droite, y en haut ; −1..1 aux bords) d'un point du repère du site (u) vu par la caméra de plongée V (œil,
  // rayons, site, est, nord : repère de la planète, rayon 1 ; même passage que la matrice du site de cosmic-layer.mjs) → scr ; 0 derrière.
  function toScreen(V, x, y, z) {
    const S = V.site, E = V.east, N = V.north, e = V.eye, R = V.rayR, U = V.rayU, F = V.rayF, h = 1 + y * UNIT;
    const dx = S[0] * h + (E[0] * x + N[0] * z) * UNIT - e[0], dy = S[1] * h + (E[1] * x + N[1] * z) * UNIT - e[1], dz = S[2] * h + (E[2] * x + N[2] * z) * UNIT - e[2];
    const nx = R[1] * U[2] - R[2] * U[1], ny = R[2] * U[0] - R[0] * U[2], nz = R[0] * U[1] - R[1] * U[0], t = (dx * nx + dy * ny + dz * nz) / (F[0] * nx + F[1] * ny + F[2] * nz);
    scr[2] = t > 0 ? 1 : 0; if (!scr[2]) return 0;
    const qx = dx / t - F[0], qy = dy / t - F[1], qz = dz / t - F[2];   // d = t (F + x R + y U)
    scr[0] = (qx * R[0] + qy * R[1] + qz * R[2]) / (R[0] * R[0] + R[1] * R[1] + R[2] * R[2]); scr[1] = (qx * U[0] + qy * U[1] + qz * U[2]) / (U[0] * U[0] + U[1] * U[1] + U[2] * U[2]);
    return 1;
  }
  // Quai libre le plus en vue (au départ). Caméra de plongée : contact projeté au plus près de la visée (AIM.PAD), dans la fenêtre et
  // au-dessus du HUD, palier (5 u plus haut) sous la carte d'arrivée. Sinon, côté de l'œil vers 9 u du foyer (ou le bord de la Citadelle),
  // près de l'axe ; sans caméra (nouvelle disposition), le premier libre.
  function freePad(cam) {
    const V = cam ? cam.view : null, D = cam ? Math.sqrt(cam.eyeX * cam.eyeX + cam.eyeZ * cam.eyeZ) : 0, ux = D > 2 ? cam.eyeX / D : 0, uz = D > 2 ? cam.eyeZ / D : 0;
    const cx = gas && fleet ? fleet[0] : 0, cz = gas && fleet ? fleet[1] : 0, A = gas && fleet ? 6.2 * fleet[2] : Math.min(9, .45 * D);
    let best = -1, bs = Infinity;
    for (let c = 0; c < nPads; c++){
      let taken = false; for (let q = 0; q < TRAVELERS && !taken; q++) taken = use[q] === c;
      if (taken) continue;
      padAt(c, cam); let sc;
      if (V){
        if (!toScreen(V, v3[0], v3[2] + .6, v3[1])) sc = 1e3 + c;
        else { const gx = scr[0], gy = scr[1]; toScreen(V, v3[0], v3[2] + HOVER + .6, v3[1]);
          sc = gx * gx + 1.5 * (gy - AIM.PAD) * (gy - AIM.PAD) + (Math.abs(gx) > AIM.X || gy < AIM.LOW || gy > AIM.HIGH ? 4 : 0) + (!scr[2] || scr[1] > .62 ? 2 : 0); }
      } else { const x = v3[0] - cx, z = v3[1] - cz, al = x * ux + z * uz - A, lat = x * uz - z * ux; sc = D > 2 ? lat * lat + .3 * al * al : c; }
      if (sc < bs){ bs = sc; best = c; }
    }
    return best;
  }
  function release(k) {
    const i = TRAVELER_SLOT_FIRST + k; carry[k] = null; use[k] = -1; TP.fill(0, k * 8, k * 8 + 8);
    if (CMETA[i * 32 + CM.FLAGS] & FLAG.USED){ P.fill(0, i * 8, i * 8 + 8); CMETA.fill(0, i * 32, i * 32 + 32); sortVisitors(); }
  }
  function sortVisitors() {   // hommes puis femmes (tranches homme et femme du bloc des habitants de cosmic-life.mjs)
    let n = 0; counts[0] = counts[1] = 0;
    for (let b = 0; b < 2; b++) for (let k = 0; k < TRAVELERS; k++){ const m = (TRAVELER_SLOT_FIRST + k) * 32; if (CMETA[m + CM.FLAGS] & FLAG.USED && CMETA[m + CM.BODY] === b){ order[n++] = TRAVELER_SLOT_FIRST + k; counts[b]++; } }
    vis.dirty |= 5;
  }
  // Visiteur : descend de la capsule (1,1 u vers le foyer, ou bord de la coursive), marche jusqu'à 3 u (ou au milieu de la coursive), salue.
  function spawn(k, climate, keep) {
    const t = carry[k], i = TRAVELER_SLOT_FIRST + k, m = i * 32, p = i * 8, w = k * 5, c = use[k], px = pad[c * 3], pz = pad[c * 3 + 1];
    if (!t || !demo || c < 0) return;
    let sx, sz, tx, tz;
    if (gas){ const a = Math.atan2(pz - fleet[1], px - fleet[0]); sx = fleet[0] + 4.75 * fleet[2] * Math.cos(a); sz = fleet[1] + 4.75 * fleet[2] * Math.sin(a);
      tx = fleet[0] + 4.4 * fleet[2] * Math.cos(a); tz = fleet[1] + 4.4 * fleet[2] * Math.sin(a); }
    else {
      const l = Math.sqrt(px * px + pz * pz) || 1; let ux = -px / l, uz = -pz / l; sx = px + ux * 1.1; sz = pz + uz * 1.1; tx = sx; tz = sz;
      for (let j = 0; j < 3; j++){ const a = j === 1 ? .6 : j === 2 ? -1.2 : 0, ca = Math.cos(a), sa = Math.sin(a), qx = ca * ux - sa * uz, qz = sa * ux + ca * uz;
        ux = qx; uz = qz; if (demo.clearAt(px + ux * 3, pz + uz * 3)){ tx = px + ux * 3; tz = pz + uz * 3; break; } }
    }
    if (keep){ sx = tx; sz = tz; } else { CMETA.fill(0, m, m + 32); P.fill(0, p, p + 8); }
    CMETA[m + CM.BODY] = t.seed & 1; CMETA[m + CM.METIER] = 4; CMETA[m + CM.FACTION] = TRAVELER_FACTION; CMETA[m + CM.OUTFIT] = t.biome; CMETA[m + CM.SEED] = t.seed;
    for (let q = 0; q < 4; q++) CMETA[m + CM.NEED + q] = 220;
    CMETA[m + CM.LOYALTY] = 230; CMETA[m + CM.ACT] = ACT.SQUARE; CMETA[m + CM.CIRCLE] = 0; CMETA[m + CM.HOME] = 255; CMETA[m + CM.SPOT] = 255; CMETA[m + LINK] = k + 1;
    if (!keep){ CMETA[m + CM.CLIMATE] = climate & 7; CMETA[m + CM.POSE] = POSE.WALK; }
    CMETA[m + CM.FLAGS] = FLAG.USED | (keep ? CMETA[m + CM.FLAGS] & FLAG.MOVING : FLAG.MOVING) | (gas ? FLAG.RING : 0);
    walk[w] = sx; walk[w + 1] = sz; walk[w + 2] = tx; walk[w + 3] = tz;
    demo.toLatLon(sx, sz, p); demo.toLatLon(tx, tz, p + 4); P[p + 2] = gas ? fleet[6] : -(sx * sx + sz * sz) / 1200;
    if (!keep){ P[p + 3] = Math.atan2(tx - sx, tz - sz); P[p + 6] = WALK_SPEED; }
    sortVisitors();
  }
  // Traces de la planète (au plus 12, les plus récentes d'abord) → capsules : les absentes s'en vont, les nouvelles attendent leur départ.
  function assign(list, n, time, reduced) {
    for (let k = 0; k < TRAVELERS; k++) if (carry[k]){ let found = false; for (let j = 0; j < n && !found; j++) found = list[j].id === carry[k].id; if (!found) release(k); }
    let fresh = 0; for (let j = 0; j < n; j++){ let has = false; for (let k = 0; k < TRAVELERS && !has; k++) has = carry[k] !== null && carry[k].id === list[j].id; if (!has) fresh++; }
    const rush = fresh >= RUSH || !!reduced ? 1 : 0;
    for (let j = n - 1; j >= 0; j--){   // la plus ancienne d'abord : la plus récente arrive en dernier
      const t = list[j]; let k = -1, has = false;
      for (let q = 0; q < TRAVELERS && !has; q++){ has = carry[q] !== null && carry[q].id === t.id; if (k < 0 && nPads > 0 && carry[q] === null) k = q; }
      if (has || k < 0) continue;
      const R = k * 8; carry[k] = t;
      TP[R] = time + .6; TP[R + 1] = FLIGHT_SEC[rush]; TP[R + 2] = 0; TP[R + 3] = -1; TP[R + 4] = t.biome + 8 * (t.seed & 1); TP[R + 7] = TSTATE.WAIT;
    }
  }
  // Point d'un quai ou d'un emplacement à cet instant (gazeuse : anneau tourné de turret × 0,5 et flottaison, comme cosmic-life.mjs) → v3.
  function padNow(k, cam) { padAt(use[k], cam); }
  function padAt(q, cam) {
    const o = q * 3; v3[0] = pad[o]; v3[1] = pad[o + 1]; v3[2] = pad[o + 2];
    if (!gas || !fleet || !cam) return;
    const th = cam.turret * .5, c = Math.cos(th), s = Math.sin(th), dx = v3[0] - fleet[0], dz = v3[1] - fleet[1];
    v3[0] = fleet[0] + c * dx - s * dz; v3[1] = fleet[1] + s * dx + c * dz; v3[2] += .06 * fleet[2] * Math.sin(Math.PI * (cam.beat * .25 + fleet[3]));
  }
  // Une image. Renvoie 1 = tranche des événements à renvoyer, 2 = atterrissage (last : x, y, z, force), 4 = impact, 8 = visiteurs changés.
  function frame(dt, time, cam) {
    let code = 0; clk[0] = time;
    for (let k = 0; k < TRAVELERS; k++){
      const R = k * 8, s = TP[R + 7];
      if (s === TSTATE.WAIT && time >= TP[R] && time >= clk[1] && cam.active && !cam.battle && cam.p3 > .45){
        const c = freePad(cam); if (c < 0) continue;   // tous les quais pris : elle attend
        if (!gas && cam.view && ctx && demo) place(c, cam.view);   // contact au point visé de l'écran, sur sol dégagé
        const t = carry[k], D = Math.sqrt(cam.eyeX * cam.eyeX + cam.eyeZ * cam.eyeZ), off = (t.seed & 1 ? 1 : -1) * (.35 + .35 * ((t.seed * 37) & 255) / 255);
        use[k] = c; TP[R] = time; TP[R + 3] = c; TP[R + 5] = pad[c * 3]; TP[R + 6] = pad[c * 3 + 1]; TP[R + 7] = TSTATE.FLIGHT;
        padAt(c, cam); if (cam.view && toScreen(cam.view, v3[0], v3[2] + .6, v3[1])){ seen[0] = scr[0]; seen[1] = scr[1]; }
        yawT[k] = (D > 2 ? Math.atan2(-cam.eyeX, -cam.eyeZ) : 2 * Math.PI * ((t.seed * 37) & 255) / 256) + off;   // entrée par l'arrière-plan
        clk[1] = time + GAP[TP[R + 1] < 2 ? 1 : 0]; code |= 1;
      } else if (s === TSTATE.FLIGHT){
        const u = (time - TP[R]) / TP[R + 1]; TP[R + 2] = u < 1 ? u : 1; code |= 1;
        if (u >= 1){ TP[R + 7] = TSTATE.LANDED; landings++; lastK = k; padNow(k, cam); addWave(waves, v3[0], v3[2] + (v3[0] * v3[0] + v3[1] * v3[1]) / 1200, v3[1], WAVE.CONTACT, .8, time);
          last[0] = v3[0]; last[1] = v3[2]; last[2] = v3[1]; last[3] = .55; spawn(k, cam.climate, false); code |= 2 | 8; }
      }
    }
    for (let k = 0; k < TRAVELERS; k++){   // visiteurs : marche (repère du site ; coursive non tournée sur la gazeuse), salut puis repos
      const i = TRAVELER_SLOT_FIRST + k, m = i * 32, w = k * 5, f = CMETA[m + CM.FLAGS];
      if (!(f & FLAG.USED)) continue;
      if (f & FLAG.MOVING){
        const dx = walk[w + 2] - walk[w], dz = walk[w + 3] - walk[w + 1], d = Math.sqrt(dx * dx + dz * dz), step = WALK_SPEED * dt;
        if (d <= step + .01){ walk[w] = walk[w + 2]; walk[w + 1] = walk[w + 3]; CMETA[m + CM.FLAGS] = f & ~FLAG.MOVING; CMETA[m + CM.POSE] = POSE.WAVE; walk[w + 4] = time + WAVE_SEC;
          P[i * 8 + 3] = Math.atan2(cam.eyeX - walk[w], cam.eyeZ - walk[w + 1]); }
        else { walk[w] += dx / d * step; walk[w + 1] += dz / d * step; P[i * 8 + 7] = (P[i * 8 + 7] + step / .8) % 1; }
        demo.toLatLon(walk[w], walk[w + 1], i * 8); if (!gas) P[i * 8 + 2] = -(walk[w] * walk[w] + walk[w + 1] * walk[w + 1]) / 1200;
        vis.dirty |= 1;
      } else if (CMETA[m + CM.POSE] === POSE.WAVE && time >= walk[w + 4]){ CMETA[m + CM.POSE] = POSE.IDLE; vis.dirty |= 1; }
    }
    // Impacts : premier rendez-vous tiré à l'arrivée sur le site ; chute seulement au diorama, hors Blitz (sinon nouvel essai dans 6 s).
    if (met[0] < 0) met[0] = time + IMPACT.MIN * .25 + IMPACT.SPAN * .5 * rngNext(rs);
    if (met[1] < 0 && time >= met[0]){
      if (cam.active && !cam.battle && cam.p3 > .6 && ctx) aim(time, cam);
      met[0] = time + (met[1] >= 0 ? IMPACT.MIN + IMPACT.SPAN * rngNext(rs) : 6);
    }
    if (met[1] >= 0){
      code |= 1;
      if (time - met[1] >= IMPACT.FALL){
        met[1] = -1; impacts++; addWave(waves, met[2], met[4] + (met[2] * met[2] + met[3] * met[3]) / 1200, met[3], met[5], 1, time);
        last[0] = met[2]; last[1] = met[4]; last[2] = met[3]; last[3] = 1; code |= 4;
        met[7] = met[5] === WAVE.GROUND ? time + IMPACT.CRATER : -1;
      }
    }
    if (met[7] >= 0 && time >= met[7]){ met[7] = -1; code |= 1; }
    return code | (vis.dirty & 4 ? 8 : 0);
  }
  // Point d'impact dans le champ. Caméra de plongée : 24 points tirés dans la fenêtre (au-dessus du HUD) et ramenés au sol par leur rayon ;
  // à 26 u au plus du foyer et 5 u au moins, sol dégagé et vu (aucune maison devant), à 4 u des capsules, au plus près de AIM.IMPACT.
  // Sinon derrière le foyer vu de l'œil (13 à 19,5 u, ± 3,5 u), loin des capsules ; sans caméra, entre 13 et 26 u. Météore venu du côté ;
  // eau → éclaboussure, gazeuse → souffle dans les nuages.
  function aim(time, cam) {
    const V = cam.view, D = Math.sqrt(cam.eyeX * cam.eyeX + cam.eyeZ * cam.eyeZ), ux = D > 2 ? cam.eyeX / D : 0, uz = D > 2 ? cam.eyeZ / D : 0, hy = gas ? (fleet ? fleet[6] : 0) - 6 : 0;
    let bs = Infinity;
    for (let tries = 0; tries < (V ? 24 : 6); tries++){
      const a = 2 * Math.PI * rngNext(rs), u1 = rngNext(rs), u2 = rngNext(rs), qx = (u1 - .5) * 1.4, qy = -.5 + 1.05 * u2;
      if (V && (!rayGround(V, qx, qy, hy) || gp[0] * gp[0] + gp[1] * gp[1] > 676)) continue;   // au plus 26 u du foyer
      const r = IMPACT.NEAR + (IMPACT.FAR - IMPACT.NEAR) * u1 * (D > 2 ? .5 : 1), l = (u2 - .5) * 7;
      const x = V ? gp[0] : D > 2 ? -ux * r + uz * l : Math.sin(a) * r, z = V ? gp[1] : D > 2 ? -uz * r - ux * l : Math.cos(a) * r;
      let near = false; for (let q = 0; q < TRAVELERS && !near; q++){ const c = use[q]; near = c >= 0 && (pad[c * 3] - x) ** 2 + (pad[c * 3 + 1] - z) ** 2 < 16; }
      let sc = near ? (V ? 50 : tries < 5 ? Infinity : 0) : 0;
      if (V) sc += qx * qx + (qy - AIM.IMPACT) ** 2 + (x * x + z * z < 25 ? 10 : 0) + (!gas && demo && !demo.clearAt(x, z) ? 20 : 0) + (hidden(x, hy, z) ? 8 : 0);
      if (sc >= bs) continue;
      const side = a < Math.PI ? 1 : -1, bx = side * uz * .88 - ux * .48, bz = -side * ux * .88 - uz * .48;   // de côté, un peu depuis le fond
      bs = sc; met[2] = x; met[3] = z; met[6] = D > 2 ? Math.atan2(bx, bz) : a; if (V){ seen[2] = qx; seen[3] = qy; }
      if (!V) break;
    }
    if (bs === Infinity) return;
    met[1] = time;
    if (gas){ met[4] = hy; met[5] = WAVE.CLOUD; }
    else { met[4] = -(met[2] * met[2] + met[3] * met[3]) / 1200; met[5] = ctx.waterAt(met[2], met[3]) ? WAVE.WATER : WAVE.GROUND; }
  }
  function forceImpact(time) { met[0] = time; }
  // Ceinture (au changement de planète) : plan incliné de 8° à 34°, 60 % de roches « a », vitesse lente commune ; aucune sans anneaux.
  function beltSetup(seed, on) {
    nBelt = 0; if (!on) return;
    rb[0] = ((seed ^ 0xA57E) >>> 0) || 1; nBelt = 28 + Math.floor(rngNext(rb) * 9); omega = .006 + .004 * rngNext(rb);
    const inc = .14 + .45 * rngNext(rb), az = 2 * Math.PI * rngNext(rb), nx = Math.sin(inc) * Math.cos(az), ny = Math.cos(inc), nz = Math.sin(inc) * Math.sin(az);
    let ax = ny, ay = -nx, l = Math.sqrt(ax * ax + ay * ay) || 1; ax /= l; ay /= l;   // a = n × z, normé ; b = n × a
    bAx[0] = nx; bAx[1] = ny; bAx[2] = nz; bAx[3] = ax; bAx[4] = ay; bAx[5] = 0; bAx[6] = ny * 0 - nz * ay; bAx[7] = nz * ax - nx * 0; bAx[8] = nx * ay - ny * ax;
    for (let k = 0; k < nBelt; k++){
      const o = k * 6, a = rngNext(rb) < .6 ? 0 : 1;
      belt[o] = 2 * Math.PI * k / nBelt + (rngNext(rb) - .5) * .12; belt[o + 1] = BELT_R[0] + (BELT_R[1] - BELT_R[0]) * rngNext(rb); belt[o + 2] = (rngNext(rb) - .5) * .012;
      belt[o + 3] = a ? 1.3 + 1.0 * rngNext(rb) : 1.1 + .7 * rngNext(rb); belt[o + 4] = a; belt[o + 5] = Math.floor(rngNext(rb) * 256);
    }
  }
  function range(k, s, n) { const m = models[k]; if (m >= 0 && ranges && ranges[m]){ ranges[m][0] = EVENT_FIRST + s; ranges[m][1] = n; } }
  // Tranche des événements, regroupée par maquette. Capsules et météores dans le repère du site ; ceinture dans celui de la planète (u).
  function writeEvents(time, cam) {
    let o = 0;
    const th = gas ? cam.turret * .5 : 0;
    for (let g = 0; g < 5; g++){
      const s0 = o;
      if (g === 0) for (let k = 0; k < TRAVELERS && o < EVENT_MAX; k++){   // capsules en vol ou posées
        const R = k * 8, st = TP[R + 7]; if (st < TSTATE.FLIGHT || !carry[k]) continue;
        padNow(k, cam); let x = v3[0], y = v3[2], z = v3[1];
        if (st === TSTATE.FLIGHT){
          const u = TP[R + 2];
          if (u < BRAKE){ const v = u / BRAKE, L = ENTRY_LEN * (1 - v) * (1 - v) * (1 - v); x += Math.sin(yawT[k]) * CE * L; y += HOVER + SE * L; z += Math.cos(yawT[k]) * CE * L; }
          else { const w = (u - BRAKE) / (1 - BRAKE); y += HOVER * (1 - w * w * (3 - 2 * w)); }
        }
        const q = (EVENT_FIRST + o) * 4; IP[q] = x; IP[q + 1] = y; IP[q + 2] = z; IP[q + 3] = packPosW(1.2, yawT[k] - th, (k * .37) % 1);
        IM[EVENT_FIRST + o++] = packInstanceMeta(EVENT_MAT.CAPSULE, carry[k].biome, 0, TRAVELER_FACTION, 0, 0, 2, 0, carry[k].seed);
      }
      if ((g === 1 || g === 2) && cam.belt) for (let k = 0; k < nBelt && o < EVENT_MAX; k++){   // ceinture : roches visibles seulement
        const b = k * 6; if (belt[b + 4] !== g - 1) continue;
        const ang = belt[b] + omega * time, ca = Math.cos(ang), sa = Math.sin(ang), r = belt[b + 1], h = belt[b + 2];
        const qx = (bAx[3] * ca + bAx[6] * sa) * r + bAx[0] * h, qy = (bAx[4] * ca + bAx[7] * sa) * r + bAx[1] * h, qz = (bAx[5] * ca + bAx[8] * sa) * r + bAx[2] * h;
        let hidden;
        if (cam.ortho){ const f = qx * cam.F0[0] + qy * cam.F0[1] + qz * cam.F0[2]; hidden = f < 0 && qx * qx + qy * qy + qz * qz - f * f < 1; }
        else { const E = cam.eye, dx = qx - E[0], dy = qy - E[1], dz = qz - E[2], A = dx * dx + dy * dy + dz * dz, B = 2 * (E[0] * dx + E[1] * dy + E[2] * dz),
          C = E[0] * E[0] + E[1] * E[1] + E[2] * E[2] - 1, D = B * B - 4 * A * C; hidden = D > 0 && (-B - Math.sqrt(D)) / (2 * A) > 0 && (-B - Math.sqrt(D)) / (2 * A) < 1; }
        if (hidden) continue;
        const L = cam.light, fl = qx * L[0] + qy * L[1] + qz * L[2], shade = fl < 0 && qx * qx + qy * qy + qz * qz - fl * fl < 1 ? 1 : 0;
        const q = (EVENT_FIRST + o) * 4; IP[q] = qx / UNIT; IP[q + 1] = qy / UNIT; IP[q + 2] = qz / UNIT;
        IP[q + 3] = packPosW(Math.max(.25, belt[b + 3] * cam.belt), belt[b + 5] / 41, (belt[b + 5] * .618) % 1);
        IM[EVENT_FIRST + o++] = packInstanceMeta(EVENT_MAT.ROCK, shade, 0, 0, 0, ROCK_POSE.BELT, 3, 0, belt[b + 5]);
      }
      if (g === 3 && o < EVENT_MAX && (met[1] >= 0 || met[7] >= 0)){   // météore en chute, ou roche refroidie au point d'impact
        const fall = met[1] >= 0, v = fall ? Math.min(1, (time - met[1]) / IMPACT.FALL) : 1, L = IMPACT.LEN * (1 - v), q = (EVENT_FIRST + o) * 4;
        IP[q] = met[2] + Math.sin(met[6]) * CE * L; IP[q + 1] = met[4] + SE * L - (fall ? 0 : .25); IP[q + 2] = met[3] + Math.cos(met[6]) * CE * L;
        IP[q + 3] = packPosW(fall ? 1.6 : 1.3, met[6], .3);
        IM[EVENT_FIRST + o++] = packInstanceMeta(EVENT_MAT.METEOR, 0, 0, 0, 0, fall ? ROCK_POSE.METEOR : ROCK_POSE.CRATER, 3, 0, 77);
      }
      if (g === 4){   // traînées : capsules pendant l'entrée, météore pendant toute sa chute (longueur dans la phase de l'instance)
        for (let k = 0; k < TRAVELERS && o < EVENT_MAX; k++){
          const R = k * 8; if (TP[R + 7] !== TSTATE.FLIGHT || TP[R + 2] >= BRAKE * .9) continue;
          const v = TP[R + 2] / BRAKE, L = ENTRY_LEN * (1 - v) * (1 - v) * (1 - v); padNow(k, cam);
          const q = (EVENT_FIRST + o) * 4; IP[q] = v3[0] + Math.sin(yawT[k]) * CE * L; IP[q + 1] = v3[2] + HOVER + SE * L; IP[q + 2] = v3[1] + Math.cos(yawT[k]) * CE * L;
          IP[q + 3] = packPosW(2.2, yawT[k], 1 - v / .9);
          IM[EVENT_FIRST + o++] = packInstanceMeta(EVENT_MAT.TRAIL, 0, 0, 0, 0, ROCK_POSE.TRAIL, 3, 0, 0);
        }
        if (met[1] >= 0 && o < EVENT_MAX){
          const v = Math.min(1, (time - met[1]) / IMPACT.FALL), L = IMPACT.LEN * (1 - v), q = (EVENT_FIRST + o) * 4;
          IP[q] = met[2] + Math.sin(met[6]) * CE * L; IP[q + 1] = met[4] + SE * L; IP[q + 2] = met[3] + Math.cos(met[6]) * CE * L;
          IP[q + 3] = packPosW(2.8, met[6], .55 + .45 * (1 - v));
          IM[EVENT_FIRST + o++] = packInstanceMeta(EVENT_MAT.TRAIL, 0, 0, 0, 0, ROCK_POSE.TRAIL, 3, 0, 0);
        }
      }
      range(g, s0, o - s0);
    }
    beltShown = 0; if (cam.belt) for (let g = 1; g <= 2; g++){ const m = models[g]; if (m >= 0 && ranges && ranges[m]) beltShown += ranges[m][1]; }
    evN = o; return o;
  }
  function reset() { for (let k = 0; k < TRAVELERS; k++) release(k); use.fill(-1); nPads = 0; met[0] = met[1] = met[7] = -1; waves.fill(-1); clk[1] = 0; ctx = null; lastK = -1; }
  function padOf(c, out) { out[0] = pad[c * 3]; out[1] = pad[c * 3 + 1]; out[2] = pad[c * 3 + 2]; return out; }   // essais, diagnostic
  return {bind, layout, assign, frame, writeEvents, beltSetup, forceImpact, reset, release, padOf, vis, waves, last, carry, use, seen,
    get pads() { return nPads; }, get belt() { return nBelt; }, get beltShown() { return beltShown; }, get events() { return evN; },
    get flying() { let n = 0; for (let k = 0; k < TRAVELERS; k++) if (TP[k * 8 + 7] === TSTATE.FLIGHT) n++; return n; },
    get visitors() { return counts[0] + counts[1]; }, get landings() { return landings; }, get impacts() { return impacts; },
    get falling() { return met[1] >= 0; }, get fallU() { return met[1] >= 0 ? Math.min(1, (clk[0] - met[1]) / IMPACT.FALL) : 0; }, get lastLanded() { return lastK >= 0 ? carry[lastK] : null; },
    get flightU() { let u = 0; for (let k = 0; k < TRAVELERS; k++) if (TP[k * 8 + 7] === TSTATE.FLIGHT && TP[k * 8 + 2] > u) u = TP[k * 8 + 2]; return u; },
    get bytes() { return pad.byteLength + use.byteLength + scr.byteLength + seen.byteLength + eye.byteLength + gp.byteLength + clk.byteLength + yawT.byteLength + walk.byteLength + order.byteLength + counts.byteLength + belt.byteLength + bAx.byteLength + met.byteLength + waves.byteLength + v3.byteLength + last.byteLength + 22; }};
}
