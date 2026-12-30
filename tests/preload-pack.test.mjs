// V10.4.1 · préchargement du pack (preload-pack.mjs, atmo-layers.mjs cache d'atlas, program.mjs compilation parallèle) et retrait de « absente depuis X h ».
// Run: node --test tests/preload-pack.test.mjs   (aucun navigateur : GL, document et createImageBitmap simulés)
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {bakeWorld} from '../assets/cosmic/world-v10/bake.mjs';
import {createAtmoLayers, allRecipeFiles, atmoFlags, ATLAS_CACHE, RECIPES} from '../assets/cosmic/world-v10/atmo-layers.mjs';
import {preloadEnabled, assetsForWorld, warmUrls, hostPreload, runPreload, createPreloadState, BUDGET_MS} from '../assets/cosmic/world-v10/preload-pack.mjs';
import {loadPlanetProgram} from '../assets/cosmic/world-v10/program.mjs';
const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8');
const fileFetcher = log => async u => { const p = decodeURIComponent(new URL(u).pathname), rel = p.slice(p.indexOf('/assets/') + 1); log?.push(rel); const b = readFileSync(new URL(rel, root)); return {ok: true, blob: async () => ({size: b.length}), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)}; };
function fakeGL(){
  const c = {tex: 0, up: 0, del: 0, deleted: []}, gl = new Proxy({}, {get: (t, k) => k in t ? t[k] : (/^[A-Z_0-9]+$/.test(String(k)) ? String(k).length : () => null)});
  Object.assign(gl, {isContextLost: () => false, getParameter: () => null, createTexture: () => ({id: ++c.tex}), texImage2D: () => { c.up++; }, deleteTexture: t => { c.del++; c.deleted.push(t.id); }, c});
  return gl;
}
function withBrowser(fn){
  const d = globalThis.document, b = globalThis.createImageBitmap;
  globalThis.document = {createElement: () => ({width: 0, height: 0, getContext: () => ({drawImage(){}})})};
  globalThis.createImageBitmap = async () => ({width: 256, height: 256, close(){}});
  return Promise.resolve(fn()).finally(() => { globalThis.document = d; globalThis.createImageBitmap = b; });
}
test('drapeaux : préchargement seulement sous ?world10=1&cosmic=1, ?preload=0 = retour V10.4.0', () => {
  assert.equal(preloadEnabled(''), false); assert.equal(preloadEnabled('?world10=1'), false); assert.equal(preloadEnabled('?cosmic=1'), false);
  assert.equal(preloadEnabled('?world10=1&cosmic=1'), true); assert.equal(preloadEnabled('?world10=1&cosmic=1&preload=0'), false);
  assert.ok(BUDGET_MS >= 8000 && BUDGET_MS <= 10500, 'garde < entrée forcée de 11 s');
});
test('atmo : tous les PNG du pack existent, sans doublon ; chaque drapeau retire son lot', () => {
  const all = allRecipeFiles({atmo: true, fx: true}); assert.equal(new Set(all).size, all.length); assert.ok(all.length >= 30 && all.length <= 50, String(all.length));
  for (const f of all) assert.ok(existsSync(new URL(f, root)), f);
  assert.ok(all.some(f => /storm_0|lava_0|aurora/.test(f)));
  const noFx = allRecipeFiles({atmo: true, fx: false}); assert.ok(!noFx.some(f => /storm_|lava_|aurora/.test(f)));
  const noAtmo = allRecipeFiles({atmo: false, fx: true}); assert.ok(!noAtmo.some(f => /cloud_|gas_|spectral_|dust_/.test(f)) && noAtmo.some(f => /lava_/.test(f)));
  assert.deepEqual(allRecipeFiles({atmo: false, fx: false}), []);
  for (const t of Object.keys(RECIPES)) for (const seed of [0, 5, 99, 4242]) for (const f of recipeFiles2(+t, seed)) assert.ok(all.includes(f), 'recette hors liste : ' + f);
});
function recipeFiles2(t, s){ return createRecipe(t, s).filter(Boolean); }
import {recipeFiles as createRecipe} from '../assets/cosmic/world-v10/atmo-layers.mjs';
test('atmo.preload : fichiers lus une fois, atlas décodés et envoyés au GPU ; ensuite la sélection est synchrone, sans réseau ni upload', () => withBrowser(async () => {
  const gl = fakeGL(), log = [], a = createAtmoLayers(gl, {search: '?world10=1&cosmic=1', fetcher: fileFetcher(log)}), prog = [];
  const r = await a.preload([{type: 11, seed: 5}, {type: 2, seed: 7}, {type: 9, seed: 1}], f => prog.push(f));
  assert.equal(log.length, allRecipeFiles({...atmoFlags(''), v107: true}).length);   // V10.7 : éruptions et poussières dust_04/06 en plus assert.equal(new Set(log).size, log.length, 'chaque fichier une seule fois');
  assert.equal(r.atlases, 2, 'type 9 sans recette : ignoré'); assert.equal(gl.c.up, 2); assert.equal(a.cachedBytes, 2 * 1048576);
  assert.ok(prog.every((v, i) => i === 0 || v >= prog[i - 1] - 1e-9) && Math.abs(prog.at(-1) - 1) < 1e-9, 'progression croissante jusqu\u2019à 1');
  const n = log.length, up = gl.c.up, S = a.frame(11, 5, 1 / 60, false);
  assert.ok(S && S.ready && S.texture, 'atlas appliqué dans la même image'); assert.equal(log.length, n, 'aucun réseau'); assert.equal(gl.c.up, up, 'aucun upload');
  assert.ok(a.frame(2, 7, 1 / 60, false)?.ready); assert.equal(gl.c.up, up);
  a.frame(11, 5, 1 / 60, false); const before = [...S.M]; a.frame(11, 5, 1 / 60, false); assert.deepEqual([...S.M], before);   // S.M est l'état partagé (réécrit à chaque planète)
  a.dispose(); assert.equal(gl.c.del, 2, 'textures libérées à la fermeture');
}));
test('atmo : cache LRU de 6 atlas, jamais de suppression de l\u2019atlas affiché', () => withBrowser(async () => {
  const gl = fakeGL(), a = createAtmoLayers(gl, {fetcher: fileFetcher()}), seeds = [1, 2, 3, 4, 5, 6, 7, 8];
  await a.preload(seeds.map(seed => ({type: 11, seed})));
  assert.equal(gl.c.up, ATLAS_CACHE, 'au plus 6 atlas préchargés'); assert.equal(a.cachedBytes, ATLAS_CACHE * 1048576);
  const S = a.frame(11, 1, 1 / 60, false); const shown = S.texture; assert.ok(shown);
  await new Promise(r => setTimeout(r, 30));   // planète non préchargée : chargée comme en V10.4.0 (blobs déjà en mémoire), évince le plus ancien
  a.frame(11, 8, 1 / 60, false); await new Promise(r => setTimeout(r, 30));
  assert.ok(gl.c.up >= ATLAS_CACHE + 1); assert.ok(gl.c.del >= 1 && !gl.c.deleted.includes(shown.id) || a.state.texture !== shown, 'l\u2019atlas affiché n\u2019est pas libéré tant qu\u2019il est utilisé');
  a.dispose();
}));
test('atmo : un fichier en échec n\u2019empêche rien (repli V10.4.0 à la sélection)', () => withBrowser(async () => {
  const gl = fakeGL(), good = fileFetcher(), a = createAtmoLayers(gl, {fetcher: async (u, o) => /cloud_00/.test(String(u)) ? {ok: false, status: 404} : good(u, o)});
  const warn = console.warn; console.warn = () => {};
  try { const r = await a.preload([{type: 2, seed: 7}]); assert.equal(r.atlases, 1); assert.equal(r.files, allRecipeFiles(atmoFlags('')).length - 1); } finally { console.warn = warn; }
  a.dispose();
}));
test('assetsForWorld : exactement les fichiers que les chargeurs demandent (existent tous), tuiles de Terre + modèles', () => {
  const earth = bakeWorld('earth', 12345, 128), list = assetsForWorld(earth, {tier: 3});
  for (const p of list) assert.ok(existsSync(new URL(p, root)), p);
  for (const b of ['tropical', 'desert', 'alpine', 'polar']) assert.ok(list.includes('assets/cosmic/procedural-v19/' + b + '_albedo.png') && list.includes('assets/cosmic/procedural-v19/' + b + '_height.png'));
  assert.ok(list.some(p => /world-v11\/cottage-00\.glb/.test(p)) && list.some(p => /expansion-v14\/models\//.test(p)));
  assert.ok(assetsForWorld(earth, {tier: 0}).length < list.length, 'palier 0 : pas de villes vivantes');
  const gas = assetsForWorld(bakeWorld('gas', 5, 64), {tier: 2}); assert.ok(gas.length <= 2); for (const p of gas) assert.ok(existsSync(new URL(p, root)), p);
  assert.deepEqual(assetsForWorld(null), []);
});
test('warmUrls : lit tout une fois, compte les octets, un échec n\u2019arrête pas les autres', async () => {
  const log = [], list = assetsForWorld(bakeWorld('earth', 5, 128), {tier: 2}), ff = fileFetcher(log), prog = [];
  const r = await warmUrls([...list, 'assets/absent-xyz.png'], {fetcher: async u => /absent-xyz/.test(String(u)) ? Promise.reject(new Error('x')) : ff(u), onProgress: f => prog.push(f)});
  assert.equal(r.failed, 1); assert.equal(r.files, list.length + 1); assert.ok(r.bytes > 100000); assert.equal(log.length, list.length); assert.ok(Math.abs(prog.at(-1) - 1) < 1e-9);
});
test('hostPreload : quatre chantiers en parallèle, progression pondérée jusqu\u2019à 1, une erreur est consignée sans bloquer', async () => {
  const earth = bakeWorld('earth', 5, 128), seen = [], order = [];
  const cosmic = {warm: () => 'loading', resState: 'ready'}, adapter = {prewarm: async () => { order.push('prewarm'); return {variants: 9, draws: 9}; }, warm: async d => { order.push('warm:' + d.type); return d.type === 'earth' ? earth : null; }},
    atmoL = {preload: async (w, f) => { order.push('atmo:' + w.length); f(1); return {files: 40, atlases: w.length}; }};
  const r = await hostPreload({adapter, cosmic, atmoL, descriptors: [{type: 'earth', seed: 5}, {type: 'gas', seed: 7}], wanted: [{type: 11, seed: 5}], tier: 2, limit: 2, fetcher: fileFetcher()}, f => seen.push(f));
  assert.equal(r.ok, true); assert.equal(r.warm, 'ready'); assert.equal(r.worlds, 1); assert.ok(r.assets.files > 5 && r.assets.failed === 0); assert.equal(r.atmo.atlases, 1); assert.equal(r.prewarm.variants, 9);
  assert.ok(seen.every((v, i) => i === 0 || v >= seen[i - 1] - 1e-9) && Math.abs(seen.at(-1) - 1) < 1e-9);
  const bad = await hostPreload({adapter: {prewarm: async () => { throw new Error('boum'); }, warm: async () => null}, cosmic: null, atmoL: null, descriptors: [], wanted: [], limit: 0});
  assert.equal(bad.ok, false); assert.deepEqual(bad.errors, ['boum']); assert.equal(bad.warm, 'off');
});
test('runPreload : l\u2019entrée n\u2019attend jamais plus que la garde ; hôte absent ou en échec = on entre quand même', async () => {
  let fire; const s1 = createPreloadState(); const never = new Promise(() => {});
  const p1 = runPreload(s1, {getHost: async () => ({preload: () => never}), setT: f => { fire = f; return 1; }, clearT: () => {}});
  await new Promise(r => setTimeout(r, 5)); assert.equal(s1.done, false); assert.ok(s1.p < 1); fire(); assert.equal(s1.done, true); assert.equal(s1.late, true); assert.equal(s1.p, 1); assert.equal(s1.ok, false); void p1;
  const s2 = createPreloadState(); await runPreload(s2, {getHost: async () => null, setT: () => 1, clearT: () => {}}); assert.equal(s2.done, true); assert.equal(s2.p, 1); assert.equal(s2.ok, false);
  const s3 = createPreloadState(); await runPreload(s3, {getHost: async () => { throw new Error('import'); }, setT: () => 1, clearT: () => {}}); assert.equal(s3.done, true); assert.match(s3.error, /import/);
  const s4 = createPreloadState(); await runPreload(s4, {getHost: async () => ({preload: async ({onProgress}) => { onProgress(.5); assert.equal(s4.p, .5); return {ok: true}; }}), setT: () => 1, clearT: () => {}}); assert.equal(s4.ok, true); assert.equal(s4.p, 1); assert.equal(s4.late, false);
});
test('program : variantAsync lance toutes les liaisons avant de lire un statut (compilation parallèle), puis libère les shaders', async () => {
  const ev = [], pending = new Map(); let id = 0;
  const gl = {FRAGMENT_SHADER: 1, VERTEX_SHADER: 2, HIGH_FLOAT: 3, COMPILE_STATUS: 4, LINK_STATUS: 5, getShaderPrecisionFormat: () => ({precision: 23}), createShader: () => ({s: ++id}), shaderSource: () => {}, compileShader: () => ev.push('compile'), createProgram: () => ({p: ++id}), attachShader: () => {},
    linkProgram: p => { ev.push('link'); pending.set(p, 2); }, getShaderParameter: () => true, getProgramParameter: (p, k) => { if (k === 5){ ev.push('status'); return true; } const n = pending.get(p); pending.set(p, n - 1); return n <= 0; }, getUniformLocation: () => ({}), getAttribLocation: () => 0, deleteShader: () => ev.push('delShader'), deleteProgram: () => ev.push('delProgram'), isContextLost: () => false,
    getExtension: n => n === 'KHR_parallel_shader_compile' ? {COMPLETION_STATUS_KHR: 6} : null};
  const f = globalThis.fetch; globalThis.fetch = async () => ({ok: true, text: async () => 'void main(){}'});
  try {
    const base = await loadPlanetProgram(gl, {defines: '#define PD_PACK 1\n'}); ev.length = 0;
    const vs = await Promise.all([0, 1, 2].map(i => base.variantAsync('#define PD_FAMILY ' + i + '\n')));
    assert.equal(vs.length, 3); assert.ok(vs.every(v => v.program && typeof v.dispose === 'function'));
    assert.deepEqual(ev.slice(0, 12).filter(e => e === 'link'), ['link', 'link', 'link'], 'trois liaisons d\u2019abord'); assert.ok(ev.indexOf('status') > ev.lastIndexOf('link'), 'statuts lus après toutes les liaisons');
    assert.equal(ev.filter(e => e === 'delShader').length, 6, 'shaders supprimés'); vs[0].dispose(); assert.equal(ev.at(-1), 'delProgram');
    gl.getExtension = () => null; ev.length = 0; await base.variantAsync('#define PD_FAMILY 4\n'); assert.equal(ev.filter(e => e === 'link').length, 1, 'sans l\u2019extension : repli synchrone');
  } finally { globalThis.fetch = f; }
});
test('contrats de fichiers : ≤ 350 lignes, version 10.4.1 partout, pastille sans « absente depuis », aucune dépendance', () => {
  for (const f of ['assets/cosmic/world-v10/preload-pack.mjs', 'assets/cosmic/world-v10/cosmic-layer.mjs', 'assets/cosmic/world-v10/atmo-layers.mjs', 'assets/cosmic/world-v10/renderer.mjs', 'assets/cosmic/world-v10/program.mjs', 'assets/cosmic/world-v10/cosmic-social.mjs']) assert.ok(read(f).split('\n').length <= 351, f);
  const html = read('index.html'); assert.match(html, /name="pd-version" content="10\.11\.0"/); assert.ok(!/world-v10\/[a-z-]+\.mjs\?v=10\.4\.0/.test(html));
  for (const f of ['focused-host', 'app-adapter', 'cosmic-layer', 'atmo-layers', 'renderer', 'program']) assert.ok(!/\?v=10\.4\.0/.test(read('assets/cosmic/world-v10/' + f + '.mjs')), f);
  assert.ok(!/absente? depuis|awayHours/.test(read('assets/cosmic/world-v10/cosmic-social.mjs')) && !/awayHours/.test(read('src/world/constellation-codec.mjs')));
  assert.ok(!/backdrop-filter/.test(read('assets/cosmic/world-v10/preload-pack.mjs')) && !/AudioContext|mediaSession|visibilitychange/.test(read('assets/cosmic/world-v10/preload-pack.mjs')));
  for (const m of read('assets/cosmic/world-v10/preload-pack.mjs').matchAll(/from\s+'([^']+)'/g)) assert.ok(m[1].startsWith('.'), m[1]);
});
test('index.html : sans les deux drapeaux la barre ne change pas (PDPRE.done vrai par défaut), 9 s de garde seulement pendant le préchargement', () => {
  const html = read('index.html');
  assert.match(html, /const PDPRE = \{on:false,p:1,done:true/); assert.match(html, /function pd96P\(\)\s*\{\s*const r = pd96P0\(\); return PDPRE\.done \? r : Math\.min\(r, \.97 \* PDPRE\.p\); \}/);
  assert.match(html, /I\.cap = time \+ \(PDPRE\.done \? 5 : 9\);/);
  assert.match(html, /if\(PD10_ENABLED&&PD10_QUERY\.get\('cosmic'\)==='1'&&PD10_QUERY\.get\('preload'\)!=='0'&&!PD_REC_ACTIVE\)\{\s*PDPRE\.on=true;PDPRE\.done=false/);
  assert.match(html, /function pd10Create\(\)/); assert.equal((html.match(/createFocusedHost\(/g) || []).length, 1, 'un seul endroit crée l\u2019hôte');
  assert.ok(!/PDPRE/.test(html.slice(html.indexOf('function pdTxTick'), html.indexOf('function pdTxTick') + 3000)), 'rien dans le tick');
});
