// PlanèteDot V10.7.0 (Dot, 10/12/2026) : reliefs exagérés visibles de l'orbite (Lot 1) et messages de zone unifiés (Lot 2).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {v107Flag, V107_KEYS} from '../assets/cosmic/world-v10/v106-flags.mjs';
import {dispFor, DISP_V107, DISP_LO} from '../assets/cosmic/world-v10/renderer.mjs';
import {maskLuma, packSurface, SURFACE_UNIT, SURFACE_SIZE, SURFACE_FILES, createSurfaceMasks} from '../assets/cosmic/world-v10/surface-masks.mjs';
import {recipeFiles, RECIPES_V107, allRecipeFiles, atmoFlags} from '../assets/cosmic/world-v10/atmo-layers.mjs';
import {SPRITE_FILES, SPRITE_TILE} from '../assets/cosmic/world-v10/particles.mjs';
import {zoneV107, byline, shortAuthor, OUT_V106, OUT_V107, PING_GAP, AUTHOR_MAX} from '../src/social/zone-bubbles.mjs';
import {zoneGlassFlag, mountZoneGlass, ZONE_CSS, ZGLASS, ZONE_STYLE_ID} from '../src/ui/zone-glass.mjs';

const root = new URL('../', import.meta.url), W = 'assets/cosmic/world-v10/';
const read = f => readFileSync(new URL(f, root), 'utf8'), lines = f => read(f).split('\n').length - 1;
const ON = '?world10=1&cosmic=1';

test('V10.7 · drapeau cpack107 : seulement sous world10+cosmic, retours cpack107/cpack106/cpack105/cpack', () => {
  assert.equal(v107Flag(ON), true); assert.equal(v107Flag(''), false); assert.equal(v107Flag('?world10=1'), false);
  for (const k of ['cpack', 'cpack105', 'cpack106', 'cpack107']) assert.equal(v107Flag(ON + '&' + k + '=0'), false, k);
  assert.ok(V107_KEYS.includes('cpack107'));
  assert.equal(zoneV107(ON), true); assert.equal(zoneV107(ON + '&cpack107=0'), false); assert.equal(zoneV107(ON + '&cpackUi=0'), false); assert.equal(zoneV107(''), false);
  assert.equal(zoneGlassFlag(ON), true); assert.equal(zoneGlassFlag(ON + '&cpack107=0'), false);
});

test('V10.7 · Lot 1 : déplacement des sommets par famille, verrou de plongée, relief orbite ×0,32', () => {
  assert.deepEqual(DISP_V107, [.068, .068, .085, .085, .068, 0, .068]);
  assert.equal(dispFor(3, 0), .085); assert.equal(dispFor(2, 0), .085); assert.equal(dispFor(0, 0), .068); assert.equal(dispFor(5, 0), 0, 'géante gazeuse lisse');
  assert.equal(dispFor(3, .15), 0); assert.equal(dispFor(0, .5), 0); assert.ok(Math.abs(dispFor(3, .075) - .0425) < 1e-9, 'demi-plongée : moitié');
  assert.equal(DISP_LO[0], .5, 'Terre : plaines et villes à plat');
  const r = read(W + 'renderer.mjs'), p = read(W + 'program.mjs'), f = read(W + 'planet-fragment.glsl'), ra = read(W + 'relief-atmosphere.glsl');
  assert.ok(r.includes('RELIEF=V7?.32:V6?.22:.12') && r.includes('#define PD107 1') && r.includes('V7?3:tier'));
  assert.ok(p.includes('pow(smoothstep(uDisp.y,.98,th.r),1.55)') && p.includes("'uDisp'") && p.includes("'uSurfMask'"));
  assert.ok(f.includes('smoothstep(.74,.92,terrain.r)') && f.includes('mix(.76,1.08,'));
  assert.ok(ra.includes('2.4') && ra.includes('1.-.88*occlusion'));
  assert.ok(read(W + 'scene-bridge.mjs').includes('relief107'), 'les sommets dépassent le bord analytique .92');
});

test('V10.7 · Lot 1 : atlas de surface RGBA sur l\'unité 7 (strates, canopée, moraine, récif)', () => {
  assert.equal(SURFACE_UNIT, 7); assert.equal(SURFACE_SIZE, 128); assert.equal(SURFACE_FILES.length, 4);
  const rgba = new Uint8ClampedArray([255,255,255,255, 0,0,0,255, 0,0,0,255, 255,255,255,255]), l = maskLuma(rgba, 2);
  assert.equal(l.length, 4); for (const v of l) assert.ok(v >= 0 && v <= 255);
  const packed = packSurface([l, null, l, null], 2);
  assert.equal(packed.length, 16); assert.equal(packed[1], 128); assert.equal(packed[3], 128, 'masque absent = neutre');
  assert.equal(createSurfaceMasks(null), null);
  assert.ok(lines(W + 'surface-masks.mjs') <= 140);
});

test('V10.7 · Lot 1 : éruption volcanique filaire, voile dust_04/06 ≤ .16, sprites des particules', () => {
  const v = recipeFiles(4, 1, true, true), old = recipeFiles(4, 1, true, false);
  assert.ok(v.some(x => x && x.includes('eruption_0')) && !old.some(x => x && x.includes('eruption_0')));
  for (const t of [4, 10]) for (const k in (RECIPES_V107[t].vks || {})) assert.ok(RECIPES_V107[t].vks[k] <= .16, k);
  assert.ok(allRecipeFiles({...atmoFlags(''), v107: true}).length > allRecipeFiles(atmoFlags('')).length);
  assert.equal(SPRITE_FILES.length, 4); assert.ok(SPRITE_FILES.every(x => x.startsWith('assets/cosmic/world/fx-v07/')));
  assert.equal(SPRITE_TILE.length, 5);
  const pa = read(W + 'particles.mjs'); assert.ok(pa.includes('uSprite') && pa.includes('UNLIT_CAP'));
});

test('V10.7 · Lot 2 : bulles éditoriales (Toi, auteur tronqué, +N), sortie .45 s, tintement ≤ 1 / 4 s', () => {
  assert.equal(OUT_V107, .45); assert.equal(OUT_V106, .18); assert.equal(PING_GAP, 4); assert.equal(AUTHOR_MAX, 18);
  assert.equal(byline(3, 'Moi', true), 'Toi'); assert.equal(byline(3, 'Moi', false), 'Toi · envoyé');
  assert.equal(byline(2, 'x', true), 'Dot · Artiste');
  const long = 'Constellation lointaine';
  assert.equal(shortAuthor(long).length, 18); assert.ok(shortAuthor(long).endsWith('…')); assert.equal(shortAuthor('Lune'), 'Lune');
  assert.equal(byline(1, long, true), '↳ ' + shortAuthor(long)); assert.equal(byline(1, long, false), '↳ ' + long, 'V10.6/V9 identique');
  const z = read('src/social/zone-bubbles.mjs');
  assert.ok(z.includes('now - lastPing >= PING_GAP') && z.includes("' messages dans cette zone'") && z.includes("node('b','pdZ-n',card)"));
  assert.ok(z.includes("s.caption.data = s.count === 1 ? s.message : counts[s.count];"), 'chemin V9 conservé');
});

test('V10.7 · Lot 2 : verre unique des messages de zone, sans flou, entrée .42 s / sortie .45 s, mouvement réduit', () => {
  assert.ok(ZONE_CSS.includes(ZGLASS.bg) && ZGLASS.bg === 'linear-gradient(160deg,rgba(14,20,32,.80),rgba(9,13,22,.68))');
  assert.ok(ZONE_CSS.includes('1px solid rgba(255,255,255,.13)') && ZONE_CSS.includes('inset 0 1px 0 rgba(255,255,255,.14)') && ZONE_CSS.includes('0 8px 24px rgba(0,0,0,.34)'));
  for (const s of ['.pdZ-card', '.pdZ-detail', '.lab.zu', '#toast', '#pd10Tag', '#evo', 'border-radius:999px', 'border-radius:16px', '.42s', '.45s', 'translateY(6px) scale(.97)', 'prefers-reduced-motion:reduce', 'linear-gradient(to bottom,rgba(255,255,255,.35),transparent)', 'height:1.5px'])
    assert.ok(ZONE_CSS.includes(s), s);
  assert.ok(!/backdrop-filter|1e8bf1|ff4fd8|clip-path/i.test(ZONE_CSS));
  const cls = new Set(), kids = [], doc = {documentElement: {classList: {add: c => cls.add(c), remove: c => cls.delete(c)}}, head: {appendChild: e => kids.push(e)},
    getElementById: () => null, createElement: () => ({remove() { kids.pop(); }})};
  assert.equal(mountZoneGlass({doc, search: ON + '&cpack107=0'}), null);
  const h = mountZoneGlass({doc, search: ON}); assert.ok(h && cls.has('pd107') && kids[0].id === ZONE_STYLE_ID);
  h.dispose(); assert.ok(!cls.has('pd107') && kids.length === 0);
  assert.ok(read('src/ui/apple-ui.mjs').includes('mountZoneGlass({doc, search})'));
});

test('V10.7 · verrous : version, index.html minimal, 7 RAF, fichiers ≤ 350, cosmic-layer/ground intouchés, RELAIS ≤ 150', () => {
  const html = read('index.html');
  assert.match(html, /<meta name="pd-version" content="10\.11\.0">/);
  for (const f of ['zone-bubbles.mjs?v=10.7.0', 'apple-ui.mjs?v=10.7.0', 'focused-host.mjs?v=10.10.6', 'preload-pack.mjs?v=10.10.6']) assert.ok(html.includes(f), f);
  assert.equal((html.match(/requestAnimationFrame/g) || []).length, 7);
  assert.ok(!/1e8bf1/i.test(html)); assert.doesNotMatch(html, /backdrop-filter\s*:\s*(?!none)/i); assert.ok(!/absente? depuis/.test(html));
  assert.equal(lines(W + 'cosmic-layer.mjs'), 350); assert.equal(lines(W + 'cosmic-ground.mjs'), 349);
  for (const f of ['renderer.mjs', 'program.mjs', 'scene-bridge.mjs', 'surface-masks.mjs', 'atmo-layers.mjs', 'particles.mjs', 'preload-pack.mjs', 'v106-flags.mjs'].map(x => W + x)
    .concat(['src/social/zone-bubbles.mjs', 'src/ui/zone-glass.mjs', 'src/ui/apple-ui.mjs'])) assert.ok(lines(f) <= 350, f + ' : ' + lines(f));
  assert.ok(lines('src/ui/apple-ui.mjs') <= 180);
  const relais = read('RELAIS.md'); assert.ok(relais.split('\n').length <= 150);
  for (const k of ['V10.7.0', '1a5aa92', 'cpack107=0', 'surface-masks.mjs', 'zone-glass.mjs']) assert.ok(relais.includes(k), k);
  try {
    const changed = execFileSync('git', ['diff', '--name-only', '1a5aa92'], {cwd: new URL('.', root), encoding: 'utf8'}).trim().split('\n');
    if (changed.includes(W + 'cosmic-layer.mjs') || changed.includes(W + 'cosmic-ground.mjs')) assert.ok(read(W + 'cosmic-layer.mjs').includes('createPhotoLink') && read(W + 'cosmic-ground.mjs').includes('createPhotoGround'), 'seulement la descente V10.10');
    const d = execFileSync('git', ['diff', '-U0', '1a5aa92', '--', 'index.html'], {cwd: new URL('.', root), encoding: 'utf8'}).split('\n');
    const added = d.filter(l => l.startsWith('+') && !l.startsWith('+++')), removed = d.filter(l => l.startsWith('-') && !l.startsWith('---'));
    assert.ok(added.length <= 8 + 19 + 1 + 9 + 7 + 4 + 82 + 24 /* V10.11 : netteté reconstruite, verre, finitions uP111 */ /* V10.10.5 : cadence de l'écran, premiers dessins étalés */ /* V10.10.2 : témoin de démarrage ; V10.10 : budget photo et descente continue (tests/cosmic-pack-v1010.test.mjs) */ && removed.length <= 8 + 19 + 5 + 3 + 2 + 54 /* V10.9 « en mieux » : réglages du shader photo V9 */, 'diff : ' + added.length + '/' + removed.length);   // V10.7.1 : +19/+19 crochets de la story fluide (verrouillés par story-recording-v1071.test.mjs)
    assert.ok(!/og:|twitter:|MediaSession|mediaSession|visibilitychange|requestAnimationFrame|backdrop-filter|1e8bf1/i.test(added.concat(removed).join('\n')));
  } catch (e){ if (e.code === 'ERR_ASSERTION') throw e; }
});
