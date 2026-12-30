/* PlanèteDot V10.10.4 · témoin de fluidité, seulement avec ?mesure=1 : images par seconde et pire arrêt de chaque scène, écrits en haut de l'écran.
   Rien n'est envoyé ni gardé ; sans le drapeau, ce fichier ne fait rien. */
(function (w) {
  'use strict';
  var on = false; try { on = /[?&]mesure=1(&|#|$)/.test(w.location.search); } catch (e) { /* hors page */ }
  // Compteur pur : dt en secondes entre deux images dessinées, scène en texte.
  function counter() { var S = {}, last = '', since = 0;
    return {scenes: S, tick: function (dt, scene) { if (scene !== last) { last = scene; since = 0; }
      if (!(dt > 0)) return; since += dt; var s = S[scene] || (S[scene] = {n: 0, t: 0, worst: 0, gels: 0}); s.n++; s.t += dt; if (dt * 1000 > s.worst) s.worst = dt * 1000; if (dt > .1) s.gels++; },
      text: function (extra) { return Object.keys(S).filter(function (k) { return S[k].t > 1; }).map(function (k) { var s = S[k]; return k + ' : ' + Math.round(s.n / s.t) + ' i/s, pire ' + Math.round(s.worst) + ' ms, gels ' + s.gels; }).concat(extra || []).join('\n'); }}; }
  w.PDPerf = {counter: counter, on: on, tick: null, note: null};
  if (!on) return;
  var C = counter(), el = null, next = 0, prev = 0, said = '', saidT = 0, gels = [];
  w.PDPerf.note = function (t) { said = said && w.performance.now() - saidT < 400 ? said.slice(-60) + ' + ' + t : t; saidT = w.performance.now(); };
  // Appelée par la boucle de l'appli ; l'écart réel est repris ici (l'appli borne le sien).
  w.PDPerf.tick = function (now, scene, extra) { if (w.document.hidden) { prev = 0; return; } var d = prev ? (now - prev) / 1000 : 0; prev = now; if (d < 6) C.tick(d, scene); if (d > .15 && d < 6) { gels.push([Math.round(d * 1000), scene, w.performance.now() - saidT < d * 1000 + 900 ? said : '?']); gels.sort(function (a, b) { return b[0] - a[0]; }); gels.length = Math.min(4, gels.length); } if (now < next) return; next = now + 2000;
    if (!el) { el = w.document.createElement('div'); el.id = 'pdPerf'; el.style.cssText = 'position:fixed;left:8px;top:calc(env(safe-area-inset-top) + 52px);z-index:99999;pointer-events:none;white-space:pre-wrap;max-width:88vw;font:11px/1.35 ui-monospace,monospace;color:#cfe6ff;background:rgba(4,8,18,.72);padding:6px 8px;border-radius:8px'; w.document.body.appendChild(el); }
    el.textContent = 'Fluidité 10.10.5\n' + C.text(extra) + gels.map(function (g) { return '\n' + g[0] + ' ms ' + g[1] + ' : ' + g[2]; }).join(''); };
})(typeof window !== 'undefined' ? window : globalThis);
