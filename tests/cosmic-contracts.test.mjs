// Pack cosmique · LOT 1 : contrats gelés et garde-fous (node --test tests/cosmic-contracts.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as C from '../assets/cosmic/world-v10/cosmic-contracts.mjs';
import * as G from '../assets/cosmic/world-v10/cosmic-guard.mjs';

test('bus mémoire : un seul ArrayBuffer sous 62 Ko, vues alignées et sans chevauchement', () => {
  assert.equal(C.VIEW_BYTES, 58832);
  assert.ok(C.VIEW_BYTES < C.VIEW_BYTES_LIMIT);
  const v = C.allocateViews();
  assert.equal(v.buffer.byteLength, C.VIEW_BYTES);
  let end = 0;
  for (const [name, T, len] of C.VIEW_LAYOUT){
    const view = v[name];
    assert.ok(view instanceof T, name); assert.equal(view.length, len, name); assert.equal(view.buffer, v.buffer, name);
    assert.equal(view.byteOffset % 16, 0, name); assert.ok(view.byteOffset >= end, name); end = view.byteOffset + view.byteLength;
  }
  assert.ok(Object.isFrozen(v));
  assert.equal(v.constellation.length / 6 * 4, 288, 'état de veille : 288 octets par planète');
  assert.equal(v.pack.length, C.PACK_FLOATS);
});

test('bits des instances : aller-retour exact sur 20 000 tirages et bornes', () => {
  const next = C.mulberry32(42), out = {}, r = n => Math.floor(next() * n);
  for (let i = 0; i < 20000; i++){
    const f = [r(32), r(16), r(8), r(8), r(4), r(16), r(4), r(2), r(256)];
    const u = C.packInstanceMeta(...f);
    assert.ok(u >= 0 && u <= 0xffffffff && Number.isInteger(u));
    C.unpackInstanceMeta(u, out);
    assert.deepEqual([out.materialId, out.outfitOrRoofId, out.climateFXMask, out.factionCampId, out.riposteState, out.animPoseId, out.circleLodId, out.isHero, out.seedColor8], f);
  }
  assert.equal(C.packInstanceMeta(31, 15, 7, 7, 3, 15, 3, 1, 255), 0xffffffff);
  assert.equal(C.packInstanceMeta(32, 16, 8, 8, 4, 16, 4, 2, 256), 0, 'les débordements sont masqués, jamais propagés au champ voisin');
  let total = 0; for (const [, [, w]] of Object.entries(C.INSTANCE_BITS)) total += w;
  assert.equal(total, 32);
});

test('w des instances : entier exact en float32, échelle, cap et phase quantifiés sur 8 bits', () => {
  const f32 = new Float32Array(1), out = {};
  for (const [s, y, p] of [[1, 0, 0], [.25, Math.PI, .5], [4, -Math.PI / 2, 1.25], [1.25, 7, .999]]){
    f32[0] = C.packPosW(s, y, p);
    assert.ok(Number.isInteger(f32[0]) && f32[0] < 2 ** 24);
    C.unpackPosW(f32[0], out);
    assert.ok(Math.abs(out.scale - s) <= (C.INSTANCE_SCALE_MAX - C.INSTANCE_SCALE_MIN) / 255 + 1e-9);
    const yw = ((y % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), dy = Math.abs(out.yaw - yw);
    assert.ok(Math.min(dy, 2 * Math.PI - dy) <= 2 * Math.PI / 255 + 1e-9);
  }
});

test('CosmicPack : 24 vec4, audio recopié des signaux existants, banque tactique sur ARBITER.w', () => {
  assert.equal(C.PACK_BYTES, C.PACK_VEC4 * 16);
  assert.equal(C.PACK.BANK + 8, C.PACK_VEC4);
  const pack = new Float32Array(96);
  C.writePackAudio(pack, new Float32Array([.1, .2, .3, .9]), new Float32Array([.7, 1, 2, .2]));
  assert.deepEqual(Array.from(pack.subarray(12, 16)).map(x => +x.toFixed(3)), [.1, .2, .3, .7]);
  assert.equal(C.isTacticalBank(pack), false); pack[23] = .5; assert.equal(C.isTacticalBank(pack), true);
  assert.match(C.COSMIC_PACK_UBO_GLSL, /std140.*highp vec4 uCosmicPack\[24\]/); assert.match(C.COSMIC_PACK_ARRAY_GLSL, /highp vec4 uCosmicPack\[24\]/);
});

test('familles : verrou gazeuse, aucune civilisation sans famille V10, doctrine stable et sans écriture', () => {
  const out = {};
  assert.deepEqual(C.civRules('gas', 3.2, out), {doctrine: C.DOCTRINE.GAZEUSE_ANNEAUX, surfaceCiv: false, orbitalCiv: true});
  for (const f of ['star', 'crystal', undefined, '__proto__', 'toString']) assert.deepEqual(C.civRules(f, 1, {}), {doctrine: -1, surfaceCiv: false, orbitalCiv: false});
  const host = readFileSync(new URL('../assets/cosmic/world-v10/focused-host.mjs', import.meta.url), 'utf8');
  const families = [...new Set([...host.match(/const TYPES=Object\.freeze\(\{([^}]*)\}\)/)[1].matchAll(/'([A-Za-z]+)'/g)].map(m => m[1]))];
  for (const f of families) assert.ok(Object.hasOwn(C.FAMILY_RULES, f), 'famille V10 sans règle : ' + f);
  const seen = new Set();
  for (let i = 0; i < 200; i++){ const s = i * .0731; assert.equal(C.civRules('earth', s, {}).doctrine, C.civRules('earth', s, {}).doctrine); seen.add(C.civRules('earth', s, {}).doctrine); }
  assert.deepEqual([...seen].sort(), [C.DOCTRINE.PAIX_NATURE, C.DOCTRINE.TEMPEREE_ROYAUME].sort());
  assert.ok(!C.DOCTRINES.some(d => /MAD|MAX|HEROES|HOMM|FORZA/.test(d)), 'aucun nom de marque dans les énumérations');
});

test('hasard déterministe : fermeture et état préalloué donnent la même suite', () => {
  const a = C.mulberry32(7), st = new Uint32Array([7]);
  let sum = 0;
  for (let i = 0; i < 10000; i++){ const x = a(); assert.equal(C.rngNext(st), x); assert.ok(x >= 0 && x < 1); sum += x; }
  assert.ok(Math.abs(sum / 10000 - .5) < .02);
  assert.equal(C.mulberry32(7)(), C.mulberry32(7)());
});

test('cadences 60 / 15 / 2 / 0,2 Hz dans la boucle existante', () => {
  const clock = C.createRateClock(), counts = [0, 0, 0, 0];
  for (let i = 0; i < 60 * 20; i++){ const m = C.tickRates(clock, 1 / 60); for (let b = 0; b < 4; b++) if (m & (1 << b)) counts[b]++; }
  assert.equal(counts[0], 1200);
  assert.ok(Math.abs(counts[1] - 300) <= 1 && Math.abs(counts[2] - 40) <= 1 && Math.abs(counts[3] - 4) <= 1, String(counts));
  assert.equal(C.tickRates(clock, NaN) & ~C.RATE.FRAME, 0);
  assert.deepEqual(Array.from(C.PACK_GPU_BUDGET_MIB), [0, 1, 2, 3]);
  assert.equal(C.packBudgetBytes(0), 0); assert.equal(C.packBudgetBytes(9), 3 * 1048576);
});

test('santé du monde : NaN, verrou gazeuse, foyers, budget, en moins de 0,2 ms', () => {
  const v = C.allocateViews();
  assert.equal(G.assertWorldHealth(v, {surfaceCiv: true, surfaceBuildings: 3, houses: 3, citizens: 9, gpuBytes: 1, budgetBytes: 2}), G.HEALTH.OK);
  v.citizensPos[4000] = NaN; assert.equal(G.assertWorldHealth(v, null), G.HEALTH.NON_FINITE); v.citizensPos[4000] = 0;
  v.heroes[3] = Infinity; assert.equal(G.assertWorldHealth(v, null), G.HEALTH.NON_FINITE); v.heroes[3] = 0;
  assert.equal(G.assertWorldHealth(v, {surfaceCiv: false, surfaceBuildings: 1}), G.HEALTH.GAS_LOCK);
  assert.equal(G.assertWorldHealth(v, {houses: 4, citizens: 11}), G.HEALTH.HOUSEHOLDS);
  assert.equal(G.assertWorldHealth(v, {gpuBytes: 3, budgetBytes: 2}), G.HEALTH.GPU_BUDGET);
  assert.equal(G.assertWorldHealth(null, null), 0);
  assert.match(G.healthText(G.HEALTH.GAS_LOCK | G.HEALTH.HOUSEHOLDS), /gazeuse.*habitants/);
  const t0 = process.hrtime.bigint(); for (let i = 0; i < 200; i++) G.assertWorldHealth(v, {houses: 1, citizens: 3}); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 200;
  assert.ok(ms < .2, ms.toFixed(4) + ' ms');
});

test('ShaderGuard : ligne exacte et extrait, jamais d\'exception', () => {
  const e = G.describeShaderError('demo', 'fragment', "ERROR: 0:3: 'uFoo' : undeclared identifier\nERROR: 0:3: '' : compilation terminated", 'a\nb\nvec4 c = uFoo;\nd');
  assert.equal(e.line, 3); assert.equal(e.stage, 'fragment'); assert.match(e.message, /undeclared identifier/); assert.match(e.excerpt, />\s+3 \| vec4 c = uFoo;/);
  const r = G.compileGuarded(null, '', '', 'x'); assert.equal(r.program, null); assert.equal(r.error.stage, 'context');
  // Faux contexte : la compilation échoue, les shaders sont libérés, aucune exception.
  let deleted = 0;
  const gl = {VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4, isContextLost: () => false, createShader: () => ({}), shaderSource() {}, compileShader() {},
    getShaderParameter: (s, p) => false, getShaderInfoLog: () => 'ERROR: 0:1: syntax error', deleteShader: () => deleted++};
  const r2 = G.compileGuarded(gl, 'oops', 'void main(){}', 'faux');
  assert.equal(r2.program, null); assert.equal(r2.error.stage, 'vertex'); assert.equal(r2.error.line, 1); assert.equal(deleted, 1);
});

test('rapport : aucune donnée personnelle, seulement les drapeaux autorisés', () => {
  const txt = G.buildReport({version: '10.0.7', engine: 'disabled', flags: G.keptUrlFlags('?world10=1&diagnostics=1&access_token=eyJabcdefghij.eyJabcdefghij.abcdefghijkl&email=a@b.fr&cosmicFoo=1'),
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)', shaderErrors: ['compte 123e4567-e89b-12d3-a456-426614174000 de x.y@exemple.com', {label: 'pack', stage: 'link', line: 0, message: 'jeton eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.SflKxwRJSMeKKF2QT4', excerpt: ''}]});
  assert.match(txt, /world10=1&diagnostics=1&cosmicFoo=1/);
  for (const bad of ['access_token', 'a@b.fr', 'x.y@exemple.com', '123e4567', 'eyJ']) assert.ok(!txt.includes(bad), bad);
  assert.match(txt, /iPhone OS 18_1/);
});

test('jumeau GLSL : mêmes décalages et largeurs que INSTANCE_BITS', () => {
  for (const [name, [shift, width]] of Object.entries(C.INSTANCE_BITS)){
    if (name === 'isHero'){ assert.match(C.COSMIC_DECODE_GLSL, new RegExp(`cpBits\\(u, ${shift}u, ${width}u\\) == 1u`)); continue; }
    assert.match(C.COSMIC_DECODE_GLSL, new RegExp(`cpBits\\(u, ${shift}u, ${width}u\\)`), name);
  }
  assert.match(C.COSMIC_DECODE_GLSL, /0\.25 \+ 3\.75 \*/);
});

test('index.html : le diagnostic ne se charge qu\'avec ?diagnostics=1 et n\'ajoute rien d\'autre', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal((html.match(/cosmic-diagnostics\.mjs/g) || []).length, 1);
  assert.match(html, /if \(PD10_QUERY\.get\('diagnostics'\) === '1'\) import\('\.\/assets\/cosmic\/world-v10\/cosmic-diagnostics\.mjs/);
  assert.match(html, /perf\(dt\); if \(PDDIAG\) PDDIAG\.tick\(rawDt\);/);
  assert.equal((html.match(/requestAnimationFrame/g) || []).length, 7, 'aucune nouvelle boucle (Phase 5 : le fondu auFade ne passe plus par l\'image)');
  assert.match(html, /name="pd-version" content="10\.10\.2"/);
  for (const f of ['cosmic-contracts.mjs', 'cosmic-guard.mjs', 'cosmic-diagnostics.mjs']){
    const src = readFileSync(new URL('../assets/cosmic/world-v10/' + f, import.meta.url), 'utf8');
    assert.ok(!/requestAnimationFrame|createAnalyser|createMediaElementSource|AudioContext|getError\(|readPixels|finish\(\)|supabase|\.from\(/.test(src), f + ' : interdit dans le LOT 1');
    assert.ok(!/Math\.random/.test(src), f + ' : Math.random');
  }
});
