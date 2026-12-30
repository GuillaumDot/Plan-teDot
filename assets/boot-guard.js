/* PlanèteDot V10.10.2 · témoin de démarrage (chargé avant tout le reste, sans dépendance).
   iOS ferme une page sans laisser d'erreur : on note l'étape en cours dans localStorage (« pdBoot »), retirée à l'arrivée ou à la sortie normale.
   Si elle est encore là au lancement suivant, l'appli repart plus légère, un niveau à la fois, pendant 24 h, et affiche l'étape fautive :
   1 = un cran de moins ; 2 = rendu V9 sans le moteur V10 ; 3 = V9 au plus léger (shader court, sans textures).
   Rien n'est envoyé ; aucune donnée du joueur n'est lue ni modifiée. Retour : ?bootguard=0 */
(function (w) {
  'use strict';
  var KEY = 'pdBoot', LOG = 'pdBootLog', KEEP = 864e5, RECENT = 6e5, LEVELS = 3, st = null, off = false, t0 = Date.now(), live = null, lost = false, timer = 0, hold = 0, last = '', trail = [];
  try { st = w.localStorage; } catch (e) {}
  try { off = new URLSearchParams(w.location.search).get('bootguard') === '0'; } catch (e) {}
  function get(k) { try { return JSON.parse(st.getItem(k)); } catch (e) { return null; } }
  function put(k, v) { try { if (v === null) st.removeItem(k); else st.setItem(k, JSON.stringify(v)); } catch (e) {} }
  // nouvelle version : les arrêts et les réglages allégés de la précédente ne comptent plus
  var ver = ''; try { ver = (/[?&]v=([\w.]+)/.exec(w.document.currentScript.src) || [])[1] || ''; } catch (e) {}
  if (ver && get('pdBootVer') !== ver) { ['pdBootLog', 'pdBoot', 'pdGfxStops', 'pdGfxLive', 'pd.perf'].forEach(function (k) { put(k, null); }); put('pdBootVer', ver); }
  var log = get(LOG); log = Array.isArray(log) ? log.filter(function (x) { return x && x.d <= t0 && t0 - x.d < KEEP; }).slice(-4) : [];
  function add(x) { log.push({d: Date.now(), s: String(x.s || '?').slice(0, 110), ms: x.ms | 0, l: x.l | 0}); log = log.slice(-4); put(LOG, log); }
  var old = get(KEY);
  if (!off && old && typeof old === 'object' && old.d > 0 && t0 - old.d >= 0 && t0 - old.d < RECENT) add(old);
  put(KEY, null);
  var level = off ? 0 : Math.min(LEVELS, log.length);
  // niveaux 2 et 3 : rendu V9 ; la marque « pdsafe » permet de revenir seul à la V10 au bout de 24 h
  try {
    var q = new URLSearchParams(w.location.search), ch = false;
    if (q.get('pdsafe')) { q.delete('pdsafe'); q.delete('world10'); ch = true; }
    if (level >= 2 && q.get('world10') !== '0') { q.set('world10', '0'); q.set('pdsafe', '1'); q.delete('cosmic'); ch = true; }
    if (ch) { var s = q.toString(); w.history.replaceState(w.history.state, '', w.location.pathname + (s ? '?' + s : '') + w.location.hash); }
  } catch (e) {}
  function write() { if (!live) return; live.d = Date.now(); live.ms = live.d - t0; put(KEY, live); }
  function clear() { if (lost) return; live = null; put(KEY, null); if (timer) { w.clearInterval(timer); timer = 0; } }
  function mark(step) { if (off || hold < 0) return; if (step !== last) { trail.push(step); trail = trail.slice(-3); } last = step; if (lost) return; live = {s: trail.join(' › '), l: level, d: 0, ms: 0}; write(); if (!timer) timer = w.setInterval(function () { if (w.document && w.document.hidden) clear(); else write(); }, 1000); }
  // arrivée dans l'univers : encore 20 s de garde, puis le démarrage est réussi
  function done() { if (off || hold) return; mark('arrivée'); hold = 1; w.setTimeout(function () { clear(); hold = -1; }, 20000); }
  function gpuLost() { if (off || !live || lost) return; live.s = 'carte graphique perdue · ' + live.s; write(); lost = true; }
  function text() { return log.length ? 'Mode allégé ' + level + '/' + LEVELS + ' · arrêts : ' + log.map(function (x) { return x.s + ' (' + Math.round(x.ms / 1000) + ' s)'; }).join(' ; ') : ''; }
  function show() { if (!level || !w.document || !w.document.body || !w.document.body.appendChild) return; var b = w.document.createElement('div'); b.id = 'pdBootGuard'; b.textContent = text();
    b.style.cssText = 'position:fixed;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 12px);z-index:1000000;padding:9px 12px;border-radius:12px;background:rgba(4,8,20,.92);color:#dbe7ff;font:12px/1.35 system-ui;text-align:center;opacity:1!important;visibility:visible!important;pointer-events:auto!important';
    b.onclick = function () { b.remove(); }; w.document.body.appendChild(b); w.setTimeout(function () { b.remove(); }, 60000); }
  if (w.addEventListener) { w.addEventListener('pagehide', clear); if (w.document && w.document.addEventListener) w.document.addEventListener('visibilitychange', function () { if (w.document.hidden) clear(); else if (last && hold >= 0) mark(last); }); }
  mark('page');
  show();
  w.PDBoot = {level: level, log: log, mark: mark, done: done, gpuLost: gpuLost, text: text, clear: clear};
})(typeof window !== 'undefined' ? window : globalThis);
