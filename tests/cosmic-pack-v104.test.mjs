// V10.4 · pack cosmique à plein potentiel : calques d'atmosphère (atmo-layers.mjs) et jauge de plongée (dive-gauge.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {RECIPES, recipeFiles, atmoFlags, createAtmoLayers, MODE} from '../assets/cosmic/world-v10/atmo-layers.mjs';
import {createDiveGauge, GAUGE_CSS} from '../src/ui/dive-gauge.mjs';
const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8');
test('recettes : fichiers du pack existants, choix stable par graine, seulement les types V10 visés', () => {
  for (const t of Object.keys(RECIPES)){
    for (const seed of [0, 5, 77, 123456]){
      const f = recipeFiles(+t, seed); assert.equal(f.length, 4);
      assert.deepEqual(f, recipeFiles(+t, seed), 'même graine, même ciel');
      for (const p of f) if (p){ assert.ok(existsSync(new URL(p, root)), p); assert.match(p, /^assets\/cosmic\/world\/(atmosphere|fx-v07|detail-masks-v09)\//); }
    }
  }
  assert.equal(recipeFiles(9, 1), null); assert.equal(recipeFiles(10, 1, false), null);   // V10.5 : Rocheuse ajoutée (recettes V10.4.1 sous ?cpack105=0)
  assert.equal(RECIPES[2].mode, MODE.gas); assert.equal(RECIPES[6].mode, MODE.spectral); assert.equal(RECIPES[4].mode, MODE.volcanic);
});
test('drapeaux de repli : ?cpack=0 coupe tout, chaque lot a le sien', () => {
  assert.deepEqual(atmoFlags(''), {atmo: true, fx: true, ui: true});
  assert.deepEqual(atmoFlags('?cpack=0'), {atmo: false, fx: false, ui: false});
  assert.deepEqual(atmoFlags('?cpackAtmo=0'), {atmo: false, fx: true, ui: true});
  assert.deepEqual(atmoFlags('?cpackFx=0&cpackUi=0'), {atmo: true, fx: false, ui: false});
  const off = createAtmoLayers({}, {search: '?cpack=0'}); assert.equal(off.on, false); assert.equal(off.frame(11, 5, 1 / 60, false), null);
});
test('frame() : phases accumulées sur place, figées en « réduire les animations », aucun nouvel objet', () => {
  const pending = new Promise(() => {});
  const a = createAtmoLayers({isContextLost: () => false}, {fetcher: () => pending});
  assert.equal(a.frame(11, 5, 1 / 60, false), null, 'rien tant que l\u2019atlas n\u2019est pas prêt');
  const S = a.state; S.ready = true; S.texture = {};
  const r1 = a.frame(11, 5, 1 / 60, false), p0 = S.P[0], p1 = S.P[1];
  assert.equal(r1, S); assert.ok(p0 > 0 && p1 > p0, 'le calque s1 glisse plus vite que s0');
  for (let i = 0; i < 1000; i++) assert.equal(a.frame(11, 5, 1 / 60, false), S);
  const keep = S.P[0]; a.frame(11, 5, 1 / 60, true); assert.equal(S.P[0], keep);
  assert.ok(S.P[0] >= 0 && S.P[0] < 1 && S.P[2] < 6.3);
  assert.ok(S.M instanceof Float32Array && S.P instanceof Float32Array && S.S instanceof Float32Array && S.T instanceof Float32Array);
  const src = read('assets/cosmic/world-v10/atmo-layers.mjs'), body = src.slice(src.indexOf('frame(appType'), src.indexOf('get bytes'));
  const perFrame = body.slice(body.indexOf('if (!S.ready)'));
  assert.doesNotMatch(perFrame, /new |[=(,]\s*\[|\{\s*\w+\s*:|=>/, 'aucune allocation après le chargement');
});
test('shader : calques derrière uAtmoM.x, plafond #5B inchangé, uniforms déclarés', () => {
  const fs = read('assets/cosmic/world-v10/planet-fragment.glsl'), prog = read('assets/cosmic/world-v10/program.mjs');
  for (const u of ['uAtmo', 'uAtmoM', 'uAtmoP', 'uAtmoS', 'uAtmoT']){ assert.match(fs, new RegExp('uniform \\w+ ' + u + ';')); assert.ok(prog.includes("'" + u + "'")); }
  assert.ok(fs.includes('color=worldAces(color*.6+min(unlit*.6+uNightPre*(1.-dayW),vec3(.075)));'), 'plafond de ce qui luit sans soleil');
  assert.ok(!/1e8bf1|0a84ff|3aa8ff/i.test(fs));
  const r = read('assets/cosmic/world-v10/renderer.mjs');
  assert.ok(r.includes('gl.uniform4fv(u.uAtmoM,at?at.M:ZERO4)'), 'mode 0 sans pack : rendu V10.3');
});
function fakeDoc(){
  const mk = tag => { const cl = new Set(); const e = {tag, children: [], attrs: {}, className: '', parent: null,
    classList: {add: c => cl.add(c), remove: c => cl.delete(c), toggle: (c, on) => on ? cl.add(c) : cl.delete(c), contains: c => cl.has(c)},
    setAttribute(k, v){ this.attrs[k] = v; }, appendChild(c){ c.parent = this; this.children.push(c); return c; }, remove(){ if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); }}; return e; };
  const head = mk('head'), body = mk('body');
  return {head, body, createElement: mk, getElementById: id => head.children.find(c => c.id === id) || null};
}
test('jauge de plongée : 4 crans, DOM écrit seulement aux changements, pointillé sur gazeuse, retirée au dispose', () => {
  const doc = fakeDoc(), g = createDiveGauge({doc}); assert.ok(g);
  const el = doc.body.children[0]; assert.equal(el.attrs['aria-hidden'], 'true'); assert.equal(el.children.length, 4);
  g.frame(2, false, true); const w = g.stats.writes;
  for (let i = 0; i < 500; i++) g.frame(2, false, true);
  assert.equal(g.stats.writes, w, 'aucune écriture tant que rien ne change');
  assert.ok(el.children[1].classList.contains('a') && el.classList.contains('on'));
  g.frame(4, true, false); assert.ok(el.children[3].classList.contains('a') && !el.children[1].classList.contains('a') && el.classList.contains('gas') && !el.classList.contains('on'));
  g.dispose(); assert.equal(doc.body.children.length, 0);
});
test('verrous : #1e8bf1 en trait de 2 px seulement, aucun backdrop-filter, fichiers ≤ 350 lignes', () => {
  assert.ok(!/backdrop-filter/.test(GAUGE_CSS));
  for (const m of GAUGE_CSS.matchAll(/[^;{}]*#1e8bf1[^;{}]*/gi)) assert.match(m[0], /border-color/);
  assert.match(GAUGE_CSS, /border:2px solid/);
  for (const f of ['assets/cosmic/world-v10/atmo-layers.mjs', 'src/ui/dive-gauge.mjs', 'assets/cosmic/world-v10/planet-fragment.glsl', 'assets/cosmic/world-v10/renderer.mjs',
    'assets/cosmic/world-v10/cosmic-layer.mjs', 'assets/cosmic/world-v10/focused-host.mjs', 'assets/cosmic/world-v10/program.mjs'])
    assert.ok(read(f).split('\n').length <= 351, f);
});
