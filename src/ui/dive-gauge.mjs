// Pack cosmique V10.4 · jauge de plongée P1 → P4 (idée de Dot Design, 06/12/2026), seulement sous html.pdThumb (?world10=1&cosmic=1).
// Rail de 4 crans au bord droit, au-dessus du bouton Blitz : le cran du palier courant est un trait de 2 px #1e8bf1 (jamais un fond),
// les autres un trait gris. Sur une géante gazeuse, le 4e cran (ras du sol) est en pointillé : on comprend qu'on n'y descend pas.
// Visible pendant le pincement, puis fondu de 0,8 s au relâché ; « réduire les animations » : apparition et disparition nettes.
// Purement visuel (aria-hidden). frame() n'alloue rien et n'écrit dans le DOM qu'au changement de palier, de type ou de visibilité.
// Retour arrière : ?cpackUi=0 (ou ?cpack=0).
export const GAUGE_FADE_SEC = .8;
export const GAUGE_CSS = `html.pdThumb .pdDvG{position:fixed;right:14px;bottom:calc(148px + env(safe-area-inset-bottom,0px));z-index:30;display:flex;flex-direction:column;gap:6px;
padding:4px;opacity:0;visibility:hidden;pointer-events:none;transition:opacity ${GAUGE_FADE_SEC}s cubic-bezier(.16,1,.3,1),visibility 0s linear ${GAUGE_FADE_SEC}s}
html.pdThumb .pdDvG.on{opacity:1;visibility:visible;transition:opacity .12s cubic-bezier(.16,1,.3,1),visibility 0s linear 0s}
html.pdThumb .pdDvG i{display:block;width:14px;height:10px;box-sizing:border-box;border:2px solid rgba(232,236,242,.5);border-radius:3px}
html.pdThumb .pdDvG i.a{border-color:#1e8bf1}
html.pdThumb .pdDvG.gas i:last-child{border-style:dashed}
@media (prefers-reduced-motion:reduce){html.pdThumb .pdDvG,html.pdThumb .pdDvG.on{transition:none}}`;
export function createDiveGauge({doc = globalThis.document} = {}){
  if (!doc?.body) return null;
  if (!doc.getElementById('pdDvGCss')){ const s = doc.createElement('style'); s.id = 'pdDvGCss'; s.textContent = GAUGE_CSS; (doc.head || doc.body).appendChild(s); }
  const el = doc.createElement('div'); el.className = 'pdDvG'; el.setAttribute('aria-hidden', 'true');
  const ticks = []; for (let i = 0; i < 4; i++){ const t = doc.createElement('i'); el.appendChild(t); ticks.push(t); }
  doc.body.appendChild(el);
  let shownP = 0, shownGas = false, shownOn = false, closed = false;
  const stats = {palier: 0, gas: false, on: false, writes: 0};
  return {
    // palier : 1..4 (palierOf de cosmic-dive.mjs) ; visible : plongée possible et pincement en cours.
    frame(palier, gas, visible){
      if (closed) return;
      const p = palier >= 1 && palier <= 4 ? palier : 1, g = !!gas, on = !!visible;
      if (p !== shownP){ if (shownP) ticks[shownP - 1].classList.remove('a'); ticks[p - 1].classList.add('a'); shownP = p; stats.palier = p; stats.writes++; }
      if (g !== shownGas){ el.classList.toggle('gas', g); shownGas = g; stats.gas = g; stats.writes++; }
      if (on !== shownOn){ el.classList.toggle('on', on); shownOn = on; stats.on = on; stats.writes++; }
    },
    stats,
    dispose(){ if (closed) return; closed = true; el.remove(); }
  };
}
