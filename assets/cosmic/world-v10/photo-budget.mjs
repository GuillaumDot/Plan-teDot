// PlanèteDot V10.10 (Claude, 30/12/2026) · budget du rendu photo. Le shader photo V9 coûtait tout l'écran à chaque image dès qu'une planète
// remplissait la vue (visite, plans cinématiques) : la carte de l'iPhone saturait (contexte perdu, page relancée).
// Une grande planète est maintenant calculée dans une petite image à nombre de pixels plafonné, posée à sa place exacte, et recalculée une
// image sur deux quand la vue est calme. Le plafond suit la fluidité mesurée. Aucune boucle, aucune allocation par image.
// Branché par une ligne dans pdAdvancedBody (index.html), une fois les uniformes de SP écrits. Retour V10.9 à l'identique : ?cpack110=0.
import {v110Flag, v111Flag} from './v106-flags.mjs?v=10.11.0';
import {createPlanetResolve} from './planet-resolve.mjs?v=10.11.0';
import {glState} from './gl-state.mjs';   // sans ?v= : même miroir que focused-host
import {createPhotoDescent} from './photo-descent.mjs?v=10.10.3';
import {createCrashGuard} from './crash-guard.mjs?v=10.10.0';
export const BUDGET = Object.freeze([110000, 210000, 320000]), FLOOR = 60000, DIRECT = 45000, SLOTS = 3, SLOW_MS = 23, FAST_MS = 18.5;
const VS = `#version 300 es
uniform vec4 uRect;uniform vec2 uRes,uMax;out vec2 vT;
void main(){vec2 a=vec2(gl_VertexID&1,gl_VertexID>>1);vec2 px=uRect.xy+a*uRect.zw;gl_Position=vec4(px.x/uRes.x*2.-1.,1.-px.y/uRes.y*2.,0.,1.);vT=vec2(a.x,1.-a.y)*uMax;}`;
const FS = `#version 300 es
precision highp float;in vec2 vT;out vec4 o;uniform sampler2D uS;uniform vec2 uPx,uMax;uniform float uSharp;
vec4 t(vec2 u){return texture(uS,clamp(u,uPx*.5,uMax-uPx*.5));}
void main(){vec4 c=t(vT);if(uSharp>.01){vec4 m=.25*(t(vT+vec2(uPx.x,0.))+t(vT-vec2(uPx.x,0.))+t(vT+vec2(0.,uPx.y))+t(vT-vec2(0.,uPx.y)));vec3 d=clamp((c.rgb-m.rgb)*uSharp,-.08,.08);c.rgb=max(c.rgb+d*c.a,vec3(0.));}o=c;}`;
// Part de l'écran réellement calculée : boîte du disque (rayon ×1,12 : limbe) coupée par l'écran ; disque entier = π/4 de sa boîte.
export function shadedPixels(x, y, r, w, h){
  const R = r * 1.12, x0 = Math.max(0, x - R), y0 = Math.max(0, y - R), x1 = Math.min(w, x + R), y1 = Math.min(h, y + R);
  if (!(x1 > x0) || !(y1 > y0)) return 0;
  const a = (x1 - x0) * (y1 - y0), full = 4 * R * R; return a * (.785 + .215 * (1 - Math.min(1, a / full)));
}
export function scaleFor(area, budget){ return !(area > 0) || area <= budget ? 1 : Math.max(.3, Math.sqrt(budget / area)); }
// Régulateur pur : dt en ms. V10.10.1 : paliers fixes (la netteté ne respire plus) ; un cran de moins après 0,5 s de peine, un de plus après 4 s de calme,
// et jamais sous la moitié (mode économie d'énergie : 30 images/s imposées par iOS, baisser encore n'apporte rien).
export const LEVELS = Object.freeze([1, .8, .65, .5]);
export function createLoad(){ const g = {f: 1, ema: 16.7, t: 0, i: 0, calm: 0, up: 1e9, wait: 4000}; g.tick = dt => { if (!(dt > 0) || dt > 400) return g.f; g.ema += (Math.min(dt, 36) - g.ema) * .08; g.t += dt;   // V10.10.6 : un à-coup isolé ne baisse plus la qualité
  g.up += dt;
  if (g.t < 500) return g.f; g.calm = g.ema < FAST_MS ? g.calm + g.t : 0; g.t = 0; if (g.ema > SLOW_MS && g.i < LEVELS.length - 1){ if (g.up < 8000) g.wait = Math.min(g.wait * 2, 64000); g.up = 1e9; g.i++; } else if (g.calm >= g.wait && g.i > 0){ g.i--; g.calm = g.up = 0; } g.f = LEVELS[g.i]; return g.f; }; return g; }
export function createPhotoBudget(gl, {SP, tier = 1, search = globalThis.location?.search ?? '', guard = null, now = () => performance.now()} = {}){
  if (!v110Flag(search) || !gl || !SP || !SP.u || !SP.u.uC || !SP.u.uRes) return null;
  let P = null; const U = {}, slots = [], load = createLoad(), g = guard || createCrashGuard({canvas: gl.canvas});
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  try { P = gl.createProgram(); const a = sh(gl.VERTEX_SHADER, VS), b = sh(gl.FRAGMENT_SHADER, FS); gl.attachShader(P, a); gl.attachShader(P, b); gl.linkProgram(P); gl.deleteShader(a); gl.deleteShader(b);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P)); }
  catch (e){ console.warn('[PlanèteDot V10.10] budget photo indisponible', e && e.message); return null; }
  for (const n of ['uRect', 'uRes', 'uMax', 'uS', 'uPx', 'uSharp']) U[n] = gl.getUniformLocation(P, n);
  const CAD = globalThis.PDCadence || null;   // V10.10.5 : écran limité à 30 images/s
  const S = glState(gl), RS = new Float64Array(4), stats = {fresh: 0, reused: 0, direct: 0, pixels: 0, k: 1, load: 1, safe: g.level};
  let frame = NaN, seq = 0, baked = -1, used = 0, last = 0, big = 0, share = 1, fine = g.level > 1 ? 0 : 1;
  const cap = SP.cap || SP.u;
  const TA = v111Flag(search) && g.level < 2 && cap.uRk ? createPlanetResolve(gl, S) : null;   // V10.11 : netteté reconstruite
  const base = BUDGET[Math.max(0, Math.min(2, tier | 0))] * (g.level > 0 ? .55 : 1) * (TA ? .84 : 1);   // V10.11 : la netteté reconstruite permet de calculer moins de pixels
  // V10.10.3 : SP peut être découpé en plusieurs programmes (assets/photo-variants.js) : réglages communs par SP.set
  const set = SP.set || ((n, v) => { const p = S.prog; gl.useProgram(SP.p); gl.uniform1f(SP.u[n], v); gl.useProgram(p); });
  if (g.level > 1 && cap.uP109) set('uP109', 0);   // deux arrêts : finitions V10.9 du shader coupées aussi
  if (cap.uBk) set('uBk', -1);   // image réduite : relief et mip un peu plus doux, sans grain agrandi
  function slotFor(key){ let s = null, old = null;
    for (const x of slots){ if (x.key === key) return x; if (!old || x.seq < old.seq) old = x; }
    if (slots.length < SLOTS){ s = {key, seq: 0, fresh: -9, tex: gl.createTexture(), fb: gl.createFramebuffer(), tw: 0, th: 0, w: 0, h: 0, k: 1, x: 0, y: 0, r: 0, rx: 0, ry: 0, rw: 0, rh: 0, clip: false, al: 1, hist: null, m: new Float32Array(9), L: new Float32Array(3), ang: 0, tilt: 0, hi: 0, sel: -1, flash: 0, bad: false}; slots.push(s); }
    else { s = old; s.key = key; s.fresh = -9; TA?.free(s); } return s; }
  function size(s, w, h){ if (w <= s.tw && h <= s.th) return !s.bad;
    s.tw = Math.max(s.tw, Math.ceil(w / 128) * 128); s.th = Math.max(s.th, Math.ceil(h / 128) * 128);
    gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, s.tw, s.th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.tex, 0);
    s.bad = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE; return !s.bad; }
  // Écart maximal, en pixels, entre l'image gardée et la vue demandée (rotation de la caméra ou de l'astre).
  function turn(s, o, vw){ let d = 0; for (let i = 0; i < 9; i++){ const e = Math.abs(vw[i] - s.m[i]); if (e > d) d = e; }
    return (d + Math.abs((o.ang || 0) - s.ang) + Math.abs((o.tilt || 0) - s.tilt)) * o.r; }
  function light(s, L){ return Math.abs(L[0] - s.L[0]) + Math.abs(L[1] - s.L[1]) + Math.abs(L[2] - s.L[2]); }
  const descent = createPhotoDescent(gl, SP, S, {tier, load});
  // Appelée après l'écriture des uniformes de SP ; rend false si la planète est petite (tracé direct inchangé), 2 si une tuile de descente
  // vient d'être cuite avec ces uniformes (index.html les réécrit alors une fois).
  function draw(o, vw, time){
    if (gl.isContextLost() || !(o.r > 0)) return false;
    const W = gl.canvas.width, H = gl.canvas.height, area = shadedPixels(o.x, o.y, o.r, W, H);
    if (time !== frame){ const t = now(); if (last && !(descent && (descent.state === 'bake' || descent.state === 'mask'))) load.tick((t - last) * (CAD ? CAD.k : 1)); last = t; frame = time; seq++; share = Math.max(1, big); big = 0; stats.pixels = used; used = 0; stats.load = load.f; }
    if (descent && baked !== seq){ baked = seq; if (descent.step(o)){ globalThis.PDPerf?.note?.('descente ' + descent.state); g.touch(); return 2; } }   // une étape par image
    const fin = g.level > 1 || load.f < .7 ? 0 : 1; if (fin !== fine && cap.uP109){ fine = fin; set('uP109', fin); }   // V10.10.1 : finitions V10.9 coupées d'abord quand la carte peine
    if (area < DIRECT){ used += area; stats.direct++; return false; }
    g.touch();
    const s = slotFor(o.pd9 ? o.pd9.id : 'x' + o.seed), keep = seq - s.seq < 3; if (s.seq !== seq) big++; s.seq = seq;
    const q = o.r * (o.q || 1), asp = o.asp || 1, x0 = Math.max(0, Math.floor(o.x - q * asp)), y0 = Math.max(0, Math.floor(o.y - q)), x1 = Math.min(W, Math.ceil(o.x + q * asp)), y1 = Math.min(H, Math.ceil(o.y + q));
    if (x1 <= x0 || y1 <= y0) return true;
    const L = o.L || LZ, clip = x0 === 0 || y0 === 0 || x1 === W || y1 === H, move = Math.abs(o.x - s.x) + Math.abs(o.y - s.y) + Math.abs(o.r - s.r) * (clip ? 2 : 1);
    const every = (load.f <= .5 || g.level > 0 ? 3 : 2) - (CAD && CAD.locked ? 1 : 0), tv = turn(s, o, vw), busy = tv > (load.f < 1 ? 3 : 1.6) || move > (clip ? 2 : 24);
    const stale = seq - s.fresh >= every || busy || light(s, L) > .02 || Math.abs((o.alpha ?? 1) - s.al) > .004 || (o.hi || 0) !== s.hi || (o.sel ?? -1) !== s.sel || Math.abs((o.flash || 0) - s.flash) > .05 || s.bad;
    const pu = S.unit; gl.activeTexture(gl.TEXTURE0 + 3); const pt = S.tex2[3];
    if (stale){
      const left = Math.max(FLOOR, base * load.f / share), k = scaleFor(area, left);   // plusieurs grandes planètes : parts égales du plafond, stables d'une image à l'autre
      const w = Math.max(8, Math.ceil((x1 - x0) * k)), h = Math.max(8, Math.ceil((y1 - y0) * k)), fb = S.draw, kx = w / (x1 - x0), ky = h / (y1 - y0);
      if (!size(s, w, h)){ gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.bindTexture(gl.TEXTURE_2D, pt); gl.activeTexture(gl.TEXTURE0 + pu); return false; }
      gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb);
      gl.viewport(0, 0, s.tw, s.th); if (gl.invalidateFramebuffer) gl.invalidateFramebuffer(gl.FRAMEBUFFER, INV);   // tuiles : rien à relire
      gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); RS[0] = kx; RS[1] = ky; const ja = TA && TA.ok ? TA.next() : ZERO;
      // Coins hors du quad (halo rond) : effacés, puis tout est écrit par le quad de SP recadré (mêmes unités, à l'échelle k).
      gl.enable(gl.SCISSOR_TEST); const c0 = S.cc[0], c1 = S.cc[1], c2 = S.cc[2], c3 = S.cc[3]; gl.scissor(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.clearColor(c0, c1, c2, c3); gl.disable(gl.SCISSOR_TEST);
      const u = SP.u; gl.uniform2f(u.uRes, w, h); gl.uniform2f(u.uC, (o.x - x0) * kx + ja[0], (o.y - y0) * ky + ja[1]); gl.uniform1f(u.uR, o.r * kx); if (TA && u.uRk) gl.uniform1f(u.uRk, Math.min(1.3, 1.7 / kx - 1));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uC, o.x, o.y); gl.uniform1f(u.uR, o.r); if (TA && u.uRk) gl.uniform1f(u.uRk, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND);
      s.w = w; s.h = h; if (TA && TA.ok) TA.run(s, o, vw, x0, y0, x1 - x0, y1 - y0, kx, ky, keep, o.play > .01 ? .3 : busy ? .2 : .14);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); s.fresh = seq; s.k = kx; s.x = o.x; s.y = o.y; s.r = o.r; s.rx = x0; s.ry = y0; s.rw = x1 - x0; s.rh = y1 - y0; s.al = o.alpha ?? 1; s.m.set(vw); s.L[0] = L[0]; s.L[1] = L[1]; s.L[2] = L[2];
      s.ang = o.ang || 0; s.tilt = o.tilt || 0; s.hi = o.hi || 0; s.sel = o.sel ?? -1; s.flash = o.flash || 0; used += area * kx * ky; stats.fresh++; stats.k = kx;
    } else stats.reused++;
    const z = o.r / s.r;
    gl.useProgram(P); const hs = TA && TA.ok && s.hist && s.hist.valid ? s.hist : null, tw = hs ? hs.tw : s.tw, th = hs ? hs.th : s.th; gl.bindTexture(gl.TEXTURE_2D, hs ? hs.t[hs.i] : s.tex); gl.uniform1i(U.uS, 3); gl.uniform2f(U.uRes, W, H); gl.uniform2f(U.uMax, (hs ? hs.w : s.w) / tw, (hs ? hs.h : s.h) / th); gl.uniform2f(U.uPx, 1 / tw, 1 / th);
    gl.uniform1f(U.uSharp, hs ? .45 : s.k < .98 ? Math.min(.7, (1 - s.k) * 1.4) : 0); gl.uniform4f(U.uRect, o.x + (s.rx - s.x) * z, o.y + (s.ry - s.y) * z, s.rw * z, s.rh * z);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindTexture(gl.TEXTURE_2D, pt); gl.activeTexture(gl.TEXTURE0 + pu); gl.useProgram(SP.p); return true;
  }
  const LZ = [0, 0, 1], ZERO = [0, 0], INV = [gl.COLOR_ATTACHMENT0];
  // Rayon réellement calculé, en pixels de l'image réduite (choix du morceau du rendu, avant l'écriture des uniformes)
  function radius(o){ const a = shadedPixels(o.x, o.y, o.r, gl.canvas.width, gl.canvas.height); return a < DIRECT ? o.r : o.r * scaleFor(a, Math.max(FLOOR, base * load.f / share)); }
  return {draw, radius, stats, descent, guard: g, get budget(){ return base * load.f; }, bytes: () => slots.reduce((a, s) => a + s.tw * s.th * 4 + (TA ? TA.bytes(s) : 0), 0),
    dispose(){ TA?.dispose(); for (const s of slots){ TA?.free(s); gl.deleteTexture(s.tex); gl.deleteFramebuffer(s.fb); } slots.length = 0; if (cap.uBk && !gl.isContextLost()) set('uBk', 0); gl.deleteProgram(P); descent?.dispose(); g.dispose(); }};
}
