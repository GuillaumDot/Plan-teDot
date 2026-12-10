// V10.5 · Lot C (Dot Design) : onde au toucher pendant la plongée et au sol (P3/P4), seulement sous ?world10=1&cosmic=1.
// Un seul anneau DOM réutilisé : trait de 2 px #1e8bf1 (jamais un fond), animé en transform/opacity seulement, aucun backdrop-filter.
// Aucune boucle d'image : rien ne se passe entre deux touchers ; « réduire les animations » : aucune onde.
// Retour arrière : ?cpack105=0, ?cpackUi=0 (ou ?cpack=0).
export const RIPPLE_SEC = .55, RIPPLE_SIZE = 56, P3_DIVE = .45;
export const rippleFlag = search => {
  try { const q = new URLSearchParams(search || ''); return q.get('world10') === '1' && q.get('cosmic') === '1' && !['cpack', 'cpack105', 'cpackUi'].some(k => q.get(k) === '0'); }
  catch (_){ return false; }
};
export const RIPPLE_CSS = `.pdTapR{position:fixed;left:0;top:0;width:${RIPPLE_SIZE}px;height:${RIPPLE_SIZE}px;margin:-${RIPPLE_SIZE / 2}px 0 0 -${RIPPLE_SIZE / 2}px;box-sizing:border-box;
border:2px solid #1e8bf1;border-radius:50%;pointer-events:none;z-index:25;opacity:0;will-change:transform,opacity}
.pdTapR.on{animation:pdTapR ${RIPPLE_SEC}s cubic-bezier(.16,1,.3,1) forwards}
@keyframes pdTapR{from{opacity:.85;transform:translate3d(var(--x),var(--y),0) scale(.25)}to{opacity:0;transform:translate3d(var(--x),var(--y),0) scale(1)}}
@media (prefers-reduced-motion:reduce){.pdTapR{display:none}}`;
// target : le canevas (#gl) ; active() : vrai en P3/P4 (plongée ≥ 0,45) ; search : location.search.
export function createTapRipple({doc = globalThis.document ?? null, target = null, active = () => false, search = globalThis.location?.search ?? ''} = {}) {
  if (!doc?.body || !target || typeof target.addEventListener !== 'function' || !rippleFlag(search)) return null;
  if (!doc.getElementById('pdTapRCss')){ const s = doc.createElement('style'); s.id = 'pdTapRCss'; s.textContent = RIPPLE_CSS; (doc.head || doc.body).appendChild(s); }
  const ring = doc.createElement('i'); ring.className = 'pdTapR'; ring.setAttribute('aria-hidden', 'true'); doc.body.appendChild(ring);
  const mq = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
  let taps = 0, closed = false;
  const down = e => {
    if (closed || (mq && mq.matches) || e.isPrimary === false) return;
    let ok = false; try { ok = !!active(); } catch (_){ ok = false; }
    if (!ok) return;
    ring.style.setProperty('--x', Math.round(e.clientX) + 'px'); ring.style.setProperty('--y', Math.round(e.clientY) + 'px');
    ring.classList.remove('on'); void ring.offsetWidth; ring.classList.add('on'); taps++;   // relance de l'animation sur le même nœud
  };
  target.addEventListener('pointerdown', down, {passive: true});
  return {
    get stats() { return {taps, node: 1}; },
    dispose() { if (closed) return; closed = true; target.removeEventListener('pointerdown', down, {passive: true}); ring.remove(); }
  };
}
