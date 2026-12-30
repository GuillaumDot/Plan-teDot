// V10.6 · Lot 1 : reliefs accentués, ombres des anneaux, crépuscule, rebond de l'air, évolutions 0→5 et musique réactive (PD106).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {v106Flag, V106_KEYS} from '../assets/cosmic/world-v10/v106-flags.mjs';
import {groundV105} from '../assets/cosmic/world-v10/cosmic-ground.mjs';
import {createPlanetRing} from '../assets/cosmic/world-v10/planet-ring.mjs';
const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8');
const W = 'assets/cosmic/world-v10/', ON = '?world10=1&cosmic=1';
const lines = f => read(f).split('\n').length - 1;
const between = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
test('drapeau V10.6 : seulement sous ?world10=1&cosmic=1, retours ?cpack106=0, ?cpack105=0 et ?cpack=0', () => {
  assert.deepEqual([...V106_KEYS], ['cpack', 'cpack105', 'cpack106']);
  assert.equal(v106Flag(ON), true);
  for (const s of ['', '?world10=1', '?cosmic=1', ON + '&cpack106=0', ON + '&cpack105=0', ON + '&cpack=0', undefined]) assert.equal(v106Flag(s), false, String(s));
  assert.equal(groundV105('', 'cpack106'), true); for (const s of ['?cpack106=0', '?cpack105=0', '?cpack=0']) assert.equal(groundV105(s, 'cpack106'), false, s);
  assert.equal(groundV105('?cpack106=0'), true, 'V10.5 garde son sol sous ?cpack106=0');
});
test('reliefs : uRelief ×0,22 en orbite (0,12 sinon), ×0,18 au sol, 4 pas d’ombre de terrain, sommets et caldeiras', () => {
  const r = read(W + 'renderer.mjs'), g = read(W + 'cosmic-ground.mjs'), ra = read(W + 'relief-atmosphere.glsl'), fs = read(W + 'planet-fragment.glsl');
  assert.ok(r.includes("V6=pack&&v106Flag()") && r.includes("'#define PD106 1\\n'") && r.includes('RELIEF=V7?.32:V6?.22:.12') && r.includes('relief*RELIEF'));
  assert.ok(g.includes("relief * (v106 ? .18 : .12)") && g.includes("'#define PD106 1\\n#define G_RA .6\\n#define G_SA .7\\n' : '#define G_RA .7\\n#define G_SA .8\\n'"));
  assert.ok(g.includes('(1.-G_RA*close)') && g.includes('lv*(1.-G_SA*close)'));
  const v6 = between(ra, '#ifdef PD106', '#else'), v5 = between(ra, '#else', '#endif');
  assert.ok(v6.includes('i<=4') && v6.includes('1.8') && v6.includes('smoothstep(.0015,.010,rise-clearance)') && v6.includes('1.-.84*occlusion'));
  assert.ok(v5.includes('i<=3') && v5.includes('1.6') && v5.includes('smoothstep(.002,.014,rise-clearance)') && v5.includes('1.-.72*occlusion'), 'repli V10.5 intact');
  assert.ok(fs.includes('uRelief*(1.+.85*smoothstep(.55,.92,terrain.r))') && fs.includes('if(uFamily==3)rk*=1.-.35*smoothstep(.72,.95,terrain.r)'));
  assert.ok(fs.includes(' if(uFamily!=5)normal=worldReliefNormal(uTerrain,n,uRelief*(1.-terrain.g),uTexel);'), 'repli V10.5 intact');
});
test('lumière : ombre portée des anneaux, crépuscule sur nuages et océans, rebond de l’air côté jour', () => {
  const fs = read(W + 'planet-fragment.glsl'), p = read(W + 'program.mjs'), r = read(W + 'renderer.mjs');
  for (const u of ['uRingShadow', 'uRingR']){ assert.match(fs, new RegExp('uniform \\w+ ' + u + ';')); assert.ok(p.includes("'" + u + "'")); }
  assert.ok(fs.includes('float t=-dot(n,uRingShadow.xyz)/dl;if(t<=0.)return 1.;return 1.-.68*bandMask(length(n+l*t));'));
  assert.ok(fs.includes('smoothstep(.58,.61,t)*(1.-smoothstep(.64,.67,t))'), 'division de Cassini à mix(rIn, rOut, .58)');
  assert.ok(fs.includes('visibility*=ringShadow(n,l);'));
  assert.ok(fs.includes('tw=smoothstep(-.06,.18,nlg)*(1.-smoothstep(.18,.42,nlg))') && fs.includes('cc=mix(cc,uSunsetLin,.45*uLookB.z*tw);'));
  assert.ok(fs.includes('color+=uAtmoLin*.04*(1.-visibility)*dayW*uLookB.w*uSunIntensity;'));
  assert.ok(r.includes('gl.uniform4f(u.uRingShadow,rg[0],rg[1],rg[2],1);gl.uniform2f(u.uRingR,rg[4],rg[5]);') && r.includes('gl.uniform4fv(u.uRingShadow,ZERO4)'));
  const host = read(W + 'focused-host.mjs');
  assert.ok(host.includes('RING=new Float32Array(6)') && host.includes('fp.ring=V6&&ringL&&ringL.shadow(RA,RING)?RING:null;'));
  assert.ok(host.indexOf('ringL.shadow(RA,RING)') < host.indexOf('compositor.draw(adapter'), 'ombre prête avant la composition');
});
test('anneau : shadow() en repère objet, mêmes conditions que draw(), sans allocation', () => {
  const src = read(W + 'planet-ring.mjs'), sh = between(src, 'shadow({body', 'draw({body');
  assert.doesNotMatch(sh.slice(sh.indexOf('{', 10)), /new |[=(,]\s*\[|=>/, 'aucune allocation');
  assert.ok(sh.includes('dive > .001') && sh.includes('ringRadii(appType, body, radii)') && sh.includes('b[0] * N[0] + b[1] * N[1] + b[2] * N[2]'));
  assert.equal(createPlanetRing({}, {search: ON + '&cpack106=0&cpack105=0'}), null);
});
test('évolutions 0→5 : uLookB.y = stade / 5, villes et voile par stade, tout sous #5B', () => {
  const fs = read(W + 'planet-fragment.glsl'), r = read(W + 'renderer.mjs');
  assert.ok(r.includes('V6?Math.max(0,Math.min(1,(fp?.era??5)/5)):0'), 'uLookB.y libre utilisé, 0 nouvel uniform');
  assert.ok(fs.includes('float evo=clamp(uLookB.y,0.,1.);'));
  assert.ok(fs.includes('if(evo>=.7)m.emission+=mix(vec3(1.,.45,.10),vec3(.74,.81,1.)') && fs.includes('smoothstep(.35,.6,terrain.a)'), 'stades 4–5 : sodium #ffb35a + LED #dfe8ff');
  assert.ok(fs.includes('else if(evo>=.25)m.emission+=vec3(1.,.45,.10)*smoothstep(.65,.8,terrain.a)'), 'stades 2–3 : foyers sodium');
  assert.ok(fs.includes('#define HAZE_K (evo<.25?1.12:evo>=.7?.85:1.)') && fs.includes('#define HAZE_K 1.') && fs.includes('*HAZE_K,0.,.35)'));
  assert.ok(fs.includes('vec3(1.06,1.,.86),.12*dayW)') && fs.includes('vec3(.97,1.10,.96)') && fs.includes('if(evo>=.25)reef*=1.1;'));
  assert.ok(fs.includes('color=worldAces(color*.6+min(unlit*.6+uNightPre*(1.-dayW),vec3(.075)));'), 'plafond #5B inchangé');
  assert.ok(!/1e8bf1|0a84ff|3aa8ff/i.test(fs));
});
test('musique (lecture seule) : anneaux uAud, particules uFam.w, limbe et lave, trafic uAud, sodium et ≤ #5B', () => {
  const ring = read(W + 'planet-ring.mjs'), part = read(W + 'particles.mjs'), fs = read(W + 'planet-fragment.glsl'), lc = read(W + 'living-cities.mjs'), r = read(W + 'renderer.mjs'), host = read(W + 'focused-host.mjs');
  assert.ok(ring.includes('uniform vec4 uAud;') && ring.includes('dens*=1.+.12*uAud.x*sin(t*22.-uAud.y*4.)') && ring.includes('c*=1.+lit*(.14*uAud.z*grain+.08*uAud.w);'));
  assert.ok(ring.indexOf('c*=1.+lit*') < ring.indexOf('c=mix(sh,c,lit)'), 'l’ombre (sh) reste sous #5B');
  assert.ok(ring.includes('AUD[3] = aud && !reduced ? aud[4] : 0;') && host.includes('RA.aud=V6?aud.u:null;RA.reduced=!!reducedMotion;'));
  assert.ok(part.includes('size*=1.+.45*uFam.w;') && part.includes('vA*=.8+.5*sin(uTime*9.+aSeed.x*40.)*uPart.y') && part.includes('vC=mix(vec3(1.),uFamC,.85)'));
  assert.ok(part.indexOf('vC=mix(vec3(1.),uFamC,.85)') < part.indexOf('vA=min(vA,mix(1.,UNLIT_CAP,'), 'plafond côté nuit appliqué après');
  assert.ok(part.includes("Math.max(0,Math.min(1,+bass||0)));") && r.includes('bass:V6&&reactive?au[0]:0'));
  assert.ok(fs.includes('#define RIM_AUD min(.14*mid+.08*kick,cap)') && fs.includes('#define RIM_AUD .08*mid') && fs.includes('(1.+RIM_AUD)'));
  assert.ok(fs.includes('#define LAVA_AUD (.28*bass+.12*kick)') && fs.includes('#define LAVA_AUD .25*bass') && fs.includes('min(1.+LAVA_AUD,1.+cap)'));
  assert.ok(lc.includes('uniform vec2 uAud;') && lc.includes('s=uSize*(1.+.6*hit+.22*uAud.x)') && lc.includes('*(1.+min(.18*uAud.x+.12*uAud.y,.20))'));
  assert.ok(lc.includes('min((1.-r)*(1.-r)*vA,.357)') && lc.includes('vC=mix(vec3(1.,.70,.35),vec3(1.,.86,.55),iC.x)'), 'phares ≤ #5B, 100 % sodium');
  assert.ok(r.includes('bass:V6?au[0]:0,kick:V6&&!fp.reduced?au[4]:0'));
  const draws = [between(ring, 'draw({body', 'dispose(){ if (closed)'), between(part, 'draw({mvp', 'dispose(){'), between(lc, 'export function drawTraffic', 'return 1;')];
  for (const d of draws) assert.doesNotMatch(d.slice(d.indexOf('{', 12)), /new |=>|\[\s*\]|subarray/, 'aucune allocation au dessin');
  for (const f of ['planet-ring.mjs', 'particles.mjs', 'living-cities.mjs', 'renderer.mjs', 'focused-host.mjs']) assert.doesNotMatch(read(W + f), /AudioContext|MediaSession|mediaSession|visibilitychange|backdrop-filter/, f);
});
test('verrous : tout .js/.mjs ≤ 350 lignes, cosmic-layer.mjs à 350 et inchangé, index.html intact, sol ≤ 350', () => {
  const files = execFileSync('git', ['ls-files', '*.js', '*.mjs'], {cwd: new URL('.', root), encoding: 'utf8'}).split('\n').filter(Boolean);
  for (const f of files){ if (/^(node_modules|vendor|tests)\//.test(f) || /\.min\.js$/.test(f)) continue; assert.ok(lines(f) <= 350, f + ' : ' + lines(f)); }
  assert.equal(lines(W + 'cosmic-layer.mjs'), 350); assert.ok(lines(W + 'cosmic-ground.mjs') <= 350); assert.ok(lines(W + 'planet-ring.mjs') <= 220);
  const changed = execFileSync('git', ['diff', '--name-only', '002fe65'], {cwd: new URL('.', root), encoding: 'utf8'});
  if (changed.includes(W + 'cosmic-layer.mjs')) assert.ok(read(W + 'cosmic-layer.mjs').includes('createPhotoLink'), 'cosmic-layer.mjs : seulement la descente V10.10');
  try {   // Lot 3 touche index.html : contrôle du Lot 1 sur son propre commit (absent de main, poussé fichier par fichier : contrôle sauté)
    const lot1 = execFileSync('git', ['diff', '--name-only', '002fe65', 'c4a5356'], {cwd: new URL('.', root), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']});
    assert.ok(!lot1.split('\n').includes('index.html'), 'index.html inchangé au Lot 1 (V9 et textes de partage)');
  } catch (e){ if (e.code === 'ERR_ASSERTION') throw e; }
  for (const f of ['v106-flags.mjs', 'renderer.mjs', 'planet-ring.mjs', 'particles.mjs', 'living-cities.mjs', 'cosmic-ground.mjs', 'focused-host.mjs', 'program.mjs']) assert.ok(!/1e8bf1|0a84ff|3aa8ff/i.test(read(W + f)), f);
});
// ——— V10.6 · Lot 2 : inertie adaptative, aimantation des paliers, préchargement au repos et plans cinématiques ———
import {createDiveCamera, yawOmegaAt, diveSnapTarget, YAW_OMEGA, SNAP_MIN} from '../assets/cosmic/world-v10/cosmic-dive.mjs';
import {backgroundPreloadList, backgroundEnabled, scheduleBackgroundPreload, runPreload, createPreloadState} from '../assets/cosmic/world-v10/preload-pack.mjs';
import {CITY_MODEL_PATHS_V105} from '../assets/cosmic/world-v10/static-glb.mjs';
import {cineBreath, cineReducedCut, createCineCapFader, stageWaveParams, waveAlpha, CINECAP_MS, NIGHT_CAP, cineEnabled} from '../assets/cosmic/world-v10/cine-polish.mjs';
import {existsSync} from 'node:fs';
const DT2 = 1 / 60, basisAt = a => [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]];
function settle(search, dive, {reduced = false, gas = false, frames = 150} = {}){
  const cam = createDiveCamera({spring: true, search}), inp = {basis: basisAt(0), win: null, dive, dt: DT2, gesture: true, reduced, pick: null, lock: null, gas};
  let a = 0; for (let i = 0; i < 10; i++){ a += .05; inp.basis = basisAt(a); cam.update(inp); }
  inp.gesture = false; let o = null; for (let i = 0; i < frames; i++) o = cam.update(inp);
  return {cam, o, inp};
}
test('Lot 2 · inertie adaptative : ω du cap = lerp(4,8 ; 8,0 ; p4) sous V10.6, 6,5 fixe sous ?cpack106=0', () => {
  assert.equal(yawOmegaAt(0), 4.8); assert.equal(yawOmegaAt(1), 8); assert.ok(Math.abs(yawOmegaAt(.5) - 6.4) < 1e-12); assert.equal(yawOmegaAt(-3), 4.8); assert.equal(yawOmegaAt(9), 8);
  assert.ok(Math.abs(settle(ON, .6).cam.yawOmega - 4.8) < 1e-9, 'vue 3/4 : glisse douce');
  assert.ok(Math.abs(settle(ON, .99).cam.yawOmega - 8) < 1e-6, 'ras du sol : arrêt ferme');
  for (const s of [ON + '&cpack106=0', ON + '&cpack105=0', ON + '&cpack=0', '']) { const r = settle(s, .99); assert.equal(r.cam.yawOmega, YAW_OMEGA, s); assert.equal(r.cam.v106, false); }
});
test('Lot 2 · aimantation : < 0,12 → 0, [0,45 ; 0,72] → 0,60, > 0,85 → 1 (hors gazeuse), sinon libre', () => {
  assert.deepEqual([.05, .11, .45, .55, .72, .86, .99].map(d => diveSnapTarget(d)), [0, 0, .6, .6, .6, 1, 1]);
  assert.deepEqual([.2, .3, .44, .73, .8, .85].map(d => diveSnapTarget(d)), [-1, -1, -1, -1, -1, -1]);
  assert.equal(diveSnapTarget(.9, true), -1, 'gazeuse : jamais de ras du sol');
  assert.ok(Math.abs(settle(ON, .52).o.dive - .6) < 1e-3); assert.ok(Math.abs(settle(ON, .9).o.dive - 1) < 1e-3);
  assert.ok(settle(ON, .08).o.dive <= SNAP_MIN + 1e-6, 'orbite');
  assert.ok(Math.abs(settle(ON, .9, {gas: true}).o.dive - .9) < 1e-9, 'garde gazeuse'); assert.ok(Math.abs(settle(ON, .3).o.dive - .3) < 1e-9, 'hors palier : libre');
  const half = settle(ON, .52, {frames: 54}).o.dive; assert.ok(half > .59 && half < .6, '≈ 0,9 s (ω 6,5) : ' + half);
});
test('Lot 2 · aimantation interruptible, coupée en « réduire les animations » et sous ?cpack106=0 (V10.5 exact)', () => {
  const r = settle(ON, .52); r.inp.gesture = true; let o; for (let i = 0; i < 60; i++) o = r.cam.update(r.inp);
  assert.ok(Math.abs(o.dive - .52) < 2e-3, 'le doigt reprend la main');
  assert.ok(Math.abs(settle(ON, .52, {reduced: true}).o.dive - .52) < 1e-12);
  for (const s of [ON + '&cpack106=0', '']) { const a = settle(s, .52).o, b = settle(s, .9).o; assert.equal(a.dive, .52); assert.equal(b.dive, .9); }
  const lock = {w: 1, x: 0, y: 0, z: 0, pitch: .8, fov: .9, halfW: 10, halfH: 10, shift: 0, below: .5}, c = createDiveCamera({spring: true, search: ON});
  for (let i = 0; i < 60; i++) c.update({basis: basisAt(0), win: null, dive: .55, dt: DT2, gesture: false, reduced: false, pick: null, lock});
  assert.equal(c.snap, 0, 'Diorama Nord du Blitz : pas d’aimant');
  const src = read(W + 'cosmic-dive.mjs'), up = between(src, 'function snapStep', 'function frame');
  assert.doesNotMatch(up, /new |=>|\[\s*\]|\{\s*\}|SNAP_MIN|DIVE_P3/, 'aucune allocation à l’image, littéraux seulement');
});
// Tas mesuré dans un processus neuf (même protocole que phase5-ios) ; chauffe sur les deux côtés de la vue 3/4 comme une vraie session.
test('Lot 2 · zéro allocation : caméra V10.6 (aimantation + ω adaptatif), gestes et relâchés, de l’orbite au ras du sol', () => {
  const href = new URL('../', import.meta.url).href;
  for (const dv of [.08, .3, .52, .7, .9]){
    const src = `import v8 from 'node:v8';
if (parseInt(process.versions.v8) >= 13){ v8.setFlagsFromString('--no-maglev'); v8.setFlagsFromString('--no-turbolev'); v8.setFlagsFromString('--no-concurrent-recompilation'); }
const {createDiveCamera} = await import('${href}assets/cosmic/world-v10/cosmic-dive.mjs');
const cam = createDiveCamera({spring: true, search: '${ON}'}), B = [new Float64Array(3), Float64Array.of(0, 1, 0), new Float64Array(3)], ang = new Float64Array(1);
const inp = {basis: [B[0], B[1], B[2]], win: null, dive: .5, dt: 1 / 60, gesture: false, reduced: false, pick: null, lock: null, gas: false};
let f = 0; const step = () => { inp.gesture = (f++ & 127) < 40; ang[0] += .01; const a = ang[0]; B[0][0] = Math.cos(a); B[0][2] = -Math.sin(a); B[2][0] = Math.sin(a); B[2][2] = Math.cos(a); cam.update(inp); };
for (let i = 0; i < 20000; i++){ inp.dive = (i & 256) ? .7 : (i & 512) ? .1 : .5; step(); } inp.dive = ${dv};
const measure = () => { for (let i = 0; i < 3000; i++) step(); const per = []; for (let c = 0; c < 30; c++){ const h = v8.getHeapStatistics().used_heap_size; for (let i = 0; i < 1000; i++) step(); per.push(v8.getHeapStatistics().used_heap_size - h); } return per.sort((a, b) => a - b)[15]; };
console.log(Math.min(measure(), measure()));`;
    const r = +execFileSync(process.execPath, ['--input-type=module', '-e', src], {encoding: 'utf8', timeout: 120000}).trim().split('\n').pop();
    assert.ok(r < 4000, 'plongée ' + dv + ' : +' + r + ' octets pour 1 000 images');
  }
});
test('Lot 2 · préchargement au repos : repères V10.5, terrains rares, sans RAF, ?preload=0 et ?cpack106=0 respectés', async () => {
  const list = backgroundPreloadList();
  for (const p of Object.values(CITY_MODEL_PATHS_V105)) assert.ok(list.includes(p), p);
  assert.ok(list.includes('assets/cosmic/procedural-v19/volcanic_albedo.png') && list.some(p => /alien_height/.test(p)));
  assert.equal(new Set(list).size, list.length); for (const p of list) assert.ok(existsSync(new URL(p, root)), p);
  assert.equal(backgroundEnabled(ON), true);
  for (const s of [ON + '&preload=0', ON + '&cpack106=0', ON + '&cpack105=0', ON + '&cpack=0', '', undefined]) { assert.equal(backgroundEnabled(s), false, String(s)); const st = scheduleBackgroundPreload({search: s, ric: () => assert.fail('aucun travail')}); assert.equal(st.finished, true); }
  const src = read(W + 'preload-pack.mjs'); assert.doesNotMatch(src, /requestAnimationFrame/); assert.ok(src.includes('requestIdleCallback') && src.includes('BG_FALLBACK_MS=1200'));
  const fetched = [], q = []; let busyN = 2;
  const st = scheduleBackgroundPreload({search: ON, paths: ['a.glb', 'b.png', 'c.png'], busy: () => busyN-- > 0, ric: (f) => q.push(f),
    fetcher: async u => { fetched.push(String(u)); if (/b\.png/.test(u)) throw Error('réseau'); return {ok: true, arrayBuffer: async () => new ArrayBuffer(4)}; }});
  for (let i = 0; i < 20 && q.length; i++) { await q.shift()({timeRemaining: () => 20, didTimeout: false}); }
  const r = await st.promise; assert.equal(r.done, 3); assert.equal(r.failed, 1); assert.equal(r.bytes, 8); assert.equal(fetched.length, 3, 'geste en cours : rien lu, reporté');
  const tq = []; const st2 = scheduleBackgroundPreload({search: ON, paths: ['x.png'], ric: null, setT: (f, ms) => { tq.push(ms); f(); return 1; }, fetcher: async () => ({ok: false})});
  await st2.promise; assert.deepEqual(tq, [1200], 'repli setTimeout 1,2 s'); assert.equal(st2.failed, 1);
  const st3 = scheduleBackgroundPreload({search: ON, paths: ['y.png'], ric: () => {}}); st3.cancel(); assert.equal((await st3.promise).cancelled, true);
  const state = createPreloadState(), host = {preload: async () => ({ok: true})};
  await runPreload(state, {getHost: async () => host, search: ON, background: {paths: ['z.png'], ric: () => {}}}); assert.ok(state.done && state.bg && state.bg.queue.length === 1);
  const s2 = createPreloadState(); await runPreload(s2, {getHost: async () => host, search: ON + '&cpack106=0'}); assert.equal(s2.bg, undefined);
});
test('Lot 2 · cine-polish : respiration sans allocation, coupe douce, #cineCap 3,2 s, ondes ≤ 0,35 et ≤ #5B', () => {
  assert.equal(cineEnabled(ON), true); assert.equal(cineEnabled(ON + '&cpack106=0'), false);
  assert.equal(cineBreath(3.2, 7, true), 7); let mx = 0;
  for (let t = 0; t < 60; t += .05) { const v = cineBreath(t, 10, false); mx = Math.max(mx, Math.abs(v - 10)); }
  assert.ok(mx > .05 && mx <= .16, 'amplitude ≤ 1,6 % : ' + mx); assert.equal(cineBreath(NaN, 5, false), 5);
  const src = read(W + 'cine-polish.mjs'), br = between(src, 'export function cineBreath', '// pdDirCam'); assert.doesNotMatch(br, /new |=>|\[|\{\s*\}/);
  const st = {fin: 0}, POST = {flash: 1, ca: .4, mb: .6};
  assert.equal(cineReducedCut(st, POST, 10, false), false); assert.equal(POST.flash, 1);
  assert.equal(cineReducedCut(st, POST, 10), true); assert.deepEqual(POST, {flash: 0, ca: 0, mb: 0}); assert.ok(Math.abs(st.fin - 10.18) < 1e-12);
  assert.equal(cineReducedCut(null, POST, 1), false);
  const PA = {flash: .5, ca: .2, mb: [.3, .1]}, mbRef = PA.mb; assert.equal(cineReducedCut({fin: 0}, PA, 2), true);
  assert.equal(PA.mb, mbRef, 'POST.mb (tableau de index.html) remis à zéro sur place'); assert.deepEqual([...PA.mb], [0, 0]);
  const cls = new Set(), el = {style: {opacity: '', transition: ''}, classList: {toggle: (c, on) => on ? cls.add(c) : cls.delete(c)}, setAttribute(){}};
  const T = []; let writes = 0; const pr = new Proxy(el.style, {set(o, k, v){ writes++; o[k] = v; return true; }}); el.style = pr;
  const f = createCineCapFader(el, {setT: (fn, ms) => { T.push({fn, ms}); return T.length; }, clearT: () => {}});
  assert.equal(CINECAP_MS, 3200); assert.equal(f.show('piste1'), true); assert.equal(el.style.opacity, '1'); assert.ok(cls.has('pdCapOn')); assert.equal(T[0].ms, 3200);
  const w = writes; assert.equal(f.show('piste1'), false, 'même piste : aucun DOM'); assert.equal(writes, w);
  T[0].fn(); assert.equal(el.style.opacity, '0'); assert.ok(!cls.has('pdCapOn')); assert.equal(f.pending, false);
  f.setReduced(true); f.show('plan2'); assert.equal(el.style.transition, 'none'); f.dispose(); assert.equal(f.shown, false);
  const s = stageWaveParams('stage', false), t = stageWaveParams('tap', false);
  assert.equal(s.ms, 900); assert.equal(t.ms, 400); assert.ok(s.opacity <= .35 && t.opacity <= .35 && s.night <= NIGHT_CAP && Math.abs(NIGHT_CAP - 91 / 255) < 1e-12);
  assert.equal(stageWaveParams('stage', false), s, 'objet figé partagé (0 alloc)'); assert.ok(Object.isFrozen(s));
  assert.equal(stageWaveParams('stage', true).on, false); assert.equal(stageWaveParams('tap', true).opacity, 0);
  for (let u = 0; u <= 1; u += .01) { assert.ok(waveAlpha(s, u, true) <= NIGHT_CAP + 1e-12); assert.ok(waveAlpha(t, u, false) <= .35 + 1e-12); }
  assert.doesNotMatch(src, /requestAnimationFrame|backdrop-filter|AudioContext|MediaSession|visibilitychange|1e8bf1|0a84ff|3aa8ff/);
});
test('Lot 2 · verrous : fichiers touchés ≤ 350 lignes (cine-polish ≤ 140), cosmic-layer et index.html intacts, 0 RAF ajouté', () => {
  for (const f of ['cosmic-dive.mjs', 'preload-pack.mjs', 'cine-polish.mjs']) assert.ok(lines(W + f) <= 350, f);
  assert.ok(lines(W + 'cine-polish.mjs') <= 140); assert.equal(lines(W + 'cosmic-layer.mjs'), 350);
  try {   // commits de travail c4a5356 / 166ab07 (absents de main) : contrôle sauté sans eux
    const o = {cwd: new URL('.', root), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']};
    const changed = execFileSync('git', ['diff', '--name-only', 'c4a5356', '166ab07'], o).split('\n');   // Lot 2 seul (le Lot 3 branche index.html)
    assert.ok(!changed.includes(W + 'cosmic-layer.mjs') && !changed.includes('index.html') && !changed.includes(W + 'cosmic-ground.mjs'));
    const since = execFileSync('git', ['diff', '--name-only', 'c4a5356'], o).split('\n');
    assert.ok(!since.includes(W + 'cosmic-layer.mjs') && !since.includes(W + 'cosmic-ground.mjs'), 'cosmic-layer et sol intacts jusqu’au Lot 3');
  } catch (e){ if (e.code === 'ERR_ASSERTION') throw e; }
  assert.equal(lines(W + 'cosmic-layer.mjs'), 350);
  for (const f of ['cosmic-dive.mjs', 'preload-pack.mjs', 'cine-polish.mjs']) assert.doesNotMatch(read(W + f), /requestAnimationFrame|backdrop-filter|AudioContext|navigator\.mediaSession|visibilitychange|1e8bf1|0a84ff|3aa8ff/, f);
});
// ——— V10.6 · Lot 3 : verre translucide sans flou, menu des galaxies, bandes et titre cinématiques, branchement index.html ———
import {appleUiFlag, mountAppleUi, APPLE_CSS, APPLE_UI_KEYS, GLASS} from '../src/ui/apple-ui.mjs';
test('Lot 3 · drapeau interface : ?world10=1&cosmic=1, retours ?cpack106=0, ?cpackUi=0, ?cpack105=0, ?cpack=0', () => {
  assert.deepEqual([...APPLE_UI_KEYS], ['cpack', 'cpack105', 'cpack106', 'cpackUi']); assert.equal(appleUiFlag(ON), true);
  for (const s of ['', '?world10=1', '?cosmic=1', ON + '&cpack106=0', ON + '&cpackUi=0', ON + '&cpack105=0', ON + '&cpack=0', undefined]) assert.equal(appleUiFlag(s), false, String(s));
});
test('Lot 3 · CSS : tout sous html.pdThumb.pd106, 0 backdrop-filter, #1e8bf1 en trait de 2 px seulement, verre et menu de Dot Design', () => {
  const src = read('src/ui/apple-ui.mjs'); assert.ok(lines('src/ui/apple-ui.mjs') <= 180);
  assert.doesNotMatch(src, /backdrop-filter|requestAnimationFrame|setInterval|AudioContext|mediaSession|MediaSession|visibilitychange|innerHTML|0a84ff|3aa8ff/);
  const css = APPLE_CSS.replace(/@media[^{]*\{/g, '');
  for (const rule of css.split('}').map(r => r.trim()).filter(r => r.includes('{'))) for (const sel of rule.slice(0, rule.indexOf('{')).split(',')) assert.ok(sel.trim().startsWith('html.pdThumb.pd106 '), sel);
  assert.deepEqual(APPLE_CSS.match(/#1e8bf1/gi), ['#1e8bf1']); assert.ok(APPLE_CSS.includes('.mc.sel{border:2px solid #1e8bf1;transform:translateY(-4px) scale(1.02)}'));
  assert.ok(APPLE_CSS.includes('linear-gradient(180deg,rgba(28,36,56,.78) 0%,rgba(10,14,26,.86) 100%)') && APPLE_CSS.includes('border:1px solid rgba(255,255,255,.13)'));
  assert.ok(APPLE_CSS.includes('box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 10px 28px rgba(0,0,0,.48)') && APPLE_CSS.includes('#dock{border-color:rgba(255,255,255,.18)}'));
  assert.ok(APPLE_CSS.includes('@media (prefers-contrast:more),(prefers-reduced-transparency:reduce)') && APPLE_CSS.includes('background:' + GLASS.solid + ';border:1px solid rgba(255,255,255,.32)'));
  for (const k of ['.pdOcBtn', '.pdSoPill', '.pdSoStar', '.pdSoCode', '.pdBzGo', '#sheet', '#dock']) assert.ok(APPLE_CSS.includes('html.pdThumb.pd106 ' + k), k);
  assert.ok(APPLE_CSS.includes('#filters{transform:none;') && APPLE_CSS.includes('mask-image:linear-gradient(90deg,transparent,#000 14px,#000 calc(100% - 14px),transparent)'));
  assert.ok(APPLE_CSS.includes('#filters .chip{min-height:36px;padding:0 14px;font-size:13px;border-radius:18px;position:relative}') && APPLE_CSS.includes("#filters .chip::before{content:'';position:absolute;inset:-4px 0}"));
  assert.ok(APPLE_CSS.includes('.mc:not(.sel){opacity:.68;transform:scale(.96)}') && APPLE_CSS.includes('transform 280ms var(--e-out),opacity 280ms var(--e-out)'));
  assert.ok(APPLE_CSS.includes('.mc h4{font-size:17px;font-weight:600;letter-spacing:-.015em}') && APPLE_CSS.includes('.mc .meta{font-size:12px;font-variant-numeric:tabular-nums}') && APPLE_CSS.includes('#gp .chips .chip{min-height:36px}'));
  assert.ok(APPLE_CSS.includes('body.cine .lb{height:clamp(28px,6.5vh,56px)}') && APPLE_CSS.includes('.lb{transition:height 900ms var(--e-out)}'));
  assert.ok(APPLE_CSS.includes('#cineCap{bottom:calc(64px + var(--sab));transition:opacity 600ms ease}') && APPLE_CSS.includes('#cineCap b{font-size:19px;font-weight:600}') && APPLE_CSS.includes('#cineCap.pdCineFade{opacity:0}'));
  assert.ok(APPLE_CSS.includes('font-size:12px;text-transform:uppercase;letter-spacing:.12em') && APPLE_CSS.includes('.pdSoX{min-width:44px;min-height:44px;width:44px;height:44px'));
  assert.ok(APPLE_CSS.includes('@media (prefers-reduced-motion:reduce)'));
});
function fakeDoc(){
  const cls = new Set(), nodes = {}, obs = [];
  const mk = tag => ({tag, id: '', textContent: '', style: {}, classList: {toggle(){}, add(){}}, setAttribute(){}, remove(){ delete nodes[this.id]; }});
  const cap = mk('div'); cap.id = 'cineCap'; nodes.cineCap = cap;
  class MO { constructor(cb){ this.cb = cb; obs.push(this); } observe(el, o){ this.el = el; this.o = o; } disconnect(){ this.off = true; } }
  const doc = {documentElement: {classList: {add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c)}}, nodes, obs, cls,
    defaultView: {MutationObserver: MO, matchMedia: () => ({matches: false})},
    head: {appendChild: n => { nodes[n.id] = n; }}, createElement: mk, getElementById: id => nodes[id] || null};
  return doc;
}
test('Lot 3 · mountAppleUi : pd106 + #pdV106 une seule fois, titre suivi sans boucle d’image, dispose propre, rien sans drapeau', () => {
  const d0 = fakeDoc(); assert.equal(mountAppleUi({doc: d0, search: ''}), null); assert.equal(mountAppleUi({doc: d0, search: ON + '&cpackUi=0'}), null); assert.equal(d0.cls.size, 0);
  const d = fakeDoc(), shows = [];
  const fake = () => ({show: k => shows.push(k), setReduced(){}, dispose(){ shows.push('x'); }});
  const ui = mountAppleUi({doc: d, search: ON, createFader: fake});
  assert.ok(d.cls.has('pd106') && d.nodes.pdV106 && d.nodes.pdV106.textContent === APPLE_CSS);
  assert.equal(d.obs.length, 1); assert.equal(d.obs[0].el, d.nodes.cineCap); assert.deepEqual(d.obs[0].o, {childList: true, characterData: true, subtree: true});
  d.nodes.cineCap.textContent = ''; d.obs[0].cb(); assert.deepEqual(shows, [], 'titre vide : rien');
  d.nodes.cineCap.textContent = ' Piste · Planète '; d.obs[0].cb(); assert.deepEqual(shows, ['Piste · Planète']);
  const again = mountAppleUi({doc: d, search: ON}); assert.ok(again); again.dispose(); assert.ok(d.nodes.pdV106, 'le style du premier montage reste');
  ui.dispose(); assert.ok(!d.cls.has('pd106') && !d.nodes.pdV106 && d.obs[0].off && shows.at(-1) === 'x'); ui.dispose();
});
test('Lot 3 · index.html : 10.6.0, crochet unique sous drapeaux, pdDirCam branché, V9 intacte, verrous', () => {
  const html = read('index.html');
  assert.match(html, /<meta name="pd-version" content="10\.11\.0">/);
  for (const f of ['focused-host.mjs?v=10.10.6', 'preload-pack.mjs?v=10.10.6', 'orbit-physics.mjs?v=10.7.0', "import('./src/ui/apple-ui.mjs?v=10.7.0')", "import('./assets/cosmic/world-v10/cine-polish.mjs?v=10.6.0')"]) assert.ok(html.includes(f), f);
  assert.ok(html.includes("var PD106_CINE = null, PD106_MQ = null; if (PD10_ENABLED && PD10_QUERY.get('cosmic') === '1' && !['cpack', 'cpack105', 'cpack106'].some(k => PD10_QUERY.get(k) === '0')){"));
  assert.ok(html.includes("if (PD10_QUERY.get('cpackUi') !== '0') return import('./src/ui/apple-ui.mjs") && html.includes('a.mountAppleUi({createFader: c.createCineCapFader})'));
  assert.equal((html.match(/import\('\.\/src\/ui\/apple-ui\.mjs/g) || []).length, 1); assert.equal((html.match(/import\('\.\/assets\/cosmic\/world-v10\/cine-polish\.mjs/g) || []).length, 1);
  const dir = between(html, 'function pdDirCam(dt, sys){', '\nfunction pdDirPost(');
  assert.ok(dir.includes("if (tr === 'cut'){ if (!(PD106_CINE && PD106_MQ && PD106_MQ.matches && PD106_CINE.cineReducedCut(st, POST, time))){ POST.flash = Math.max(POST.flash, .12); POST.ca = Math.max(POST.ca, .25); } } }"));
  assert.ok(dir.includes('cam.g.dist = !PD106_CINE ? f.dist * (1 - bassLvl * .012 - beatLvl * .004) : PD106_MQ && PD106_MQ.matches ? f.dist : PD106_CINE.cineBreath(time, f.dist, false) * (1 - bassLvl * .012 - beatLvl * .004);'), 'sans module : calcul V9 identique');
  assert.equal((html.match(/requestAnimationFrame/g) || []).length, 7, 'une seule boucle');
  assert.ok(!/1e8bf1/i.test(html)); assert.doesNotMatch(html, /backdrop-filter\s*:\s*(?!none)/i); assert.ok(!/absente? depuis/.test(html));
  try {
    const d = execFileSync('git', ['diff', '-U0', '002fe65', '--', 'index.html'], {cwd: new URL('.', root), encoding: 'utf8'});
    const added = d.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')), removed = d.split('\n').filter(l => l.startsWith('-') && !l.startsWith('---'));
    assert.ok(added.length <= 12 + 19 + 9 + 7 + 4 + 82 + 24 /* V10.11 : netteté reconstruite, verre, finitions uP111 */ /* V10.10.5 : cadence de l'écran, premiers dessins étalés */ /* V10.10.2 : témoin de démarrage ; V10.10 : budget photo et descente continue (tests/cosmic-pack-v1010.test.mjs) */ && removed.length <= 8 + 19 + 5 + 3 + 2 + 54 /* V10.9 « en mieux » : réglages du shader photo V9 */, 'diff : ' + added.length + '/' + removed.length);   // V10.7.1 : +19/+19 crochets de la story fluide (verrouillés par story-recording-v1071.test.mjs)
    assert.ok(!/1e8bf1|0a84ff|3aa8ff|backdrop-filter|og:|twitter:|MediaSession|mediaSession|visibilitychange|requestAnimationFrame|absente? depuis/i.test(added.join('\n')));
    assert.ok(!/og:|twitter:|MediaSession|visibilitychange|0a84ff|3aa8ff/i.test(removed.join('\n')), 'textes de partage, audio et bleus intacts');
  } catch (e){ if (e.code === 'ERR_ASSERTION') throw e; }
});
test('Lot 3 · relais et fichiers : RELAIS.md ≤ 135 lignes et à jour, tout .js/.mjs ≤ 350, cosmic-layer à 350 inchangé', () => {
  const relais = read('RELAIS.md'), n = relais.split('\n').length; assert.ok(n <= 135, 'RELAIS.md : ' + n);
  for (const k of ['V10.6.0', '002fe65', 'cpack106=0', 'cpackUi=0', 'apple-ui.mjs', 'cine-polish.mjs']) assert.ok(relais.includes(k), k);
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '*.js', '*.mjs'], {cwd: new URL('.', root), encoding: 'utf8'}).split('\n').filter(Boolean);
  assert.ok(files.includes('src/ui/apple-ui.mjs'));
  for (const f of files){ if (/^(node_modules|vendor|tests)\//.test(f) || /\.min\.js$/.test(f)) continue; assert.ok(lines(f) <= 350, f + ' : ' + lines(f)); }
  assert.equal(lines(W + 'cosmic-layer.mjs'), 350); assert.ok(lines(W + 'cosmic-ground.mjs') <= 350); assert.ok(lines(W + 'cine-polish.mjs') <= 140);
});
