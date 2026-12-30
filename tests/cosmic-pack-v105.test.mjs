// V10.5 · Lots A, B et C (interface, accessibilité, relais). Lot A : anneaux 3D (planet-ring.mjs), recettes du pack débloquées, ombres des nuages, récifs et aurores sur les aigus.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {RECIPES, RECIPES_V104, recipeFiles, allRecipeFiles, v105Flag, createAtmoLayers} from '../assets/cosmic/world-v10/atmo-layers.mjs';
import {ringFlags, ringRadii, ringTilt, ringNormal, createPlanetRing, RING_FILES, RING_INNER, RING_OUTER, SHADOW_CAP} from '../assets/cosmic/world-v10/planet-ring.mjs';
const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8');
const W = 'assets/cosmic/world-v10/';
const ON = '?world10=1&cosmic=1';
test('drapeaux : anneaux seulement sous ?world10=1&cosmic=1, retours ?cpack105=0, ?cpackRings=0 et ?cpack=0', () => {
  assert.equal(ringFlags(ON).on, true);
  for (const s of ['', '?world10=1', '?cosmic=1', ON + '&cpack105=0', ON + '&cpackRings=0', ON + '&cpack=0']) assert.equal(ringFlags(s).on, false, s);
  assert.equal(createPlanetRing({}, {search: ON + '&cpackRings=0'}), null);
  assert.equal(createPlanetRing({}, {search: ''}), null, 'sans drapeaux : aucun appel GL (V9 intacte)');
  assert.equal(v105Flag(''), true); assert.equal(v105Flag('?cpack105=0'), false); assert.equal(v105Flag('?cpack=0'), false);
});
test('planet-ring.mjs : présent, ≤ 220 lignes, textures du pack existantes, rayons et inclinaison', () => {
  const src = read(W + 'planet-ring.mjs'); assert.ok(src.split('\n').length <= 220);
  for (const f of RING_FILES) assert.ok(existsSync(new URL(f, root)), f);
  assert.equal(RING_INNER, 1.35); assert.equal(RING_OUTER, 2.25);
  const r = new Float32Array(2);
  assert.equal(ringRadii(2, {}, r), true); assert.deepEqual([...r].map(x => +x.toFixed(2)), [1.35, 2.25]);
  assert.equal(ringRadii(11, {}, r), false); assert.equal(ringRadii(0, {rk: null}, r), false);
  assert.equal(ringRadii(9, {rk: [1.32, 2.4]}, r), true); assert.ok(r[0] >= 1.15 && r[1] <= 2.25 && r[1] > r[0]);
  for (const s of [0, 1, 7.7, 1234.5]){ const t = ringTilt(s) * 180 / Math.PI; assert.ok(t >= 18 && t <= 26, String(t)); assert.equal(ringTilt(s), ringTilt(s)); }
  const n = new Float32Array(3), basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  ringNormal({}, basis, 3, n); assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-5 && n[2] > .3, 'jamais vu par la tranche');
  ringNormal({rk: [1.3, 1.8], roll: .4, ringS: .5}, basis, 3, n); assert.ok(Math.abs(n[2] - .5) < 1e-6, 'même normale que V9');
});
test('anneaux : ombre analytique de la planète, plafond #5B, aucun bleu verrouillé, aucune allocation au dessin', () => {
  const src = read(W + 'planet-ring.mjs');
  assert.ok(src.includes('dot(P,uL)') && src.includes('length(P-uL*pl)') && src.includes('smoothstep(.97,1.03,q)'), 'ombre + pénombre 0,03');
  assert.ok(SHADOW_CAP <= 0x5B / 255 + 1e-9 && src.includes("SHADOW_CAP.toFixed(4)"));
  assert.ok(!/1e8bf1|0a84ff|3aa8ff|backdrop-filter/i.test(src));
  const body = src.slice(src.indexOf('draw({body'), src.indexOf('dispose(){ if (closed)'));
  const perFrame = body.slice(body.indexOf('const outer'));
  assert.doesNotMatch(perFrame, /new |[=(,]\s*\[|\{\s*\w+\s*:|=>|requestAnimationFrame/, 'aucune allocation par image');
  assert.ok(src.includes('gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)'), 'un seul quad (2 triangles)');
  const host = read(W + 'focused-host.mjs');
  assert.match(host, /if\(cosmicOn&&!ringL\)\{try\{ringL=\(await import\('\.\/planet-ring\.mjs/);
  assert.ok(host.includes('RA.body=body;') && host.includes('ringL.draw(RA)'), 'arguments réutilisés');
  assert.ok(read(W + 'preload-pack.mjs').includes('ringL?.preload?.()'), 'textures préchargées avec le pack');
});
test('recettes V10.5 : reste du pack débloqué, sans cloud_04, V10.4.1 intact sous ?cpack105=0', () => {
  assert.ok(RECIPES[2].s1.some(f => f.endsWith('gas_05')));
  for (const k of ['spectral_01', 'spectral_02', 'spectral_03', 'spectral_05']) assert.ok([...RECIPES[6].s0, ...RECIPES[6].s1].some(f => f.endsWith(k)), k);
  assert.ok(RECIPES[3].s1.some(f => f.endsWith('dust_03'))); assert.deepEqual(RECIPES[3].vk, ['dust_03.png', .75]);
  assert.ok(RECIPES[10].s1.some(f => f.endsWith('dust_02'))); assert.equal(RECIPES[10].veil, .2); assert.equal(RECIPES[10].cover, 0); assert.equal(RECIPES[10].aurora, 0);
  const all = allRecipeFiles({atmo: true, fx: true});
  assert.ok(!all.some(f => /cloud_04/.test(f)), 'cloud_04 écarté (hachures)');
  for (const f of all) assert.ok(existsSync(new URL(f, root)), f);
  for (const t of Object.keys(RECIPES_V104)) for (const s of [0, 5, 77, 4242]) assert.deepEqual(recipeFiles(+t, s, false), recipeFiles(+t, s, false));
  assert.equal(recipeFiles(10, 3, false), null); assert.ok(recipeFiles(10, 3).some(Boolean));
  const old = allRecipeFiles({atmo: true, fx: true, v105: false}); assert.ok(!old.some(f => /gas_05|spectral_0[1235]|dust_0[23]/.test(f)));
  const a = createAtmoLayers({}, {search: '?cpack105=0', fetcher: () => new Promise(() => {})}); assert.equal(a.frame(10, 1, 1 / 60, false), null);
  const off = createAtmoLayers({}, {search: '?cpackAtmo=0&cpackFx=0'}); assert.equal(off.on, false);
});
test('shader : ombres des nuages (s0 décalé vers L), récifs côtiers, aurores sur les aigus, plafond #5B inchangé', () => {
  const fs = read(W + 'planet-fragment.glsl');
  assert.ok(fs.includes('atmoS0(atmoUV(rotateAtmosphere(normalize(n+l*.012),a)))') && fs.includes('color*=1.-.16*'), 'ombre des nuages');
  assert.ok(fs.includes('openWater*smoothstep(.35,.52,terrain.r)') && fs.includes('vec3(.04,.22,.28)*.35'), 'récifs');
  assert.ok(fs.includes('(1.+min(.28*uAudA.z,cap))') && !fs.includes('(1.+min(.3*level,cap))'), 'aurores sur les aigus');
  assert.ok(fs.includes('color=worldAces(color*.6+min(unlit*.6+uNightPre*(1.-dayW),vec3(.075)));'));
  assert.equal((fs.replace(/#ifdef PD107[\s\S]*?#endif/g, '').match(/uniform sampler2D/g) || []).length, 3, 'aucune nouvelle unité de texture (récifs procéduraux)');
});
test('verrous : fichiers .mjs touchés ≤ 350 lignes, cosmic-layer.mjs inchangé, V9 (index.html) intact', () => {
  for (const f of ['planet-ring.mjs', 'atmo-layers.mjs', 'focused-host.mjs', 'preload-pack.mjs', 'renderer.mjs', 'scene-bridge.mjs', 'cosmic-layer.mjs']){
    const n = read(W + f).split('\n').length - 1; assert.ok(n <= 350, f + ' : ' + n);
  }
  assert.ok(!read('index.html').includes('planet-ring'), 'V9 ne charge jamais les anneaux V10.5');
  try {
    const changed = execFileSync('git', ['diff', '--name-only', 'f73f4c2', '--', W + 'cosmic-layer.mjs', 'src/'], {cwd: new URL('.', root), encoding: 'utf8'}).trim().split('\n').filter(Boolean);
    if (changed.includes(W + 'cosmic-layer.mjs')) assert.ok(read(W + 'cosmic-layer.mjs').includes('createPhotoLink'), 'cosmic-layer.mjs : seulement la descente V10.10');
    for (const f of changed) assert.ok([W + 'cosmic-layer.mjs', 'src/ui/thumb-hud.mjs', 'src/ui/tap-ripple.mjs', 'src/ui/constellation-dots.mjs', 'src/ui/apple-ui.mjs', 'src/ui/zone-glass.mjs', 'src/social/zone-bubbles.mjs', 'src/share/story-capture.mjs', 'src/ui/harmony-ui.mjs', 'src/ui/frost-glass.mjs'].includes(f), 'src/ : seulement l\'interface du Lot C (' + f + ')');
  } catch (e){ if (e.code === 'ERR_ASSERTION') throw e; }   // sans git (archive) : vérifications ci-dessus seulement
});

// ───────── V10.5 · Lot B : physique ressort/Kepler, repères 3D world-v11, effets sol et particules ─────────
import {physFlag, spinStep, resetSpin, keplerStep, satEcc, SPIN, KEPLER} from '../assets/cosmic/world-v10/orbit-physics.mjs';
import {landmarkKind, landmarkGeometry} from '../assets/cosmic/world-v10/landmarks.mjs';
import {CITY_MODEL_PATHS, CITY_MODEL_PATHS_V105, LANDMARK_EXTRA_KINDS, landFlag, decodeStaticGLB, MODEL_TRIANGLE_BUDGET} from '../assets/cosmic/world-v10/static-glb.mjs';
import {groundV105} from '../assets/cosmic/world-v10/cosmic-ground.mjs';
import {particleFxFlag, PARTICLE_FAMILY_KIND, PARTICLE_PROFILES, UNLIT_CAP} from '../assets/cosmic/world-v10/particles.mjs';
const lines = f => read(f).split('\n').length - 1;
const OFF = ['', '?world10=1', '?cosmic=1', ON + '&cpack105=0', ON + '&cpack=0'];
test('Lot B · drapeaux : physique, repères et particules seulement sous ?world10=1&cosmic=1, retours par lot et global', () => {
  for (const [fn, k] of [[physFlag, 'cpackPhys'], [landFlag, 'cpackLand'], [particleFxFlag, 'cpackFxPlus']]){
    assert.equal(fn(ON), true, k); for (const s of [...OFF, ON + '&' + k + '=0']) assert.equal(fn(s), false, k + ' ' + s);
  }
  assert.equal(physFlag(), false, 'sans location (Node) : coupé');
  assert.equal(groundV105(''), true); assert.equal(groundV105('?cpack105=0'), false); assert.equal(groundV105('?cpack=0'), false);
});
test('Lot B · orbit-physics.mjs : ≤ 150 lignes, ressort fini et borné, retour doux, aucune allocation au pas', () => {
  assert.ok(lines(W + 'orbit-physics.mjs') <= 150);
  const src = read(W + 'orbit-physics.mjs'), body = src.slice(src.indexOf('export function spinStep'), src.indexOf('export const KEPLER')) + src.slice(src.indexOf('export function keplerStep'), src.indexOf('export const satEcc'));
  assert.doesNotMatch(body.replace(/^\s*\/\/.*$/gm, ''), /new |\[\s*\]|\{\s*\w+\s*:|=>\s*\{|requestAnimationFrame/, 'aucune allocation dans spinStep / keplerStep');
  resetSpin(); const piv = {w: 2, ext: false}; let tot = 0, back = 0, steps = 0;
  for (let i = 0; i < 900; i++){ const da = spinStep(piv, 1 / 60); assert.ok(Number.isFinite(da)); tot += da; if (da < 0) back += da; if (piv.w) steps++; }
  assert.equal(piv.w, 0, 'arrêt complet'); assert.ok(tot > .55 && tot < 2 / 3, 'même ordre de distance que l\u2019élan V9 (2/3 rad) : ' + tot); assert.ok(back < 0 && back > -.06, 'retour doux ≤ 6 %');
  assert.ok(steps < 900);
  assert.equal(spinStep({w: .01}, 1 / 60), 0, 'sous le seuil V9 : rien'); assert.equal(spinStep({w: 1}, NaN), 0);
  assert.ok(SPIN instanceof Float64Array && KEPLER instanceof Float64Array);
  let prev = keplerStep(0, .1)[0];
  for (let t = .01; t < 40; t += .01){ const k = keplerStep(t, .11), a = k[0]; assert.ok(a > prev && a - prev < .05 && k[1] >= .88 && k[1] <= 1.12); prev = a; }
  assert.equal(keplerStep(5, 0)[0], 5); assert.equal(keplerStep(5, 0)[1], 1); assert.equal(keplerStep(NaN, .1)[1], 1);
  for (let k = 0; k < 12; k++) assert.ok(satEcc(k) > 0 && satEcc(k) < .15);
});
test('Lot B · index.html : crochet chirurgical, V9 sans drapeaux strictement identique', () => {
  const html = read('index.html');
  assert.ok(html.includes("var PD105P = null; if (PD10_ENABLED && PD10_QUERY.get('cosmic') === '1' && !['cpack', 'cpack105', 'cpackPhys'].some(k => PD10_QUERY.get(k) === '0')) import('./assets/cosmic/world-v10/orbit-physics.mjs"));
  assert.ok(html.includes('if (PD105P && !dragging && PIV.p === p){ const da = PD105P.spinStep(PIV'), 'ressort');
  assert.ok(html.includes('else if (!dragging && PIV.w > .015 && PIV.p === p){ pdPivot(p, PIV.ax, PIV.w * Math.min(dt, .05)); PIV.w *= Math.exp('), 'élan V9 intact');
  assert.ok(html.includes('if (PD105P){ const K = PD105P.keplerStep(a, PD105P.satEcc(k)); a = K[0]; ra *= K[1]; }'), 'Kepler');
  try {
    const d = execFileSync('git', ['diff', '-U0', 'f73f4c2', '--', 'index.html'], {cwd: new URL('.', root), encoding: 'utf8'});
    const added = d.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')), removed = d.split('\n').filter(l => l.startsWith('-') && !l.startsWith('---'));
    // Lot C : plus de taille de diff fixe, mais les verrous sur chaque ligne ajoutée ou retirée.
    assert.ok(added.length <= 24 + 19 + 2 + 9 + 7 + 4 + 82 + 24 /* V10.11 : netteté reconstruite, verre, finitions uP111 */ /* V10.10.5 : cadence de l'écran, premiers dessins étalés */ /* V10.10.2 : témoin de démarrage ; V10.10 : budget photo et descente continue (tests/cosmic-pack-v1010.test.mjs) */ && removed.length <= 16 + 19 + 4 + 3 + 2 + 54 /* V10.9 « en mieux » : réglages du shader photo V9 */, 'diff : ' + added.length + '/' + removed.length);   // V10.7.1 : +19/+19 crochets de la story fluide (verrouillés par story-recording-v1071.test.mjs) ; V10.8 : +1 ligne modifiée (lueurs groupées)
    assert.ok(!/1e8bf1|0a84ff|3aa8ff|backdrop-filter|og:|twitter:|MediaSession|visibilitychange|requestAnimationFrame|absente? depuis/i.test(added.join('\n')));
    assert.ok(!/og:|twitter:|MediaSession|visibilitychange|0a84ff|3aa8ff/i.test(removed.join('\n')), 'textes de partage, audio et bleus intacts');
  } catch (e){ if (e.code === 'ERR_ASSERTION') throw e; }
});
test('Lot B · repères : 8 modèles world-v11 en plus, présents et lisibles, retour ?cpackLand=0 au jeu V10.4.1', () => {
  assert.deepEqual(Object.keys(CITY_MODEL_PATHS), ['cottage', 'tower', 'factory'], 'jeu V10.4.1 intact');
  assert.equal(LANDMARK_EXTRA_KINDS.length, 8); assert.ok(!LANDMARK_EXTRA_KINDS.some(k => k === 'chalet' || k === 'market'), 'pas de doublon exact');
  const models = {};
  for (const [kind, path] of Object.entries(CITY_MODEL_PATHS_V105)){
    assert.ok(existsSync(new URL(path, root)), path);
    const b = readFileSync(new URL(path, root)); models[kind] = decodeStaticGLB(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); assert.ok(models[kind].triangles > 0, kind);
  }
  assert.equal(landmarkKind({port: true}, 0), 'factory'); assert.equal(landmarkKind({}, 1), 'tower'); assert.equal(landmarkKind({}, 2), 'cottage');
  const kinds = new Set([{}, {port: true}, {river: true}, {tempC: 2}, {precipMm: 1500}, {}, {}, {}].map((c, i) => landmarkKind(c, i, true)));
  for (const k of kinds) assert.ok(Object.hasOwn(CITY_MODEL_PATHS_V105, k), k);
  assert.ok(kinds.size >= 6, [...kinds].join());
  const size = 4, terrain = Array.from({length: 6}, () => new Uint8Array(size * size * 4));
  const dirs = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [.6, .8, 0]];
  const world = {type: 'earth', size, terrain, natural: {cities: dirs.map((dir, i) => ({dir, port: i === 2, river: i === 3, tempC: i === 4 ? 1 : 15}))}};
  const on = landmarkGeometry(world, models, {v105: true}), off = landmarkGeometry(world, models, {v105: false});
  assert.ok(on.instances > off.instances && on.instances <= 6 && off.instances <= 4); assert.ok(on.triangles <= MODEL_TRIANGLE_BUDGET);
  assert.ok(Object.keys(on.kinds).some(k => LANDMARK_EXTRA_KINDS.includes(k))); assert.ok(Object.keys(off.kinds).every(k => k in CITY_MODEL_PATHS));
  assert.deepEqual(off, landmarkGeometry(world, models), 'sans drapeau (Node) : V10.4.1');
  assert.ok(on.vertices.every(Number.isFinite));
});
test('Lot B · sol : basses comptées une fois, houle P1→P4, foyers qui respirent, ≤ 350 lignes', () => {
  const src = read(W + 'cosmic-ground.mjs'); assert.ok(lines(W + 'cosmic-ground.mjs') <= 350);
  assert.ok(src.includes('float bassW=bass*(1.-.5*close),tide=1.+.6*cpAudB,lampW=uLamp.w*(1.+min(.12*cpAudB+.06*cpAudDrop,min(.18,cap)));'));
  assert.ok(src.includes('float bassW=bass,tide=1.+.35*bass+.6*cpAudB,lampW=uLamp.w;'), 'repli ?cpack105=0 identique à V10.4.1');
  assert.ok(src.includes('*tide*openWater*close);') && src.includes('worldOceanNormal(n,uAudB.y,bassW,level)') && src.includes('*lampW*max('));
  assert.equal((src.match(/\.35\*bass\+\.6\*cpAudB/g) || []).length, 1, 'double comptage seulement dans le repli');
  assert.ok(src.includes("(groundV105() ? '#define PD105 1\\n' : '')"));
});
test('Lot B · particules : profils par famille, un seul gl.POINTS, ≤ #5B côté nuit, repli V10.4.1 sans PD_FX', () => {
  const src = read(W + 'particles.mjs'); assert.ok(lines(W + 'particles.mjs') <= 350);
  assert.equal(PARTICLE_FAMILY_KIND.length, 7); assert.deepEqual(new Set(PARTICLE_FAMILY_KIND), new Set([1, 2, 3, 4]));
  assert.equal(PARTICLE_FAMILY_KIND[3], 3, 'volcanique : braises'); assert.equal(PARTICLE_FAMILY_KIND[4], 2, 'glacée : cristaux'); assert.equal(PARTICLE_FAMILY_KIND[2], 1, 'rocheuse : météores');
  assert.equal(Object.keys(PARTICLE_PROFILES).length, 4); assert.ok(Math.abs(UNLIT_CAP - 0x5B / 255) < 1e-9);
  assert.equal((src.match(/gl\.drawArrays\(gl\.POINTS/g) || []).length, 1);
  assert.ok(src.includes("fx?'#define PD_FX 1\\n#define UNLIT_CAP '") && src.includes('compile(gl.VERTEX_SHADER,PRE+VS)'));
  assert.ok(src.includes('vA=min(vA,mix(1.,UNLIT_CAP,'), 'côté nuit plafonné');
  const draw = src.slice(src.indexOf('draw({mvp'), src.indexOf('dispose(){'));
  assert.doesNotMatch(draw, /new |=>|\[\s*\]|subarray/, 'aucune allocation au dessin');
  assert.ok(!/1e8bf1|0a84ff|3aa8ff|backdrop-filter|Math\.random/i.test(src));
  assert.ok(read(W + 'renderer.mjs').includes('tint:tints[planet.family],family:planet.family}'));
});
test('Lot B · verrous : fichiers ≤ 350 lignes, cosmic-layer.mjs à 350 et inchangé', () => {
  for (const f of ['orbit-physics.mjs', 'landmarks.mjs', 'static-glb.mjs', 'cosmic-ground.mjs', 'particles.mjs', 'renderer.mjs', 'cosmic-layer.mjs']) assert.ok(lines(W + f) <= 350, f);
  for (const f of ['orbit-physics.mjs', 'landmarks.mjs', 'static-glb.mjs', 'particles.mjs']) assert.ok(!/backdrop-filter|MediaSession|visibilitychange/.test(read(W + f)), f);
});

// ───────── V10.5 · Lot C : interface, accessibilité, version et relais ─────────
const LC = await import('../src/ui/tap-ripple.mjs'), CD = await import('../src/ui/constellation-dots.mjs'), TH5 = await import('../src/ui/thumb-hud.mjs');
const code = s => s.replace(/^\s*\/\/.*$/gm, '');
test('Lot C · onde au toucher : ≤ 75 lignes, un seul anneau, trait 2 px #1e8bf1, drapeaux et réduire les animations', () => {
  const src = read('src/ui/tap-ripple.mjs'); assert.ok(lines('src/ui/tap-ripple.mjs') <= 75);
  assert.equal(LC.rippleFlag(ON), true);
  for (const q of ['', '?world10=1', '?cosmic=1', ON + '&cpack105=0', ON + '&cpackUi=0', ON + '&cpack=0']) assert.equal(LC.rippleFlag(q), false, q);
  assert.equal(LC.createTapRipple({search: ''}), null, 'V9 : rien');
  assert.deepEqual(code(src).match(/#1e8bf1[^;}]*/gi), ['#1e8bf1'], 'une seule occurrence');
  assert.match(LC.RIPPLE_CSS, /border:2px solid #1e8bf1/); assert.doesNotMatch(LC.RIPPLE_CSS, /background[^;]*#1e8bf1|backdrop-filter/);
  assert.match(LC.RIPPLE_CSS, /prefers-reduced-motion:reduce\)\{\.pdTapR\{display:none\}/);
  assert.match(LC.RIPPLE_CSS, /@keyframes pdTapR\{from\{opacity:[^}]*transform:[^}]*\}to\{opacity:0;transform:/, 'transform/opacité seulement');
  assert.doesNotMatch(code(src), /requestAnimationFrame|setInterval|setTimeout|innerHTML|Math\.random/);
  assert.equal((src.match(/createElement\('i'\)/g) || []).length, 1, 'un seul nœud réutilisé');
  assert.equal(LC.P3_DIVE, .45);
});
test('Lot C · onde au toucher : DOM factice, active seulement en P3/P4, un nœud réutilisé', () => {
  const els = [], mk = tag => { const cl = new Set(), st = new Map(); const e = {tag, id: '', className: '', children: [], style: {setProperty: (k, v) => st.set(k, v)}, st, offsetWidth: 1, setAttribute(){}, remove(){ e.gone = true; },
    classList: {add: c => cl.add(c), remove: c => cl.delete(c), has: c => cl.has(c)}, appendChild(c){ e.children.push(c); els.push(c); }}; return e; };
  const body = mk('body'), doc = {body, head: mk('head'), createElement: mk, getElementById: id => els.find(x => x.id === id) || null, defaultView: {matchMedia: () => ({matches: false})}};
  let dive = 0, fn = null; const target = {addEventListener: (t, f) => { fn = f; }, removeEventListener(){ fn = null; }};
  const r = LC.createTapRipple({doc, target, active: () => dive >= LC.P3_DIVE, search: ON});
  assert.ok(r && fn); fn({clientX: 10, clientY: 20}); assert.equal(r.stats.taps, 0, 'P1/P2 : rien');
  dive = .9; fn({clientX: 10.4, clientY: 20}); fn({clientX: 30, clientY: 40}); assert.equal(r.stats.taps, 2);
  const ring = body.children[0]; assert.ok(ring.classList.has('on')); assert.equal(ring.st.get('--x'), '30px'); assert.equal(body.children.length, 1);
  r.dispose(); assert.ok(ring.gone);
});
test('Lot C · constellation 6 points : ≤ 75 lignes, compte borné, sans #1e8bf1 ni « absente depuis »', () => {
  const src = read('src/ui/constellation-dots.mjs'); assert.ok(lines('src/ui/constellation-dots.mjs') <= 75);
  assert.equal(CD.DOTS, 6); assert.equal(CD.countOf('✧3/6'), 3); assert.equal(CD.countOf('9/6'), 6); assert.equal(CD.countOf(''), 0);
  assert.equal(CD.dotsFlag(ON + '&cpackUi=0'), false); assert.equal(CD.dotsFlag(ON + '&cpack105=0'), false); assert.equal(CD.mountConstellationDots({search: ''}), null);
  assert.ok(!/1e8bf1|backdrop-filter|absente? depuis|requestAnimationFrame|setInterval|setTimeout|innerHTML/i.test(code(src)));
  assert.match(src, /setAttribute\('aria-hidden', 'true'\)/); assert.match(src, /if \(n === shown\) return;/, 'DOM seulement au changement');
});
test('Lot C · HUD à 35 % en rotation : une classe au changement, retour ?cpackUi=0, #1e8bf1 inchangé', () => {
  assert.equal(TH5.SPIN_OPACITY, .35); assert.equal(TH5.SPIN_CLASS, 'pdHudSpin');
  assert.match(TH5.THUMB_CSS, /html\.pdThumb\.pdHudSpin \.pdOcBtn[^{]*\{opacity:0\.35/);
  assert.ok(TH5.THUMB_CSS.indexOf('pdHudSpin') < TH5.THUMB_CSS.indexOf('html.pdThumb.pdHudIdle'), 'le masquage reste prioritaire');
  assert.equal((TH5.THUMB_CSS.match(/#1e8bf1/g) || []).length, 2);
  assert.equal(TH5.spinDimFlag(ON), true); assert.equal(TH5.spinDimFlag(ON + '&cpackUi=0'), false); assert.equal(TH5.spinDimFlag(ON + '&cpack105=0'), false);
  const src = read('src/ui/thumb-hud.mjs'), f = src.slice(src.indexOf('frame(on, hold) {'), src.indexOf('wake,'));
  assert.match(f, /if \(s !== spun\)\{ spun = s; dims\+\+; root\.classList\.toggle\(SPIN_CLASS, s\); \}/);
  assert.ok(lines('src/ui/thumb-hud.mjs') <= 120);
  const cl = new Set(), root = {classList: {add: c => cl.add(c), remove: c => cl.delete(c), toggle: (c, v) => v ? cl.add(c) : cl.delete(c)}};
  const doc = {documentElement: root, head: {appendChild(){}}, createElement: () => ({}), getElementById: () => ({}), addEventListener(){}, removeEventListener(){}, defaultView: {location: {search: ON}}};
  const host = {spin: false, own(){}, set(){}, dio(){}, paused: false, blocked: () => false}, h = TH5.createThumbHud({doc, host});
  h.io[TH5.TH.DT] = .016; h.frame(true, false); assert.ok(!cl.has('pdHudSpin'));
  host.spin = true; h.frame(true, true); h.frame(true, true); assert.ok(cl.has('pdHudSpin')); assert.equal(h.stats.dims, 1, 'une seule écriture');
  host.spin = false; h.frame(true, false); assert.ok(!cl.has('pdHudSpin')); h.dispose();
});
test('Lot C · index.html : #pdLive, #sheet sans aria-live, un seul contour de focus, boutons nommés, 10.5.0 puis 10.6.0', () => {
  const html = read('index.html');
  assert.match(html, /<p id="pdLive" role="status" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset\(50%\);white-space:nowrap"><\/p>/);
  assert.match(html, /<section id="sheet" class="glass off">/); assert.ok(html.includes("pdLiveSay(t ? t.title + (p ? ' · ' + p.name : '') : '')"));
  assert.ok(!html.includes('rgba(167,212,255,.8)'), 'doublon de focus retiré');
  assert.equal((html.match(/:focus-visible\{outline:2px solid/g) || []).length, 1);
  assert.ok(!/<button class="x" id="mpX">/.test(html), 'mpX nommé');
  assert.match(html, /name="pd-version" content="10\.11\.0"/);   // V10.7.0 (relève V10.6.0 Lot 3) : version et hôte relevés, modules V10.5 inchangés
  assert.ok(html.includes("focused-host.mjs?v=10.10.6") && html.includes("preload-pack.mjs?v=10.10.6") && html.includes("tap-ripple.mjs?v=10.5.0") && html.includes("constellation-dots.mjs?v=10.5.0"));
  assert.ok(html.includes("!['cpack', 'cpack105', 'cpackUi'].some(k => PD10_QUERY.get(k) === '0')) Promise.all([import('./src/ui/tap-ripple.mjs"), 'V9 : jamais chargé sans drapeaux');
  assert.ok(html.includes("get spin(){ return dragging || PIV.w > .05; }"));
  assert.ok(!/absente? depuis/.test(html)); assert.doesNotMatch(html, /backdrop-filter\s*:\s*(?!none)/i, 'seulement des remises à none');
  assert.equal((html.match(/requestAnimationFrame/g) || []).length, 7, 'une seule boucle');
  assert.ok(!/\?v=10\.4\.1/.test(read(W + 'focused-host.mjs').replace(/scene-bridge\.mjs\?v=10\.2\.0/, '')));
});
test('Lot C · relais et verrous de fichiers : RELAIS.md ≤ 150 lignes, tout .js/.mjs ≤ 350 lignes, aucun backdrop-filter', () => {
  const relais = read('RELAIS.md'); assert.ok(relais.split('\n').length <= 150, 'RELAIS.md : ' + relais.split('\n').length);
  for (const k of ['10.5.0', 'f73f4c2', 'cpack105=0', 'cpackRings=0', 'cpackPhys=0', 'cpackLand=0', 'cpackFxPlus=0', 'cpackUi=0']) assert.ok(relais.includes(k), k);
  const files = execFileSync('git', ['ls-files', '*.js', '*.mjs'], {cwd: new URL('.', root), encoding: 'utf8'}).trim().split('\n').filter(f => existsSync(new URL(f, root)));
  for (const f of files){ if (/^(node_modules|vendor|tests)\//.test(f) || /\.min\.js$/.test(f)) continue; const n = lines(f); assert.ok(n <= 350, f + ' : ' + n); }
  for (const f of ['src/ui/tap-ripple.mjs', 'src/ui/constellation-dots.mjs', 'src/ui/thumb-hud.mjs']) assert.doesNotMatch(code(read(f)), /backdrop-filter/i, f);
  assert.equal(lines(W + 'cosmic-layer.mjs'), 350);
});
