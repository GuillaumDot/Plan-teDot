// Perf V10 · miroir de l'état GL (aucun getParameter / isEnabled bloquant par image).
// Safari (processus GPU) et Chrome répondent à getParameter par un aller-retour synchrone qui attend la carte : ~6 ms par image
// dans la passe V10, getVertexAttrib ~6 ms en plongée (mesure Chromium SwiftShader, CPU ×4, pas un iPhone). Le miroir est tenu à jour par les fonctions qui changent
// l'état ; getParameter et isEnabled répondent depuis le miroir pour les valeurs suivies, et vont à la carte pour le reste.
// Installé seulement par le moteur V10 (?world10=1) : sans drapeau, rien ne change pour V9. Aucune allocation, sauf les tableaux
// rendus par getParameter (VIEWPORT…), copiés comme le fait le navigateur ; le code par image lit directement S.vp, S.mask…
const UNITS = 32;
export function glState(gl){
  if (gl.__pdState) return gl.__pdState;
  const O = {}, G = gl, T2 = G.TEXTURE_2D, TC = G.TEXTURE_CUBE_MAP, T3 = G.TEXTURE_3D, TA = G.TEXTURE_2D_ARRAY;
  for (const k of ['getParameter', 'isEnabled', 'bindFramebuffer', 'bindRenderbuffer', 'useProgram', 'bindVertexArray', 'bindBuffer', 'bindBufferBase', 'bindBufferRange', 'activeTexture', 'bindTexture',
    'bindSampler', 'viewport', 'scissor', 'colorMask', 'depthMask', 'clearColor', 'clearDepth', 'depthFunc', 'blendFunc', 'blendFuncSeparate', 'blendEquation', 'blendEquationSeparate', 'frontFace', 'cullFace',
    'enable', 'disable', 'deleteFramebuffer', 'deleteRenderbuffer', 'deleteVertexArray', 'deleteBuffer', 'deleteTexture', 'deleteSampler', 'getVertexAttrib', 'vertexAttrib1f', 'vertexAttrib2f', 'vertexAttrib3f', 'vertexAttrib4f', 'vertexAttrib1fv', 'vertexAttrib2fv',
    'vertexAttrib3fv', 'vertexAttrib4fv', 'vertexAttribI4i', 'vertexAttribI4ui', 'vertexAttribI4iv', 'vertexAttribI4uiv']) O[k] = G[k];
  const S = {draw: null, read: null, rb: null, prog: null, vao: null, ab: null, ub: null, unit: 0, vp: new Int32Array(4), sc: new Int32Array(4), mask: [true, true, true, true], depthMask: true,
    cc: new Float32Array(4), cd: 1, depthFunc: G.LESS, blend: new Uint32Array(6), front: G.CCW, cullMode: G.BACK, caps: Object.create(null), tex2: new Array(UNITS).fill(null), texC: new Array(UNITS).fill(null),
    tex3: new Array(UNITS).fill(null), texA: new Array(UNITS).fill(null), smp: new Array(UNITS).fill(null), live: true, O};
  const NA = Math.min(32, O.getParameter.call(G, G.MAX_VERTEX_ATTRIBS) || 16), VA = new Float32Array(NA * 4), VK = new Uint8Array(NA);   // valeurs génériques des attributs (vertexAttrib*f)
  const CAPS = [G.DEPTH_TEST, G.BLEND, G.SCISSOR_TEST, G.CULL_FACE, G.STENCIL_TEST, G.RASTERIZER_DISCARD, G.POLYGON_OFFSET_FILL, G.SAMPLE_ALPHA_TO_COVERAGE, G.SAMPLE_COVERAGE, G.DITHER];
  function capture(){
    const q = p => O.getParameter.call(G, p);
    S.draw = q(G.DRAW_FRAMEBUFFER_BINDING); S.read = q(G.READ_FRAMEBUFFER_BINDING); S.rb = q(G.RENDERBUFFER_BINDING); S.prog = q(G.CURRENT_PROGRAM); S.vao = q(G.VERTEX_ARRAY_BINDING);
    S.ab = q(G.ARRAY_BUFFER_BINDING); S.ub = q(G.UNIFORM_BUFFER_BINDING); S.vp.set(q(G.VIEWPORT)); S.sc.set(q(G.SCISSOR_BOX)); const m = q(G.COLOR_WRITEMASK); for (let i = 0; i < 4; i++) S.mask[i] = m[i];
    S.depthMask = q(G.DEPTH_WRITEMASK); S.cc.set(q(G.COLOR_CLEAR_VALUE)); S.cd = q(G.DEPTH_CLEAR_VALUE); S.depthFunc = q(G.DEPTH_FUNC); S.front = q(G.FRONT_FACE); S.cullMode = q(G.CULL_FACE_MODE);
    const b = [G.BLEND_SRC_RGB, G.BLEND_DST_RGB, G.BLEND_SRC_ALPHA, G.BLEND_DST_ALPHA, G.BLEND_EQUATION_RGB, G.BLEND_EQUATION_ALPHA]; for (let i = 0; i < 6; i++) S.blend[i] = q(b[i]);
    for (const c of CAPS) S.caps[c] = O.isEnabled.call(G, c);
    const at = q(G.ACTIVE_TEXTURE), n = Math.min(UNITS, q(G.MAX_COMBINED_TEXTURE_IMAGE_UNITS) || 16);
    for (let i = 0; i < n; i++){ O.activeTexture.call(G, G.TEXTURE0 + i); S.tex2[i] = q(G.TEXTURE_BINDING_2D); S.texC[i] = q(G.TEXTURE_BINDING_CUBE_MAP); S.tex3[i] = q(G.TEXTURE_BINDING_3D); S.texA[i] = q(G.TEXTURE_BINDING_2D_ARRAY); S.smp[i] = q(G.SAMPLER_BINDING); }
    O.activeTexture.call(G, at); S.unit = at - G.TEXTURE0; S.live = !G.isContextLost();
    for (let i = 0; i < NA; i++){ const v = O.getVertexAttrib.call(G, i, G.CURRENT_VERTEX_ATTRIB); VK[i] = v instanceof Float32Array ? 1 : 0; if (VK[i]) VA.set(v, i * 4); }
  }
  capture();
  G.bindFramebuffer = function(t, f){ if (t === G.FRAMEBUFFER){ S.draw = S.read = f; } else if (t === G.DRAW_FRAMEBUFFER) S.draw = f; else if (t === G.READ_FRAMEBUFFER) S.read = f; return O.bindFramebuffer.call(G, t, f); };
  G.bindRenderbuffer = function(t, r){ S.rb = r; return O.bindRenderbuffer.call(G, t, r); };
  G.useProgram = function(p){ S.prog = p; return O.useProgram.call(G, p); };
  G.bindVertexArray = function(v){ S.vao = v; return O.bindVertexArray.call(G, v); };
  G.bindBuffer = function(t, b){ if (t === G.ARRAY_BUFFER) S.ab = b; else if (t === G.UNIFORM_BUFFER) S.ub = b; return O.bindBuffer.call(G, t, b); };
  G.bindBufferBase = function(t, i, b){ if (t === G.UNIFORM_BUFFER) S.ub = b; return O.bindBufferBase.call(G, t, i, b); };
  G.bindBufferRange = function(t, i, b, o, s){ if (t === G.UNIFORM_BUFFER) S.ub = b; return O.bindBufferRange.call(G, t, i, b, o, s); };
  G.activeTexture = function(u){ S.unit = u - G.TEXTURE0; return O.activeTexture.call(G, u); };
  G.bindTexture = function(t, x){ const u = S.unit; if (t === T2) S.tex2[u] = x; else if (t === TC) S.texC[u] = x; else if (t === T3) S.tex3[u] = x; else if (t === TA) S.texA[u] = x; return O.bindTexture.call(G, t, x); };
  G.bindSampler = function(u, s){ S.smp[u] = s; return O.bindSampler.call(G, u, s); };
  G.viewport = function(x, y, w, h){ const v = S.vp; v[0] = x; v[1] = y; v[2] = w; v[3] = h; return O.viewport.call(G, x, y, w, h); };
  G.scissor = function(x, y, w, h){ const v = S.sc; v[0] = x; v[1] = y; v[2] = w; v[3] = h; return O.scissor.call(G, x, y, w, h); };
  G.colorMask = function(r, g, b, a){ const m = S.mask; m[0] = !!r; m[1] = !!g; m[2] = !!b; m[3] = !!a; return O.colorMask.call(G, r, g, b, a); };
  G.depthMask = function(f){ S.depthMask = !!f; return O.depthMask.call(G, f); };
  G.clearColor = function(r, g, b, a){ const c = S.cc; c[0] = r; c[1] = g; c[2] = b; c[3] = a; return O.clearColor.call(G, r, g, b, a); };
  G.clearDepth = function(d){ S.cd = Math.max(0, Math.min(1, d)); return O.clearDepth.call(G, d); };
  G.depthFunc = function(f){ S.depthFunc = f; return O.depthFunc.call(G, f); };
  G.blendFunc = function(s, d){ const b = S.blend; b[0] = b[2] = s; b[1] = b[3] = d; return O.blendFunc.call(G, s, d); };
  G.blendFuncSeparate = function(s, d, sa, da){ const b = S.blend; b[0] = s; b[1] = d; b[2] = sa; b[3] = da; return O.blendFuncSeparate.call(G, s, d, sa, da); };
  G.blendEquation = function(e){ S.blend[4] = S.blend[5] = e; return O.blendEquation.call(G, e); };
  G.blendEquationSeparate = function(e, ea){ S.blend[4] = e; S.blend[5] = ea; return O.blendEquationSeparate.call(G, e, ea); };
  G.frontFace = function(f){ S.front = f; return O.frontFace.call(G, f); };
  G.cullFace = function(f){ S.cullMode = f; return O.cullFace.call(G, f); };
  G.enable = function(c){ if (c in S.caps) S.caps[c] = true; return O.enable.call(G, c); };
  G.disable = function(c){ if (c in S.caps) S.caps[c] = false; return O.disable.call(G, c); };
  const va = (i, x, y, z, w) => { if (i >= 0 && i < NA){ const o = i * 4; VA[o] = x; VA[o + 1] = y; VA[o + 2] = z; VA[o + 3] = w; VK[i] = 1; } };
  G.vertexAttrib1f = function(i, x){ va(i, x, 0, 0, 1); return O.vertexAttrib1f.call(G, i, x); }; G.vertexAttrib2f = function(i, x, y){ va(i, x, y, 0, 1); return O.vertexAttrib2f.call(G, i, x, y); };
  G.vertexAttrib3f = function(i, x, y, z){ va(i, x, y, z, 1); return O.vertexAttrib3f.call(G, i, x, y, z); }; G.vertexAttrib4f = function(i, x, y, z, w){ va(i, x, y, z, w); return O.vertexAttrib4f.call(G, i, x, y, z, w); };
  G.vertexAttrib1fv = function(i, v){ va(i, v[0], 0, 0, 1); return O.vertexAttrib1fv.call(G, i, v); }; G.vertexAttrib2fv = function(i, v){ va(i, v[0], v[1], 0, 1); return O.vertexAttrib2fv.call(G, i, v); };
  G.vertexAttrib3fv = function(i, v){ va(i, v[0], v[1], v[2], 1); return O.vertexAttrib3fv.call(G, i, v); }; G.vertexAttrib4fv = function(i, v){ va(i, v[0], v[1], v[2], v[3]); return O.vertexAttrib4fv.call(G, i, v); };
  for (const k of ['vertexAttribI4i', 'vertexAttribI4ui', 'vertexAttribI4iv', 'vertexAttribI4uiv']) G[k] = function(i, a, b, c, d){ if (i >= 0 && i < NA) VK[i] = 0; return O[k].call(G, i, a, b, c, d); };   // entiers : on laisse la carte répondre
  G.getVertexAttrib = function(i, p){ if (S.live && p === G.CURRENT_VERTEX_ATTRIB && i >= 0 && i < NA && VK[i]){ const o = i * 4; const c = new Float32Array(4); c[0] = VA[o]; c[1] = VA[o + 1]; c[2] = VA[o + 2]; c[3] = VA[o + 3]; return c; } return O.getVertexAttrib.call(G, i, p); };
  const drop = (a, x) => { for (let i = 0; i < UNITS; i++) if (a[i] === x) a[i] = null; };
  G.deleteFramebuffer = function(f){ if (f){ if (S.draw === f) S.draw = null; if (S.read === f) S.read = null; } return O.deleteFramebuffer.call(G, f); };
  G.deleteRenderbuffer = function(r){ if (r && S.rb === r) S.rb = null; return O.deleteRenderbuffer.call(G, r); };
  G.deleteVertexArray = function(v){ if (v && S.vao === v) S.vao = null; return O.deleteVertexArray.call(G, v); };
  G.deleteBuffer = function(b){ if (b){ if (S.ab === b) S.ab = null; if (S.ub === b) S.ub = null; } return O.deleteBuffer.call(G, b); };
  G.deleteTexture = function(x){ if (x){ drop(S.tex2, x); drop(S.texC, x); drop(S.tex3, x); drop(S.texA, x); } return O.deleteTexture.call(G, x); };
  G.deleteSampler = function(s){ if (s) drop(S.smp, s); return O.deleteSampler.call(G, s); };
  const P = Object.create(null), arr = (a, n) => { const c = new a.constructor(n); for (let i = 0; i < n; i++) c[i] = a[i]; return c; };
  P[G.DRAW_FRAMEBUFFER_BINDING] = () => S.draw; P[G.READ_FRAMEBUFFER_BINDING] = () => S.read; P[G.RENDERBUFFER_BINDING] = () => S.rb; P[G.CURRENT_PROGRAM] = () => S.prog;
  P[G.VERTEX_ARRAY_BINDING] = () => S.vao; P[G.ARRAY_BUFFER_BINDING] = () => S.ab; P[G.UNIFORM_BUFFER_BINDING] = () => S.ub; P[G.ACTIVE_TEXTURE] = () => G.TEXTURE0 + S.unit;
  P[G.TEXTURE_BINDING_2D] = () => S.tex2[S.unit]; P[G.TEXTURE_BINDING_CUBE_MAP] = () => S.texC[S.unit]; P[G.TEXTURE_BINDING_3D] = () => S.tex3[S.unit]; P[G.TEXTURE_BINDING_2D_ARRAY] = () => S.texA[S.unit];
  P[G.SAMPLER_BINDING] = () => S.smp[S.unit]; P[G.VIEWPORT] = () => arr(S.vp, 4); P[G.SCISSOR_BOX] = () => arr(S.sc, 4); P[G.COLOR_WRITEMASK] = () => S.mask.slice(); P[G.DEPTH_WRITEMASK] = () => S.depthMask;
  P[G.COLOR_CLEAR_VALUE] = () => arr(S.cc, 4); P[G.DEPTH_CLEAR_VALUE] = () => S.cd; P[G.DEPTH_FUNC] = () => S.depthFunc; P[G.FRONT_FACE] = () => S.front; P[G.CULL_FACE_MODE] = () => S.cullMode;
  P[G.BLEND_SRC_RGB] = () => S.blend[0]; P[G.BLEND_DST_RGB] = () => S.blend[1]; P[G.BLEND_SRC_ALPHA] = () => S.blend[2]; P[G.BLEND_DST_ALPHA] = () => S.blend[3]; P[G.BLEND_EQUATION_RGB] = () => S.blend[4]; P[G.BLEND_EQUATION_ALPHA] = () => S.blend[5];
  G.getParameter = function(p){ const f = S.live ? P[p] : undefined; return f ? f() : O.getParameter.call(G, p); };
  G.isEnabled = function(c){ const v = S.live ? S.caps[c] : undefined; return v === undefined ? O.isEnabled.call(G, c) : v; };
  // Contexte perdu : réponses de la carte ; contexte rendu : l'état repart des valeurs par défaut, on le relit une fois.
  try { G.canvas.addEventListener('webglcontextlost', () => { S.live = false; }); G.canvas.addEventListener('webglcontextrestored', () => { capture(); }); } catch (_){}
  // Essais : compare le miroir à la carte (allocations permises ici seulement).
  S.verify = () => { const bad = []; if (!S.live) return bad;
    for (const k in P){ const p = +k, a = P[k](), b = O.getParameter.call(G, p); const eq = (a && typeof a === 'object' && 'length' in a) ? a.length === b.length && Array.prototype.every.call(a, (x, i) => x === b[i]) : a === b; if (!eq) bad.push('0x' + p.toString(16)); }
    for (const c of CAPS) if (S.caps[c] !== O.isEnabled.call(G, c)) bad.push('cap 0x' + c.toString(16));
    for (let i = 0; i < NA; i++) if (VK[i]){ const b = O.getVertexAttrib.call(G, i, G.CURRENT_VERTEX_ATTRIB); for (let j = 0; j < 4; j++) if (b[j] !== VA[i * 4 + j]){ bad.push('attrib ' + i); break; } }
    return bad; };
  Object.defineProperty(G, '__pdState', {value: S, configurable: true});
  return S;
}
