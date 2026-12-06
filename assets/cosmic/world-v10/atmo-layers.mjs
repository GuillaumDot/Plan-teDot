// Pack cosmique V10.4 · calques d'atmosphère du pack (Dot, idées de Dot Visuels, 06/12/2026), seulement sous ?world10=1&cosmic=1.
// Branche enfin assets/cosmic/world/atmosphere (nuages, bandes des gazeuses, voiles spectraux, poussières), fx-v07 (veines de lave,
// spirales de cyclone) et detail-masks-v09/aurora.png. Un seul atlas RGBA 512² par planète (4 cases de 256², 1 Mio), chargé à la
// sélection de la planète, jamais pendant le rendu. Canaux du pack : R = densité, G = détail, B = masque d'émission (linéaires).
// Chaque frame : frame() réécrit des Float32Array créés une seule fois (aucune allocation) ; les phases de dérive s'accumulent
// ici (jamais temps × vitesse dans le shader) et restent figées en « réduire les animations ».
// Retours arrière : ?cpack=0 (tout le lot V10.4), ?cpackAtmo=0 (nuages, gaz, spectral, poussières), ?cpackFx=0 (lave, cyclones, aurores).
import {trackResource} from './resource-registry.mjs';
import {seedHash} from './cosmic-contracts.mjs';
const A = 'assets/cosmic/world/atmosphere/', F = 'assets/cosmic/world/fx-v07/', M = 'assets/cosmic/world/detail-masks-v09/';
const v2 = i => String(i).padStart(2, '0');
// Modes du shader (uAtmoM.x) : 1 nuages, 2 géante gazeuse, 3 voiles spectraux, 4 volcan.
export const MODE = Object.freeze({off: 0, clouds: 1, gas: 2, spectral: 3, volcanic: 4});
// Recettes par type d'appli (index.html) : listes de variantes, choix fixe par graine (une planète garde son ciel).
// s0/s1 : calques globaux (u répété tu fois, v répété tv fois) ; s2 : masque local (cyclone) ; s3 : aurore.
// cover : couverture nuageuse ; veil : force du calque s1 ; aurora : force des aurores (côté nuit, plafond #5B du shader).
export const RECIPES = Object.freeze({
  11: {mode: 1, s0: [A + 'cloud_00', A + 'cloud_05'], s1: [A + 'cloud_02'], s2: [F + 'storm_0', 8], s3: M + 'aurora', t: [5, 3, 7, 4], cover: 1, veil: 1, aurora: .9},   // Terre : cumulus / cellules ouvertes + cirrus
  1: {mode: 1, s0: [A + 'cloud_03', A + 'cloud_06'], s1: [A + 'cloud_05'], s2: [F + 'storm_0', 8], s3: null, t: [5, 3, 6, 4], cover: 1, veil: .8, aurora: 0},   // Océanique : cumulonimbus + cellules
  3: {mode: 1, s0: [A + 'cloud_01'], s1: [A + 'cloud_07'], s2: null, s3: M + 'aurora', t: [2, 1, 3, 2], cover: .55, veil: 1, aurora: 1},   // Glacée : stratus + brouillard
  0: {mode: 1, s0: null, s1: [A + 'dust_00'], s2: null, s3: null, t: [5, 3, 3, 2], cover: 0, veil: .6, aurora: 0},   // Tellurique : voile de sable seul (lenticulaires écartées : hachures)
  2: {mode: 2, s0: [A + 'gas_00', A + 'gas_01', A + 'gas_04', A + 'gas_06'], s1: [A + 'gas_02', A + 'gas_03', A + 'gas_07'], s2: null, s3: null, t: [1, 1, 2, 1], cover: 1, veil: 1, aurora: 0},   // Géante : bandes + motif
  6: {mode: 3, s0: [A + 'spectral_00', A + 'spectral_04', A + 'spectral_06'], s1: [A + 'spectral_07'], s2: null, s3: M + 'aurora', t: [2, 1, 3, 2], cover: 1, veil: 1, aurora: .7},   // Spectrale
  4: {mode: 4, s0: [F + 'lava_0', 8], s1: [A + 'dust_01'], s2: null, s3: null, t: [4, 2, 2, 1], cover: 1, veil: .8, aurora: 0}   // Volcanique : veines de lave + cendres
});
const pick = (list, h) => list.length === 2 && typeof list[1] === 'number' ? list[0] + (h % list[1]) : list[h % list.length];
// Fichiers retenus pour une planète (sans GL : testable sous Node).
export function recipeFiles(appType, seed){
  const r = RECIPES[appType]; if (!r) return null;
  const h = seedHash(String(appType) + ':' + String(seed ?? 0)) >>> 0;
  const f = [r.s0 ? pick(r.s0, h) : null, r.s1 ? pick(r.s1, h >>> 5) : null, r.s2 ? pick(r.s2, h >>> 9) : null, r.s3];
  return f.map(x => x ? x + '.png' : null);
}
export function atmoFlags(search){
  let q; try { q = new URLSearchParams(search || ''); } catch (_){ q = new URLSearchParams(); }
  const all = q.get('cpack') !== '0';
  return {atmo: all && q.get('cpackAtmo') !== '0', fx: all && q.get('cpackFx') !== '0', ui: all && q.get('cpackUi') !== '0'};
}
async function decode(blob){
  if (typeof createImageBitmap === 'function'){ try { return await createImageBitmap(blob, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'}); } catch (_){} }
  const url = URL.createObjectURL(blob);
  try { return await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(Error('atmo decode')); i.src = url; }); }
  finally { URL.revokeObjectURL(url); }
}
// Hôte : focused-host.mjs (même gl, même boucle). draw : renderer.mjs lit l'état renvoyé par frame() (unité de texture 4).
export function createAtmoLayers(gl, {search = '', fetcher = (u, o) => fetch(u, o)} = {}){
  const flags = atmoFlags(search), on = flags.atmo || flags.fx;
  const S = {texture: null, ready: false, M: new Float32Array(4), P: new Float32Array(4), S: new Float32Array(4), T: new Float32Array(4), bytes: 0};
  let kT = null, kS = null, loading = 0, ctrl = null, cur = null, closed = false;
  function release(){ if (S.texture){ gl.deleteTexture(S.texture); S.texture = null; } S.ready = false; S.bytes = 0; cur = null; }
  async function load(appType, seed, id){
    const r = RECIPES[appType], files = recipeFiles(appType, seed);
    if (!flags.atmo){ files[0] = r.mode === 4 ? files[0] : null; files[1] = null; }
    if (!flags.fx){ if (r.mode === 4) files[0] = null; files[2] = null; files[3] = null; }
    if (!files.some(Boolean)) return;
    ctrl?.abort(); ctrl = typeof AbortController === 'function' ? new AbortController() : null; const signal = ctrl?.signal;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
    const c2 = canvas.getContext('2d'); if (!c2) return;
    const size = [0, 0, 0, 0];
    // Les 2 à 4 fichiers partent ensemble (chargement à la sélection seulement, jamais pendant le rendu).
    const bmps = await Promise.all(files.map(async path => {
      if (!path) return null;
      const res = await fetcher(new URL('../../../' + path, import.meta.url), {signal});
      if (!res.ok){ trackResource(path, 'failed'); throw Error(path + ' : HTTP ' + res.status); }
      const blob = await res.blob(); trackResource(path, 'ready', blob.size); return decode(blob);
    }));
    for (let k = 0; k < 4; k++){
      const bmp = bmps[k]; if (!bmp) continue;
      try { const w = Math.min(256, bmp.width); c2.drawImage(bmp, (k % 2) * 256, (k >> 1) * 256, w, w); size[k] = w / 256; } finally { bmp.close?.(); }
    }
    if (closed || id !== loading || gl.isContextLost()) return;
    const old = gl.getParameter(gl.TEXTURE_BINDING_2D), unit = gl.getParameter(gl.ACTIVE_TEXTURE);
    const keys = [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_ALIGNMENT, gl.UNPACK_COLORSPACE_CONVERSION_WEBGL], prev = keys.map(k => gl.getParameter(k));
    let tex = null;
    try {
      gl.activeTexture(gl.TEXTURE4); const old4 = gl.getParameter(gl.TEXTURE_BINDING_2D);
      tex = gl.createTexture(); if (!tex) throw Error('atmo texture');
      gl.bindTexture(gl.TEXTURE_2D, tex); [false, false, 4, gl.NONE].forEach((v, i) => gl.pixelStorei(keys[i], v));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      // Cases sans marge : filtrage bilinéaire sans mip (pas de fuite entre cases au niveau 0, demi-texel de garde dans le shader).
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, old4);
    } catch (e){ if (tex) gl.deleteTexture(tex); throw e; }
    finally { keys.forEach((k, i) => gl.pixelStorei(k, prev[i])); gl.activeTexture(unit); gl.bindTexture(gl.TEXTURE_2D, old); }
    release();
    S.texture = tex; S.bytes = 512 * 512 * 4; cur = r;
    S.M[0] = r.mode;
    S.M[1] = files[0] ? r.cover : 0; S.M[2] = files[1] ? r.veil : 0; S.M[3] = files[3] ? r.aurora : 0;
    S.S[0] = size[0]; S.S[1] = size[1]; S.S[2] = size[2]; S.S[3] = size[3];
    S.T[0] = r.t[0]; S.T[1] = r.t[1]; S.T[2] = r.t[2]; S.T[3] = r.t[3];
    S.P[0] = S.P[1] = S.P[2] = S.P[3] = 0; S.ready = true;
  }
  return {
    get on(){ return on; }, flags, state: S,
    // Appelé à chaque image par l'hôte ; ne charge qu'au changement de planète (clé), sinon n'écrit que les phases.
    frame(appType, seed, dt, reduced, au = null){
      if (!on || closed || !RECIPES[appType]) return null;
      if (appType !== kT || seed !== kS){
        kT = appType; kS = seed; release(); const id = ++loading;
        void load(appType, seed, id).catch(e => { if (e?.name !== 'AbortError') console.warn('[PlanèteDot V10.4] calques d\u2019atmosphère indisponibles :', e?.message || e); });
      }
      if (!S.ready) return null;
      const d = reduced || !(dt > 0) ? 0 : Math.min(dt, .1);
      // Dérives en fraction de case : le calque s1 (cirrus, brume, motif) glisse plus vite que s0 ; s2 : rotation du cyclone (rad).
      S.P[0] = (S.P[0] + d * .0035) % 1; S.P[1] = (S.P[1] + d * (cur && cur.mode === 2 ? .0022 : .009)) % 1; S.P[2] = (S.P[2] + d * .35) % 6.2831853;
      // Géante (Dot Son & Com) : phase des bandes poussée par le niveau de la musique (lecture seule du paquet V10, au[3]) ; jamais remise à zéro.
      if (cur && cur.mode === 2 && au) S.P[3] += d * 6 * (au[3] > 0 ? Math.min(1, au[3]) : 0);
      return S;
    },
    get bytes(){ return S.bytes; },
    dispose(){ closed = true; ctrl?.abort(); release(); }
  };
}
