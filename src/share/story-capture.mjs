// PlanèteDot V10.7.1 (Dot, avec Dot Design, Dot Visuels et Dot Son & Com, 10/12/2026) : la story / vidéo WhatsApp filmée sans à-coups sur iPhone.
// Avant (V10.7.0) : à chaque image, drawImage(canevas WebGL → canevas 2D) obligeait Safari à attendre la carte graphique (arrêt du rendu),
// le texte était redessiné 30 fois par seconde, la netteté montait pendant le film (réallocations), deux horloges de capture se mélangeaient
// (captureStream(30) + requestFrame) et la pastille réécrivait le DOM à chaque image.
// Ici : copie asynchrone par la carte graphique (blitFramebuffer → readPixels dans un PBO → fenceSync, lue une image plus tard sans attente),
// texte dessiné une seule fois, 30 images/s calées sur l'horloge, une seule horloge (requestFrame), barre animée par le compositeur.
// Aucune allocation par image ; état WebGL lu puis rendu à l'identique ; repli drawImage si le pilote refuse. Retour exact V10.7.0 : ?recOpt=0.
export const STORY_W = 720, STORY_H = 1280, STORY_FPS = 30, STORY_STEP = 1000 / STORY_FPS;
export const REC_MIME_AV = Object.freeze(['video/mp4;codecs=avc1.4D401F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4',
  'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']);
export const REC_BITRATE = Object.freeze({videoBitsPerSecond: 4e6, audioBitsPerSecond: 128000});
export const REC_SLICE = 1000;
export const REC_STYLE_ID = 'pdRecV1071';
// Pastille isolée (contain), barre de 2 px lancée une fois et animée par le compositeur ; rien de flou, aucun bleu système.
export const REC_CSS = [
  '#pdRec.opt .pill{contain:layout style paint;overflow:hidden}',
  '#pdRec.opt i{background:radial-gradient(circle,#ff5b6b 0 38%,rgba(255,255,255,.15) 42%)}',
  '#pdRec .bar{position:absolute;left:0;right:0;bottom:0;height:2px;background:rgba(170,215,255,.85);transform:scaleX(0);transform-origin:left;will-change:transform}',
  '#pdRec.go .bar{animation:pdRecBar var(--d,15s) linear forwards}',
  '@keyframes pdRecBar{from{transform:scaleX(0)}to{transform:scaleX(1)}}',
  '@media(prefers-reduced-motion:reduce){#pdRec.go .bar{animation:none;transform:scaleX(1);opacity:.45}}',
  // pendant le film : les couches DOM qui repeignent souvent sont masquées (elles ne sont pas filmées)
  'body.pdRecOn .pdZ-field,body.pdRecOn #toast,body.pdRecOn #radio{visibility:hidden!important}'
].join('\n');

export function recOpt(search = globalThis.location?.search) { return !/[?&]recOpt=0/.test(search || ''); }
// une seule horloge : capture manuelle (captureStream(0) + requestFrame) si le navigateur la connaît
export function manualFrames(win = globalThis) { const T = win && win.CanvasCaptureMediaStreamTrack; return !!(T && T.prototype && typeof T.prototype.requestFrame === 'function'); }

// cadence fixe à 30 images/s : jamais deux copies dans le même tiers de seconde sur un écran 60 ou 120 Hz
export function frameDue(S, now) {
  if (!S.nextF) S.nextF = now;
  if (now < S.nextF - 4) return false;
  S.nextF += STORY_STEP; if (S.nextF < now) S.nextF = now + STORY_STEP;
  return true;
}

export function createStoryCapture(gl, opts = {}) {
  const win = opts.win || globalThis, doc = opts.doc || win.document, source = opts.source, resize = opts.resize;
  const W2 = typeof win.WebGL2RenderingContext === 'function' && gl instanceof win.WebGL2RenderingContext && typeof gl.fenceSync === 'function';
  if (doc && doc.head && !doc.getElementById(REC_STYLE_ID)) { const st = doc.createElement('style'); st.id = REC_STYLE_ID; st.textContent = REC_CSS; doc.head.appendChild(st); }
  const B = {rf: null, df: null, pb: null};   // liaisons WebGL du rendu principal, relues puis rendues à chaque copie

  function save() { B.rf = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); B.df = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING); B.pb = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING); }
  function restore() {
    try { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, B.pb); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, B.rf); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, B.df); } catch (_) {}
    B.rf = B.df = B.pb = null;
  }

  function free(S) {
    try { if (S.sync) gl.deleteSync(S.sync); } catch (_) {}
    try { if (S.pbo) gl.deleteBuffer(S.pbo); if (S.fbo) gl.deleteFramebuffer(S.fbo); if (S.rb) gl.deleteRenderbuffer(S.rb); } catch (_) {}
    S.sync = S.pbo = S.fbo = S.rb = S.px = S.img = null; S.pboReady = false;
  }

  // au lancement de la story : texte dessiné une fois, ressources de copie réservées une fois
  function prep(S, drawText) {
    S.nextF = 0; S.pend = 0; S.sync = null; S.pboReady = false;
    try { S.c.imageSmoothingQuality = 'medium'; } catch (_) {}
    if (doc && doc.body) doc.body.classList.add('pdRecOn');
    if (doc) { const ov = doc.createElement('canvas'); ov.width = STORY_W; ov.height = STORY_H; try { drawText(ov.getContext('2d'), S.info); } catch (_) {} S.ov = ov; }
    if (!W2) return false;
    const rb0 = gl.getParameter(gl.RENDERBUFFER_BINDING), fb0 = gl.getParameter(gl.FRAMEBUFFER_BINDING); save();
    try {
      S.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, S.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, STORY_W, STORY_H);
      S.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, S.fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, S.rb);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      S.pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, S.pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, STORY_W * STORY_H * 4, gl.STREAM_READ);
      if (ok) { S.px = new Uint8ClampedArray(STORY_W * STORY_H * 4); S.img = new win.ImageData(S.px, STORY_W, STORY_H); S.pboReady = true; }
    } catch (_) { S.pboReady = false; }
    try { gl.bindRenderbuffer(gl.RENDERBUFFER, rb0); gl.bindFramebuffer(gl.FRAMEBUFFER, fb0); } catch (_) {}
    restore();
    if (!S.pboReady) free(S);
    return S.pboReady;
  }

  function push(S) { if (S.trk && S.trk.requestFrame) try { S.trk.requestFrame(); } catch (_) {} }

  // repli (WebGL1, pilote récalcitrant) et image fixe : même cadrage que V10.7.0, texte déjà prêt
  function draw2D(S, sx, sy, sw, sh) {
    const c = S.c; c.fillStyle = '#000'; c.fillRect(0, 0, STORY_W, STORY_H);
    try { c.drawImage(source, sx, sy, sw, sh, 0, 0, STORY_W, STORY_H); } catch (_) {}
    if (S.ov) c.drawImage(S.ov, 0, 0);
    push(S);
  }

  // une image : on récupère la copie précédente si la carte graphique l'a finie, puis on lance la suivante (jamais d'attente)
  function grab(S, sx, sy, sw, sh) {
    if (!S.pboReady) { draw2D(S, sx, sy, sw, sh); return 0; }
    save();
    try {
      if (S.sync) {
        const st = gl.clientWaitSync(S.sync, 0, 0);
        if (st === gl.ALREADY_SIGNALED || st === gl.CONDITION_SATISFIED) {
          gl.deleteSync(S.sync); S.sync = null; S.pend = 0;
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, S.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, S.px);
          S.c.putImageData(S.img, 0, 0); if (S.ov) S.c.drawImage(S.ov, 0, 0); push(S);
        } else if (st === gl.WAIT_FAILED || ++S.pend > 30) throw new Error('fence');
      }
      if (!S.sync) {
        const H = source.height, x0 = Math.round(sx), x1 = Math.round(sx + sw), y0 = Math.round(H - sy - sh), y1 = Math.round(H - sy);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.fbo);
        // destination retournée (0, 1280 → 720, 0) : les lignes sortent dans l'ordre d'une image 2D, sans calcul côté processeur
        gl.blitFramebuffer(x0, y0, x1, y1, 0, STORY_H, STORY_W, 0, gl.COLOR_BUFFER_BIT, gl.LINEAR);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.fbo); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, S.pbo);
        gl.readPixels(0, 0, STORY_W, STORY_H, gl.RGBA, gl.UNSIGNED_BYTE, 0);
        S.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
        if (!S.sync) throw new Error('fence');
      }
      restore(); return 1;
    } catch (_) { restore(); free(S); draw2D(S, sx, sy, sw, sh); return 0; }
  }

  // l'enregistrement démarre : la pastille passe en mode film et la barre est lancée une seule fois (le compositeur l'anime)
  function started(S) {
    const ov = doc && doc.getElementById('pdRec'); if (!ov) return;
    const pill = ov.querySelector('.pill'); if (pill && !pill.querySelector('.bar')) { const b = doc.createElement('b'); b.className = 'bar'; pill.appendChild(b); }
    ov.style.setProperty('--d', (S.dur / 1000).toFixed(2) + 's'); ov.classList.add('opt', 'go');
  }

  // fin ou annulation : ressources de copie et pistes libérées, netteté réappliquée seulement si le régulateur a bougé pendant le film
  function end(S) {
    if (doc && doc.body) doc.body.classList.remove('pdRecOn');
    free(S); S.ov = null;
    try { const st = S.rec && S.rec.stream; if (st) st.getTracks().forEach(t => t.stop()); } catch (_) {}
    S.trk = null;
    if (resize) try { resize(); } catch (_) {}
  }

  return {gl2: W2, manual: manualFrames(win), mimeAV: REC_MIME_AV, bitrate: REC_BITRATE, slice: REC_SLICE, prep, due: frameDue, grab, draw2D, started, end, free};
}
