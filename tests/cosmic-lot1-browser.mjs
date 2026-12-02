// Pack cosmique · LOT 1 · contrôle navigateur (Chromium + WebGL2 logiciel ; ce n'est PAS un test iPhone).
// Prérequis : Playwright, et le dépôt servi en local :  python3 -m http.server 8080  puis  node tests/cosmic-lot1-browser.mjs
// Vérifie : 1) le jumeau GLSL (bloc CosmicPack std140 + décodage des bits) compile, se lie et décode comme le JS (transform feedback) ;
//           2) ShaderGuard rend la ligne exacte d'une erreur ; 3) sans ?diagnostics=1 l'appli ne charge rien de nouveau ;
//           4) avec ?diagnostics=1 la pastille mesure les images et « Copier le rapport » copie un rapport assaini.
import {createRequire} from 'node:module';
// require() : trouve aussi le Playwright préinstallé (NODE_PATH), que l'import ESM ignore.
const {chromium} = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const base = process.env.PD_BASE || 'http://127.0.0.1:8080';
const browser = await chromium.launch();
const results = [];
const ok = (name, detail = '') => { results.push(name); console.log('✓ ' + name + (detail ? ' — ' + detail : '')); };
try {
  // 1 et 2 : GLSL réel sous WebGL2.
  {
    const page = await browser.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/assets/cosmic/world-v10/preview.html').catch(() => {});
    const r = await page.evaluate(async base => {
      const C = await import(base + '/assets/cosmic/world-v10/cosmic-contracts.mjs'), G = await import(base + '/assets/cosmic/world-v10/cosmic-guard.mjs');
      const cv = document.createElement('canvas'), gl = cv.getContext('webgl2');
      if (!gl) return {skip: 'pas de WebGL2'};
      const vs = `#version 300 es
precision highp float; precision highp int;
${C.COSMIC_PACK_UBO_GLSL}
${C.COSMIC_DECODE_GLSL}
in uint aMeta; in float aW;
flat out uvec4 tA; flat out uvec4 tB; out vec4 tC;
void main(){
  tA = uvec4(cpMaterial(aMeta), cpOutfit(aMeta), cpClimateFx(aMeta), cpFaction(aMeta));
  tB = uvec4(cpRiposte(aMeta), cpPose(aMeta), cpCircleLod(aMeta), cpIsHero(aMeta) ? 1u : 0u);
  vec3 w = cpPosW(aW); tC = vec4(cpSeedColor(aMeta), w) + uCosmicPack[3] * 0.;
  gl_Position = vec4(0.); gl_PointSize = 1.;
}`;
      const fs = `#version 300 es
precision mediump float;
${C.COSMIC_PACK_UBO_GLSL}
out vec4 o; void main(){ o = uCosmicPack[0]; }`;
      // Liaison avec transform feedback : déclarer les sorties avant le link (compileGuarded accepte un crochet via un faux attachShader).
      const prog = gl.createProgram(), sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
      const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
      const vOk = gl.getShaderParameter(v, gl.COMPILE_STATUS), fOk = gl.getShaderParameter(f, gl.COMPILE_STATUS);
      if (!vOk || !fOk) return {compile: false, vlog: gl.getShaderInfoLog(v), flog: gl.getShaderInfoLog(f)};
      gl.attachShader(prog, v); gl.attachShader(prog, f); gl.transformFeedbackVaryings(prog, ['tA', 'tB', 'tC'], gl.INTERLEAVED_ATTRIBS); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return {link: false, log: gl.getProgramInfoLog(prog)};
      const bi = gl.getUniformBlockIndex(prog, 'CosmicPack'), size = gl.getActiveUniformBlockParameter(prog, bi, gl.UNIFORM_BLOCK_DATA_SIZE);
      gl.uniformBlockBinding(prog, bi, C.PACK_BINDING);
      const ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferData(gl.UNIFORM_BUFFER, C.PACK_BYTES, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, C.PACK_BINDING, ubo);
      // 4096 instances pseudo-aléatoires déterministes, plus les cas limites.
      const N = 4096, st = new Uint32Array([2026]), meta = new Uint32Array(N), w = new Float32Array(N), r = n => Math.floor(C.rngNext(st) * n);
      for (let i = 0; i < N; i++){ meta[i] = C.packInstanceMeta(r(32), r(16), r(8), r(8), r(4), r(16), r(4), r(2), r(256)); w[i] = C.packPosW(.25 + C.rngNext(st) * 3.75, C.rngNext(st) * 6.283, C.rngNext(st)); }
      meta[0] = 0xffffffff; meta[1] = 0; w[0] = 16777215; w[1] = 0;
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const bm = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bm); gl.bufferData(gl.ARRAY_BUFFER, meta, gl.STATIC_DRAW);
      const lm = gl.getAttribLocation(prog, 'aMeta'); gl.enableVertexAttribArray(lm); gl.vertexAttribIPointer(lm, 1, gl.UNSIGNED_INT, 0, 0);
      const bw = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bw); gl.bufferData(gl.ARRAY_BUFFER, w, gl.STATIC_DRAW);
      const lw = gl.getAttribLocation(prog, 'aW'); gl.enableVertexAttribArray(lw); gl.vertexAttribPointer(lw, 1, gl.FLOAT, false, 0, 0);
      const stride = 12, tf = gl.createBuffer(); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, tf); gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, N * stride * 4, gl.STATIC_READ);
      gl.useProgram(prog); gl.enable(gl.RASTERIZER_DISCARD); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, tf);
      gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, N); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD);
      const raw = new ArrayBuffer(N * stride * 4); gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, new Uint8Array(raw));
      const U = new Uint32Array(raw), F = new Float32Array(raw), o = {}, p = {};
      let bad = 0, maxErr = 0;
      for (let i = 0; i < N; i++){
        C.unpackInstanceMeta(meta[i], o); C.unpackPosW(w[i], p);
        const k = i * stride, want = [o.materialId, o.outfitOrRoofId, o.climateFXMask, o.factionCampId, o.riposteState, o.animPoseId, o.circleLodId, o.isHero];
        for (let j = 0; j < 8; j++) if (U[k + j] !== want[j]) bad++;
        maxErr = Math.max(maxErr, Math.abs(F[k + 8] - o.seedColor8 / 255), Math.abs(F[k + 9] - p.scale), Math.abs(F[k + 10] - p.yaw), Math.abs(F[k + 11] - p.phase));
      }
      // ShaderGuard : erreur volontaire à la ligne 3 du fragment.
      const g = G.compileGuarded(gl, '#version 300 es\nvoid main(){ gl_Position = vec4(0.); }', '#version 300 es\nprecision mediump float; out vec4 o;\nvoid main(){ o = uIntrouvable; }', 'essai');
      const good = G.compileGuarded(gl, '#version 300 es\nvoid main(){ gl_Position = vec4(0.); }', '#version 300 es\nprecision mediump float; out vec4 o;\nvoid main(){ o = vec4(1.); }', 'essai2');
      return {compile: true, size, bad, maxErr, N, guard: g.error, goodOk: !!good.program && !good.error, glErr: gl.getError()};
    }, base);
    if (r.skip){ console.log('… GLSL ignoré : ' + r.skip); }
    else {
      assert.equal(r.compile, true, JSON.stringify(r)); assert.notEqual(r.link, false, JSON.stringify(r));
      assert.equal(r.size, 384, 'bloc CosmicPack std140 = 384 octets');
      assert.equal(r.bad, 0, 'champs entiers décodés à l’identique'); assert.ok(r.maxErr < 1e-5, 'flottants : écart ' + r.maxErr);
      assert.equal(r.guard.stage, 'fragment'); assert.equal(r.guard.line, 3); assert.match(r.guard.excerpt, /uIntrouvable/);
      assert.equal(r.goodOk, true); assert.equal(r.glErr, 0);
      ok('GLSL : bloc std140 de 384 octets, ' + r.N + ' instances décodées comme en JS (transform feedback)', 'écart max ' + r.maxErr.toExponential(1));
      ok('ShaderGuard : erreur rendue à la ligne 3 du fragment avec son extrait, programme sain accepté');
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  // 3 et 4 : l'appli réelle.
  const run = async (query, wait = 9000) => {
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 1, isMobile: true, hasTouch: true});
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: base});
    const page = await ctx.newPage(), pageErrors = [], requests = [];
    page.on('pageerror', e => pageErrors.push(e.message)); page.on('request', q => requests.push(q.url()));
    await page.goto(base + '/index.html' + query, {waitUntil: 'domcontentloaded'});
    await page.waitForTimeout(wait);
    return {ctx, page, pageErrors, requests};
  };
  {
    const {ctx, page, pageErrors, requests} = await run('');
    // Les variables de l'appli ne sont pas globales : on juge sur ce qui est visible et sur le réseau.
    const s = await page.evaluate(() => ({pill: !!document.getElementById('pd-diag-pill'), panel: !!document.getElementById('pd-diag-panel'), v: document.querySelector('meta[name="pd-version"]')?.content}));
    assert.equal(s.pill, false); assert.equal(s.panel, false); assert.equal(s.v, '10.0.7');
    assert.ok(!requests.some(u => /cosmic-(diagnostics|guard|contracts)\.mjs/.test(u)), 'aucun module du pack chargé sans drapeau');
    assert.deepEqual(pageErrors, []);
    ok('sans drapeau : aucune pastille, aucun module du pack demandé, 0 erreur de page');
    await ctx.close();
  }
  {
    const {ctx, page, pageErrors} = await run('?diagnostics=1');
    await page.waitForSelector('#pd-diag-pill', {state: 'attached', timeout: 15000});
    const look = await page.evaluate(() => { const e = document.getElementById('pd-diag-pill'), r = e.getBoundingClientRect(), cs = getComputedStyle(e); return {w: r.width, h: r.height, op: cs.opacity, vis: cs.visibility}; });
    assert.ok(look.w > 0 && look.h > 0 && look.op === '1' && look.vis === 'visible', 'pastille lisible, même pendant l’intro : ' + JSON.stringify(look));
    await page.waitForFunction(() => /\d+ i\/s/.test(document.getElementById('pd-diag-pill').textContent), null, {timeout: 15000});
    const pill = await page.textContent('#pd-diag-pill');
    // Pendant l'intro, l'écran d'accueil passe au-dessus (comme sur iPhone) : on déclenche donc les boutons par leur gestionnaire.
    const tap = sel => page.evaluate(q => document.querySelector(q).click(), sel);
    await tap('#pd-diag-pill');
    const panel = await page.textContent('#pd-diag-panel pre');
    assert.match(panel, /PlanèteDot — rapport de diagnostic/); assert.match(panel, /Version : 10\.0\.7/); assert.match(panel, /Drapeaux d'URL : diagnostics=1/);
    await tap('#pd-diag-panel button:first-of-type');
    await page.waitForFunction(() => /Copié|refusée/.test(document.querySelector('#pd-diag-panel span').textContent), null, {timeout: 5000});
    const note = await page.textContent('#pd-diag-panel span'), clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    assert.match(note, /Copié/); assert.match(clip, /Version : 10\.0\.7/);
    await tap('#pd-diag-panel button:nth-of-type(2)');
    assert.equal(await page.isHidden('#pd-diag-panel'), true);
    assert.deepEqual(pageErrors, []);
    ok('avec ?diagnostics=1 : pastille « ' + pill.trim() + ' », rapport copié, panneau refermé, 0 erreur de page');
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(results.length + ' contrôles réussis (Chromium logiciel, pas un iPhone).');
