// PlanèteDot V10.8.0 (Dot, 24/12/2026) : lumières revalorisées, planètes 3D vues hors visite, interface harmonisée,
// et V10 + pack cosmique par défaut (« / » sans paramètre = ?world10=1&cosmic=1 ; ?world10=0 ramène l'ancienne V9).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {v108Flag, V108_KEYS} from '../assets/cosmic/world-v10/v106-flags.mjs';
import {harmonyFlag, HARMONY_CSS, HARMONY_CLASS, mountHarmonyUi} from '../src/ui/harmony-ui.mjs';
import {S0, MAX_SECONDARY, MIN_DIAMETER, createSecondaryPlanets} from '../assets/cosmic/world-v10/secondary-planets.mjs';

const root = new URL('../', import.meta.url), W = 'assets/cosmic/world-v10/';
const read = f => readFileSync(new URL(f, root), 'utf8'), lines = f => read(f).split('\n').length - (read(f).endsWith('\n') ? 1 : 0);
const html = read('index.html'), BASE = 'c84fa8f';
const SWITCH = html.split('\n').find(l => l.includes('V10.8 (Guillaume, 24/12/2026)') && l.includes('history.replaceState'));
// exécute la ligne de bascule par défaut sur une URL, renvoie la recherche réécrite
function switched(search, hash = ''){
  const location = {search, hash, pathname: '/'}; let state = null;
  const history = {state: null, replaceState(s, _t, url){ state = url; const i = url.indexOf('?'); location.search = i < 0 ? '' : url.slice(i).replace(/#.*$/, ''); }};
  new Function('location', 'history', SWITCH)(location, history);
  return {search: location.search, rewritten: state};
}

test('V10.8 · « / » sans paramètre charge V10 + pack cosmique ; ?world10=0 reste V9 ; ?cosmic=0 garde V10 sans pack', () => {
  assert.ok(SWITCH, 'ligne de bascule V10.8 présente');
  assert.equal(switched('').search, '?world10=1&cosmic=1');
  assert.equal(switched('?world10=0').search, '?world10=0'); assert.equal(switched('?world10=0').rewritten, null);
  assert.equal(switched('?cosmic=0').search, '?cosmic=0&world10=1');
  assert.equal(switched('?world10=1&cosmic=1').rewritten, null);
});

test('V10.8 · la bascule garde les autres paramètres et le #fragment, et passe avant tout lecteur de world10', () => {
  assert.equal(switched('?g=guillaumdot').search, '?g=guillaumdot&world10=1&cosmic=1');
  assert.equal(switched('?world10=0&g=guillaumdot').search, '?world10=0&g=guillaumdot');
  const h = switched('?g=x&cosmic=0&p=abc', '#frag'); assert.equal(h.search, '?g=x&cosmic=0&p=abc&world10=1'); assert.ok(h.rewritten.endsWith('#frag'));
  const at = html.indexOf(SWITCH), first = html.indexOf('<script>\n');
  assert.ok(at > first && at < html.indexOf('const PD_W10'), 'avant PD_W10');
  assert.ok(at < html.indexOf('const PD10_ENABLED'), 'avant PD10_ENABLED');
  const before = html.slice(0, at);
  assert.ok(!/<script(?![^>]*supabase)[^>]*>[\s\S]*location\.search/.test(before.slice(before.lastIndexOf('<body'))), 'aucun script avant la bascule ne lit location.search');
  const tags = html.slice(0, at).match(/<script\b[^>]*>/gi) || [];
  assert.ok(tags.every(t => /\ssrc=/.test(t) || t === '<script>'), 'aucun script en ligne avant la bascule');
  assert.equal(tags.filter(t => t === '<script>').length, 1, 'la bascule est dans le script principal');
});

test('V10.8 · drapeau cpack108 : actif sous world10+cosmic, coupé par ?cpack108=0 et les retours précédents', () => {
  assert.equal(v108Flag('?world10=1&cosmic=1'), true); assert.equal(v108Flag('?world10=1'), false); assert.equal(v108Flag('?world10=0'), false);
  for (const k of ['cpack', 'cpack105', 'cpack106', 'cpack107', 'cpack108']){ assert.equal(v108Flag('?world10=1&cosmic=1&' + k + '=0'), false, k); assert.ok(V108_KEYS.includes(k), k); }
  assert.equal(harmonyFlag('?world10=1&cosmic=1&cpack108=0'), false);
  assert.equal(createSecondaryPlanets(null, null, {search: '?world10=1&cosmic=1'}), null);
  assert.equal(mountHarmonyUi({doc: null, search: '?world10=1&cosmic=1'}), null);
});

test('V10.8 · planètes secondaires : branchées sous pd108, shader GLSL ES 3.00 déclaré dans l\'ordre, sans rayures du calque nuage', () => {
  const ui = read('src/ui/apple-ui.mjs'), sec = read(W + 'secondary-planets.mjs');
  assert.ok(ui.includes('secondary-planets.mjs?v=10.9.0') && ui.includes('harmony-ui.mjs?v=10.8.0'));
  assert.ok(html.includes('globalThis.PD108G'), 'accès drawBody/planetBody exposé');
  assert.ok(sec.includes('v108Flag(search)'), 'gated par v108Flag');
  assert.equal(MAX_SECONDARY, 4); assert.equal(MIN_DIAMETER, 48);
  assert.ok(S0[11] && S0[1]);
  const fs = sec.match(/const FS = `([\s\S]*?)`;/)[1];
  assert.ok(fs.indexOf('float vn(') < fs.indexOf('float fbm('), 'vn déclarée avant fbm (GLSL ES 3.00)');
  assert.ok(!/texture\(uS0/.test(fs), 'le calque nuage rayé n\'est plus plaqué sur la surface');
  assert.ok(!/requestAnimationFrame|backdrop-filter|1e8bf1/i.test(sec));
  assert.ok(sec.includes('vec3(.075)'), 'côté nuit plafonné');
});

test('V10.8 · interface harmonisée : classe pd108, sans flou ni #1e8bf1', () => {
  assert.equal(HARMONY_CLASS, 'pd108');
  assert.ok(!/backdrop-filter|1e8bf1/i.test(HARMONY_CSS));
  assert.ok(!/requestAnimationFrame/.test(read('src/ui/harmony-ui.mjs')));
});

test('V10.8 · verrous : version, 7 RAF, fichiers ≤ 350 lignes, cosmic-layer/ground intouchés, RELAIS ≤ 135, og/twitter intacts', () => {
  assert.match(html, /<meta name="pd-version" content="10\.11\.0">/);
  assert.equal((html.match(/requestAnimationFrame/g) || []).length, 7);
  assert.ok(!/1e8bf1/i.test(html));
  assert.equal((html.match(/backdrop-filter/g) || []).length, (execFileSync('git', ['show', BASE + ':index.html'], {cwd: new URL('.', root), encoding: 'utf8', maxBuffer: 64 << 20}).match(/backdrop-filter/g) || []).length, 'aucun backdrop-filter ajouté');
  assert.equal(lines(W + 'cosmic-layer.mjs'), 350); assert.equal(lines(W + 'cosmic-ground.mjs'), 349);
  const walk = d => readdirSync(new URL(d, root), {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(d + e.name + '/') : (/\.(m?js)$/.test(e.name) ? [d + e.name] : []));
  for (const f of walk('assets/').concat(walk('src/'))) assert.ok(lines(f) <= 350, f + ' : ' + lines(f));
  for (const f of [W + 'secondary-planets.mjs', 'src/ui/harmony-ui.mjs']) assert.ok(lines(f) <= 350, f);
  assert.ok(read('RELAIS.md').split('\n').length <= 135);
  for (const k of ['V10.8', 'world10=0', 'cpack108=0']) assert.ok(read('RELAIS.md').includes(k), k);
  try {
    const changed = execFileSync('git', ['diff', '--name-only', BASE], {cwd: new URL('.', root), encoding: 'utf8'}).trim().split('\n');
    if (changed.includes(W + 'cosmic-layer.mjs') || changed.includes(W + 'cosmic-ground.mjs')) assert.ok(read(W + 'cosmic-layer.mjs').includes('createPhotoLink') && read(W + 'cosmic-ground.mjs').includes('createPhotoGround'), 'seulement la descente V10.10');
    const d = execFileSync('git', ['diff', '-U0', BASE, '--', 'index.html'], {cwd: new URL('.', root), encoding: 'utf8'}).split('\n');
    const touched = d.filter(l => /^[-+]/.test(l) && !/^(\+\+\+|---)/.test(l)).join('\n');
    assert.ok(!/og:|twitter:|MediaSession|mediaSession|visibilitychange|requestAnimationFrame|backdrop-filter|1e8bf1|<audio/i.test(touched), 'partage, audio, boucles et flous intacts');
  } catch (e){ if (e.code === 'ERR_ASSERTION') throw e; }
});
