// Pack cosmique · LOT 7 · essais unitaires (Node, sans navigateur) : node --test tests/cosmic-lot7.test.mjs
// Musique à 4 signaux (bandes, lissage, drop borné à 3 par seconde, Blitz à 30 %, « réduire les animations », repli sur le paquet V10,
// CosmicPack[3], aucune allocation) ; ambiance Ocular sur un faux AudioContext (budget < 180 Kio, ≤ 10 voix 3D, −6 dB en rampe
// linéaire quand la musique joue, Blitz à 30 %, page cachée : gain à 0 puis arrêt sans jamais suspendre, coupure mémorisée, mix
// orbite → diorama, pas et forge, effets ponctuels, déverrouillage au geste, aucune allocation) ; raccord de la couche ; règles des fichiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {PACK, PACK_FLOATS, COSMIC_AUDIO_GLSL, createRateClock, tickRates, RATE, allocateViews} from '../assets/cosmic/world-v10/cosmic-contracts.mjs';
import {createPackFiller} from '../assets/cosmic/world-v10/cosmic-layer-kit.mjs';
import {VS, FS} from '../assets/cosmic/world-v10/cosmic-instances-glsl.mjs';
import {createAudioLink, readHost} from '../assets/cosmic/world-v10/cosmic-audio.mjs';
import {UNIT} from '../assets/cosmic/world-v10/cosmic-dive.mjs';
import {createMusicReactivity4, bandRanges, IO, AUDIO_SLOT, HOST_BIN_HZ, DROP_MIN_GAP, BLITZ_REACTIVITY, armAudioUnlock, createSpectrumAnalyser}
  from '../src/audio/music-reactivity-4sig.mjs';
import {createOcularEngine, OC, VOICE, NOISE_BYTES, AUDIO_BUDGET_BYTES, MUSIC_DUCK, MAX_SPATIAL, BLITZ_AMBIENCE, MUTE_KEY, BEDS} from '../src/audio/ocular-audio-engine.mjs';
import {MUSIC_DUCK as ENGINE_DUCK} from '../src/combat/blitz-60s-engine.mjs';
const DT = 1 / 60;
// Spectre d'octets (128 cases utiles, 256 comme fbuf de l'appli) : fond, puis bandes [début, fin[ portées à une valeur.
function spectrum(base, ...bands) { const s = new Uint8Array(256); s.fill(base, 0, 128); for (const [lo, hi, v] of bands) s.fill(v, lo, hi); return s; }
function run(R, n, spec, bands = null) { for (let i = 0; i < n; i++){ R.io[IO.DT] = DT; R.update(typeof spec === 'function' ? spec(i) : spec, bands); } return R.signals; }
// Moyenne des 4 signaux sur la dernière seconde (deux temps d'un rythme à 120 BPM).
function mean(R, n, spec) { const m = new Float64Array(4); for (let i = 0; i < n; i++){ run(R, 1, spec(i)); if (i >= n - 60) for (let k = 0; k < 4; k++) m[k] += R.signals[k] / 60; } return m; }

test('bandes : cases du spectre de l\'appli (93,75 Hz) et d\'un AnalyserNode à 48 kHz ; emplacement = CosmicPack[3]', () => {
  assert.equal(AUDIO_SLOT, PACK.AUDIO);
  assert.equal(HOST_BIN_HZ, 93.75);
  assert.deepEqual(Array.from(bandRanges(93.75)), [1, 4, 4, 26, 26, 118]);
  assert.deepEqual(Array.from(bandRanges(48000 / 256)), [0, 2, 2, 13, 13, 59]);
  assert.equal(BLITZ_REACTIVITY, ENGINE_DUCK, 'même part que le duck du moteur du Blitz');
  assert.match(COSMIC_AUDIO_GLSL, /#define cpAudB uCosmicPack\[3\]\.x\n#define cpAudM uCosmicPack\[3\]\.y\n#define cpAudA uCosmicPack\[3\]\.z\n#define cpAudDrop uCosmicPack\[3\]\.w/);
});

test('séparation : basses, médiums, aigus réagissent chacun à leur bande ; attaque rapide, retombée lente', () => {
  const bass = mean(createMusicReactivity4(), 240, i => spectrum(40, [1, 4, i % 30 < 6 ? 240 : 170]));
  assert.ok(bass[0] > .3 && bass[0] > 2 * bass[1] && bass[0] > 2 * bass[2], 'basses ' + Array.from(bass));
  const mid = mean(createMusicReactivity4(), 240, i => spectrum(40, [4, 26, i % 30 < 6 ? 230 : 160]));
  assert.ok(mid[1] > .3 && mid[1] > 2 * mid[0] && mid[1] > 2 * mid[2], 'médiums ' + Array.from(mid));
  const high = mean(createMusicReactivity4(), 240, i => spectrum(30, [26, 118, i % 30 < 6 ? 200 : 140]));
  assert.ok(high[2] > .3 && high[2] > 2 * high[0] && high[2] > 2 * high[1], 'aigus ' + Array.from(high));
  // Une bande forte et constante ne reste pas « à fond » : elle se cale vers 0,5 (le fond lent l'absorbe), ses coups montent à 1.
  const flat = run(createMusicReactivity4(), 600, spectrum(200));
  assert.ok(flat[0] <= .6 && flat[1] <= .6 && flat[2] <= .6, 'bandes constantes ' + Array.from(flat));
  // Attaque : > 0,5 en 0,1 s ; retombée : encore > 0,25 après 0,1 s de silence.
  const R = createMusicReactivity4();
  run(R, 120, spectrum(40));
  run(R, 6, spectrum(40, [1, 4, 250]));
  assert.ok(R.signals[0] > .5, 'attaque ' + R.signals[0]);
  run(R, 6, spectrum(40));
  assert.ok(R.signals[0] > .25, 'retombée ' + R.signals[0]);
});

test('drop : une relance après un pont déclenche une impulsion courte ; un rythme régulier n\'en déclenche pas ; au plus 3 par seconde', () => {
  const R = createMusicReactivity4();
  run(R, 240, i => spectrum(70, [1, 4, i % 30 < 5 ? 120 : 90]));   // pont calme, 4 s
  const before = R.drops;
  let peak = 0;
  for (let i = 0; i < 30; i++){ run(R, 1, spectrum(205, [1, 4, 250])); peak = Math.max(peak, R.signals[3]); }
  assert.ok(R.drops > before && peak > .5, 'drop ' + peak);
  run(R, 60, spectrum(205, [1, 4, 250]));
  assert.ok(R.signals[3] < .05, 'impulsion retombée ' + R.signals[3]);
  // Groove régulier (kick à 120 BPM) pendant 12 s : aucun drop une fois installé.
  const G = createMusicReactivity4();
  run(G, 240, i => spectrum(150, [1, 4, i % 30 < 5 ? 235 : 175], [26, 118, 120]));
  const g0 = G.drops;
  run(G, 720, i => spectrum(150, [1, 4, i % 30 < 5 ? 235 : 175], [26, 118, 120]));
  assert.equal(G.drops - g0, 0, 'groove : ' + (G.drops - g0) + ' drops');
  // Alternance extrême toutes les 0,1 s pendant 5 s : écarts ≥ 0,34 s entre deux drops (WCAG 2.3.1).
  const X = createMusicReactivity4(); const times = []; let t = 0, last = X.drops;
  for (let i = 0; i < 300; i++){ t += DT; run(X, 1, (i / 6 | 0) % 2 ? spectrum(230) : spectrum(20)); if (X.drops !== last){ last = X.drops; times.push(t); } }
  for (let k = 1; k < times.length; k++) assert.ok(times[k] - times[k - 1] >= DROP_MIN_GAP - 1e-9, 'écart ' + (times[k] - times[k - 1]));
  assert.ok(times.length <= 15, times.length + ' drops en 5 s');
});

test('Blitz × 0,30, « réduire les animations » (aucun drop), plafond OLED, réglage Off', () => {
  // Couplet calme 4 s, puis relance pleine (basses, médiums, aigus) : un drop, puis un rythme régulier.
  const feed = i => i < 240 ? spectrum(40, [1, 4, i % 30 < 6 ? 140 : 100], [4, 26, 80]) : spectrum(210, [1, 4, i % 30 < 6 ? 250 : 180], [4, 26, 160]);
  const a = createMusicReactivity4(), b = createMusicReactivity4();
  b.io[IO.DUCK] = BLITZ_REACTIVITY;
  let maxA = 0, maxB = 0;
  for (let i = 0; i < 300; i++){
    a.io[IO.DT] = b.io[IO.DT] = DT; a.update(feed(i), null); b.update(feed(i), null);
    for (let k = 0; k < 4; k++) assert.ok(Math.abs(b.signals[k] - a.signals[k] * BLITZ_REACTIVITY) < 1e-6);
    maxA = Math.max(maxA, a.signals[3]); maxB = Math.max(maxB, b.signals[3]);
  }
  assert.ok(maxA > .5 && maxB <= maxA * BLITZ_REACTIVITY + 1e-6);
  const r = createMusicReactivity4(); r.io[IO.REDUCED] = 1;
  for (let i = 0; i < 300; i++){ r.io[IO.DT] = DT; r.update(feed(i), null); assert.equal(r.signals[3], 0); }
  assert.ok(r.signals[0] > 0, 'basses gardées (lumière plafonnée par le shader)');
  const c = createMusicReactivity4(); c.io[IO.CAP] = .2; let mc = 0;
  for (let i = 0; i < 300; i++){ c.io[IO.DT] = DT; c.update(feed(i), null); mc = Math.max(mc, c.signals[3]); }
  assert.ok(mc > 0 && mc <= .2 + 1e-6, 'plafond ' + mc);
  const o = createMusicReactivity4(); o.io[IO.GAIN] = 0;
  run(o, 300, feed); assert.deepEqual(Array.from(o.signals), [0, 0, 0, 0]);
});

test('repli sur le paquet V10, puis spectre : bascule sans faux drop ; CosmicPack[3] écrit, le reste intact', () => {
  const R = createMusicReactivity4(), u = new Float32Array(8);
  u[0] = .2; u[1] = .5; u[2] = .1; u[3] = .4; u[4] = .9;
  run(R, 60, null, u);
  assert.equal(R.source, 'paquet V10');
  assert.ok(R.signals[0] > .7 && Math.abs(R.signals[1] - .5) < .02 && Math.abs(R.signals[2] - .1) < .02, Array.from(R.signals).join());
  const d0 = R.drops;
  run(R, 3, spectrum(200, [1, 4, 240]), u);
  assert.equal(R.source, 'spectre'); assert.equal(R.drops, d0, 'pas de drop à la bascule');
  const pack = new Float32Array(PACK_FLOATS).fill(7);
  R.write(pack);
  for (let i = 0; i < PACK_FLOATS; i++) if (i < 12 || i > 15) assert.equal(pack[i], 7);
  assert.deepEqual(Array.from(pack.subarray(12, 16)), Array.from(R.signals));
  // createPackFiller : avec les 4 signaux, ils remplacent la copie du paquet ; sans eux, copie V10 comme avant.
  const fill = createPackFiller(), p = new Float32Array(PACK_FLOATS), sig = Float32Array.of(.1, .2, .3, .4);
  const frame = {fp: {aud: {u: Float32Array.of(.9, .8, .7, .6, .5, 0, 0, 1)}}, tier: 2, time: 3}, st = {dive: .5, p3: .4, p4: 0};
  const G = {site: Float32Array.of(0, 1, 0), view: new Float32Array(4)}, U = {bounce: new Float32Array(3), night: 0};
  fill(p, frame, st, G, U, false, .45, sig);
  assert.deepEqual(Array.from(p.subarray(12, 16)).map(v => Math.round(v * 100) / 100), [.1, .2, .3, .4]);
  fill(p, frame, st, G, U, false, .45);
  assert.deepEqual(Array.from(p.subarray(12, 16)).map(v => Math.round(v * 100) / 100), [.9, .8, .7, .5]);
});

test('AnalyserNode léger (fftSize 256, sans lissage interne) pour une source Web Audio ; déverrouillage au premier geste', async () => {
  const {ctx} = mockAudio();
  const src = ctx.createGain(), a = createSpectrumAnalyser(ctx, src);
  assert.equal(a.fftSize, 256); assert.equal(a.smoothingTimeConstant, 0); assert.ok(src.out.includes(a));
  const R = createMusicReactivity4(); assert.equal(R.tapAnalyser(a), true);
  assert.deepEqual(Array.from(R.ranges), [0, 2, 2, 13, 13, 59]);
  run(R, 30, null); assert.equal(R.source, 'analyser');
  // Déverrouillage : pointerdown / touchend reprennent le contexte suspendu ; les écouteurs partent dès qu'il tourne.
  const doc = mockDoc(); ctx.state = 'suspended'; let ready = 0;
  armAudioUnlock(doc, () => ctx, () => { ready++; });
  for (const ev of ['pointerdown', 'touchend', 'pointerup', 'click', 'keydown']) assert.equal(doc.L[ev].length, 1, ev);
  doc.fire('pointerdown');
  await new Promise(r => setTimeout(r, 0));
  assert.equal(ctx.resumed, 1); assert.equal(ctx.state, 'running'); assert.equal(ready, 1);
  for (const ev of ['pointerdown', 'touchend']) assert.equal(doc.L[ev].length, 0, ev + ' retiré');
  assert.equal(ctx.suspended + ctx.closed, 0);
});

test('Ocular : budget < 180 Kio, ≤ 10 voix 3D, lit de chaque doctrine, mix orbite → diorama, pas et forge à l\'heure du contexte', () => {
  const {ctx} = mockAudio(), doc = mockDoc(), eng = createOcularEngine({getContext: () => ctx, doc}), io = eng.io, clk = createRateClock();
  const go = n => { for (let i = 0; i < n; i++){ ctx.currentTime += DT; eng.frame(tickRates(clk, DT)); } };
  assert.ok(NOISE_BYTES < AUDIO_BUDGET_BYTES && NOISE_BYTES === 132300);
  assert.equal(BEDS.length, 7);
  io[OC.ACTIVE] = 1; io[OC.ORBIT] = 1; io[OC.LOCAL] = 0; io[OC.CITY] = 1; io[OC.DOCTRINE] = 4;
  go(2);
  assert.equal(eng.running, true); assert.ok(eng.bytes < AUDIO_BUDGET_BYTES, eng.bytes + ' octets');
  assert.ok(eng.voices <= MAX_SPATIAL && eng.voices === 5);
  assert.ok(ctx.made.filter(n => n.kind === 'panner').every(p => p.panningModel === 'HRTF'), 'HRTF dès le palier 1');
  go(60);
  const orbit = eng.stats.levels;
  assert.ok(orbit[0] > .05 && orbit[5] === 0, 'orbite : souffle seul ' + orbit);
  io[OC.ORBIT] = 0; io[OC.LOCAL] = 1; io[OC.GROUND] = 1; io[OC.STEPS] = 1; io[OC.FORGE] = 1; io[OC.ENGINE] = 1; io[OC.WATER] = 1; io[OC.RAIN] = .5;
  eng.pos.set([10, 0, -10, 3, 1, -8, 2, .5, -4, -3, .5, -5, .5, 0, -1]);
  const s0 = eng.stats.steps, f0 = eng.stats.strikes;
  go(180);
  const dio = eng.stats.levels;
  assert.ok(dio[5] > 0 && dio[4] > 0 && dio[6] > 0 && dio[7] > 0 && dio[8] > 0, 'diorama : vie locale ' + dio);
  assert.ok(dio[0] < orbit[0], 'souffle plus discret au diorama');
  const steps = eng.stats.steps - s0, strikes = eng.stats.strikes - f0;
  assert.ok(steps >= 4 && steps <= 9, steps + ' pas en 3 s'); assert.ok(strikes >= 1 && strikes <= 8, strikes + ' coups de forge en 3 s');
  const pan = ctx.made.filter(n => n.kind === 'panner');
  assert.ok(pan.filter(p => p.positionX.calls > 0).length >= 4, 'positions des voix envoyées');
  assert.equal(ctx.suspended + ctx.closed, 0);
});

test('Ocular : musique → −6 dB en rampe linéaire, retour en pause ; Blitz → ambiance à 30 %', () => {
  const {ctx, log} = mockAudio(), eng = createOcularEngine({getContext: () => ctx}), io = eng.io, clk = createRateClock();
  const go = n => { for (let i = 0; i < n; i++){ ctx.currentTime += DT; eng.frame(tickRates(clk, DT)); } };
  io[OC.ACTIVE] = 1; io[OC.LOCAL] = 1; go(40);
  assert.ok(Math.abs(MUSIC_DUCK - .501) < .001);
  io[OC.MUSIC] = 1; log.length = 0; go(80);
  const down = log.find(e => e[1] === 'linearRampToValueAtTime' && Math.abs(e[2] - MUSIC_DUCK) < 1e-9);
  assert.ok(down, 'rampe vers −6 dB'); const set = log[log.indexOf(down) - 1];
  assert.equal(set[1], 'setValueAtTime'); assert.ok(Math.abs(set[2] - 1) < 1e-9); assert.ok(Math.abs(down[3] - set[3] - .6) < 1e-9, 'en 0,6 s');
  io[OC.MUSIC] = 0; log.length = 0; go(40);
  const up = log.find(e => e[1] === 'linearRampToValueAtTime' && e[2] === 1);
  assert.ok(up, 'retour à 0 dB'); assert.ok(Math.abs(log[log.indexOf(up) - 1][2] - MUSIC_DUCK) < 1e-6);
  io[OC.BLITZ] = .3; go(10);
  assert.equal(eng.stats.blitz, BLITZ_AMBIENCE);
  io[OC.BLITZ] = .1; go(10);
  assert.equal(eng.stats.blitz, BLITZ_AMBIENCE, 'jamais sous 30 %');
  io[OC.BLITZ] = 1; go(10); assert.equal(eng.stats.blitz, 1);
  assert.equal(ctx.suspended + ctx.closed, 0);
});

test('Ocular : page cachée → gain à 0 puis arrêt des sources (contexte jamais suspendu), retour → renaît ; coupure mémorisée ; garde-fou', () => {
  const {ctx, log} = mockAudio(), doc = mockDoc(), mem = new Map(), storage = {getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v)};
  const eng = createOcularEngine({getContext: () => ctx, doc, storage}), io = eng.io, clk = createRateClock();
  const go = n => { for (let i = 0; i < n; i++){ ctx.currentTime += DT; eng.frame(tickRates(clk, DT)); } };
  io[OC.ACTIVE] = 1; io[OC.LOCAL] = 1; go(30);
  const first = ctx.made.filter(n => n.start);
  doc.hidden = true; log.length = 0; doc.fire('visibilitychange');
  assert.equal(eng.running, false);
  assert.ok(log.some(e => e[1] === 'setTargetAtTime' && e[2] === 0), 'gain vers 0');
  assert.ok(first.every(s => s.stopped > 0 && s.stopped <= ctx.currentTime + .31), 'sources arrêtées');
  go(30); assert.equal(eng.stats.builds, 1, 'rien ne renaît page cachée');
  doc.hidden = false; doc.fire('visibilitychange'); go(2);
  assert.equal(eng.stats.builds, 2); assert.equal(eng.running, true);
  assert.equal(ctx.suspended + ctx.closed, 0, 'aucune suspension : la musique ne passe pas par ce contexte');
  // Coupure « Ambiance » : arrêt, mémorisée, relue par un nouveau moteur ; toggle rétablit.
  assert.equal(eng.toggle(), true); assert.equal(mem.get(MUTE_KEY), '1'); go(30); assert.equal(eng.running, false);
  assert.equal(createOcularEngine({getContext: () => ctx, storage}).muted, true);
  assert.equal(eng.toggle(), false); go(2); assert.equal(eng.running, true);
  // Garde-fou : à chaque passage 2 Hz, l'extinction est repoussée (setValueAtTime 1 à +1,2 s, rampe à 0 à +1,7 s).
  log.length = 0; go(31);
  const hold = log.find(e => e[1] === 'linearRampToValueAtTime' && e[2] === 0);
  assert.ok(hold && Math.abs(hold[3] - ctx.currentTime - 1.7) < .6, 'garde-fou');
  // away() : fondu et arrêt ; appels répétés sans effet (l'hôte appelle leave() à chaque image hors planète).
  eng.away(); assert.equal(eng.running, false); const n = log.length; eng.away(); eng.away(); assert.equal(log.length, n);
  eng.dispose(); assert.equal(doc.L.visibilitychange.length, 0);
});

test('Ocular : sub-thump du Blitz et micro-clics de 10 ms vers le bus d\'interface ; sons d\'interface coupés = rien', () => {
  const {ctx, log} = mockAudio(), ui = ctx.createGain(), eng = createOcularEngine({getContext: () => ctx, uiOutput: () => ui});
  assert.equal(eng.thump(1), true);
  const osc = ctx.made.filter(n => n.kind === 'osc').pop();
  assert.ok(log.some(e => e[0] === 'osc.frequency' && e[1] === 'exponentialRampToValueAtTime' && e[2] === 36), 'sub qui descend à 36 Hz');
  assert.ok(osc.stopped > 0 && osc.stopped - osc.started <= .71);
  log.length = 0; assert.equal(eng.click(0), true);
  const end = log.find(e => e[1] === 'exponentialRampToValueAtTime'), start = log.find(e => e[1] === 'setValueAtTime');
  assert.ok(end[3] - start[3] >= .008 && end[3] - start[3] <= .012, 'clic de ' + Math.round((end[3] - start[3]) * 1000) + ' ms');
  assert.ok(ui.inputs >= 2, 'vers le bus d\'interface de l\'appli');
  eng.io[OC.UI] = 0; assert.equal(eng.thump(1), false); assert.equal(eng.click(1), false);
  ctx.state = 'suspended'; eng.io[OC.UI] = 1; assert.equal(eng.click(0), false, 'rien avant le déverrouillage');
});

// Mesure du tas dans un processus neuf : les essais précédents laissent au JIT des retours de types de leurs faux contextes
// (journal des appels), ce que l'appli réelle ne fait jamais. Caméra qui tourne lentement (platine de la plongée), marcheurs en mouvement.
// Sous V8, chaque nombre décimal passé à Web Audio est mis en boîte (16 octets ; rien sous Safari, dont les nombres ne sont jamais
// alloués) : le seuil admet 48 octets par appel Web Audio compté, au-delà de 16 Ko pour 1 000 images. Ambiance coupée : 0 appel.
// Node ≥ 24 (V8 13) compile par défaut avec Maglev/Turbolev, qui met en boîte les flottants passés à une fonction non inlinée (ici les faux
// AudioParam du banc, ~124 octets par appel Web Audio au lieu de ≤ 48) : 43 Ko au lieu de 9 Ko pour le même code, (Node 20, V8 11 : 9 Ko ; Node 24 avec
// --no-maglev --no-turbolev : 11 Ko). Le seuil reste inchangé ; à partir de V8 13 le processus de mesure demande le compilateur optimisant
// classique (TurboFan), celui que décrit le commentaire ci-dessus ; les versions plus anciennes gardent leur réglage par défaut.
const HEAP_SCRIPT = root => `
import v8 from 'node:v8';
if (parseInt(process.versions.v8) >= 13){ v8.setFlagsFromString('--no-maglev'); v8.setFlagsFromString('--no-turbolev'); v8.setFlagsFromString('--no-concurrent-recompilation'); }
const {createMusicReactivity4, IO} = await import('${root}src/audio/music-reactivity-4sig.mjs');
const {createOcularEngine, OC} = await import('${root}src/audio/ocular-audio-engine.mjs');
const {createRateClock, tickRates, PACK_FLOATS, allocateViews} = await import('${root}assets/cosmic/world-v10/cosmic-contracts.mjs');
const {createAudioLink, readHost} = await import('${root}assets/cosmic/world-v10/cosmic-audio.mjs');
const {UNIT} = await import('${root}assets/cosmic/world-v10/cosmic-dive.mjs');
const DT = 1 / 60;
function mockCtx() {
  const ctx = {state: 'running', currentTime: .5, sampleRate: 48000};
  const param = v => { const p = {value: v}; for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues']) p[m] = () => { CALLS[0]++; return p; }; return p; };
  const node = (params = {}) => { const n = {context: ctx, connect(t){ return t; }, disconnect(){}}; for (const k in params) n[k] = param(params[k]); return n; };
  const source = p => { const n = node(p); n.start = () => {}; n.stop = () => {}; return n; };
  ctx.destination = node(); ctx.createGain = () => node({gain: 1}); ctx.createBiquadFilter = () => node({frequency: 350, Q: 1});
  ctx.createBufferSource = () => source({playbackRate: 1}); ctx.createOscillator = () => source({frequency: 440, detune: 0});
  ctx.createPanner = () => node({positionX: 0, positionY: 0, positionZ: 0}); ctx.createStereoPanner = () => node({pan: 0});
  ctx.createBuffer = (ch, len) => { const d = new Float32Array(len); return {length: len, getChannelData: () => d}; };
  return ctx;
}
const CALLS = new Int32Array(1);
function spectrum(base, lo, hi, v) { const s = new Uint8Array(256); s.fill(base, 0, 128); s.fill(v, lo, hi); return s; }
function measure(step) {
  for (let i = 0; i < 3000; i++) step();
  // Régime établi : sur une machine chargée, le compilateur optimisant finit parfois après les 3 000 premières images (le code interprété met
  // les flottants en boîte). On attend, jusqu'à 60 000 images, une tranche sous le seuil de base ; un vrai allocateur ne l'atteint jamais et échoue à la mesure.
  for (let r = 0; r < 60; r++){ const h = v8.getHeapStatistics().used_heap_size; for (let i = 0; i < 1000; i++) step(); if (v8.getHeapStatistics().used_heap_size - h < 16000) break; }
  const per = [], c0 = CALLS[0];
  for (let c = 0; c < 30; c++){ const h = v8.getHeapStatistics().used_heap_size; for (let i = 0; i < 1000; i++) step(); per.push(v8.getHeapStatistics().used_heap_size - h); }
  return {bytes: per.sort((a, b) => a - b)[15], calls: Math.round((CALLS[0] - c0) / 30)};
}
const specs = [spectrum(90, 1, 4, 230), spectrum(150, 4, 26, 200), spectrum(60, 26, 118, 190), spectrum(200, 0, 0, 0)];
const u = new Float32Array(8).fill(.3), pack = new Float32Array(PACK_FLOATS);
let f = 0;
const R = createMusicReactivity4();
const react = measure(() => { R.io[IO.DT] = DT; R.io[IO.DUCK] = f % 2000 < 600 ? .3 : 1; R.update(f % 400 < 300 ? specs[(f >> 4) & 3] : null, u); R.write(pack); f++; });
const c1 = mockCtx(), eng = createOcularEngine({getContext: () => c1}), io = eng.io, clk = createRateClock();
io[OC.ACTIVE] = 1; io[OC.LOCAL] = 1; io[OC.GROUND] = 1; io[OC.STEPS] = 1; io[OC.FORGE] = 1; io[OC.CITY] = 1; io[OC.WATER] = 1; io[OC.ENGINE] = 1;
eng.pos.set([10, 0, -10, 3, 1, -8, 2, .5, -4, -3, .5, -5, .5, 0, -1]);
const ocular = measure(() => { c1.currentTime += DT; eng.frame(tickRates(clk, DT)); });
// Raccord : 300 instances (foyers, ateliers, véhicules, habitants qui marchent), caméra P4 qui tourne à 0,04 rad/s.
const c2 = mockCtx(), views = allocateViews(), P = views.instPos, M = views.instMeta, N = 300;
for (let k = 0; k < N; k++){ const m = k % 10 < 4 ? 1 : k % 10 < 5 ? 2 : k % 10 < 6 ? 12 : 8; P[k * 4] = (k % 17) - 8; P[k * 4 + 2] = ((k * 7) % 19) - 9; M[k] = (m | (m === 8 ? 3 << 17 : 0)) >>> 0; }
const life = {blitz: {duck: 1}, battle: false, count: N, demo: {residents: 120}, env: {storm: 0}};
const PA = {ctx: c2, master: null, ui: null, snd: {amb: true, vol: .75, ui: true, bus: null}, live: true, music: true, get spec(){ return this.live ? specs[0] : null; }}, host = readHost(() => PA);
const L = createAudioLink({views, life, host, doc: null, storage: null}), clk2 = createRateClock();
const site = {site: [0, 1, 0], east: [1, 0, 0], north: [0, 0, 1], gas: false, doctrine: 4, fx: 2, key: 3, waterAt: x => x > 10};
const out = {eye: new Float32Array(3), rayR: new Float32Array(3), rayU: new Float32Array(3), rayF: new Float32Array(3), p3: 1, p4: .8};
const cc = {reducedMotion: false, react: 'full', music: true, tier: 2}, U = {night: .3};
const th = 83 * Math.PI / 180, ct = Math.cos(th), st = Math.sin(th);
const yaw = new Float64Array(1);
const linkStep = () => {
  yaw[0] += .04 * DT; const sy = Math.sin(yaw[0]), cy = Math.cos(yaw[0]);
  out.rayF[0] = -ct * sy; out.rayF[1] = -st; out.rayF[2] = -ct * cy; out.rayR[0] = cy; out.rayR[1] = 0; out.rayR[2] = -sy;
  out.rayU[0] = -st * sy; out.rayU[1] = ct; out.rayU[2] = -st * cy;
  out.eye[0] = ct * sy * 8.5 * UNIT; out.eye[1] = 1 + (1.1 + st * 8.5) * UNIT; out.eye[2] = ct * cy * 8.5 * UNIT;
  for (let k = 9; k < N; k += 10) P[k * 4] += .004;
  c2.currentTime += DT; L.music(DT, u, cc); L.scene(tickRates(clk2, DT), out, N, site, cc, U);
}, link = measure(linkStep), running = eng.running && L.ocular.running, steps = L.ocular.io[OC.STEPS];
L.ocular.setMuted(true);
const muted = measure(linkStep);
console.log(JSON.stringify({react, ocular, link, muted, running, steps}));
`;
test('aucune allocation par image : 4 signaux, ambiance Ocular et raccord au régime établi (tas stable sur 30 000 images, processus neuf)', () => {
  const root = new URL('../', import.meta.url).href;
  // Le moment où V8 optimise (et si une optimisation tombe sur « wrong call target » à cause des voix créées en tourniquet) dépend de la charge de
  // la machine : un même code donne tantôt 11 Ko, tantôt 450 Ko par 1 000 images (régime non établi). On mesure dans un processus neuf, et on
  // recommence (4 essais au plus) seulement si le seuil est dépassé : un code qui alloue vraiment dépasse le seuil à CHAQUE essai.
  let fails = [], r = null;
  for (let attempt = 0; attempt < 4; attempt++){
    const res = execFileSync(process.execPath, ['--input-type=module', '-e', HEAP_SCRIPT(root)], {encoding: 'utf8', timeout: 120000});
    r = JSON.parse(res.trim().split('\n').pop());
    assert.equal(r.running, true); assert.ok(r.steps > 0, 'des marcheurs autour du point regardé');
    assert.equal(r.react.calls, 0); assert.equal(r.muted.calls, 0, 'ambiance coupée : aucun appel Web Audio');
    const bad = ['react', 'ocular', 'link', 'muted'].filter(k => !(r[k].bytes < 16 * 1000 + 48 * r[k].calls)).map(k => k + ' : +' + r[k].bytes + ' octets pour 1 000 images (' + r[k].calls + ' appels Web Audio)');
    if (!bad.length && r.link.calls < 700) break;
    fails.push('essai ' + (attempt + 1) + ' : ' + (bad.join(' ; ') || r.link.calls + ' appels Web Audio pour 1 000 images en plein diorama')); r = null;
  }
  assert.ok(r, fails.join(' | '));
  assert.ok(r.link.calls < 700, r.link.calls + ' appels Web Audio pour 1 000 images en plein diorama');
});

test('raccord cosmic-audio : spectre de l\'appli s\'il vit, sinon paquet V10 ; scène → voix placées ; sons du Blitz ; away', () => {
  const {ctx} = mockAudio(), views = allocateViews();
  const life = {blitz: {duck: 1}, battle: false, count: 0, demo: {residents: 40}, env: {storm: 0}};
  // Faux window.PDAudio (mêmes accesseurs qu'index.html) : spectre rejoué seulement pendant un morceau.
  const sp = spectrum(40, [1, 4, 240]), PA = {ctx, master: null, ui: null, snd: {amb: true, vol: .75, ui: true, bus: null}, live: true, music: false, get spec(){ return this.live ? sp : null; }};
  const host = readHost(() => PA);
  const L = createAudioLink({views, life, host, doc: null, storage: null});
  const u = Float32Array.of(0, 0, .9, .1, 0, 0, 0, 1), clk = createRateClock(), c = {reducedMotion: false, react: 'full', music: false, tier: 2};
  for (let i = 0; i < 60; i++) L.music(DT, u, c);
  assert.equal(L.react.source, 'spectre'); assert.ok(L.signals[0] > L.signals[2], 'spectre de l\'appli, pas le paquet');
  PA.live = false; for (let i = 0; i < 60; i++) L.music(DT, u, c);
  assert.equal(L.react.source, 'paquet V10'); assert.ok(L.signals[2] > .8);
  c.react = 'off'; L.music(DT, u, c); assert.deepEqual(Array.from(L.signals), [0, 0, 0, 0]); c.react = 'full';
  L.music(DT, u, c); const full = L.signals[2]; life.blitz.duck = .3; L.music(DT, u, c);
  assert.ok(full > .8 && Math.abs(L.signals[2] - .3 * full) < 1e-3, 'Blitz : ' + full + ' → ' + L.signals[2]);
  life.blitz.duck = 1;
  // Scène : pas de gros plan → ambiance éteinte ; caméra de plongée → voix placées, ambiance en route.
  L.scene(RATE.FRAME, null, 0, null, c, null); assert.equal(L.ocular.running, false);
  const site = [0, 1, 0], east = [1, 0, 0], north = [0, 0, 1];
  // Maisons (1), atelier (2), véhicule (12) et un habitant qui marche (8, pose 3) dans les vues d'instances.
  const P = views.instPos, M = views.instMeta, put = (k, x, z, m, pose = 0) => { P[k * 4] = x; P[k * 4 + 1] = 0; P[k * 4 + 2] = z; M[k] = (m | pose << 17) >>> 0; };
  put(0, -4, 2, 1); put(1, 4, 2, 2); put(2, 0, -5, 12); put(3, 1, 1, 8, 3);
  life.count = 4;
  const ctxSite = {site, east, north, gas: false, doctrine: 4, fx: 2, key: 9, waterAt: (x) => x > 10};
  const out = {eye: Float32Array.of(0, 1 + 6 * UNIT, -6 * UNIT), rayR: Float32Array.of(1, 0, 0), rayU: Float32Array.of(0, .7, .7), rayF: Float32Array.of(0, -.7, .7), p3: 1, p4: .6};
  for (let i = 0; i < 40; i++){ ctx.currentTime += DT; L.scene(tickRates(clk, DT), out, 4, ctxSite, c, {night: 0}); }
  assert.equal(L.ocular.running, true);
  const io = L.ocular.io, pos = L.ocular.pos;
  assert.ok(io[OC.WATER] > 0 && io[OC.FORGE] > 0 && io[OC.ENGINE] > 0 && io[OC.CITY] > 0 && io[OC.STEPS] > 0 && io[OC.RAIN] > 0, Array.from(io).join());
  assert.ok(pos[VOICE.WATER * 3] > 0, 'l\'eau est à droite (x > 10 u) : ' + pos[0]);
  assert.ok(Array.from(pos).every(Number.isFinite));
  assert.equal(L.sfx('cut'), true); assert.equal(L.sfx('tick'), true); assert.equal(L.sfx('sel'), true); assert.equal(L.sfx('tap'), false);
  L.away(); assert.equal(L.ocular.running, false);
  L.dispose();
  // Sans précision, le pont lit window.PDAudio à chaque appel (le contexte de l'appli naît au premier geste).
  const H = readHost(); assert.equal(H.ctx(), null); assert.equal(H.spec(), null); assert.equal(H.music(), false);
  globalThis.PDAudio = PA; try { assert.equal(H.ctx(), ctx); assert.equal(H.snd(), PA.snd); PA.live = true; assert.equal(H.spec(), sp); } finally { delete globalThis.PDAudio; }
  assert.equal(H.ctx(), null);
});

test('règles des fichiers : ≤ 350 lignes, aucune dépendance, aucune boucle ni minuteur, jamais le lecteur, index.html : seulement window.PDAudio, shaders branchés', () => {
  const files = ['src/audio/music-reactivity-4sig.mjs', 'src/audio/ocular-audio-engine.mjs', 'assets/cosmic/world-v10/cosmic-audio.mjs',
    'assets/cosmic/world-v10/cosmic-layer.mjs', 'assets/cosmic/world-v10/cosmic-ground.mjs', 'assets/cosmic/world-v10/cosmic-instances-glsl.mjs',
    'assets/cosmic/world-v10/cosmic-layer-kit.mjs', 'assets/cosmic/world-v10/cosmic-blitz.mjs', 'assets/cosmic/world-v10/focused-host.mjs'];
  for (const f of files){
    const src = readFileSync(new URL('../' + f, import.meta.url), 'utf8'), lines = src.split('\n').length - (src.endsWith('\n') ? 1 : 0);
    assert.ok(lines <= 350, f + ' : ' + lines + ' lignes');
    for (const m of src.matchAll(/from\s+'([^']+)'/g)) assert.ok(m[1].startsWith('.'), f + ' importe ' + m[1]);
    assert.doesNotMatch(src, /requestAnimationFrame|setInterval|backdrop-filter|createMediaElementSource|\.suspend\(|\.close\(\)|new (?:webkit)?AudioContext/, f);
  }
  for (const f of files.slice(0, 3)) assert.doesNotMatch(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /setTimeout|Math\.random/, f);
  // index.html : window.PDAudio ne gagne que des accesseurs en lecture seule (inertes tant que le pack ne les lit pas) ; la musique (au)
  // ne passe jamais par Web Audio (seule la radio a une source d'élément média) ; l'appli garde son unique suspension du contexte.
  // Ce que le LOT 7 a changé dans index.html : git diff 789c8f2 3f5c7ac -- index.html (les seules lignes de window.PDAudio).
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const a = html.indexOf('window.PDAudio = {'), b = html.indexOf('};', a), pd = html.slice(a, b);
  assert.ok(a > 0 && b > a && !/\bset\s+\w+\s*\(/.test(pd), 'window.PDAudio : accesseurs en lecture seule');
  for (const g of ['get ctx(){ return actx; }', 'get master(){ return PDA.S.ok ? PDA.master : null; }', 'get ui(){ return SND.bus; }', 'get snd(){ return SND; }', 'get spec(){ return SPEC.live ? fbuf : null; }', 'get music(){ return PDA.S.music; }'])
    assert.ok(pd.includes(g), 'window.PDAudio : ' + g);
  assert.equal(html.match(/createMediaElementSource\([^)]*\)/g), null, 'ni la musique (au) ni la radio (ra, Phase 5) ne passent par Web Audio');
  assert.equal((html.match(/\.suspend\(/g) || []).length, 1, 'une seule suspension du contexte : celle de l\'appli, musique en pause');
  for (const s of [VS, FS]) for (const n of ['cpAudB', 'cpAudM']) assert.ok(s.includes(n), n);
  for (const n of ['cpAudA', 'cpAudDrop']) assert.ok(FS.includes(n) || VS.includes(n), n);
  assert.doesNotMatch((VS + FS).split(COSMIC_AUDIO_GLSL).join(''), /uCosmicPack\[3\]/, 'les shaders d\'objets lisent les 4 signaux par leurs noms');
  const ground = readFileSync(new URL('../assets/cosmic/world-v10/cosmic-ground.mjs', import.meta.url), 'utf8');
  for (const n of ['cpAudB', 'cpAudM', 'cpAudA', 'cpAudDrop', "packGpu.attach(ground.program, 'cosmic-sol')"]) assert.ok(ground.includes(n), n);
});

// Faux AudioContext : nœuds, paramètres (journal des appels si record), sources (start/stop), suspend/close interdits.
function mockAudio({record = true} = {}) {
  const log = [], made = [];
  const ctx = {state: 'running', currentTime: 0, sampleRate: 48000, suspended: 0, closed: 0, resumed: 0, made};
  const param = (v, name) => {
    const p = {value: v, name, calls: 0};
    for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues'])
      p[m] = record ? (a, t, c) => { p.calls++; log.push([name, m, a, t, c]); return p; } : () => p;
    return p;
  };
  const node = (kind, params = {}) => {
    const n = {kind, context: ctx, out: [], inputs: 0, calls: 0, connect(t){ n.out.push(t); if (t) t.inputs = (t.inputs || 0) + 1; return t; }, disconnect(){ n.out.length = 0; }};
    for (const k in params) n[k] = param(params[k], kind + '.' + k);
    if (record) made.push(n);
    return n;
  };
  const source = (kind, params) => { const n = node(kind, params); n.started = -1; n.stopped = -1; n.start = t => { n.started = t; }; n.stop = t => { n.stopped = t; }; return n; };
  ctx.destination = node('destination');
  ctx.createGain = () => node('gain', {gain: 1});
  ctx.createBiquadFilter = () => node('biquad', {frequency: 350, Q: 1});
  ctx.createBufferSource = () => source('buffer', {playbackRate: 1});
  ctx.createOscillator = () => source('osc', {frequency: 440, detune: 0});
  ctx.createPanner = () => { const p = node('panner', {positionX: 0, positionY: 0, positionZ: 0}); p.setPosition = () => {}; return p; };
  ctx.createStereoPanner = () => node('stereo', {pan: 0});
  ctx.createBuffer = (ch, len, rate) => { const d = new Float32Array(len); return {length: len, sampleRate: rate, numberOfChannels: ch, getChannelData: () => d}; };
  ctx.createAnalyser = () => Object.assign(node('analyser'), {fftSize: 2048, smoothingTimeConstant: .8, getByteFrequencyData(a){ a.fill(120); }});
  ctx.resume = () => { ctx.resumed++; ctx.state = 'running'; return Promise.resolve(); };
  ctx.suspend = () => { ctx.suspended++; return Promise.resolve(); };
  ctx.close = () => { ctx.closed++; return Promise.resolve(); };
  return {ctx, log};
}
function mockDoc() {
  const L = {};
  return {hidden: false, L, addEventListener(t, f){ (L[t] ||= []).push(f); }, removeEventListener(t, f){ L[t] = (L[t] || []).filter(x => x !== f); },
    fire(t){ for (const f of (L[t] || []).slice()) f({type: t}); }};
}
