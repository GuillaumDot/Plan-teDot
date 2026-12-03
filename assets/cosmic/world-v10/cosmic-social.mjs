// Pack cosmique · LOT 8 (Claude, 03/12/2026) : raccord social de la couche cosmique (cosmic-layer.mjs), fin de la Phase 4.
// - Voyageurs de Piste et astéroïdes (src/social/track-travelers.mjs) : capsules, visiteurs des slots 500..511 (dessinés par le pont de la
//   vie : attach), ceinture, impacts ; sub-thump Ocular panoramique (cosmic-audio.mjs : thumpAt) à chaque atterrissage et chaque impact.
// - Tranche « événements » (EVENT_FIRST..+64) envoyée seulement quand elle bouge (setEvents ; ceinture à 15 Hz). Capsules, météores et
//   traînées sont dessinés avec les objets du site ; la ceinture vit dans le repère de la planète : passe d'orbite (vue orthographique, après
//   le dessin V10 de la planète, profondeur repartie de zéro) puis pendant la plongée jusqu'à 0,32. Ondes de choc et de contact : programme
//   d'anneaux du Blitz (aucun shader nouveau).
// - Constellation des 6 planètes (src/world/constellation-codec.mjs) : bascule à chaque planète (veille de l'ancienne, réveil O(1) de la
//   nouvelle) ; la croissance du réveil passe à la démographie (lifeCtx.growth). Code-Planète exporté et importé depuis le HUD.
// - Synchro « 0 € » par window.PDSocial (index.html), relue à 0,2 Hz ; HUD social (src/social/social-hud.mjs) au diorama, hors Blitz.
// Aucune boucle ni minuteur : begin (avant la caméra), frame (après), orbit (passe hors plongée), dive (passe de plongée).
import {RATE, PACK, seedHash} from './cosmic-contracts.mjs';
import {UNIT} from './cosmic-dive.mjs';
import {findModel} from './mega-vbo-factory.mjs';
import {createTravelers, createTraceSync, readSocialHost, BELT_FADE} from '../../../src/social/track-travelers.mjs';
import {createConstellation, planetKey, encodePlanetCode, decodePlanetCode, FAMILIES} from '../../../src/world/constellation-codec.mjs';
import {createSocialHud} from '../../../src/social/social-hud.mjs';
import {writeWaves, SHOCK, EVENT_MODELS} from '../../../src/vbo/orbital-events-vbo.mjs';
// Part des planètes sans anneaux qui portent une ceinture (tirée de la graine du monde) ; lumière et œil par défaut du moteur V10.
export const BELT_SHARE = 7;   // sur 10
const DEF_LIGHT = [-.45, .35, .82], DEF_EYE = [0, 0, 3];
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function unit3(out, a) { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); if (l > 0){ out[0] = a[0] / l; out[1] = a[1] / l; out[2] = a[2] / l; } else { out[0] = out[1] = 0; out[2] = 1; } return out; }
// Faces avant : une matrice finale non miroir a un déterminant négatif (projection GL) → sens direct (maquettes CCW vues de dehors).
export function frontIsCCW(m) {
  const a0 = m[0] * m[5] - m[1] * m[4], a1 = m[0] * m[6] - m[2] * m[4], a2 = m[0] * m[7] - m[3] * m[4], a3 = m[1] * m[6] - m[2] * m[5], a4 = m[1] * m[7] - m[3] * m[5], a5 = m[2] * m[7] - m[3] * m[6];
  const b0 = m[8] * m[13] - m[9] * m[12], b1 = m[8] * m[14] - m[10] * m[12], b2 = m[8] * m[15] - m[11] * m[12], b3 = m[9] * m[14] - m[10] * m[13], b4 = m[9] * m[15] - m[11] * m[13], b5 = m[10] * m[15] - m[11] * m[14];
  return a0 * b5 - a1 * b4 + a2 * b3 + a3 * b2 - a4 * b1 + a5 * b0 < 0;
}
export function createSocialLink({views, life, audio = null, blitz = null, host = readSocialHost(), storage, clock, doc = null} = {}) {
  const travelers = createTravelers(views), sync = createTraceSync({host, storage, clock}), stars = createConstellation(views, {storage, clock});
  const list = [], ranges = [], others = [], state = {}, wavesOut = new Float32Array(SHOCK.MAX * 4), models = new Int16Array(EVENT_MODELS.length).fill(-1);
  const cam = {active: false, p3: 0, battle: false, eyeX: 0, eyeZ: -8, beat: 0, turret: 0, climate: 0, dive: 0, ortho: true,
    F0: new Float64Array(3), eye: new Float64Array(3), light: new Float64Array(3), belt: 0, view: null};
  // Uniformes de la ceinture (repère de la planète en u : axes identité ; espace : ciel noir, ni lanterne, ni brume, ni rebond du sol).
  const UO = {mvp: new Float32Array(16), east: Float32Array.of(1, 0, 0), up: Float32Array.of(0, 1, 0), north: Float32Array.of(0, 0, 1), eye: new Float32Array(3),
    light: new Float32Array(3), sun: new Float32Array(3), sky: Float32Array.of(.018, .022, .032), bounce: new Float32Array(3), night: 0, lamp: new Float32Array(4),
    fog: new Float32Array(4), beat: Float32Array.of(0, 0, 0, 1)};
  const live = {stage: 0, population: 0, loyalty: 0, homes: 0, traces: 0, impacts: 0, impactsNoted: 0, doctrine: -1, family: -1};
  let gl = null, objects = null, packGpu = null, guard = null, hud = null, failed = false, warned = false, ctx = null;
  let wseed = null, wtype = null, wrev = 0, seenRev = -1, seenPlanet, planet = null, pid = '', key = 0, beltOn = false;
  let time = 0, listRev = -1, shown = 0, beltLast = 0, dirty = true, orbitDraws = 0;
  function fail(e) {
    failed = true;
    if (!warned){ warned = true; try { console.warn('[PlanèteDot cosmique] ceinture d\'astéroïdes indisponible, le reste du pack continue :', e?.message || e); } catch (_){ /* rien */ } }
  }
  // Planète de l'appli (c.planet) ou monde V10 changé : ceinture (sans anneaux, 7 sur 10), puis constellation si la planète change.
  function check(c) {
    if (c.planet === seenPlanet && wrev === seenRev) return;
    seenPlanet = c.planet; seenRev = wrev; planet = c.planet && typeof c.planet === 'object' ? c.planet : null;
    beltOn = !(planet && planet.ring > 0) && wseed != null && seedHash(wseed) % 10 < BELT_SHARE;
    travelers.beltSetup(wseed != null ? seedHash(wseed) ^ 0x5B : 1, beltOn); dirty = true;
    const id = planet && planet.id != null ? String(planet.id) : wseed != null ? 'v10:' + wtype + ':' + wseed : '', k = id ? planetKey(id) : 0;
    if (k === key) return;
    stars.sleep(null);   // l'état vivant est déjà noté (0,2 Hz)
    travelers.reset(); key = k; pid = id; listRev = -1; live.traces = 0; live.impactsNoted = travelers.impacts; live.doctrine = live.family = -1;
    if (k) stars.wake(k, {stage: 1, doctrine: -1, family: wtype, seed: wseed});
    if (ctx) ctx.growth = stars.growth;
    hud?.refresh();
  }
  function infoLine() {
    const s = stars.stats;
    return 'Constellation : ' + s.count + ' / 6 planètes' + (s.awayHours >= .1 ? ' · absente depuis ' + String(s.awayHours).replace('.', ',') + ' h' : '') +
      (s.impacts ? ' · ' + s.impacts + ' impacts' : '') + (s.growth != null ? ' · croissance ' + Math.round(s.growth * 100) + ' %' : '');
  }
  function makeHud() {
    const d = gl?.canvas?.ownerDocument || doc || globalThis.document;
    if (!d || !d.body) return;
    hud = createSocialHud(d, {
      compose: text => sync.compose(text, pid, planet ? String(planet.name || '') : ''),
      traces: () => list, clean: s => sync.clean(s), canSend: () => !!host.now()?.t, info: infoLine,
      code: () => {
        if (!planet || (!host.mine() && planet.isPublic === false)) return null;
        return encodePlanetCode(planet, stars.stateOf(state), stars.others(others));
      },
      decode: text => decodePlanetCode(text),
      adopt: r => {
        const res = host.importPlanet(r.planet);
        if (!res || !res.ok) return res || {ok: false, msg: 'Ajout possible seulement dans l\'appli, sur ton propre système.'};
        stars.adopt(planetKey(String(res.id)), r.state, {stage: r.state ? r.state.stage : 1, seed: r.planet.seed});
        return res;
      }
    });
  }
  // Ceinture : profondeur repartie de zéro (la planète est déjà dessinée ; rien après dans la cible), roches opaques, faces avant selon la matrice.
  function drawBelt(m) {
    gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(frontIsCCW(m) ? gl.CCW : gl.CW);
    return objects.draw(UO, 4);
  }
  return {
    travelers, sync, stars, cam,
    // Tampon commun chargé : maquettes des événements et tranches (absolues) de la vue des événements.
    bind(table) {
      ranges.length = 0; for (let k = 0; k < table.length; k++) ranges.push([0, 0]);
      for (let k = 0; k < EVENT_MODELS.length; k++) models[k] = findModel(table, '*', EVENT_MODELS[k].role);
      travelers.bind(models, ranges); dirty = true;
    },
    attach(g, o = null, p = null, gd = null) { gl = g; objects = o; packGpu = p; guard = gd; dirty = true; },
    world(w) { wseed = w?.seed ?? null; wtype = w?.type ?? null; wrev++; },
    // Avant la caméra : planète et monde courants (bascule de constellation, croissance du réveil dans lifeCtx avant la disposition).
    begin(c, lc, dt) { ctx = lc; time += dt; check(c); },
    // Disposition du site (après le peuplement) : emplacements des capsules, visiteurs rattachés au pont de la vie, état noté.
    layout(lc, gas) {
      ctx = lc; travelers.layout(lc, life.demo, life.fleet, gas); life.attach(travelers.vis); listRev = -1; dirty = true;
      live.stage = lc.stage; live.doctrine = lc.doctrine; live.family = FAMILIES.indexOf(gas ? 'gas' : lc.world); stars.note(live);
    },
    // Après la caméra (out = caméra de plongée si gros plan prêt, site = village disposé) : traces, capsules, impacts, sons, vue, HUD.
    frame(dt, mask, out, site, c, fr, tempo) {
      if (mask & RATE.STATISTIC){
        sync.poll();
        const s = life.demo.stats; live.population = s.population; live.loyalty = s.loyalty; live.homes = life.homes; live.impacts = travelers.impacts;
        if (site) stars.step(5, live);
      }
      if (sync.rev !== listRev){
        listRev = sync.rev; const n = pid ? sync.list(pid, list) : (list.length = 0);
        travelers.assign(list, n, time, !!c.reducedMotion); hud?.badge(n); if (n > live.traces) live.traces = n;
      }
      cam.battle = life.battle; cam.climate = life.env.climate; cam.eyeX = life.env.eyeX; cam.eyeZ = life.env.eyeZ;
      cam.beat = tempo ? tempo.phase : 0; cam.turret = tempo ? tempo.turret : 0;
      unit3(cam.light, fr.light || DEF_LIGHT);
      const si = Number.isFinite(fr.sunIntensity) ? Math.max(0, Math.min(3, fr.sunIntensity)) : 1, sc = fr.sunColor && fr.sunColor.length === 3 ? fr.sunColor : null;
      for (let k = 0; k < 3; k++){ UO.light[k] = cam.light[k]; UO.sun[k] = (sc ? Math.max(0, Math.min(2, sc[k])) : 1) * si; }
      if (out){
        cam.active = !!site; cam.p3 = out.p3; cam.dive = out.dive; cam.ortho = false; cam.view = out.rayF ? out : null; for (let k = 0; k < 3; k++) cam.eye[k] = out.eye[k];
        cam.belt = beltOn && !failed ? 1 - smooth(BELT_FADE[0], BELT_FADE[1], out.dive) : 0;
      } else {
        cam.active = false; cam.p3 = 0; cam.dive = 0; cam.ortho = true; cam.view = null; unit3(cam.F0, fr.eye || DEF_EYE);
        for (let k = 0; k < 3; k++) cam.eye[k] = cam.F0[k] * 3;
        cam.belt = beltOn && !failed && fr.tier >= 1 ? 1 : 0;
      }
      const code = travelers.frame(dt, time, cam), L = travelers.last;
      if (code & 2){ audio?.thumpAt(L, L[3]); hud?.arrive(travelers.lastLanded, time); }
      if (code & 4) audio?.thumpAt(L, 1);
      const belt = cam.belt > 0 ? 1 : 0;
      if (objects && (dirty || code & 1 || belt !== beltLast || (belt && mask & RATE.HEROIC))){
        dirty = false; beltLast = belt; shown = travelers.writeEvents(time, cam); objects.setEvents(views.instPos, views.instMeta, ranges, shown);
      }
      const diorama = !!out && !!site && out.p3 > .5 && !life.battle;
      if (!hud && diorama) makeHud();
      if (hud){ hud.show(diorama); hud.frame(time); if (diorama) hud.star(stars.count); }
    },
    // Passe d'orbite (gros plan sans plongée) : bloc minimal du CosmicPack (signaux, temps, plafond OLED), puis la ceinture.
    orbit(fr, frameId) {
      if (cam.active || !(cam.belt > 0) || !travelers.beltShown || failed || !gl || !objects || !packGpu || !guard) return 0;
      const m = fr.mvp, au = fr.fp?.aud?.u, p = views.pack, sig = audio?.signals;
      for (let k = 0; k < 16; k++) UO.mvp[k] = k < 12 ? m[k] * UNIT : m[k];
      for (let k = 0; k < 3; k++) UO.eye[k] = cam.eye[k] / UNIT;
      p.fill(0); p[PACK.ARBITER * 4] = 1; p[PACK.QUALITY * 4] = fr.tier; p[PACK.QUALITY * 4 + 1] = 1; p[PACK.QUALITY * 4 + 3] = (fr.time || 0) % 3600;
      p[PACK.CLIMATE * 4 + 3] = au ? au[7] : 0;
      if (sig){ const o = PACK.AUDIO * 4; p[o] = sig[0]; p[o + 1] = sig[1]; p[o + 2] = sig[2]; p[o + 3] = sig[3]; }
      let n = 0;
      guard.save(gl);
      try { packGpu.bind(); packGpu.upload(p, frameId); guard.samplers(gl); n = drawBelt(m); }
      catch (e){ fail(e); }
      finally { packGpu.unbind(); guard.restore(gl); }
      orbitDraws = n; return n;
    },
    // Passe de plongée (CosmicPack déjà lié) : ondes (profondeur du site lue), puis la ceinture tant qu'elle n'est pas effacée (≤ 0,32).
    dive(U, t, m) {
      if (failed || !gl) return 0;
      let n = 0;
      const nw = writeWaves(travelers.waves, time, wavesOut);
      if (nw > 0 && blitz) n += blitz.waves(gl, U, wavesOut, nw, t, SHOCK.LIFT);
      if (cam.belt > 0 && !cam.ortho && objects && travelers.beltShown){
        for (let k = 0; k < 16; k++) UO.mvp[k] = k < 12 ? m[k] * UNIT : m[k];
        for (let k = 0; k < 3; k++) UO.eye[k] = cam.eye[k] / UNIT;
        try { n += drawBelt(m); } catch (e){ fail(e); }
      }
      return n;
    },
    // Planète quittée (vue système, planète réduite) : HUD caché, constellation en veille ; au retour, réveil (rattrapage O(1)).
    away() { hud?.show(false); if (key){ stars.sleep(live); key = 0; seenPlanet = undefined; } },
    contextLost() { gl = objects = packGpu = guard = null; },
    dispose() { hud?.dispose(); hud = null; stars.sleep(live); travelers.reset(); gl = objects = packGpu = guard = null; },
    get bytes() { return travelers.bytes; },
    get hudShown() { return !!hud && hud.shown; }, get sheetOpen() { return !!hud && hud.open; },   // Phase 5 : Pochette Vivante
    get stats() {   // diagnostic (hors boucle)
      return {pads: travelers.pads, flying: travelers.flying, visitors: travelers.visitors, landings: travelers.landings, impacts: travelers.impacts, falling: travelers.falling,
        belt: {on: beltOn, rocks: travelers.belt, shown: travelers.beltShown, draws: orbitDraws, fade: Math.round(cam.belt * 100) / 100}, events: shown,
        traces: list.length, sync: sync.stats, constellation: stars.stats, hud: hud ? {shown: hud.shown, open: hud.open, card: hud.card} : null, failed,
        eye: [Math.round(cam.eyeX * 10) / 10, Math.round(cam.eyeZ * 10) / 10], flightU: Math.round(travelers.flightU * 100) / 100, fallU: Math.round(travelers.fallU * 100) / 100,
        seen: Array.from(travelers.seen, v => Math.round(v * 100) / 100)};
    }
  };
}
