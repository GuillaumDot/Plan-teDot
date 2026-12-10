// PlanèteDot V10.5 · Lot A · anneaux planétaires 3D du gros plan V10 (Dot, idée de Dot Visuels, 10/12/2026).
// Seulement sous ?world10=1&cosmic=1 ; retours arrière : ?cpack105=0 (tout le lot V10.5), ?cpackRings=0 (anneaux seuls), ?cpack=0.
// Une passe après le compositeur (scene-bridge), sur l'image de l'hôte : un seul quad préalloué (2 triangles par gl_VertexID, VAO
// vide), autour de la planète à l'écran. Le fragment intersecte le rayon de vue (projection orthographique de l'hôte, z proche > 0)
// avec le plan de l'anneau : la moitié arrière est cachée par le disque, la moitié avant passe devant. Ombre analytique de la planète
// sur l'anneau (pénombre 0,03 R), partie à l'ombre plafonnée sous #5B. Textures : atmosphere/dust_07.png (bandes radiales, palier 0+)
// et detail-masks-v09/ringdust.png (grain polaire fin, paliers 1–2), chargées hors rendu, avec repli 1×1 (jamais d'erreur).
// draw() n'alloue rien : tampons Float32Array réservés, état GL lu dans le miroir gl-state et remis à l'identique.
import {glState} from './gl-state.mjs';
import {trackResource} from './resource-registry.mjs';
export const RING_FILES = Object.freeze(['assets/cosmic/world/atmosphere/dust_07.png', 'assets/cosmic/world/detail-masks-v09/ringdust.png']);
export const RING_INNER = 1.35, RING_OUTER = 2.25, RING_TILT = Object.freeze([18, 26]);
export const SHADOW_CAP = 0x5B / 255;   // plafond de ce qui n'est pas éclairé par le soleil (sRGB à l'écran)
export function ringFlags(search){
  let q; try { q = new URLSearchParams(search || ''); } catch (_){ q = new URLSearchParams(); }
  const on = q.get('world10') === '1' && q.get('cosmic') === '1' && q.get('cpack') !== '0' && q.get('cpack105') !== '0' && q.get('cpackRings') !== '0';
  return {on};
}
// Types de l'appli : 2 = Géante gazeuse (anneau toujours) ; sinon anneau seulement si le corps V9 en porte un (body.rk / body.ringK).
export function ringRadii(appType, body, out){
  const rk = body && (body.ringK || body.rk);
  if (rk && rk[1] > rk[0] && rk[0] > 0){ out[0] = Math.max(1.15, Math.min(RING_INNER, rk[0])); out[1] = Math.max(out[0] + .12, Math.min(RING_OUTER, rk[1])); return true; }
  if (appType === 2){ out[0] = RING_INNER; out[1] = RING_OUTER; return true; }
  return false;
}
// Inclinaison 18°–26° fixée par la graine (une planète garde son anneau).
export function ringTilt(seed){ const x = Math.sin((Number(seed) || 0) * 12.9898 + 78.233) * 43758.5453; return (RING_TILT[0] + (RING_TILT[1] - RING_TILT[0]) * (x - Math.floor(x))) * Math.PI / 180; }
// Normale du plan de l'anneau en repère de vue. Corps V9 avec anneau (roll, ringS) : même normale que V9. Sinon : axe de rotation
// de la planète (basis[1], plan équatorial, stable quand elle tourne) incliné de la graine vers la caméra (jamais vu par la tranche).
export function ringNormal(body, basis, seed, out){
  if (body && body.rk && Number.isFinite(body.roll) && Number.isFinite(body.ringS)){
    const s = Math.max(.06, Math.min(1, body.ringS)), v = Math.sqrt(Math.max(0, 1 - s * s));
    out[0] = Math.sin(body.roll) * v; out[1] = Math.cos(body.roll) * v; out[2] = s; return out;
  }
  const y = basis[1], t = ringTilt(seed);
  let px = -y[2] * y[0], py = -y[2] * y[1], pz = 1 - y[2] * y[2]; const l = Math.hypot(px, py, pz);
  if (l < 1e-4){ px = 0; py = 0; pz = 1; } else { px /= l; py /= l; pz /= l; }
  let nx = y[0] * Math.cos(t) + px * Math.sin(t), ny = y[1] * Math.cos(t) + py * Math.sin(t), nz = y[2] * Math.cos(t) + pz * Math.sin(t);
  if (nz < 0){ nx = -nx; ny = -ny; nz = -nz; }
  const k = Math.hypot(nx, ny, nz) || 1; out[0] = nx / k; out[1] = ny / k; out[2] = nz / k; return out;
}
const VS = '#version 300 es\nuniform vec4 uRect;uniform float uOuter;out vec2 p;void main(){vec2 c=vec2(float(gl_VertexID%2),float(gl_VertexID/2));p=(c*2.-1.)*uOuter;gl_Position=vec4(mix(uRect.xy,uRect.zw,c),0.,1.);}';
const FS = '#version 300 es\nprecision mediump float;in vec2 p;uniform sampler2D uBands;uniform sampler2D uGrain;uniform vec3 uN;uniform vec3 uL;uniform vec4 uK;uniform vec3 uTint;uniform vec4 uAud;out vec4 o;\n' +
  // uK=(rayon intérieur, extérieur, grain 0|1, opacité) ; uAud (V10.6, Dot Son & Com) = (basses, médiums, aigus, kick), nul sans V10.6

  'void main(){if(abs(uN.z)<.02)discard;float z=-(p.x*uN.x+p.y*uN.y)/uN.z;vec3 P=vec3(p,z);float r=length(P),d=length(p);' +
  'if(r<uK.x||r>uK.y||(d<1.&&z<0.))discard;' +
  'float t=(r-uK.x)/(uK.y-uK.x);vec3 e1=normalize(abs(uN.y)<.9?cross(uN,vec3(0.,1.,0.)):cross(uN,vec3(1.,0.,0.))),e2=cross(uN,e1);float ang=atan(dot(P,e2),dot(P,e1))*.15915494+.5;' +
  'vec2 b=texture(uBands,vec2(.04+.92*t,.37+.01*ang)).rg;float dens=(.6+.4*b.r)*(.5+.5*b.g);' +
  'dens*=1.-.85*(smoothstep(.58,.61,t)*(1.-smoothstep(.64,.67,t)));dens*=smoothstep(0.,.06,t)*(1.-smoothstep(.9,1.,t));' +
  'dens*=1.+.12*uAud.x*sin(t*22.-uAud.y*4.);float grain=0.;' +   // onde radiale sur les basses
  'if(uK.z>.5){grain=texture(uGrain,vec2(t*4.,ang*24.)).r;dens*=.7+.6*grain;}' +
  'float pl=dot(P,uL),q=length(P-uL*pl),lit=pl<0.?smoothstep(.97,1.03,q):1.;' +
  'float sun=.55+.45*abs(dot(uN,uL));vec3 c=uTint*sun*(.75+.5*b.g);' +
  'c*=1.+lit*(.14*uAud.z*grain+.08*uAud.w);' +   // grain qui scintille côté soleil seulement (aigus, kick) ; l'ombre (sh) reste sous #5B

  'vec3 sh=min(uTint*.12,vec3(' + SHADOW_CAP.toFixed(4) + '));c=mix(sh,c,lit);' +
  'float a=clamp(dens*uK.w,0.,1.);if(a<.004)discard;o=vec4(min(c,vec3(1.)),a);}';
const DEFAULT_TINT = Object.freeze([.86, .78, .64]);
export function createPlanetRing(gl, {search = '', fetcher = (u, o) => fetch(u, o)} = {}){
  const flags = ringFlags(search);
  if (!flags.on || !gl || typeof gl.createShader !== 'function' || typeof gl.createVertexArray !== 'function') return null;
  const S = glState(gl), shaders = [];
  let program = null, vao = null, closed = false, loaded = null, draws = 0;
  const tex = [null, null], ready = [false, false];
  const AUD = new Float32Array(4), rect = new Float32Array(4), N = new Float32Array(3), L = new Float32Array(3), K = new Float32Array(4), radii = new Float32Array(2), tint = new Float32Array(3);
  const old = {prog: null, vao: null, unit: 0, t0: null, t1: null, s0: null, s1: null, blend: new Uint32Array(6), caps: new Uint8Array(4)};
  const CAPS = [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.STENCIL_TEST];
  function compile(type, src){ const s = gl.createShader(type); if (!s) throw Error('ring shader'); shaders.push(s); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s) || 'ring shader'); return s; }
  function texture1x1(v){
    const t = gl.createTexture(); if (!t) throw Error('ring texture');
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([v, v, v, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t;
  }
  const prevUnit = S.unit, prevTex = S.tex2 ? S.tex2[S.unit] : null;
  try {
    program = gl.createProgram(); vao = gl.createVertexArray(); if (!program || !vao) throw Error('ring allocation');
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) || 'ring link');
    gl.activeTexture(gl.TEXTURE0); tex[0] = texture1x1(170); tex[1] = texture1x1(128);
  } catch (e){
    if (program) gl.deleteProgram(program); if (vao) gl.deleteVertexArray(vao); for (const t of tex) if (t) gl.deleteTexture(t);
    console.warn('[PlanèteDot V10.5] anneaux indisponibles :', e?.message || e); return null;
  } finally { for (const s of shaders) gl.deleteShader(s); gl.bindTexture(gl.TEXTURE_2D, prevTex); gl.activeTexture(gl.TEXTURE0 + prevUnit); }
  const U = {}; for (const n of ['uRect', 'uOuter', 'uBands', 'uGrain', 'uN', 'uL', 'uK', 'uTint', 'uAud']) U[n] = gl.getUniformLocation(program, n);
  async function decode(blob){
    if (typeof createImageBitmap === 'function') return createImageBitmap(blob, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'});
    const url = URL.createObjectURL(blob);
    try { return await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(Error('ring decode')); i.src = url; }); } finally { URL.revokeObjectURL(url); }
  }
  async function loadOne(k){
    const path = RING_FILES[k];
    try {
      const res = await fetcher(new URL('../../../' + path, import.meta.url));
      if (!res.ok){ trackResource(path, 'failed'); return false; }
      const blob = await res.blob(); trackResource(path, 'ready', blob.size);
      const bmp = await decode(blob); if (closed || gl.isContextLost()){ bmp.close?.(); return false; }
      const t = gl.createTexture(); if (!t){ bmp.close?.(); return false; }
      const unit = S.unit, prev = S.tex2 ? S.tex2[0] : null;
      try {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, k ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      } finally { bmp.close?.(); gl.bindTexture(gl.TEXTURE_2D, prev); gl.activeTexture(gl.TEXTURE0 + unit); }
      gl.deleteTexture(tex[k]); tex[k] = t; ready[k] = true; return true;
    } catch (e){ trackResource(path, 'failed'); console.warn('[PlanèteDot V10.5] anneau ' + path + ' :', e?.message || e); return false; }
  }
  // Hors rendu (écran de chargement ou premier anneau visible) ; un échec garde le repli 1×1.
  function load(){ if (!loaded) loaded = Promise.all([loadOne(0), loadOne(1)]).then(r => r.filter(Boolean).length); return loaded; }
  return {
    preload: load, get ready(){ return ready[0]; }, get draws(){ return draws; },
    // V10.6 : données de l'ombre de l'anneau sur la planète, en repère objet (objet_i = basis[i] · vue), mêmes conditions que draw().
    // out = Float32Array(6) (normale xyz, actif, rayon intérieur, extérieur) ; aucune allocation.
    shadow({body, basis, appType, seed, dive = 0}, out){
      out[3] = 0; if (closed || dive > .001 || !body || !(body.r > 4) || !basis || !ringRadii(appType, body, radii)) return false;
      ringNormal(body, basis, seed, N);
      for (let i = 0; i < 3; i++){ const b = basis[i]; out[i] = b[0] * N[0] + b[1] * N[1] + b[2] * N[2]; }
      out[3] = 1; out[4] = radii[0]; out[5] = radii[1]; return true;
    },
    get bytes(){ return (ready[0] ? 256 * 256 * 4 * 4 / 3 : 4) + (ready[1] ? 128 * 128 * 4 * 4 / 3 : 4) | 0; },
    // body : corps V9 de l'appli (x, y, r en px, rk/roll/ringS, rc) ; basis : repère de vue de la planète ; viewLight : soleil en repère de vue.
    draw({body, basis, viewLight, appType, seed, width, height, tier = 2, dive = 0, aud = null, reduced = false}){
      if (closed || gl.isContextLost() || dive > .001 || !body || !(body.r > 4) || !(width > 0) || !(height > 0)) return false;
      if (!ringRadii(appType, body, radii)) return false;
      if (!loaded) void load();
      const outer = radii[1], R = body.r * outer;
      rect[0] = 2 * (body.x - R) / width - 1; rect[1] = 1 - 2 * (body.y + R) / height; rect[2] = 2 * (body.x + R) / width - 1; rect[3] = 1 - 2 * (body.y - R) / height;
      ringNormal(body, basis, seed, N);
      const lx = viewLight[0], ly = viewLight[1], lz = viewLight[2], ll = Math.hypot(lx, ly, lz) || 1; L[0] = lx / ll; L[1] = ly / ll; L[2] = lz / ll;
      AUD[0] = aud ? aud[0] : 0; AUD[1] = aud ? aud[1] : 0; AUD[2] = aud ? aud[2] : 0; AUD[3] = aud && !reduced ? aud[4] : 0;   // uAudA.xyz + kick (0 en « réduire les animations »)
      K[0] = radii[0]; K[1] = outer; K[2] = tier >= 1 && ready[1] ? 1 : 0; K[3] = .95;
      const rc = body.rc && body.rc.length === 3 && body.rk ? body.rc : DEFAULT_TINT; tint[0] = rc[0]; tint[1] = rc[1]; tint[2] = rc[2];
      old.prog = S.prog; old.vao = S.vao; old.unit = S.unit; old.t0 = S.tex2[0]; old.t1 = S.tex2[1]; old.s0 = S.smp ? S.smp[0] : null; old.s1 = S.smp ? S.smp[1] : null; old.blend.set(S.blend);
      for (let i = 0; i < CAPS.length; i++) old.caps[i] = S.caps[CAPS[i]] ? 1 : 0;
      try {
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(program); gl.bindVertexArray(vao);
        gl.activeTexture(gl.TEXTURE0); gl.bindSampler(0, null); gl.bindTexture(gl.TEXTURE_2D, tex[0]);
        gl.activeTexture(gl.TEXTURE1); gl.bindSampler(1, null); gl.bindTexture(gl.TEXTURE_2D, tex[1]);
        gl.uniform1i(U.uBands, 0); gl.uniform1i(U.uGrain, 1); gl.uniform4fv(U.uRect, rect); gl.uniform1f(U.uOuter, outer);
        gl.uniform3fv(U.uN, N); gl.uniform3fv(U.uL, L); gl.uniform4fv(U.uK, K); gl.uniform3fv(U.uTint, tint); gl.uniform4fv(U.uAud, AUD);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); draws++;
        return true;
      } finally {
        const b = old.blend;
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, old.t1); gl.bindSampler(1, old.s1);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, old.t0); gl.bindSampler(0, old.s0); gl.activeTexture(gl.TEXTURE0 + old.unit);
        gl.useProgram(old.prog); gl.bindVertexArray(old.vao);
        gl.blendFuncSeparate(b[0], b[1], b[2], b[3]); gl.blendEquationSeparate(b[4], b[5]);
        for (let i = 0; i < CAPS.length; i++){ if (old.caps[i]) gl.enable(CAPS[i]); else gl.disable(CAPS[i]); }
      }
    },
    dispose(){ if (closed) return; closed = true; gl.deleteProgram(program); gl.deleteVertexArray(vao); for (const t of tex) if (t) gl.deleteTexture(t); }
  };
}
