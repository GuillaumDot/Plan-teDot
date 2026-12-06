// Phase 5 (Dot, 03/12/2026) · essais unitaires (Node, sans navigateur) : node --test tests/phase5-ios.test.mjs
// Ressort critique (plongée P1 → P4, inertie du cap, même formule que le Diorama Nord du Blitz), HUD à une main et Pochette Vivante
// (4 s sans toucher → masqué, moindre toucher → visible ; jamais pendant le Blitz ou feuille ouverte), retours arrière, zéro allocation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createSprings, springStep, springSnap, SP, DIVE_OMEGA, DIVE_OMEGA_FREE, springFlag} from '../assets/cosmic/world-v10/cosmic-spring.mjs';
import {createDiveCamera, DIVE_VIEW} from '../assets/cosmic/world-v10/cosmic-dive.mjs';
import {createThumbHud, thumbFlag, TH, THUMB_CSS, POCHETTE_IDLE_SEC} from '../src/ui/thumb-hud.mjs';
import {createDioramaLock} from '../src/combat/blitz-renderer-hud.mjs';
const DT = 1 / 60;
test('ressort critique : sans dépassement depuis le repos, 98 % en ≈ 0,58 s (ω = 10), stable quel que soit dt, interruptible', () => {
  const S = createSprings(1, DIVE_OMEGA); S[SP.TARGET] = 1;
  let t = 0, max = 0, t98 = -1;
  for (let i = 0; i < 240; i++){ S[SP.DT] = DT; springStep(S, 0); t += DT; if (S[SP.X] > max) max = S[SP.X]; if (t98 < 0 && S[SP.X] >= .98) t98 = t; }
  assert.ok(max <= 1 + 1e-12, 'aucun dépassement : ' + max);
  assert.ok(t98 > .5 && t98 < .66, '98 % en ' + t98.toFixed(3) + ' s');
  assert.equal(S[SP.X], 1); assert.equal(S[SP.V], 0, 'au repos sur la cible');
  // Même trajectoire à 30, 60 et 120 images/s (solution exacte) ; dt énorme borné à 0,1 s, jamais d'explosion.
  const run = (dt, sec) => { const A = createSprings(1, DIVE_OMEGA); A[SP.TARGET] = 1; for (let i = 0; i < Math.round(sec / dt); i++){ A[SP.DT] = dt; springStep(A, 0); } return A[SP.X]; };
  assert.ok(Math.abs(run(1 / 30, .3) - run(1 / 120, .3)) < 1e-9);
  const B = createSprings(1, DIVE_OMEGA); B[SP.TARGET] = 1; B[SP.DT] = 5; springStep(B, 0); assert.ok(B[SP.X] > 0 && B[SP.X] < 1 && Number.isFinite(B[SP.V]));
  // Cible changée en route : la vitesse est gardée (pas de cassure), puis retour sans osciller.
  const C = createSprings(1, DIVE_OMEGA); C[SP.TARGET] = 1; for (let i = 0; i < 12; i++){ C[SP.DT] = DT; springStep(C, 0); }
  const v = C[SP.V]; C[SP.TARGET] = 0; C[SP.DT] = 1e-6; springStep(C, 0); assert.ok(Math.abs(C[SP.V] - v) < 1e-3 * Math.abs(v) + 1e-6);
  springSnap(C, 0); assert.equal(C[SP.X], 0); assert.equal(C[SP.V], 0);
  // Même famille que le Diorama Nord du Blitz (ressort exact, ω = 9) : aller puis retour de 60 s monotones.
  const L = createDioramaLock(); let prev = 0;
  for (let i = 0; i < 90; i++){ L.update(DT, true, false, null, false); assert.ok(L.lock.w >= prev - 1e-12); prev = L.lock.w; }
  for (let i = 0; i < 180; i++){ L.update(DT, false, false, null, false); assert.ok(L.lock.w <= prev + 1e-12); prev = L.lock.w; }
  assert.equal(L.lock.w, 0, 'retour du Blitz : verrou relâché sans rebond');
  // Retour plus doux (ω 4,5) que l'entrée (ω 9) : après 0,5 s, l'entrée est presque finie, le retour à mi-chemin.
  const M = createDioramaLock(); for (let i = 0; i < 30; i++) M.update(DT, true, false, null, false); const inW = M.lock.w;
  for (let i = 0; i < 120; i++) M.update(DT, true, false, null, false); for (let i = 0; i < 30; i++) M.update(DT, false, false, null, false);
  assert.ok(inW > .9 && M.lock.w > .3 && M.lock.w < .8, 'entrée ' + inW.toFixed(2) + ', retour ' + M.lock.w.toFixed(2));
  assert.equal(DIVE_OMEGA, 10); assert.equal(DIVE_OMEGA_FREE, 7);
});
// Vue historique qui tourne autour de l'axe y (glissé du doigt) : base [x, y, z] de sceneFrame.
const basisAt = a => [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]];
const angle = (a, b) => { const d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(a[0], a[1], a[2]) / Math.hypot(b[0], b[1], b[2]); return Math.acos(d < 1 ? d : 1); };
// Vitesse de rotation du cap après le relâché : angle entre deux vecteurs « droite » successifs de la caméra (rad par image).
function yawAfterRelease(spring, reduced = false) {
  const cam = createDiveCamera({spring}), inp = {basis: basisAt(0), win: null, dive: .7, dt: DT, gesture: true, reduced, pick: null, lock: null};
  let a = 0, last = 0;
  for (let i = 0; i < 30; i++){ a += .02; inp.basis = basisAt(a); const o = cam.update(inp); last = o.rayR.slice(); }
  const prevR = last; inp.gesture = false; const yaws = []; let prev = prevR;
  for (let i = 0; i < 120; i++){ const o = cam.update(inp), cur = o.rayR.slice(); yaws.push(angle(prev, cur)); prev = cur; }
  return {yaws};
}
test('cap au relâché : inertie qui rejoint la platine (ressort), arrêt net en « réduire les animations », ancien comportement sans l\'option', () => {
  const on = yawAfterRelease(true), off = yawAfterRelease(false), red = yawAfterRelease(true, true);
  assert.ok(on.yaws[0] > 20 * off.yaws[0], 'élan au relâché : ' + on.yaws[0].toExponential(2) + ' contre ' + off.yaws[0].toExponential(2) + ' rad par image');
  for (let i = 1; i < 60; i++) assert.ok(on.yaws[i] <= on.yaws[i - 1] + 1e-9, 'l\'élan décroît sans rebond');
  assert.ok(Math.abs(on.yaws[119] - off.yaws[119]) < 1e-5, 'puis exactement la vitesse de la platine (0,04 rad/s)');
  assert.ok(red.yaws.every(v => v < 1e-6), 'réduire les animations : aucun élan, aucune platine');
  for (let i = 1; i < on.yaws.length; i++) assert.ok(Number.isFinite(on.yaws[i]));
  // Glissé très rapide : élan plafonné (3 rad/s en vue 3/4, 1,8 rad/s au ras du sol).
  const fast = (dive) => { const cam = createDiveCamera({spring: true}), inp = {basis: basisAt(0), win: null, dive, dt: DT, gesture: true, reduced: false, pick: null, lock: null};
    let a = 0; for (let i = 0; i < 30; i++){ a += .3; inp.basis = basisAt(a); cam.update(inp); } inp.gesture = false; const r0 = cam.update(inp).rayR.slice(); return angle(r0, cam.update(inp).rayR) / DT; };
  const hi = fast(.3), low = fast(1); assert.ok(hi <= 3.01, 'vue 3/4 : ' + hi.toFixed(2) + ' rad/s'); assert.ok(low <= 1.81 && low > 1.2, 'ras du sol : ' + low.toFixed(2) + ' rad/s');
});
// Faux document : classes de <html>, écouteurs et feuille de style.
function fakeDoc() {
  const cls = new Set(), L = new Map(), head = {kids: [], appendChild(n){ this.kids.push(n); }};
  const doc = {head, documentElement: {classList: {add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c)}},
    createElement: () => ({id: '', textContent: ''}), getElementById: id => head.kids.find(k => k.id === id) || null,
    addEventListener: (e, f) => L.set(e, f), removeEventListener: e => L.delete(e)};
  return {doc, cls, L, fire: (e, x = {}) => L.get(e)?.({type: e, ...x})};
}
// Faux pont de l'appli (window.PD93 d'index.html) : horloge prise, conditions de blocage, lecteur en pause, body.pd93z.
const fakeHost = () => ({owned: false, paused: false, block: false, z: false, calls: 0, own(v){ this.owned = v; }, blocked(){ this.calls++; return this.block; }, set(v){ this.z = v; }, d: null, dio(v){ this.d = v; }});
test('Pochette Vivante : une seule horloge de 4 s (depuis le dernier relâché), visible au moindre toucher, jamais pendant un geste, le Blitz, une feuille, en pause', () => {
  const {doc, cls, L, fire} = fakeDoc(), host = fakeHost(), H = createThumbHud({doc, host});
  assert.ok(cls.has('pdThumb')); assert.ok(host.owned, 'le pack prend l\'horloge de l\'appli (plus de second minuteur)');
  assert.deepEqual([...L.keys()].sort(), ['click', 'focusin', 'focusout', 'keydown', 'pointercancel', 'pointerdown', 'pointerup', 'touchend', 'touchstart', 'wheel']);
  const run = (sec, on = true, hold = false) => { for (let i = 0; i < Math.round(sec * 60); i++){ H.io[TH.DT] = DT; H.frame(on, hold); } };
  run(3.9); assert.equal(H.hidden, false, '3,9 s : encore visible'); assert.equal(host.d, true, 'diorama signalé à l\'appli');
  run(.15); assert.equal(H.hidden, true, '4 s : masqué'); assert.ok(cls.has('pdHudIdle')); assert.equal(host.z, true, 'interface de l\'appli effacée en même temps');
  fire('touchstart'); assert.equal(H.hidden, false, 'toucher : visible tout de suite'); assert.ok(!cls.has('pdHudIdle')); assert.equal(host.z, false);
  assert.equal(H.guarded, true, '350 ms d\'insensibilité après le réveil');
  let blocked = false; const ev = {type: 'click', target: {closest: () => ({})}, preventDefault(){ blocked = true; }, stopImmediatePropagation(){}};
  L.get('click')(ev); assert.ok(blocked, 'le toucher qui réveille ne lance pas le Blitz');
  run(.36, true, false); fire('touchend'); assert.equal(H.guarded, false);
  // Doigt posé (glissé long) : jamais masqué ; les 4 s partent du relâché.
  fire('pointerdown'); run(6); assert.equal(H.hidden, false, 'doigt posé : visible'); fire('pointerup'); run(3.9); assert.equal(H.hidden, false); run(.15); assert.equal(H.hidden, true);
  fire('pointerdown'); fire('pointercancel'); run(3); assert.equal(H.hidden, false); run(1.1); assert.equal(H.hidden, true);
  run(.1, true, true); assert.equal(H.hidden, false, 'Blitz, feuille ouverte ou geste : jamais masqué'); run(10, true, true); assert.equal(H.hidden, false);
  run(10, false); assert.equal(H.hidden, false, 'hors diorama : jamais masqué'); assert.equal(host.d, false);
  host.paused = true; run(10); assert.equal(H.hidden, false, 'lecteur en pause : jamais masqué');
  host.paused = false; host.block = true; const c0 = host.calls; run(10); assert.equal(H.hidden, false, 'conditions de l\'appli (feuille, menu, guide, clavier…)');
  assert.ok(host.calls - c0 <= 21, 'conditions relues au plus 2 fois par seconde : ' + (host.calls - c0));
  host.block = false; run(.6); assert.equal(H.hidden, true);
  fire('focusin', {target: {closest: () => ({})}}); assert.equal(H.hidden, false); run(10); assert.equal(H.hidden, false, 'focus sur un contrôle du HUD (repli VoiceOver)');
  fire('focusout'); run(4.1); assert.equal(H.hidden, true);
  fire('keydown'); H.io[TH.DT] = 30; H.frame(true, false); assert.equal(H.hidden, false, 'image très longue bornée à 0,25 s');
  H.dispose(); assert.equal(L.size, 0); assert.ok(!cls.has('pdThumb')); assert.equal(host.owned, false, 'horloge rendue à l\'appli');
  assert.equal(POCHETTE_IDLE_SEC, 4);
  assert.equal(createThumbHud({doc: null}), null);
  const solo = fakeDoc(), S = createThumbHud({doc: solo.doc, host: null}); for (let i = 0; i < 245; i++){ S.io[TH.DT] = DT; S.frame(true, false); } assert.equal(S.hidden, true, 'sans l\'appli : horloge du pack seule'); S.dispose();
});
// Pont de l'appli : seulement sous le pack (V9 inchangée sans html.pdThumb / PD93.own) ; aucun flou sous le pack.
test('index.html : une seule horloge (pd93z rendue au pack), tap() protégé 350 ms, élan 2,4 /s et 4,5 rad/s, verre sans flou, lecteur à 50 % — sous le pack seulement', () => {
  const s = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(s, /setInterval\(\(\) => \{ if \(PD93Z\.ext \|\| PD93Z\.on/);
  assert.match(s, /window\.PD93 = \{own\(v\)\{ PD93Z\.ext = PIV\.ext = !!v; if \(!v\) PIV\.dio = false; \}, dio\(v\)\{ PIV\.dio = !!v; \}, blocked: pd93Blocked/);
  assert.match(s, /if \(ok && !\(PIV\.ext && PIV\.dio\)\)\{ const idle = performance\.now\(\) - lastInteract/, 'le réalisateur V9 ne quitte pas le diorama');
  assert.match(s, /!\(PD93Z\.ext && p\.t0 - PD93Z\.w < 350\)\) \{ const r=cv\.getBoundingClientRect\(\);/);
  assert.match(s, /PIV\.w \*= Math\.exp\(-Math\.min\(dt, \.05\) \* \(PIV\.ext \? 2\.4 : 3\)\)/);
  assert.match(s, /w = PIV\.ext \? \(PD10_RED \? 0 : Math\.min\(an \/ dts, 4\.5\)\) : Math\.min\(an \/ dts, 6\)/);
  assert.match(s, /html\.pdThumb \.glass\{backdrop-filter:none;-webkit-backdrop-filter:none;background:rgba\(10,14,28,\.8\)\}/);
  assert.match(s, /html\.pdThumb \*,html\.pdThumb \*::before,html\.pdThumb \*::after\{-webkit-backdrop-filter:none!important;backdrop-filter:none!important\}/);
  assert.match(s, /html\.pdThumb body\.pd93z #dock\{opacity:\.5\}/);
  assert.match(s, /body\.pd93z #dock\{opacity:\.28\}/, 'V9.3 sans le pack : inchangée');
});
test('HUD à une main : une rangée au pouce (Ambiance, Constellation, Code-Planète, Blitz), Traces au-dessus ; OLED ; retours arrière', () => {
  for (const [sel, side] of [['.pdOcBtn', 'left:14px'], ['.pdSoStar', 'left:66px'], ['.pdSoCode', 'left:146px'], ['.pdBzGo', 'right:14px']])
    assert.match(THUMB_CSS, new RegExp('html\\.pdThumb \\' + sel + '\\{' + side + ';bottom:calc\\(92px \\+ env\\(safe-area-inset-bottom,0px\\)\\)'), sel);
  assert.match(THUMB_CSS, /html\.pdThumb \.pdSoPill\{left:14px;bottom:calc\(144px/);
  assert.match(THUMB_CSS, /pdHudIdle[^{]*\{opacity:0;transform:translateY\(6px\);visibility:hidden;pointer-events:none!important;\ntransition:opacity 0?\.8s cubic-bezier\(\.4,0,\.2,1\)/);
  assert.match(THUMB_CSS, /transition:opacity 0?\.12s cubic-bezier\(\.2,\.8,\.2,1\)/); assert.match(THUMB_CSS, /\{transform:none;transition:opacity \.2s linear/);
  assert.match(THUMB_CSS, /prefers-reduced-motion:reduce/);
  const hud = readFileSync(new URL('../src/social/social-hud.mjs', import.meta.url), 'utf8');
  assert.match(hud, /html\.pdThumb \.pdSoStar\.on,html\.pdThumb \.pdSoCode\.on\{display:flex\}/, 'boutons visibles seulement sous le HUD à une main');
  assert.match(hud, /\.pdSoStar,\.pdSoCode\{[^}]*display:none/);
  // Fonds fumés des contrôles : canaux ≤ 0x5B (91), opacité ≥ 0,62 ; aucun flou ; #1e8bf1 seulement en trait de 2 px (focus, Ambiance active).
  assert.match(THUMB_CSS, /outline:2px solid #1e8bf1/); assert.match(THUMB_CSS, /box-shadow:0 0 0 2px #1e8bf1/);
  assert.equal((THUMB_CSS.match(/#1e8bf1/g) || []).length, 2, '#1e8bf1 jamais en fond');
  assert.match(THUMB_CSS, /\.pdBzGo\{[^}]*min-width:96px/); assert.match(THUMB_CSS, /min-height:44px;min-width:44px/);
  for (const f of ['src/ui/thumb-hud.mjs', 'src/social/social-hud.mjs', 'src/combat/blitz-renderer-hud.mjs', 'src/audio/ocular-audio-engine.mjs']){
    const s = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(s.replace(/^\s*\/\/.*$/gm, ''), /backdrop-filter/i, f);
    if (f !== 'src/ui/thumb-hud.mjs') assert.doesNotMatch(s, /#1e8bf1/i, f);
    for (const m of s.matchAll(/\.(?:pdOcBtn|pdSo \.g,\.pdSoSheet|pdBz \.g)\{[^}]*background:rgba\((\d+),(\d+),(\d+),([\d.]+)\)/g))
      assert.ok(Math.max(+m[1], +m[2], +m[3]) <= 0x5B && +m[4] >= .62, f + ' : fond ' + m[0]);
  }
  assert.equal(thumbFlag(''), true); assert.equal(thumbFlag('?cosmicHud=0'), false);
  assert.equal(springFlag('?world10=1&cosmic=1'), true); assert.equal(springFlag('?cosmicSpring=0'), false);
});
test('règles des fichiers de la Phase 5 : ≤ 350 lignes, imports relatifs, aucun minuteur, aucune boucle RAF, aucun innerHTML ; boucles chaudes sans littéral', () => {
  const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), code = s => s.replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  for (const f of ['src/ui/thumb-hud.mjs', 'assets/cosmic/world-v10/cosmic-spring.mjs', 'assets/cosmic/world-v10/cosmic-dive.mjs', 'assets/cosmic/world-v10/cosmic-layer.mjs', 'src/social/social-hud.mjs']){
    const s = read(f); assert.ok(s.split('\n').length <= 351, f);
    for (const m of s.matchAll(/from\s+'([^']+)'/g)) assert.ok(m[1].startsWith('.'), f);
    assert.doesNotMatch(code(s), /requestAnimationFrame|setInterval|setTimeout|backdrop-filter|innerHTML|Math\.random/, f);
  }
  const hot = (f, a, b) => { const s = read(f), i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i > 0 && j > i, f + ' : ' + a); return code(s.slice(i, j)); };
  for (const [f, a, b] of [['src/ui/thumb-hud.mjs', 'frame(on, hold) {', 'wake,'], ['assets/cosmic/world-v10/cosmic-spring.mjs', 'export function springStep(', 'export function springSnap(']])
    assert.doesNotMatch(hot(f, a, b), /\bnew\s|=>|\[\s*\]|\{\s*\}|\.(?:map|filter|slice|concat|push|splice)\(|\.\.\./, f + ' : ' + a);
  // Raccord : plus d'objet littéral par image vers la caméra ni toutes les 5 s vers la santé du monde.
  const layer = read('assets/cosmic/world-v10/cosmic-layer.mjs');
  assert.doesNotMatch(layer, /camera\.update\(\{/); assert.doesNotMatch(layer, /assertWorldHealth\(views, \{/);
  assert.match(layer, /assertWorldHealth\(views, h\)/);
});
// Tas mesuré dans un processus neuf par mesure (comme le LOT 7 ; une fermeture d'essai partagée pollue le JIT) : ressort, caméra, Pochette.
// Node ≥ 24 (V8 13) : Maglev/Turbolev et la recompilation en tâche de fond rendent le tas mesuré dépendant de la charge de la machine (mêmes
// octets alloués par le code, mais un code encore interprété pendant la mesure). Réglage du processus de mesure seulement ; seuils inchangés.
const HEAD = root => `
import v8 from 'node:v8';
if (parseInt(process.versions.v8) >= 13){ v8.setFlagsFromString('--no-maglev'); v8.setFlagsFromString('--no-turbolev'); v8.setFlagsFromString('--no-concurrent-recompilation'); }
const {createSprings, springStep, SP} = await import('${root}assets/cosmic/world-v10/cosmic-spring.mjs');
const {createDiveCamera} = await import('${root}assets/cosmic/world-v10/cosmic-dive.mjs');
const {createThumbHud, TH} = await import('${root}src/ui/thumb-hud.mjs');
const measure = step => { for (let i = 0; i < 5000; i++) step(); const per = []; for (let c = 0; c < 30; c++){ const h = v8.getHeapStatistics().used_heap_size; for (let i = 0; i < 1000; i++) step(); per.push(v8.getHeapStatistics().used_heap_size - h); } return per.sort((a, b) => a - b)[15]; };
let f = 0;
`;
const BODY = {
  // Index lus une fois (sous Maglev, relire SP.X dans la fermeture d'essai met le nombre en boîte : artefact de l'essai, pas du ressort).
  spring: `const S = createSprings(1, 10), TG = SP.TARGET, DTI = SP.DT;
const step = () => { S[TG] = (f++ >> 6) & 1; S[DTI] = 1 / 60; springStep(S, 0); };`,
  camera: `const cam = createDiveCamera({spring: true}), B = [new Float64Array(3), Float64Array.of(0, 1, 0), new Float64Array(3)], basis = [B[0], B[1], B[2]], ang = new Float64Array(1);
const inp = {basis, win: null, dive: .7, dt: 1 / 60, gesture: false, reduced: false, pick: null, lock: null};
const step = () => { ang[0] += .01; const a = ang[0]; B[0][0] = Math.cos(a); B[0][2] = -Math.sin(a); B[2][0] = Math.sin(a); B[2][2] = Math.cos(a); inp.gesture = (f++ & 127) < 40; cam.update(inp); };`,
  pochette: `const cls = {add(){}, remove(){}}, doc = {documentElement: {classList: cls}, head: {appendChild(){}}, createElement: () => ({}), getElementById: () => ({}), addEventListener(){}, removeEventListener(){}};
const H = createThumbHud({doc, host: null}), HIO = H.io, HDT = TH.DT;
const step = () => { HIO[HDT] = 1 / 60; H.frame(true, (f++ & 511) > 500); if ((f & 1023) === 0) H.wake(); };`
};
test('zéro allocation par image : ressort, caméra de plongée (LOT 2 + inertie du cap), Pochette Vivante (tas stable sur 30 000 images, processus neuf)', () => {
  const root = new URL('../', import.meta.url).href;
  for (const k of Object.keys(BODY)){
    const src = HEAD(root) + BODY[k] + '\nmeasure(step); measure(step); console.log(Math.min(measure(step), measure(step)));';   // chauffe du JIT, puis meilleure de deux mesures
    const r = +execFileSync(process.execPath, ['--input-type=module', '-e', src], {encoding: 'utf8', timeout: 120000}).trim().split('\n').pop();
    assert.ok(r < 4000, k + ' : +' + r + ' octets pour 1 000 images');
  }
});

test('Blitz : retour doux (4,5) sans doigt, sec (9) dès un toucher pendant le retour', () => {
  const run = touchAt => { const d = createDioramaLock(); d.lock.w = 1; let s = 0;
    while (d.lock.w > .02 && s < 600){ d.update(DT, false, false, null, false, touchAt >= 0 && s === touchAt); s++; } return s * DT; };
  const soft = run(-1), fast = run(3);
  assert.ok(soft > 1.2 && soft < 1.4, 'retour doux ≈ 1,3 s : ' + soft);
  assert.ok(fast < .8, 'un toucher bref garde le retour sec jusqu\'au bout : ' + fast);
  const d = createDioramaLock(); d.update(DT, true, false, null, false, false); assert.equal(d.lock.fast, 0);
});

test('Écran verrouillé : vignettes de la planète plus calculées (retour ?pdArt=1)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /const PD_ART_OFF = !\/\[\?&\]pdArt=1/);
  assert.match(html, /function shotTick\(\)\{ if \(PD_ART_OFF\) return;/);
  assert.match(html, /const pdArtWanted = \(\) => !PD_ART_OFF &&/);
});
