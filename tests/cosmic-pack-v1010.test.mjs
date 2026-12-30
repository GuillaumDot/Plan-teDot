// V10.10 : budget photo, garde anti-plantage, descente continue et rendu du village.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shadedPixels, scaleFor, createLoad, BUDGET} from '../assets/cosmic/world-v10/photo-budget.mjs';
import {createCrashGuard, KEY, LOG} from '../assets/cosmic/world-v10/crash-guard.mjs';
import {chooseSite, tangentFrame, MASK, MASK_HALF} from '../assets/cosmic/world-v10/photo-descent.mjs';
import {createPhotoLink, HOLD_MAX} from '../assets/cosmic/world-v10/photo-link.mjs';
import {photoGrid} from '../assets/cosmic/world-v10/photo-ground.mjs';
import {voxelVS, voxelFS} from '../assets/cosmic/world-v10/voxel-look.mjs';
import {VS, FS} from '../assets/cosmic/world-v10/cosmic-instances-glsl.mjs';
import {v109Flag, v110Flag} from '../assets/cosmic/world-v10/v106-flags.mjs';
const root = new URL('../', import.meta.url), W = 'assets/cosmic/world-v10/', read = f => readFileSync(new URL(f, root), 'utf8'), ON = '?world10=1&cosmic=1';

test('V10.10 · drapeau : ?cpack110=0 rend la V10.9', () => {
  assert.ok(v110Flag(ON)); assert.ok(!v110Flag(ON + '&cpack110=0')); assert.ok(v109Flag(ON + '&cpack110=0')); assert.ok(!v110Flag(ON + '&cpack109=0')); assert.ok(!v110Flag('?world10=0'));
});
test('V10.10 · budget : une planète plein écran d\'iPhone ne dépasse jamais le plafond de pixels', () => {
  const w = 780, h = 1688, a = shadedPixels(w / 2, h / 2, 1600, w, h); assert.ok(a > 1e6);
  for (const b of BUDGET){ const k = scaleFor(a, b); assert.ok(k < 1 && k >= .3 && (a * k * k <= b * 1.01 || k === .3)); }
  assert.equal(scaleFor(5e4, BUDGET[0]), 1); assert.equal(shadedPixels(-900, 0, 100, w, h), 0);
  const g = createLoad(); for (let i = 0; i < 400; i++) g.tick(45); assert.equal(g.f, .5); for (let i = 0; i < 4000; i++) g.tick(16); assert.equal(g.f, 1);
});
test('V10.10 · garde : témoin laissé = arrêt compté, sortie normale = rien', () => {
  const m = new Map(), store = {getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k)}; let t = 1e12; const now = () => t, win = {};
  const a = createCrashGuard({store, win, now}); assert.equal(a.level, 0); a.touch(); assert.ok(m.has(KEY)); a.clear(); assert.ok(!m.has(KEY)); a.touch();
  t += 3e4; const b = createCrashGuard({store, win, now}); assert.equal(b.level, 1); b.touch(); t += 3e4; assert.equal(createCrashGuard({store, win, now}).level, 2);
  t += 9e7; assert.equal(createCrashGuard({store, win, now}).level, 0, 'oublié après 24 h'); assert.ok(m.has(LOG));
  assert.equal(createCrashGuard({store: {getItem(){ throw 1; }, setItem(){ throw 1; }, removeItem(){ throw 1; }}, win, now}).level, 0);
});
test('V10.10 · site : terre ferme la plus proche du point visé, null en pleine mer', () => {
  const c = [0, 0, 1], f = tangentFrame(c, [0, 1, 0]), m = new Uint8Array(MASK * MASK * 4); assert.equal(chooseSite(m, MASK, MASK_HALF, c, f.e, f.n, c), null);
  for (let y = 0; y < MASK; y++) for (let x = 30; x < MASK; x++) m[(y * MASK + x) * 4 + 3] = 255;
  const s = chooseSite(m, MASK, MASK_HALF, c, f.e, f.n, c); assert.ok(s && Math.abs(Math.hypot(...s) - 1) < 1e-6 && Math.abs(s[1]) < .02 && Math.abs(s[0]) > .08 && Math.abs(s[0]) < .16, String(s));
});
test('V10.10 · lien : la plongée attend ses cartes, jamais plus de HOLD_MAX', () => {
  const D = {state: 'bake', land: true, site: [0, 0, 1], ready: false, request(){ return this.ready; }}, P = (r, u, f, x, y, o) => { o[0] = 0; o[1] = 0; o[2] = 1; };
  const c = {basis: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], win: [-1, -1, 1, 1], body: {pd9: {id: 'a'}}, planet: {type: 11}, zoom: .15}, L = createPhotoLink({search: ON, pointUnderWindow: P, get: () => D});
  assert.equal(L.step(true, c, [0, 0, 1], 0, .1), false); let n = 0; while (!L.step(true, c, [0, 0, 1], 0, .1) && n < 999) n++; assert.ok(n * .1 <= HOLD_MAX + .2);
  D.ready = true; assert.equal(L.step(true, c, [0, 0, 1], 0, .1), true); assert.ok(L.on && L.site([0, 0, 0])); assert.equal(L.fade(0), 0); assert.equal(L.fade(1), 1);
  const off = createPhotoLink({search: ON + '&cpack110=0', pointUnderWindow: P, get: () => D}); assert.equal(off.step(true, c, [0, 0, 1], 0, .1), true); assert.equal(off.on, false);
});
test('V10.10 · grille du sol et shaders du village valides', () => {
  const {v, idx} = photoGrid(); assert.ok(v.every(Number.isFinite)); assert.ok(v.length / 4 < 65536); let m = 0; for (const i of idx) if (i > m) m = i; assert.equal(m, v.length / 4 - 1);
  assert.ok(voxelVS(VS).includes('vLoc = aPos')); assert.ok(voxelFS(FS).includes('pdTone(c)'));
});
test('V10.10 · verrous : raccord index.html, 7 RAF, ≤ 350 lignes, ni audio ni MediaSession, relais à jour', () => {
  const html = read('index.html'); assert.ok(/var PD110 ?= ?null/.test(html) && html.includes('PD110.draw(o, vwU, time)')); assert.equal((html.match(/requestAnimationFrame/g) || []).length, 7);
  for (const f of ['photo-budget', 'photo-descent', 'photo-ground', 'photo-link', 'crash-guard', 'voxel-look']){ const s = read(W + f + '.mjs'); assert.ok(s.split('\n').length <= 351, f); assert.doesNotMatch(s, /AudioContext|mediaSession|requestAnimationFrame|backdrop-filter/, f); }
  for (const k of ['V10.10.0', 'cpack110=0', '5b2da79']) assert.ok(read('RELAIS.md').includes(k), k);
});
test('V10.10.1 · chargement léger : ni programme ni fichier de planète V10 quand le rendu photo est là', async () => {
  const {leanMode, leanWanted, createLeanRenderer} = await import('../assets/cosmic/world-v10/photo-lean.mjs');
  assert.ok(leanWanted(ON) && !leanWanted(ON + '&lean=0') && !leanWanted(ON + '&cpack110=0'));
  assert.equal(await leanMode(ON, null), false, 'sans rendu photo : moteur V10 complet'); globalThis.PD110 = {descent: {state: 'idle'}};
  try { assert.equal(await leanMode(ON), true); globalThis.PD110.descent.state = 'off'; assert.equal(await leanMode(ON), false); } finally { delete globalThis.PD110; }
  const p = createLeanRenderer().upload({type: 'earth', size: 128, natural: {cities: [{dir: [0, 0, 1]}]}}); assert.equal(p.cities.length, 1); assert.equal(await p.loadDetail(), false);
});
test('V10.10.1 · netteté : départ mesuré, descente rapide si la carte peine', async () => {
  const {createDprGovernor} = await import('../assets/cosmic/world-v10/dpr-governor.mjs'), g = createDprGovernor({tier: 2, device: 3}); assert.equal(g.dpr, 1.3); let now = 5000;
  for (let i = 0; i < 40; i++) g.tick(.04, 5, now += 40, false, false); assert.equal(g.dpr, 1); assert.match(read("index.html"), /PDBoot/);
});

test('V10.10.2 · témoin de démarrage : un arrêt au chargement est noté, l’appli repart plus légère puis revient à la normale', () => {
  const code = read('assets/boot-guard.js'), day = 864e5; let clock = 1e12; const mem = {pdCompte: 'intact'};
  const boot = search => { const ev = {}, w = {location: {search, pathname: '/', hash: ''}, history: {state: null, replaceState(a, b, u){ w.location.search = u.includes('?') ? u.slice(u.indexOf('?')) : ''; }}, URLSearchParams,
      localStorage: {getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: k => { delete mem[k]; }}, document: {hidden: false, addEventListener(){}}, addEventListener: (n, f) => { ev[n] = f; },
      setInterval: () => 1, clearInterval(){}, setTimeout: f => { w.later = f; }}; w.ev = ev; new Function('window', 'URLSearchParams', 'Date', code)(w, URLSearchParams, {now: () => clock}); return w; };
  let w = boot(''); assert.equal(w.PDBoot.level, 0); w.PDBoot.mark('textures'); clock += 5000;                       // tuée ici, sans pagehide
  w = boot(''); assert.equal(w.PDBoot.level, 1); assert.match(w.PDBoot.text(), /page › textures/); assert.equal(w.location.search, ''); clock += 5000;
  w = boot(''); assert.equal(w.PDBoot.level, 2); assert.equal(new URLSearchParams(w.location.search).get('world10'), '0'); w.ev.pagehide();   // sortie normale : rien de plus
  w = boot(w.location.search); assert.equal(w.PDBoot.level, 2); w.PDBoot.done(); w.later(); assert.equal(mem.pdBoot, undefined);
  clock += day + 1; w = boot(w.location.search); assert.equal(w.PDBoot.level, 0); assert.equal(w.location.search, ''); assert.equal(mem.pdCompte, 'intact');
  w = boot('?bootguard=0'); w.PDBoot.mark('x'); assert.equal(mem.pdBoot, undefined);
  assert.match(read('index.html'), /<script src="assets\/boot-guard\.js\?v=10\.10\.6"><\/script>/);
});

test('V10.10.3 · grand rendu découpé : le bon morceau pour chaque astre, constantes posées, un seul préparé à la fois', () => {
  const w = {}; new Function('window', read('assets/photo-variants.js'))(w); const P = w.PDVariants, html = read('index.html');
  const zones = {cq: {n: 3}}; assert.equal(P.keyOf({kind: 1}, 90, true), 0); assert.equal(P.keyOf({kind: 0, type: 0}, 90, true), 1); assert.equal(P.keyOf({kind: 0, type: 4, ...zones}, 90, true), 26); assert.equal(P.keyOf({kind: 0, type: 4, ...zones}, 3, true), 26);
  const gd = {kind: 0, type: 11, gd: 1}; assert.equal(P.keyOf(gd, 90, true), 71); assert.equal(P.keyOf({...gd, ...zones}, 90, true), 69); assert.equal(P.keyOf({...gd, ...zones}, 400, true), 70); assert.equal(P.keyOf({...gd, ...zones}, 400, false), 69);
  const i = html.indexOf('`#version 300 es\n#ifndef PDCITY'), fs = html.slice(i + 1, html.indexOf('`', i + 1)).replace('uniform vec4 uTk[16];', 'uniform float uGD;\nuniform vec4 uTk[16];');   // uGD vient d'un morceau inséré
  const far = P.source(fs, 25); assert.match(far, /#define uKind 0\n#define uType 4\n/); assert.match(far, /#define uTkN 0/); assert.match(far, /#define uGD 0\./); assert.match(P.source(fs, 70), /#define PDCITY 2[\s\S]*#define uGD 1\./); assert.match(P.source(fs, 0), /#define PDFX[\s\S]*#ifndef PDFX[\s\S]*#endif\n\}$/);
  let links = 0; const gl = {VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, LINK_STATUS: 3, ACTIVE_UNIFORMS: 4, getExtension: () => null, createShader: () => ({}), shaderSource(){}, compileShader(){}, createProgram: () => ({}), attachShader(){}, detachShader(){}, deleteShader(){}, bindAttribLocation(){}, linkProgram(){ links++; }, getProgramParameter: (p, k) => k === 3 ? true : 1, getActiveUniform: () => ({name: 'uT'}), getUniformLocation: () => 'uT', useProgram(){}, getParameter: () => null, uniform1f(){}, uniform1i(){}, isContextLost: () => false};
  const S = P.create(gl, 'vs', fs); assert.equal(links, 1, 'au démarrage : seulement les étoiles et les lueurs'); assert.ok(S.cap.uTkB && S.cap.uP109);
  for (const type of [0, 1, 2]) assert.equal(S.use({kind: 0, type, r: 9}, 9), false); S.poll(); assert.equal(links, 2); S.nextFrame(); S.poll(); assert.equal(links, 2); assert.equal(S.use({kind: 0, type: 2, r: 9}, 9), true); S.poll(); assert.equal(links, 3);
});

test('V10.10.4 · fluidité : aucun flou d\'arrière-plan, logo de loin allégé, témoin muet sans ?mesure=1', () => {
  assert.doesNotMatch(read('pd-cinematic.css').replace(/@supports[^{]*\{/g, ''), /backdrop-filter\s*:\s*(?!none)/i);
  const w = {}; new Function('window', read('assets/logo-lod.js'))(w); const N = 60, d = new Float32Array(N * N * 7), ix = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d.set([x / N, y / N, 0, 0, 0, 1, 0], (y * N + x) * 7);
  for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++){ const a = y * N + x; ix.push(a, a + 1, a + N, a + 1, a + N + 1, a + N); }
  const P = w.PDLogoLod.pack(d, Uint16Array.from(ix)); assert.deepEqual([...P.all.slice(0, ix.length)], ix, 'maillage complet intact'); const L = P.lods[0];
  assert.ok(L.n > 0 && L.n < ix.length / 2 && L.n % 3 === 0 && L.at === ix.length * 2); for (const i of P.all) assert.ok(i < N * N);
  const off = {location: {search: '?logolod=0'}}; new Function('window', read('assets/logo-lod.js'))(off); assert.equal(off.PDLogoLod.pack(d, Uint16Array.from(ix)).lods.length, 0);
  const m = {location: {search: ''}}; new Function('window', read('assets/perf-witness.js'))(m); assert.equal(m.PDPerf.tick, null);
  const c = m.PDPerf.counter(); for (let i = 0; i < 100; i++) c.tick(i === 50 ? .4 : .02, 'galaxie'); assert.match(c.text(), /galaxie : \d+ i\/s, pire 400 ms, gels 1/);
});

test('V10.10.5 · économie d\'énergie reconnue, qualité gardée, premiers dessins étalés', async () => {
  const w = {}; new Function('window', read('assets/cadence.js'))(w); const C = w.PDCadence; let t = 0; const run = (n, d, light) => { for (let i = 0; i < n; i++) C.raw(t += typeof d === 'function' ? d(i) : d, light); };
  run(200, 33.3, false); assert.equal(C.locked, false, 'scène lourde : on ne conclut pas'); run(130, 33.3, true); assert.equal(C.locked, true); assert.equal(C.k, .5); run(130, 16.7, true); assert.equal(C.locked, false); run(130, i => i % 3 ? 33.3 : 16.7, true); assert.equal(C.locked, false);
  const g = createLoad(); for (let i = 0; i < 300; i++) g.tick(33.3 * .5); assert.equal(g.f, 1, 'cadence de 30 : planètes nettes');
  const {createDprGovernor} = await import('../assets/cosmic/world-v10/dpr-governor.mjs'), d = createDprGovernor({tier: 1, device: 3}); let now = 5000; for (let i = 0; i < 300; i++) d.tick(.0333 * .5, 5, now += 33, false, false); assert.equal(d.dpr, 1.3);
  const src = read('assets/photo-variants.js'); assert.match(src, /S\.prime && !S\.hold/); assert.match(src, /now\(\) - hotT < 100/); assert.match(read('index.html'), /SP\.hold = mode !== 'splash'/);
});

test('V10.10.6 · un à-coup isolé ne baisse pas la qualité, le mode 30 images/s ne se perd pas, sol du village allégé', async () => {
  const g = createLoad(); for (let i = 0; i < 900; i++) g.tick(i % 90 === 0 ? 210 : 16.7); assert.equal(g.f, 1); for (let i = 0; i < 200; i++) g.tick(45); assert.equal(g.f, .5);
  const w = {}; new Function('window', read('assets/cadence.js'))(w); const C = w.PDCadence; let t = 0; for (let i = 0; i < 130; i++) C.raw(t += 33.3, true); assert.equal(C.locked, true);
  for (let i = 0; i < 240; i++) C.raw(t += [50, 16.7, 33.3][i % 3], true); assert.equal(C.locked, true, 'images rattrapées : toujours limité à 30');
  const s = read(W + 'photo-ground.mjs'); assert.match(s, /if\(a2\.z\*uPh\.x<\.999\)/); assert.match(s, /r>uCastR/); assert.match(read('index.html'), /PD10Host\.covers/);
});
