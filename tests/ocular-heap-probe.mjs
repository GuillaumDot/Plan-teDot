// Banc Ocular isolé du processus du lanceur de tests.
import v8 from 'node:v8';
import {createMusicReactivity4, IO} from '../src/audio/music-reactivity-4sig.mjs';
import {createOcularEngine, OC} from '../src/audio/ocular-audio-engine.mjs';
import {createRateClock, tickRates, PACK_FLOATS, allocateViews} from '../assets/cosmic/world-v10/cosmic-contracts.mjs';
import {createAudioLink, readHost} from '../assets/cosmic/world-v10/cosmic-audio.mjs';
import {UNIT} from '../assets/cosmic/world-v10/cosmic-dive.mjs';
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
