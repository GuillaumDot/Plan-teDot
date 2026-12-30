/* PlanèteDot V10.10.3 · le grand rendu photo des planètes, découpé. Avant : un seul programme pour les 12 types de planète, les étoiles, les
   zones et les villes ; sa préparation demandait près de 1 Go d'un coup et l'iPhone fermait la carte graphique au démarrage.
   Maintenant : même texte GLSL, mais uKind, uType, uTkN et uGD deviennent des constantes ; la carte ne prépare que les morceaux affichés,
   un seul à la fois, sans bloquer l'image. Une planète attend au plus quelques images que son morceau soit prêt. Même image à l'arrivée.
   Retour au programme unique : ?variants=0 */
(function (w) {
  'use strict';
  var DECL = 'uniform int uKind,uType,uTerN,uSel;', TKN = 'uniform int uTkN,uTkSel;', GD = 'uniform float uGD;', BODY = '  vec2 q=mat2(cos(uRoll),sin(uRoll),-sin(uRoll),cos(uRoll))*p;\n  vec4 ringB', C2R = 360;
  // clé : 0 = étoiles, lueurs, galaxies ; sinon 1 + type × 6 + (0 : sans zones, 1 : zones, 2 : villes vues du dessus, 3 : villes en volumes, 4 : PlanèteDot sans zones)
  function keyOf(o, r, vol) {
    if (o.kind) return 0; var t = o.type | 0, z = !!(o.cq && o.cq.n > 0), g = o.gd != null ? o.gd : (o.pd9 && o.pd9.gd ? 1 : 0);
    return 1 + t * 6 + (g > .5 ? (!z ? 4 : t === 11 && vol && r > C2R ? 3 : 2) : z ? 1 : 0); }
  function source(fs, key) {
    var v = '#version 300 es'; if (fs.indexOf(v) !== 0 || fs.indexOf(DECL) < 0 || fs.indexOf(BODY) < 0) return null;
    if (key === 0) return fs.replace(v, v + '\n#define PDFX').replace(DECL, 'uniform int uKind,uTerN,uSel;\n#define uType 0\n').replace(BODY, function () { return '  o=vec4(0.);\n#ifndef PDFX\n' + BODY; }).replace(/\}\s*$/, '#endif\n}');
    var t = Math.floor((key - 1) / 6), m = (key - 1) % 6, s = fs.replace(DECL, 'uniform int uTerN,uSel;\n#define uKind 0\n#define uType ' + t + '\n');
    if (m === 0 || m === 4) { if (s.indexOf(TKN) >= 0) s = s.replace(TKN, 'uniform int uTkSel;\n#define uTkN 0\n'); }
    if (s.indexOf(GD) >= 0) s = s.replace(GD, '\n#define uGD ' + (m >= 2 ? '1.' : '0.') + '\n');
    return s.replace(v, v + '\n#define PDCITY ' + (m === 3 ? 2 : 1)); }
  function create(gl, vs, fs, opt) {
    opt = opt || {}; if (source(fs, 0) === null) return null;
    var par = gl.getExtension('KHR_parallel_shader_compile'), V = {}, G = {}, gv = 1, frame = 1, started = 0, pend = null, queue = [], vsh = null, now = opt.now || function () { return performance.now(); };
    var hotT = -1e9, S = {p: null, prime: null, hold: false, u: null, cap: {}, v82: true, variants: V, stats: {ready: 0, failed: 0, skipped: 0, ms: 0}, vol: opt.vol !== false};
    fs.replace(/\buniform\s+(?:(?:low|medium|high)p\s+)?\w+\s+([^;]+);/g, function (_, l) { l.split(',').forEach(function (n) { S.cap[n.replace(/\[.*/, '').trim()] = true; }); return _; });
    function sh(t, s) { var x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }
    function start(key) {
      if (!vsh) vsh = sh(gl.VERTEX_SHADER, vs); var v = {key: key, p: gl.createProgram(), u: null, gv: 0, frame: 0, state: 1, t: now(), f: sh(gl.FRAGMENT_SHADER, source(fs, key))};
      gl.attachShader(v.p, vsh); gl.attachShader(v.p, v.f); gl.bindAttribLocation(v.p, 0, 'a'); gl.bindAttribLocation(v.p, 1, 's'); gl.linkProgram(v.p); V[key] = v; return v; }
    function finish(v) {
      if (!gl.getProgramParameter(v.p, gl.LINK_STATUS)) { var e = gl.getShaderInfoLog(v.f) || gl.getProgramInfoLog(v.p) || 'programme refusé'; gl.deleteShader(v.f); gl.deleteProgram(v.p); v.state = 3; v.err = String(e).slice(0, 300); S.stats.failed++; if (!gl.isContextLost()) console.warn('[PlanèteDot] morceau du rendu refusé', v.key, v.err); return false; }
      gl.detachShader(v.p, v.f); gl.deleteShader(v.f); v.f = null; v.u = {}; var n = gl.getProgramParameter(v.p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var a = gl.getActiveUniform(v.p, i); v.u[a.name.replace('[0]', '')] = gl.getUniformLocation(v.p, a.name); }
      v.state = 2; S.stats.ready++; S.stats.ms += now() - v.t; return true; }
    // une étape par image : le morceau en cours est-il prêt ? sinon rien d'autre ne démarre
    function note(t) { if (w.PDPerf && w.PDPerf.note) w.PDPerf.note(t); }
    function poll() {
      if (pend) { if (par && !gl.getProgramParameter(pend.p, par.COMPLETION_STATUS_KHR) && now() - pend.t < 20000) return; finish(pend); note('morceau ' + pend.key + ' prêt'); pend = null; return; }
      if (S.prime && !S.hold && now() - hotT > 120) for (var h in V) if (V[h].state === 2 && !V[h].hot) { var c = S.cur; heat(V[h]); S.cur = V[h]; on(V[h]); S.prime(V[h]); S.cur = c; on(c); return; }
      if (queue.length && started !== frame) { var k = queue.shift(); if (!V[k]) { started = frame; pend = start(k); } } }
    function heat(v) { v.hot = true; hotT = now(); note('morceau ' + v.key + ' dessiné'); }
    function want(key, first) { if (V[key]) return; var i = queue.indexOf(key); if (i >= 0) { if (!first || i === 0) return; queue.splice(i, 1); } if (first) queue.unshift(key); else queue.push(key); }
    function on(v) { S.p = v.p; S.u = v.u; gl.useProgram(v.p);
      if (v.gv !== gv) { v.gv = gv; for (var n in G) if (v.u[n]) { if (G[n].i) gl.uniform1i(v.u[n], G[n].v); else gl.uniform1f(v.u[n], G[n].v); } }
      if (v.frame !== frame) { v.frame = frame; if (S.onFrame) S.onFrame(v.u); } }
    var ok = function (k) { return V[k] && V[k].state === 2; };
    S.set = function (n, v, i) { if (G[n] && G[n].v === v) return; G[n] = {v: v, i: !!i}; gv++; if (S.cur) { var c = gl.getParameter(gl.CURRENT_PROGRAM); on(S.cur); if (c && c !== S.p) gl.useProgram(c); } };
    S.nextFrame = function () { frame++; if (S.cur) on(S.cur); };   // nouvelle passe : temps, taille et textures réécrits
    S.poll = poll; S.warm = function (o) { want(keyOf(o, o.r, false)); }; S.idle = function () { return !pend && !queue.length; };
    // Choisit le morceau de l'astre. Faux : pas encore prêt, l'astre est sauté cette fois.
    S.use = function (o, r) {
      var k = keyOf(o, r, S.vol), v = V[k];
      if (!ok(k)) { if (!v) want(k, true); var m = (k - 1) % 6, b = k - m; k = k > 0 && m === 3 && ok(b + 2) ? b + 2 : k > 0 && (m === 2 || m === 3) && ok(b + 4) ? b + 4 : k > 0 && m === 1 && ok(b) ? b : -1; if (k < 0) { S.stats.skipped++; return false; } v = V[k]; }
      if (!v.hot) { if (now() - hotT < 100) { S.stats.skipped++; return false; } heat(v); }   // jamais deux premiers dessins dans la même image : les gels ne s'additionnent plus
      if (S.cur !== v) { S.cur = v; on(v); } return true; };
    S.keyOf = keyOf; var f0 = start(0); if (!finish(f0)) throw Error(f0.err || 'rendu'); S.cur = f0; on(f0); return S;
  }
  // V10.10.5 : une planète habitée garde un seul morceau à toute distance (avant : deux préparés) ; premier dessin fait d'avance (S.prime)
  w.PDVariants = {create: create, source: source, keyOf: keyOf};
})(typeof window !== 'undefined' ? window : globalThis);
