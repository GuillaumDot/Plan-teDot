// Pack cosmique · LOT 8 (Claude, 03/12/2026) : Social « Voyageurs de Piste » et astéroïdes, fin de la Phase 4. Pur calcul : aucun DOM,
// aucun GL, aucun minuteur ; tout avance dans la boucle existante (cadences de tickRates). Trois parties :
// A. Capsules-Émissaires : une par trace (commentaire lié à la piste en cours). Vue des voyageurs (12 × 8) : départ, durée, phase, emplacement,
//    allure, x, z, état. Vol de 3,2 s (1,6 s en rafale, à partir de 3 arrivées en attente) : entrée à 32° avec traînée, freinage, descente
//    verticale ; anneau de contact et sub-thump à l'atterrissage, puis un habitant visiteur dans les slots 500..511 (faction 7, tenue au biome
//    de sa planète d'origine, carte CM complète) qui descend de la capsule, marche et salue. Verrou gazeuse : rien au sol ; les capsules
//    accostent aux quais de la Citadelle d'Anneau et les visiteurs se tiennent sur sa coursive (FLAG.RING : ils tournent avec elle).
// B. Astéroïdes : ceinture en orbite basse (28 à 36 roches, plan incliné tiré de la graine, rotation lente, ombre de la planète, roches
//    cachées derrière le disque), seulement sans anneaux ; impacts pendant le diorama : météore et traînée, onde de choc (sol, eau ou nuages),
//    sub-thump, roche refroidie 25 s.
// C. Synchro « 0 € » : aucune table ni serveur nouveau. Envoi par la transmission existante de l'appli (galaxy_transmissions, type signal,
//    marque lt = 1) via window.PDSocial ; réception par la mémoire sociale que l'appli relit déjà toutes les 45 s. Repli local propre (hors
//    ligne, invité, sa propre planète, navigation privée) : file dans localStorage (pd.traces.v1), sinon en mémoire.
// Instances : tranche « événements » (EVENT_FIRST..+64 de instPos/instMeta), regroupées par maquette. Aucune allocation par image : tout est
// préalloué ; seules les traces (objets) naissent, aux événements réseau ou à l'envoi.
import {TRAVELER_SLOT_FIRST, TRAVELER_SLOT_LAST, TRAVELER_FACTION, packInstanceMeta, packPosW, rngNext, seedHash} from '../../assets/cosmic/world-v10/cosmic-contracts.mjs';
import {EVENT_FIRST, EVENT_MAX} from '../../assets/cosmic/world-v10/cosmic-instances.mjs';
import {UNIT} from '../../assets/cosmic/world-v10/cosmic-dive.mjs';
import {CM, FLAG, POSE, ACT} from '../sim/demographics-512.mjs';
import {EVENT_MAT, ROCK_POSE, WAVE, ENTRY_ELEV, addWave, createWaves} from '../vbo/orbital-events-vbo.mjs';
export const TRAVELERS = TRAVELER_SLOT_LAST - TRAVELER_SLOT_FIRST + 1, FLIGHT_SEC = Object.freeze([3.2, 1.6]), RUSH = 3;
export const TV = Object.freeze({START: 0, DUR: 1, PHASE: 2, PAD: 3, STYLE: 4, X: 5, Z: 6, STATE: 7});
export const TSTATE = Object.freeze({FREE: 0, WAIT: 1, FLIGHT: 2, LANDED: 3});
export const LINK = 28;   // octet libre de la carte CM (28..31) des slots 500..511 : 1 + indice de la capsule
// Vol : ligne d'entrée de 80 u, freinage jusqu'au palier de 5 u (78 % du vol), descente verticale ; écart entre deux départs (normal, rafale).
const ENTRY_LEN = 80, HOVER = 5, BRAKE = .78, GAP = Float32Array.of(1.2, .45), WALK_SPEED = .7, WAVE_SEC = 3.2, CE = Math.cos(ENTRY_ELEV), SE = Math.sin(ENTRY_ELEV);
// Ceinture entre 1,03 et 1,06 rayon : dans le carré de la planète du compositeur (1 / 0,92) ; effacée entre les plongées 0,2 et 0,32.
export const BELT_MAX = 36, BELT_R = Object.freeze([1.03, 1.06]), BELT_FADE = Object.freeze([.2, .32]);
// Impacts : un météore toutes les 40 à 75 s pendant le diorama, chute de 1,3 s sur 75 u, à 13..26 u du foyer, roche refroidie 25 s.
export const IMPACT = Object.freeze({MIN: 40, SPAN: 35, FALL: 1.3, LEN: 75, CRATER: 25, NEAR: 13, FAR: 26});
// Biome d'origine (BIOMES de micro-props.mjs) par type de planète de l'appli 0..11 (tellurique, océanique, gazeuse, glacée, volcanique,
// cristalline, spectrale, mystique, étoile, métallique, rocheuse, terre).
export const APP_TYPE_BIOME = Object.freeze([2, 1, 6, 4, 3, 5, 5, 5, 6, 5, 2, 0]);
export const TRACE_TEXT = 140, TRACE_KEEP = 24, TRACE_KEY = 'pd.traces.v1', TRACE_GAP_SEC = 20, TRACE_HOUR = 12, TRACE_TRIES = 3;
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
// Trace normalisée (événement réseau, stockage ou envoi ; jamais par image). id = nonce de l'envoi (n), pour reconnaître l'écho local.
export function cleanTrace(x, own = false) {
  if (!x || typeof x !== 'object') return null;
  const id = str(x.n || x.id, 40), msg = str(x.msg, TRACE_TEXT), planet = str(x.planet, 40);
  if (!id || !msg || !planet) return null;
  const tr = Array.isArray(x.track) ? [str(x.track[0], 80), str(x.track[1], 60), str(x.track[2], 12)] : null, look = Array.isArray(x.look) ? x.look : [];
  return {id, msg, planet, pname: str(x.planetName ?? x.pname, 40), name: str(x.fromName ?? x.name, 30), sys: str(x.fromSys ?? x.sys, 40), track: tr && tr[0] ? tr : null,
    biome: Math.max(0, Math.min(6, look[0] | 0)), seed: ((look[1] | 0) & 255) || (seedHash(id) & 255), ts: Number.isFinite(+x.ts) ? +x.ts : 0, own: !!(x.own ?? own),
    local: !!x.local, q: !!x.q, to: str(x.to, 40), tries: Math.max(0, Math.min(9, x.tries | 0))};
}
// Accès à l'appli (index.html : window.PDSocial), relu à chaque appel ; sans l'appli (essais, page seule) : tout est local.
export function readSocialHost(src = () => globalThis.PDSocial) {
  const S = () => { try { return src() || null; } catch (_){ return null; } };
  const call = (f, a) => { try { const s = S(); return s && typeof s[f] === 'function' ? s[f](a) : null; } catch (_){ return null; } };
  return {online: () => !!S()?.online, dest: () => String(S()?.dest || ''), name: () => String(S()?.name || ''), sys: () => String(S()?.sys || ''), mine: () => S()?.mine !== false,
    inbox: () => S()?.inbox || null, sent: () => S()?.sent || null, now: () => call('now'), send: t => call('send', t), clean: s => call('clean', s) ?? s,
    importPlanet: d => call('importPlanet', d)};
}
// --- C. Synchro « 0 € » : file locale, envoi par la transmission existante, relecture des listes de l'appli (seulement quand elles changent). ---
export function createTraceSync({host = readSocialHost(), storage, clock = () => Date.now()} = {}) {
  let store = storage; if (store === undefined){ try { store = globalThis.localStorage ?? null; } catch (_){ store = null; } }
  let mem = !store, local = [], recent = [], net = [], rev = 1, lastIn = null, lastOut = null, busy = false, serial = 0, nextTry = 0, sent = 0, failed = 0;
  try { const v = JSON.parse(store?.getItem(TRACE_KEY) || 'null');
    if (v && v.v === 1){ local = (Array.isArray(v.q) ? v.q : []).map(x => cleanTrace(x, true)).filter(Boolean).slice(0, TRACE_KEEP); recent = (Array.isArray(v.r) ? v.r : []).filter(Number.isFinite).slice(-TRACE_HOUR); } }
  catch (_){ local = []; }
  const keep = t => ({n: t.id, msg: t.msg, planet: t.planet, pname: t.pname, name: t.name, sys: t.sys, track: t.track, look: [t.biome, t.seed], ts: t.ts, to: t.to, q: t.q ? 1 : 0,
    local: t.local ? 1 : 0, tries: t.tries});
  function persist() { if (mem) return; try { store.setItem(TRACE_KEY, JSON.stringify({v: 1, q: local.map(keep), r: recent})); } catch (_){ mem = true; } }   // stockage refusé : mémoire seule
  function settle(t, ok) {
    busy = false;
    if (ok){ t.q = false; sent++; const i = local.indexOf(t); if (i >= 0) local.splice(i, 1); }   // l'appli la garde (MYSIG) : plus d'écho local
    else { t.tries++; failed++; nextTry = clock() + 30000 * t.tries; if (t.tries >= TRACE_TRIES){ t.q = false; t.local = true; } }
    persist(); rev++;
  }
  // Une trace en attente à la fois, la plus ancienne ; nouvel essai après 30 s × essais ; 3 échecs : elle reste locale.
  function flush(force) {
    if (busy || !host.online()) return;
    let t = null; for (let i = local.length - 1; i >= 0 && !t; i--) if (local[i].q && local[i].to) t = local[i];
    if (!t || (!force && clock() < nextTry)) return;
    const p = host.send({id: t.id, n: t.id, to: t.to, msg: t.msg, track: t.track, lt: 1, planet: t.planet, planetName: t.pname, look: [t.biome, t.seed]});
    if (!p || typeof p.then !== 'function'){ settle(t, false); return; }
    busy = true; p.then(ok => settle(t, ok === true), () => settle(t, false));
  }
  return {
    get rev() { return rev; },
    // 0,2 Hz : listes de l'appli relues seulement si elles ont changé (nouvel objet tableau), puis la file.
    poll() {
      const a = host.inbox(), b = host.sent();
      if (a !== lastIn || b !== lastOut){
        lastIn = a; lastOut = b; net.length = 0;
        for (const [L, own] of [[a, false], [b, true]]) if (Array.isArray(L)) for (const x of L) if (x && x.lt === 1){ const t = cleanTrace(x, own); if (t) net.push(t); }
        rev++;
      }
      flush(false);
    },
    // Envoi d'une trace (geste de l'utilisateur) : piste en cours obligatoire ; 20 s entre deux, 12 par heure.
    compose(msg, planet, pname = '') {
      const text = str(msg, TRACE_TEXT), now = clock(), pid = str(planet, 40);
      if (!text || !pid) return {ok: false, reason: 'empty'};
      recent = recent.filter(t => now - t < 3600e3);
      const wait = recent.length ? TRACE_GAP_SEC * 1000 - (now - recent[recent.length - 1]) : 0;
      if (wait > 0) return {ok: false, reason: 'wait', wait: Math.ceil(wait / 1000)};
      if (recent.length >= TRACE_HOUR) return {ok: false, reason: 'hour'};
      const n = host.now(); if (!n || !n.t) return {ok: false, reason: 'track'};
      const to = host.dest(), t = cleanTrace({id: 'lt' + now.toString(36) + (++serial).toString(36), msg: text, planet: pid, pname, fromName: host.name(), fromSys: host.sys(),
        track: [n.t, n.a, n.src], look: [APP_TYPE_BIOME[n.type | 0] ?? 0, seedHash(text + now) & 255], ts: now, to, q: !!to, local: !to}, true);
      recent.push(now); local.unshift(t); if (local.length > TRACE_KEEP) local.length = TRACE_KEEP;
      persist(); rev++; if (to) flush(true);
      return {ok: true, local: !to, trace: t};
    },
    // Traces d'une planète (reçues, envoyées, locales), les plus récentes d'abord, sans doublon ; au changement de rev ou de planète.
    list(planet, out, max = TRAVELERS) {
      out.length = 0;
      for (const L of [local, net]) for (const t of L) if (t.planet === planet && !out.some(x => x.id === t.id)) out.push(t);
      out.sort((x, y) => y.ts - x.ts); if (out.length > max) out.length = max;
      return out.length;
    },
    clean: s => str(host.clean(s), TRACE_TEXT),
    get stats() { return {local: local.length, pending: local.filter(t => t.q).length, network: net.length, sent, failed, memoryOnly: mem, online: host.online()}; }
  };
}
// --- A + B. Capsules, visiteurs, ceinture, impacts. cam (objet du raccord, réutilisé) : active (site posé, caméra de plongée), p3, battle,
// eyeX, eyeZ (repère du site), beat, turret, climate, dive, ortho (vue orthographique : F0), eye (plongée, repère planète), light, belt. ---
export function createTravelers(views) {
  const TP = views.travelers, P = views.citizensPos, CMETA = views.citizensMeta, IP = views.instPos, IM = views.instMeta;
  const carry = new Array(TRAVELERS).fill(null), pad = new Float32Array(TRAVELERS * 3), yawT = new Float32Array(TRAVELERS), walk = new Float32Array(TRAVELERS * 5);
  const order = new Int16Array(TRAVELERS), counts = new Int16Array(2), belt = new Float32Array(BELT_MAX * 6), bAx = new Float64Array(9), met = new Float64Array(8);
  const waves = createWaves(), rs = new Uint32Array(1), rb = new Uint32Array(1), v3 = new Float64Array(4), models = new Int16Array(5).fill(-1), last = new Float64Array(4);
  const vis = {counts, order, dirty: 0};
  let demo = null, ctx = null, fleet = null, gas = false, nPads = 0, nBelt = 0, omega = 0, ranges = null, nextLaunch = 0, landings = 0, impacts = 0, beltShown = 0, evN = 0, lastK = -1;
  met[0] = -1; met[1] = -1; met[7] = -1;
  // Modèles du tampon commun (capsule, astéroïde a, b, météore, traînée) et tranches de la vue des événements (ranges[k] = [première, nombre]).
  function bind(m, r) { for (let k = 0; k < 5; k++) models[k] = m[k] ?? -1; ranges = r; }
  // Emplacements : au sol, spirale (angle d'or) autour du foyer, terre ferme hors obstacles ; gazeuse, quais autour de la Citadelle.
  function layout(c, d, f, isGas) {
    ctx = c; demo = d; fleet = f; gas = !!isGas; nPads = 0; rs[0] = ((c.key ^ c.seed ^ 0x8E7E0) >>> 0) || 1; met[0] = -1;
    if (gas){
      if (!f || !(f[2] > 0)) return;
      for (let k = 0; k < TRAVELERS; k++){
        const a = (k % 4) * Math.PI / 2 + Math.PI / 4 + ((k >> 2) - 1) * .22 - f[7], R = (4.5 + 1.7) * f[2], o = k * 3;
        pad[o] = f[0] + R * Math.cos(a); pad[o + 1] = f[1] + R * Math.sin(a); pad[o + 2] = f[6] - .9; nPads++;
      }
    } else {
      const phi = (c.key % 628) / 100;
      for (let j = 0; j < 64 && nPads < TRAVELERS; j++){
        const a = phi + j * 2.39996, r = 7.5 + ((j * .61803) % 1) * 9, x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (!c.okAt(x, z) || c.waterAt(x, z) || !d.clearAt(x, z) || !d.clearAt(x + 1.1, z) || !d.clearAt(x - 1.1, z) || !d.clearAt(x, z + 1.1) || !d.clearAt(x, z - 1.1)) continue;
        let near = false; for (let q = 0; q < nPads && !near; q++) near = (pad[q * 3] - x) ** 2 + (pad[q * 3 + 1] - z) ** 2 < 7.8;
        if (near) continue;
        const o = nPads++ * 3; pad[o] = x; pad[o + 1] = z; pad[o + 2] = -(x * x + z * z) / 1200;   // le sol suit la sphère (600 u)
      }
    }
    for (let k = 0; k < TRAVELERS; k++){   // nouvelle disposition : capsules posées et visiteurs rejoignent leur emplacement
      if (k >= nPads){ if (carry[k]) release(k); continue; }
      TP[k * 8 + 5] = pad[k * 3]; TP[k * 8 + 6] = pad[k * 3 + 1];
      if (CMETA[(TRAVELER_SLOT_FIRST + k) * 32 + CM.FLAGS] & FLAG.USED) spawn(k, 0, true);
    }
  }
  function release(k) {
    const i = TRAVELER_SLOT_FIRST + k; carry[k] = null; TP.fill(0, k * 8, k * 8 + 8);
    if (CMETA[i * 32 + CM.FLAGS] & FLAG.USED){ P.fill(0, i * 8, i * 8 + 8); CMETA.fill(0, i * 32, i * 32 + 32); sortVisitors(); }
  }
  function sortVisitors() {   // hommes puis femmes (tranches homme et femme du bloc des habitants de cosmic-life.mjs)
    let n = 0; counts[0] = counts[1] = 0;
    for (let b = 0; b < 2; b++) for (let k = 0; k < TRAVELERS; k++){ const m = (TRAVELER_SLOT_FIRST + k) * 32; if (CMETA[m + CM.FLAGS] & FLAG.USED && CMETA[m + CM.BODY] === b){ order[n++] = TRAVELER_SLOT_FIRST + k; counts[b]++; } }
    vis.dirty |= 5;
  }
  // Visiteur : descend de la capsule (1,1 u vers le foyer, ou bord de la coursive), marche jusqu'à 3 u (ou au milieu de la coursive), salue.
  function spawn(k, climate, keep) {
    const t = carry[k], i = TRAVELER_SLOT_FIRST + k, m = i * 32, p = i * 8, w = k * 5, px = pad[k * 3], pz = pad[k * 3 + 1];
    if (!t || !demo) return;
    let sx, sz, tx, tz;
    if (gas){ const a = Math.atan2(pz - fleet[1], px - fleet[0]); sx = fleet[0] + 4.75 * fleet[2] * Math.cos(a); sz = fleet[1] + 4.75 * fleet[2] * Math.sin(a);
      tx = fleet[0] + 4.4 * fleet[2] * Math.cos(a); tz = fleet[1] + 4.4 * fleet[2] * Math.sin(a); }
    else {
      const l = Math.hypot(px, pz) || 1; let ux = -px / l, uz = -pz / l; sx = px + ux * 1.1; sz = pz + uz * 1.1; tx = sx; tz = sz;
      for (let j = 0; j < 3; j++){ const a = j === 1 ? .6 : j === 2 ? -1.2 : 0, c = Math.cos(a), s = Math.sin(a), qx = c * ux - s * uz, qz = s * ux + c * uz;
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
      for (let q = 0; q < TRAVELERS && !has; q++){ has = carry[q] !== null && carry[q].id === t.id; if (k < 0 && q < nPads && carry[q] === null) k = q; }
      if (has || k < 0) continue;
      const R = k * 8; carry[k] = t;
      TP[R] = time + .6; TP[R + 1] = FLIGHT_SEC[rush]; TP[R + 2] = 0; TP[R + 3] = k; TP[R + 4] = t.biome + 8 * (t.seed & 1); TP[R + 5] = pad[k * 3]; TP[R + 6] = pad[k * 3 + 1]; TP[R + 7] = TSTATE.WAIT;
      yawT[k] = 2 * Math.PI * ((t.seed * 37) & 255) / 256;
    }
  }
  // Point d'un quai ou d'un emplacement à cet instant (gazeuse : anneau tourné de turret × 0,5 et flottaison, comme cosmic-life.mjs) → v3.
  function padNow(k, cam) {
    const o = k * 3; v3[0] = pad[o]; v3[1] = pad[o + 1]; v3[2] = pad[o + 2];
    if (!gas || !fleet) return;
    const th = cam.turret * .5, c = Math.cos(th), s = Math.sin(th), dx = v3[0] - fleet[0], dz = v3[1] - fleet[1];
    v3[0] = fleet[0] + c * dx - s * dz; v3[1] = fleet[1] + s * dx + c * dz; v3[2] += .06 * fleet[2] * Math.sin(Math.PI * (cam.beat * .25 + fleet[3]));
  }
  // Une image. Renvoie 1 = tranche des événements à renvoyer, 2 = atterrissage (last : x, y, z, force), 4 = impact, 8 = visiteurs changés.
  function frame(dt, time, cam) {
    let code = 0;
    for (let k = 0; k < TRAVELERS; k++){
      const R = k * 8, s = TP[R + 7];
      if (s === TSTATE.WAIT && time >= TP[R] && time >= nextLaunch && cam.active && !cam.battle && cam.p3 > .45){
        TP[R] = time; TP[R + 7] = TSTATE.FLIGHT; nextLaunch = time + GAP[TP[R + 1] < 2 ? 1 : 0]; code |= 1;
      } else if (s === TSTATE.FLIGHT){
        const u = (time - TP[R]) / TP[R + 1]; TP[R + 2] = u < 1 ? u : 1; code |= 1;
        if (u >= 1){ TP[R + 7] = TSTATE.LANDED; landings++; lastK = k; padNow(k, cam); addWave(waves, v3[0], v3[2], v3[1], WAVE.CONTACT, .8, time);
          last[0] = v3[0]; last[1] = v3[2]; last[2] = v3[1]; last[3] = .55; spawn(k, cam.climate, false); code |= 2 | 8; }
      }
    }
    for (let k = 0; k < TRAVELERS; k++){   // visiteurs : marche (repère du site ; coursive non tournée sur la gazeuse), salut puis repos
      const i = TRAVELER_SLOT_FIRST + k, m = i * 32, w = k * 5, f = CMETA[m + CM.FLAGS];
      if (!(f & FLAG.USED)) continue;
      if (f & FLAG.MOVING){
        const dx = walk[w + 2] - walk[w], dz = walk[w + 3] - walk[w + 1], d = Math.hypot(dx, dz), step = WALK_SPEED * dt;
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
      if (cam.active && !cam.battle && cam.p3 > .6 && ctx) aim(time);
      met[0] = time + (met[1] >= 0 ? IMPACT.MIN + IMPACT.SPAN * rngNext(rs) : 6);
    }
    if (met[1] >= 0){
      code |= 1;
      if (time - met[1] >= IMPACT.FALL){
        met[1] = -1; impacts++; addWave(waves, met[2], met[4], met[3], met[5], 1, time);
        last[0] = met[2]; last[1] = met[4]; last[2] = met[3]; last[3] = 1; code |= 4;
        met[7] = met[5] === WAVE.GROUND ? time + IMPACT.CRATER : -1;
      }
    }
    if (met[7] >= 0 && time >= met[7]){ met[7] = -1; code |= 1; }
    return code | (vis.dirty & 4 ? 8 : 0);
  }
  // Point d'impact : 13..26 u du foyer, loin des emplacements ; eau → éclaboussure, gazeuse → souffle dans les nuages (sous la flotte).
  function aim(time) {
    for (let tries = 0; tries < 6; tries++){
      const a = 2 * Math.PI * rngNext(rs), r = IMPACT.NEAR + (IMPACT.FAR - IMPACT.NEAR) * rngNext(rs), x = Math.sin(a) * r, z = Math.cos(a) * r;
      let near = false; for (let q = 0; q < nPads && !near; q++) near = (pad[q * 3] - x) ** 2 + (pad[q * 3 + 1] - z) ** 2 < 16;
      if (near && tries < 5) continue;
      met[1] = time; met[2] = x; met[3] = z; met[6] = 2 * Math.PI * rngNext(rs);
      if (gas){ met[4] = (fleet ? fleet[6] : 0) - 6; met[5] = WAVE.CLOUD; }
      else { met[4] = -(x * x + z * z) / 1200; met[5] = ctx.waterAt(x, z) ? WAVE.WATER : WAVE.GROUND; }
      return;
    }
  }
  function forceImpact(time) { met[0] = time; }
  // Ceinture (au changement de planète) : plan incliné de 8° à 34°, 60 % de roches « a », vitesse lente commune ; aucune sans anneaux.
  function beltSetup(seed, on) {
    nBelt = 0; if (!on) return;
    rb[0] = ((seed ^ 0xA57E) >>> 0) || 1; nBelt = 28 + Math.floor(rngNext(rb) * 9); omega = .006 + .004 * rngNext(rb);
    const inc = .14 + .45 * rngNext(rb), az = 2 * Math.PI * rngNext(rb), nx = Math.sin(inc) * Math.cos(az), ny = Math.cos(inc), nz = Math.sin(inc) * Math.sin(az);
    let ax = ny, ay = -nx, l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l;   // a = n × z, normé ; b = n × a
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
  function reset() { for (let k = 0; k < TRAVELERS; k++) release(k); nPads = 0; met[0] = met[1] = met[7] = -1; waves.fill(-1); nextLaunch = 0; ctx = null; lastK = -1; }
  return {bind, layout, assign, frame, writeEvents, beltSetup, forceImpact, reset, release, vis, waves, last, carry,
    get pads() { return nPads; }, get belt() { return nBelt; }, get beltShown() { return beltShown; }, get events() { return evN; },
    get flying() { let n = 0; for (let k = 0; k < TRAVELERS; k++) if (TP[k * 8 + 7] === TSTATE.FLIGHT) n++; return n; },
    get visitors() { return counts[0] + counts[1]; }, get landings() { return landings; }, get impacts() { return impacts; },
    get falling() { return met[1] >= 0; }, get lastLanded() { return lastK >= 0 ? carry[lastK] : null; },
    get bytes() { return pad.byteLength + yawT.byteLength + walk.byteLength + order.byteLength + counts.byteLength + belt.byteLength + bAx.byteLength + met.byteLength + waves.byteLength + v3.byteLength + last.byteLength + 22; }};
}
