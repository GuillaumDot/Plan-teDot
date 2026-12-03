// Pack cosmique · LOT 8 (Claude, 03/12/2026) : synchro « 0 € » des Voyageurs de Piste (séparée de track-travelers.mjs, ≤ 350 lignes).
// Aucune table ni serveur nouveau. Envoi par la transmission existante de l'appli (galaxy_transmissions, type signal, marque lt = 1) via
// window.PDSocial (index.html) ; réception par la mémoire sociale que l'appli relit déjà toutes les 45 s (INBOX, MYSIG). Repli local propre
// (hors ligne, invité, sa propre planète, navigation privée) : file dans localStorage (pd.traces.v1), sinon en mémoire. Une trace naît
// seulement d'un événement (réseau, stockage, geste) : jamais dans la boucle d'images. Pur calcul : aucun DOM, aucun minuteur.
import {TRAVELER_SLOT_FIRST, TRAVELER_SLOT_LAST, seedHash} from '../../assets/cosmic/world-v10/cosmic-contracts.mjs';
const SHOWN = TRAVELER_SLOT_LAST - TRAVELER_SLOT_FIRST + 1;   // au plus 12 capsules à la fois (slots 500..511)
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
// --- File locale, envoi par la transmission existante, relecture des listes de l'appli (seulement quand elles changent). ---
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
    list(planet, out, max = SHOWN) {
      out.length = 0;
      for (const L of [local, net]) for (const t of L) if (t.planet === planet && !out.some(x => x.id === t.id)) out.push(t);
      out.sort((x, y) => y.ts - x.ts); if (out.length > max) out.length = max;
      return out.length;
    },
    clean: s => str(host.clean(s), TRACE_TEXT),
    get stats() { return {local: local.length, pending: local.filter(t => t.q).length, network: net.length, sent, failed, memoryOnly: mem, online: host.online()}; }
  };
}
