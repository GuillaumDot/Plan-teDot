// PlanèteDot V10.7.1 (Dot, 10/12/2026) : story / vidéo WhatsApp sans à-coups sur iPhone (src/share/story-capture.mjs). Retour exact : ?recOpt=0.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {recOpt, manualFrames, frameDue, createStoryCapture, STORY_W, STORY_H, STORY_STEP, REC_MIME_AV, REC_BITRATE, REC_SLICE, REC_CSS, REC_STYLE_ID} from '../src/share/story-capture.mjs';

const root = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const html = read('index.html');
const between = (s, a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, a); const j = s.indexOf(b, i + a.length); assert.ok(j > i, b); return s.slice(i, j); };

// --- faux WebGL2 : enregistre les appels et les liaisons, pour vérifier que l'état du rendu principal est rendu à l'identique
const E = {READ_FRAMEBUFFER_BINDING: 1, DRAW_FRAMEBUFFER_BINDING: 2, PIXEL_PACK_BUFFER_BINDING: 3, RENDERBUFFER_BINDING: 4, FRAMEBUFFER_BINDING: 2,
  READ_FRAMEBUFFER: 10, DRAW_FRAMEBUFFER: 11, FRAMEBUFFER: 12, PIXEL_PACK_BUFFER: 13, RENDERBUFFER: 14, RGBA8: 20, COLOR_ATTACHMENT0: 21, FRAMEBUFFER_COMPLETE: 22,
  STREAM_READ: 23, COLOR_BUFFER_BIT: 24, LINEAR: 25, RGBA: 26, UNSIGNED_BYTE: 27, SYNC_GPU_COMMANDS_COMPLETE: 28, ALREADY_SIGNALED: 30, CONDITION_SATISFIED: 31, TIMEOUT_EXPIRED: 32, WAIT_FAILED: 33};
class FakeGL2 {
  constructor() { Object.assign(this, E); this.log = []; this.b = {rf: 'mainR', df: 'mainD', pb: null, rb: 'mainRb'}; this.wait = E.ALREADY_SIGNALED; }
  getParameter(p) { return p === E.READ_FRAMEBUFFER_BINDING ? this.b.rf : p === E.DRAW_FRAMEBUFFER_BINDING ? this.b.df : p === E.PIXEL_PACK_BUFFER_BINDING ? this.b.pb : p === E.RENDERBUFFER_BINDING ? this.b.rb : null; }
  bindFramebuffer(t, f) { if (t === E.READ_FRAMEBUFFER) this.b.rf = f; else if (t === E.DRAW_FRAMEBUFFER) this.b.df = f; else { this.b.rf = this.b.df = f; } }
  bindBuffer(t, b) { this.b.pb = b; } bindRenderbuffer(t, r) { this.b.rb = r; }
  createRenderbuffer() { return 'rb'; } createFramebuffer() { return 'fbo'; } createBuffer() { return 'pbo'; }
  renderbufferStorage(...a) { this.log.push(['storage', ...a]); } framebufferRenderbuffer() {} checkFramebufferStatus() { return E.FRAMEBUFFER_COMPLETE; }
  bufferData(t, n) { this.log.push(['bufferData', n]); }
  blitFramebuffer(...a) { this.log.push(['blit', ...a]); } readPixels(...a) { this.log.push(['readPixels', ...a, this.b.pb, this.b.rf]); }
  fenceSync() { this.log.push(['fence']); return {s: 1}; } flush() {} clientWaitSync() { return this.wait; } deleteSync() { this.log.push(['deleteSync']); }
  getBufferSubData(t, o, px) { this.log.push(['getBufferSubData', this.b.pb, px.length]); }
  deleteBuffer() { this.log.push(['del']); } deleteFramebuffer() { this.log.push(['del']); } deleteRenderbuffer() { this.log.push(['del']); }
}
class ImageDataStub { constructor(px, w, h) { this.data = px; this.width = w; this.height = h; } }
function fakeDoc() {
  const els = {}, body = {cl: new Set(), classList: null};
  const cls = set => ({add: (...k) => k.forEach(x => set.add(x)), remove: (...k) => k.forEach(x => set.delete(x)), contains: k => set.has(k)});
  body.classList = cls(body.cl);
  const ctx2d = () => ({calls: [], fillRect() {}, drawImage(...a) { this.calls.push(['drawImage', a.length]); }, putImageData(img) { this.calls.push(['put', img.width]); }});
  const doc = {body, head: {appendChild(e) { els[e.id] = e; }}, getElementById: id => els[id] || null,
    createElement: tag => tag === 'canvas' ? {width: 0, height: 0, getContext() { return this.ctx || (this.ctx = ctx2d()); }} : {tag, style: {}, appendChild() {}}};
  return {doc, els, ctx2d};
}
function story(ctx) { return {c: ctx, info: {title: 'Titre', list: 'Liste'}, trk: {n: 0, requestFrame() { this.n++; }}, dur: 15000}; }

test('V10.7.1 · drapeau recOpt : actif par défaut, ?recOpt=0 = retour exact V10.7.0', () => {
  assert.equal(recOpt(''), true); assert.equal(recOpt('?world10=1&cosmic=1'), true);
  assert.equal(recOpt('?recOpt=0'), false); assert.equal(recOpt('?world10=1&cosmic=1&recOpt=0'), false);
  assert.ok(html.includes('const REC_OPT = !/[?&]recOpt=0/.test(location.search);'));
  assert.ok(html.includes("if (REC_OPT) import('./src/share/story-capture.mjs?v=10.7.1')"));
  assert.ok(html.includes("cap: REC_OPT && PDSTC || null"), 'sans module chargé ou sous ?recOpt=0 : chemin V10.7.0');
});

test('V10.7.1 · ?recOpt=0 : le chemin V10.7.0 reste intact (copie, texte, 30 images/s automatiques, 6 Mb/s, 250 ms, montée de netteté)', () => {
  const tick = between(html, 'function storyTick(){', '\nfunction storyEnd(');
  assert.ok(tick.includes("} else { c.fillStyle = '#000'; c.fillRect(0, 0, 720, 1280); try { c.drawImage(cv, sx, sy, sw, sh, 0, 0, 720, 1280); } catch(e){} storyText(c, S.info);"));
  assert.ok(tick.includes("['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']"));
  assert.ok(tick.includes('S.cv.captureStream(O && O.manual ? 0 : 30)'));
  assert.ok(tick.includes('O ? O.bitrate : {videoBitsPerSecond: 6e6, audioBitsPerSecond: 192000}'));
  assert.ok(tick.includes('r.start(O ? O.slice : 250)'));
  assert.ok(tick.includes("bar = O ? null : document.querySelector('#pdRec i')"), 'pastille réécrite seulement sous ?recOpt=0');
  assert.ok(html.includes("else try { STORY.c.imageSmoothingQuality = 'high'; maxScale = Math.max(maxScale, Math.min(1.85, window.devicePixelRatio || 1)); scale = 1; resize(); }"));
  assert.ok(html.includes("if (STORY.cap){ STORY.q0 = null; STORY.cap.prep(STORY, storyText); }"), 'netteté non gonflée pendant la story optimisée');
  assert.ok(html.includes('&& !(STORY && STORY.cap)) resize();'), 'régulateur : aucune réallocation pendant le film');
});

test('V10.7.1 · encodeur : capture manuelle, H.264 Main d’abord, 4 Mb/s + 128 kb/s, morceaux d’1 s', () => {
  assert.equal(REC_MIME_AV[0], 'video/mp4;codecs=avc1.4D401F,mp4a.40.2'); assert.equal(REC_MIME_AV[1], 'video/mp4;codecs=avc1.42E01E,mp4a.40.2');
  assert.deepEqual({...REC_BITRATE}, {videoBitsPerSecond: 4e6, audioBitsPerSecond: 128000}); assert.equal(REC_SLICE, 1000);
  class T {} T.prototype.requestFrame = function () {};
  assert.equal(manualFrames({CanvasCaptureMediaStreamTrack: T}), true); assert.equal(manualFrames({}), false);
  const {doc} = fakeDoc(), cap = createStoryCapture(new FakeGL2(), {doc, win: {CanvasCaptureMediaStreamTrack: T}});
  assert.equal(cap.manual, true); assert.equal(cap.slice, 1000);
  assert.ok(html.includes('if (O && O.manual && !(S.trk && S.trk.requestFrame)){ st.getTracks().forEach(t => t.stop()); st = S.cv.captureStream(30);'), 'une seule horloge, repli 30 images/s');
});

test('V10.7.1 · cadence fixe 30 images/s : jamais deux copies dans le même pas', () => {
  const S = {nextF: 0}; let n = 0;
  for (let t = 1000; t < 2000; t += 1000 / 120) if (frameDue(S, t)) n++;
  assert.ok(n >= 29 && n <= 31, '120 Hz → ' + n); assert.ok(Math.abs(STORY_STEP - 1000 / 30) < 1e-9);
  const S2 = {nextF: 0}; let m = 0; for (let t = 1000; t < 2000; t += 1000 / 30) if (frameDue(S2, t)) m++; assert.ok(m >= 29 && m <= 31, '30 Hz → ' + m);
});

test('V10.7.1 · copie asynchrone PBO : blit retourné, readPixels → PBO, fenceSync, lecture une image plus tard, état WebGL rendu', () => {
  const gl = new FakeGL2(), {doc, els} = fakeDoc(), win = {WebGL2RenderingContext: FakeGL2, ImageData: ImageDataStub};
  const source = {width: 780, height: 1688}, cap = createStoryCapture(gl, {doc, win, source});
  assert.equal(cap.gl2, true); assert.ok(els[REC_STYLE_ID], 'style injecté une fois');
  const ctx = doc.createElement('canvas').getContext('2d'), S = story(ctx); let texts = 0;
  assert.equal(cap.prep(S, () => texts++), true);
  assert.equal(texts, 1, 'texte dessiné une seule fois'); assert.equal(S.ov.width, STORY_W); assert.equal(S.px.length, STORY_W * STORY_H * 4); assert.ok(doc.body.classList.contains('pdRecOn'));
  assert.deepEqual(gl.b, {rf: 'mainR', df: 'mainD', pb: null, rb: 'mainRb'}, 'liaisons rendues après la préparation');
  const px0 = S.px, img0 = S.img;
  cap.grab(S, 0, 100, 780, 1386.67);
  const blit = gl.log.find(l => l[0] === 'blit'); assert.deepEqual(blit.slice(5, 9), [0, STORY_H, STORY_W, 0], 'destination retournée');
  assert.equal(blit[2], Math.round(1688 - 100 - 1386.67)); assert.equal(blit[4], 1588);
  const rp = gl.log.find(l => l[0] === 'readPixels'); assert.equal(rp[7], 0, 'offset PBO'); assert.equal(rp[8], 'pbo'); assert.equal(rp[9], 'fbo');
  assert.ok(gl.log.some(l => l[0] === 'fence')); assert.equal(S.trk.n, 0, 'rien de poussé avant la fin de la copie');
  assert.deepEqual(gl.b, {rf: 'mainR', df: 'mainD', pb: null, rb: 'mainRb'}, 'liaisons rendues après la copie');
  gl.wait = E.TIMEOUT_EXPIRED; const n0 = gl.log.length; cap.grab(S, 0, 100, 780, 1386.67);
  assert.equal(gl.log.length, n0, 'copie pas finie : aucune attente, aucun nouvel appel'); assert.equal(S.trk.n, 0);
  gl.wait = E.CONDITION_SATISFIED; cap.grab(S, 0, 100, 780, 1386.67);
  assert.ok(gl.log.some(l => l[0] === 'getBufferSubData' && l[1] === 'pbo')); assert.equal(S.trk.n, 1, 'une image poussée par requestFrame');
  assert.deepEqual(ctx.calls.slice(0, 2), [['put', STORY_W], ['drawImage', 3]], 'pixels puis texte prêt');
  assert.equal(S.px, px0); assert.equal(S.img, img0, 'aucune allocation par image');
  assert.deepEqual(gl.b, {rf: 'mainR', df: 'mainD', pb: null, rb: 'mainRb'});
  const pill = {q: null, querySelector() { return this.q; }, appendChild(b) { this.q = b; }}, cls = new Set();
  els.pdRec = {querySelector: () => pill, style: {setProperty(k, v) { els.pdRec.d = v; }}, classList: {add: (...k) => k.forEach(x => cls.add(x))}};
  cap.started(S); assert.ok(cls.has('go') && cls.has('opt')); assert.equal(els.pdRec.d, '15.00s'); assert.equal(pill.q.className, 'bar');
  S.rec = {stream: {getTracks: () => [{stop() { S.stopped = (S.stopped || 0) + 1; }}]}}; let rs = 0;
  const cap2 = createStoryCapture(gl, {doc, win, source, resize: () => rs++}); cap2.end(S);
  assert.equal(S.pbo, null); assert.equal(S.ov, null); assert.equal(S.stopped, 1); assert.equal(rs, 1); assert.ok(!doc.body.classList.contains('pdRecOn'));
});

test('V10.7.1 · repli : pilote récalcitrant ou WebGL1 → drawImage + texte prêt, toujours une image poussée', () => {
  const gl = new FakeGL2(), {doc} = fakeDoc(), win = {WebGL2RenderingContext: FakeGL2, ImageData: ImageDataStub};
  const cap = createStoryCapture(gl, {doc, win, source: {width: 780, height: 1688}}), ctx = doc.createElement('canvas').getContext('2d'), S = story(ctx);
  cap.prep(S, () => {}); gl.blitFramebuffer = () => { throw new Error('non'); };
  cap.grab(S, 0, 0, 780, 1386); assert.equal(S.pboReady, false); assert.equal(S.trk.n, 1); assert.deepEqual(gl.b, {rf: 'mainR', df: 'mainD', pb: null, rb: 'mainRb'});
  const cap1 = createStoryCapture({}, {doc, win, source: {width: 10, height: 10}}), S1 = story(ctx);
  assert.equal(cap1.gl2, false); assert.equal(cap1.prep(S1, () => {}), false); cap1.grab(S1, 0, 0, 10, 10); assert.equal(S1.trk.n, 1);
});

test('V10.7.1 · barre au compositeur, couches masquées, aucun flou ni bleu système', () => {
  assert.match(REC_CSS, /@keyframes pdRecBar\{from\{transform:scaleX\(0\)\}to\{transform:scaleX\(1\)\}\}/);
  assert.match(REC_CSS, /#pdRec\.opt \.pill\{contain:layout style paint/); assert.match(REC_CSS, /height:2px;.*transform-origin:left;will-change:transform/);
  assert.match(REC_CSS, /prefers-reduced-motion:reduce/); assert.match(REC_CSS, /body\.pdRecOn \.pdZ-field,body\.pdRecOn #toast,body\.pdRecOn #radio/);
  const src = read('src/share/story-capture.mjs');
  assert.doesNotMatch(src, /backdrop-filter|1e8bf1|0a84ff|requestAnimationFrame|setInterval|AudioContext|mediaSession|MediaSession|visibilitychange|og:|twitter:/);
  assert.ok(src.split('\n').length - 1 <= 350);
  assert.equal((html.match(/requestAnimationFrame/g) || []).length, 7, 'une seule boucle');
  assert.ok(!/1e8bf1/i.test(html)); assert.doesNotMatch(html, /backdrop-filter\s*:\s*(?!none)/i);
});

test('V10.7.1 · pdDirCam : visée et cible caméra écrites dans des tableaux réservés, chorégraphie PDSEQ intacte', () => {
  const dir = between(html, 'function pdDirCam(dt, sys){', '\nfunction pdDirPost(');
  assert.ok(!dir.includes('[...f.t]')); assert.ok(!/f\.t = mix3\(/.test(dir));
  assert.ok(dir.includes('f.t = mix3Into(PDDC_T, pdAim(X, f.yaw, f.pitch, f.dist), X.pos, f.k)')); assert.ok(dir.includes('cam.g.t = pdSet3(PDDC_G, f.t);'));
  assert.ok(dir.includes('pdSet3(cam.t, f.t);'));
  assert.ok(html.includes("const PDSEQ = [['zone', 4, 'glide'], ['crowd', 4, 'fade'], ['orbit', 6, 'fade']"));
  const tick = between(html, 'function storyTick(){', '\nfunction storyEnd(');
  assert.ok(tick.includes('(STORY_PT.x = W / 2, STORY_PT.y = H * .45, STORY_PT)'), 'storyTick : aucun objet par image');
  assert.ok(tick.includes('if (O){ if (S.started && O.due(S, performance.now())) O.grab(S, sx, sy, sw, sh); }'), 'rien copié avant le début de l’enregistrement');
});

test('V10.7.1 · index.html : crochets seulement, verrous et version', () => {
  assert.match(html, /<meta name="pd-version" content="10\.11\.0">/);
  for (const k of ['V10.7.1', 'recOpt=0', 'story-capture.mjs', '7ebd152']) assert.ok(read('RELAIS.md').includes(k), k);
  try {
    const d = execFileSync('git', ['diff', '-U0', '7ebd152', '--', 'index.html'], {cwd: new URL('.', root), encoding: 'utf8'}).split('\n');
    const added = d.filter(l => l.startsWith('+') && !l.startsWith('+++')), removed = d.filter(l => l.startsWith('-') && !l.startsWith('---'));
    assert.ok(added.length <= 33 + 7 + 4 + 82 + 24 /* V10.11 : netteté reconstruite, verre, finitions uP111 */ /* V10.10.5 : cadence de l'écran, premiers dessins étalés */ /* V10.10.2 : témoin de démarrage ; V10.10 : budget photo et descente continue (tests/cosmic-pack-v1010.test.mjs) */ && removed.length <= 28 + 3 + 2 + 54 /* V10.9 « en mieux » : réglages du shader photo V9 */, 'diff : ' + added.length + '/' + removed.length);
    assert.ok(!/og:|twitter:|MediaSession|mediaSession|visibilitychange|requestAnimationFrame|backdrop-filter|1e8bf1|<audio/i.test(added.concat(removed).join('\n')));
  } catch (e) { if (e.code === 'ERR_ASSERTION') throw e; }
});
