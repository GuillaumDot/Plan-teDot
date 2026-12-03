// Pack cosmique · LOT 7 (Claude, 03/12/2026) : raccord audio de la couche cosmique (cosmic-layer.mjs), le « pont » du LOT 7.
// - Musique → 4 signaux (src/audio/music-reactivity-4sig.mjs), lus AVANT le Blitz qui ramène le paquet V10 à 30 % : spectre fftSize 256
//   de l'appli quand il vit (SPEC.live), sinon le paquet V10 de l'image ; Blitz × 0,30 par le duck du moteur ; résultat dans CosmicPack[3].
// - Scène → ambiance Ocular (src/audio/ocular-audio-engine.mjs) : poids orbite / diorama / ras du sol, lit de la doctrine, météo du site,
//   eau proche, ville, moteurs, forges, marcheurs, positions des voix dans le repère de l'écoute (caméra de plongée). Cadences partagées
//   (tickRates) : 15 Hz recensement, positions et bruitages ; 2 Hz musique, volume et garde-fou ; eau au changement de site ; aucun minuteur,
//   aucune boucle d'images.
// - Sons du Blitz : impact → sub-thump, visée et pouvoir → micro-clics de 10 ms ; les autres restent ceux de l'appli (sfx).
// - LOT 8 : sub-thump panoramique des capsules qui se posent et des impacts de météores (thumpAt).
// - Bouton « Ambiance » au diorama (hors Blitz), indépendant du lecteur.
// Lecture seule de l'appli par window.PDAudio (index.html : son script est un bloc, ses const ne sont pas des globales) : contexte audio,
// master (limiteur), bus des sons d'interface, réglages (SND), spectre rejoué du morceau (fbuf quand SPEC.live), musique en cours.
// Rien n'y est écrit, le lecteur <audio> n'est jamais touché, aucun contexte n'est créé ni suspendu ici. Sans l'appli (essais) : muet.
import {RATE, DOCTRINE} from './cosmic-contracts.mjs';
import {UNIT} from './cosmic-dive.mjs';
import {createMusicReactivity4, IO, armAudioUnlock} from '../../../src/audio/music-reactivity-4sig.mjs';
import {createOcularEngine, createAmbienceToggle, OC, VOICE} from '../../../src/audio/ocular-audio-engine.mjs';
// Matières d'instance (cosmic-layer.mjs, placeLayout) : foyer 1, atelier 2, habitant 8, véhicule ou vaisseau de la flotte 12 ; pose 3 = marche.
const MAT_HOME = 1, MAT_WORKSHOP = 2, MAT_CITIZEN = 8, MAT_VEHICLE = 12, POSE_WALK = 3;
const RINGS = Float64Array.of(6, 13, 24);   // anneaux (u) où l'on cherche l'eau autour du site
const WALK_R2 = 100;                          // marcheurs comptés à moins de 10 u (au sol) du point regardé
const REACT = {off: 0, soft: .5, full: 1};
const clamp01 = v => v > 0 ? (v < 1 ? v : 1) : 0;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Accès à l'appli : fonctions relues à chaque appel (le contexte naît au premier geste, le spectre ne vit que pendant un morceau).
export function readHost(src = () => globalThis.PDAudio) {
  const A = () => { try { return src() || null; } catch (_){ return null; } };
  return {
    ctx: () => A()?.ctx || null, master: () => A()?.master || null, ui: () => A()?.ui || null,
    snd: () => A()?.snd || null, spec: () => A()?.spec || null, music: () => !!A()?.music
  };
}
export function createAudioLink({views, life, host = readHost(), doc = globalThis.document ?? null, storage = null} = {}) {
  const react = createMusicReactivity4(), rio = react.io;
  let store = storage; if (!store){ try { store = globalThis.localStorage ?? null; } catch (_){ store = null; } }
  const ocular = createOcularEngine({getContext: host.ctx, doc, output: host.master, uiOutput: host.ui, storage: store});
  const oio = ocular.io, pos = ocular.pos;
  // Repère de l'écoute dans le repère du site (x est, y haut, z nord ; u) : œil, droite, haut, arrière ; sources recensées.
  const E = new Float64Array(3), Rr = new Float64Array(3), Ru = new Float64Array(3), Rb = new Float64Array(3), tmp = new Float64Array(3);
  const city = new Float64Array(3), forge = new Float64Array(3), water = new Float64Array(3), engine = new Float64Array(3), step = new Float64Array(3);
  const look = new Float64Array(3), census = new Float64Array(5);   // point regardé au sol ; foyers, ateliers, véhicules, eau (0..1), marcheurs
  let toggle = null, lastKey = -2, disarm = null;
  // Phase 5 (note Dot Son & Com, A5) : spectre précalculé → sans son, la scène « danserait » en silence. Ambiance coupée : la réactivité
  // descend au repos en 0,5 s, puis remonte en 2,5 s (même fondu que le retour de l'appli). Mêmes forces que le HUD soit visible ou caché.
  const quiet = Float64Array.of(1);
  if (doc) disarm = armAudioUnlock(doc, host.ctx, null);
  // Point du site (tableau x, y, z) → repère de l'écoute, écrit dans pos (voix v). Aucun nombre décimal passé en argument.
  function place(v, p) {
    const dx = p[0] - E[0], dy = p[1] - E[1], dz = p[2] - E[2], o = v * 3;
    pos[o] = dx * Rr[0] + dy * Rr[1] + dz * Rr[2]; pos[o + 1] = dx * Ru[0] + dy * Ru[1] + dz * Ru[2]; pos[o + 2] = dx * Rb[0] + dy * Rb[1] + dz * Rb[2];
  }
  // Vecteur des axes de la planète → repère du site (et normalisé si n).
  function toSite(out, a, ctx, n) {
    const s = ctx.site, e = ctx.east, no = ctx.north;
    let x = a[0] * e[0] + a[1] * e[1] + a[2] * e[2], y = a[0] * s[0] + a[1] * s[1] + a[2] * s[2], z = a[0] * no[0] + a[1] * no[1] + a[2] * no[2];
    if (n){ const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l; }
    out[0] = x; out[1] = y; out[2] = z;
  }
  // Eau proche (anneaux de 24 points autour du site) : au changement de site seulement, le relief ne bouge pas.
  function wetness(ctx) {
    let wet = 0; water.fill(0);
    if (!ctx.gas && ctx.waterAt) for (let i = 0; i < 3; i++) for (let a = 0; a < 8; a++){
      const x = RINGS[i] * Math.cos(a * Math.PI / 4), z = RINGS[i] * Math.sin(a * Math.PI / 4);
      if (ctx.waterAt(x, z)){ wet++; water[0] += x; water[2] += z; }
    }
    census[3] = Math.min(1, wet / 8);
    if (wet){ const l = Math.hypot(water[0], water[2]) || 1, r = Math.max(8, Math.min(24, 30 - 2 * wet)); water[0] = water[0] / l * r; water[2] = water[2] / l * r; }
    water[1] = 0;
  }
  // 15 Hz, un seul passage sur les instances (appelé souvent, donc compilé par le JIT) : foyers et ateliers (centres), véhicules,
  // marcheurs autour du point regardé ; le véhicule et le marcheur les plus proches de ce point placent les moteurs et les pas.
  function scan(n) {
    const P = views.instPos, M = views.instMeta;
    let homes = 0, shops = 0, cars = 0, walkers = 0, bc = 1e9, bw = 1e9;
    city.fill(0); forge.fill(0);
    for (let k = 0; k < n; k++){
      const u = M[k], m = u & 31, o = k * 4;
      if (m === MAT_HOME || m === MAT_WORKSHOP){
        homes++; city[0] += P[o]; city[2] += P[o + 2];
        if (m === MAT_WORKSHOP){ shops++; forge[0] += P[o]; forge[2] += P[o + 2]; }
        continue;
      }
      if (m !== MAT_VEHICLE && !(m === MAT_CITIZEN && (u >>> 17 & 15) === POSE_WALK)) continue;
      const x = P[o], y = P[o + 1], z = P[o + 2];
      if (y < -20) continue;   // sous terre : abrité ou pas encore sorti
      const d = (x - look[0]) * (x - look[0]) + (z - look[2]) * (z - look[2]);
      if (m === MAT_VEHICLE){ cars++; if (d < bc){ bc = d; engine[0] = x; engine[1] = y + .6; engine[2] = z; } }
      else { if (d < WALK_R2) walkers++; if (d < bw){ bw = d; step[0] = x; step[1] = y; step[2] = z; } }
    }
    if (homes){ city[0] /= homes; city[2] /= homes; } city[1] = 1.5;
    if (shops){ forge[0] /= shops; forge[2] /= shops; } forge[1] = .8;
    if (bc > 1e8){ engine[0] = city[0]; engine[1] = 1; engine[2] = city[2]; }
    census[0] = homes; census[1] = shops; census[2] = cars; census[4] = walkers;
  }
  const L = {
    signals: react.signals, react, ocular,
    // Avant le Blitz (qui réduit le paquet V10 à 30 %) : spectre de l'appli s'il vit, sinon paquet V10 ; duck du moteur du Blitz.
    music(dt, au, c) {
      rio[IO.DT] = dt; rio[IO.DUCK] = life ? life.blitz.duck : 1; rio[IO.CAP] = au ? au[7] : 1; rio[IO.REDUCED] = c && c.reducedMotion ? 1 : 0;
      const r = c ? c.react : undefined;
      rio[IO.GAIN] = typeof r === 'number' ? clamp01(r) : r === undefined ? 1 : REACT[r] ?? 1;
      const q = quiet[0], d = dt > 0 ? (dt < .25 ? dt : .25) : 0;
      quiet[0] = ocular.muted ? (q - d / .5 > 0 ? q - d / .5 : 0) : (q + d / 2.5 < 1 ? q + d / 2.5 : 1);
      rio[IO.GAIN] *= quiet[0];
      const spec = host.spec();   // spectre rejoué (fftSize 256) tant qu'un morceau joue, sinon null : paquet V10 de l'image
      react.update(spec && spec.length >= 128 ? spec : null, au || null);
    },
    // Après la caméra : ambiance de la scène. out = caméra de plongée (null si pas de gros plan cosmique), ctx = contexte du site (lifeCtx).
    scene(mask, out, placed, ctx, c, U) {
      const active = !!out && !!ctx;
      oio[OC.ACTIVE] = active ? 1 : 0;
      if (toggle) toggle.show(active && !life?.battle && out.p3 > .5);
      else if (active && doc?.body && out.p3 > .5) toggle = createAmbienceToggle(doc, ocular, () => ocular.click(0));
      if (!active){ ocular.frame(mask); return; }
      const snd = host.snd();
      oio[OC.VOLUME] = snd ? (snd.amb === false ? 0 : clamp01(Math.pow(clamp01(snd.vol ?? .75), 1.4) / .668)) : 1;
      oio[OC.UI] = snd && snd.ui === false ? 0 : 1;
      oio[OC.MUSIC] = (c && c.music) || host.music() ? 1 : 0;
      oio[OC.TIER] = c ? c.tier : 1;
      oio[OC.BLITZ] = life && life.battle ? life.blitz.duck : 1;
      oio[OC.ORBIT] = 1 - smooth(.3, .8, out.p3); oio[OC.LOCAL] = smooth(.2, .9, out.p3); oio[OC.GROUND] = out.p4;
      oio[OC.DOCTRINE] = ctx.gas ? DOCTRINE.GAZEUSE_ANNEAUX : Math.max(0, ctx.doctrine | 0);
      oio[OC.NIGHT] = U ? U.night : 0;
      const fx = ctx.fx | 0, storm = life && life.env.storm ? 1 : 0;
      oio[OC.RAIN] = Math.min(1, (fx & 2 ? .5 : 0) + .5 * storm); oio[OC.FROST] = fx & 1 ? .8 : 0; oio[OC.WIND] = fx & 4 ? .8 : fx & 1 ? .5 : .2 + .3 * storm;
      if (mask & RATE.HEROIC || lastKey !== ctx.key){
        // Œil et axes de la caméra dans le repère du site (u) ; point regardé : rayon de l'œil vers l'avant jusqu'au sol (≤ 60 u).
        tmp[0] = (out.eye[0] - ctx.site[0]) / UNIT; tmp[1] = (out.eye[1] - ctx.site[1]) / UNIT; tmp[2] = (out.eye[2] - ctx.site[2]) / UNIT;
        toSite(E, tmp, ctx, false); toSite(Rr, out.rayR, ctx, true); toSite(Ru, out.rayU, ctx, true); toSite(Rb, out.rayF, ctx, true);
        const t = Rb[1] < -.1 ? Math.min(60, (E[1] > 0 ? E[1] : 0) / -Rb[1]) : 0;
        look[0] = E[0] + Rb[0] * t; look[2] = E[2] + Rb[2] * t;
        Rb[0] = -Rb[0]; Rb[1] = -Rb[1]; Rb[2] = -Rb[2];   // l'écoute regarde vers −z : z = vers l'arrière
        if (lastKey !== ctx.key){ wetness(ctx); lastKey = ctx.key; }
        const n = placed > 0 ? (life ? life.count : placed) : 0, residents = life ? life.demo.residents : 0;
        if (n) scan(n);
        oio[OC.CITY] = n ? Math.min(1, residents / 80 + census[0] / 12) : 0; oio[OC.FORGE] = n ? Math.min(1, census[1] / 2) : 0;
        oio[OC.ENGINE] = n ? Math.min(1, census[2] / 4) : 0; oio[OC.WATER] = census[3]; oio[OC.STEPS] = n ? Math.min(1, census[4] / 3) : 0;
        place(VOICE.WATER, water); place(VOICE.CITY, city); place(VOICE.ENGINE, engine); place(VOICE.FORGE, forge); place(VOICE.STEPS, step);
      }
      ocular.frame(mask);
    },
    // LOT 8 : sub-thump d'un atterrissage de capsule ou d'un impact au point p du site (x, y, z en u), panoramique selon la droite de l'écoute.
    thumpAt(p, strength) {
      const dx = p[0] - E[0], dy = p[1] - E[1], dz = p[2] - E[2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      return ocular.thump(strength, (dx * Rr[0] + dy * Rr[1] + dz * Rr[2]) / l);
    },
    // Sons du HUD du Blitz : true si l'ambiance les a joués (sinon l'appli joue les siens).
    sfx(name) {
      if (name === 'cut') return ocular.thump(1);
      if (name === 'tick') return ocular.click(0);
      if (name === 'sel') return ocular.click(1);
      return false;
    },
    away() { ocular.away(); toggle?.show(false); },
    dispose() { ocular.dispose(); toggle?.dispose(); toggle = null; disarm?.(); disarm = null; },
    get stats() { return {music: react.stats, ocular: ocular.stats, toggle: !!toggle?.shown}; }   // diagnostic (hors boucle)
  };
  return L;
}
