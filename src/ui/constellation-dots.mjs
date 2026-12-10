// V10.5 · Lot C (Dot Design) : constellation à 6 points dans le bouton Constellation du HUD à une main (?world10=1&cosmic=1).
// 6 petits points sous « ✧ n/6 » : allumés = planètes de la constellation (fond #E8ECF2), éteints = simple contour gris.
// Pas de #1e8bf1 (ni trait ni fond), aucun backdrop-filter, aucun texte d'absence. Purement visuel (aria-hidden) : le bouton garde son aria-label.
// Écriture dans le DOM seulement au changement du compte (MutationObserver sur le compteur), jamais à chaque image.
// Retour arrière : ?cpack105=0, ?cpackUi=0 (ou ?cpack=0).
import {rippleFlag as dotsFlag} from './tap-ripple.mjs';
export {dotsFlag};
export const DOTS = 6;
export const DOTS_CSS = `.pdSoStar .pdCnD{position:absolute;left:50%;bottom:5px;transform:translateX(-50%);display:flex;gap:2px;pointer-events:none}
.pdSoStar .pdCnD i{display:block;width:4px;height:4px;box-sizing:border-box;border-radius:50%;border:1px solid rgba(232,236,242,.45)}
.pdSoStar .pdCnD i.a{background:#E8ECF2;border-color:#E8ECF2}`;
export const countOf = text => { const m = /(\d+)\s*\/\s*6/.exec(String(text || '')); return m ? Math.max(0, Math.min(DOTS, +m[1])) : 0; };
export function mountConstellationDots({doc = globalThis.document ?? null, search = globalThis.location?.search ?? ''} = {}) {
  if (!doc?.body || !dotsFlag(search) || typeof globalThis.MutationObserver !== 'function') return null;
  let row = null, dots = null, shown = -1, writes = 0, closed = false, star = null, num = null, watch = null, wait = null;
  const paint = () => {
    const n = countOf(num && num.textContent); if (n === shown) return;
    for (let i = 0; i < DOTS; i++) dots[i].classList.toggle('a', i < n);
    shown = n; writes++;
  };
  const attach = () => {
    star = doc.querySelector('.pdSoStar'); if (!star) return false;
    num = star.querySelector('b');
    if (!doc.getElementById('pdCnDCss')){ const s = doc.createElement('style'); s.id = 'pdCnDCss'; s.textContent = DOTS_CSS; (doc.head || doc.body).appendChild(s); }
    row = doc.createElement('span'); row.className = 'pdCnD'; row.setAttribute('aria-hidden', 'true'); dots = [];
    for (let i = 0; i < DOTS; i++){ const d = doc.createElement('i'); row.appendChild(d); dots.push(d); }
    star.appendChild(row); paint();
    watch = new MutationObserver(paint); watch.observe(num || star, {childList: true, characterData: true, subtree: true});
    return true;
  };
  // Le HUD social se crée après le chargement du pack : on attend son ajout direct dans <body> (sans sous-arbre).
  if (!attach()){ wait = new MutationObserver(() => { if (attach()){ wait.disconnect(); wait = null; } }); wait.observe(doc.body, {childList: true}); }
  return {
    get count() { return shown < 0 ? 0 : shown; },
    get stats() { return {count: shown < 0 ? 0 : shown, writes, attached: !!row}; },
    dispose() { if (closed) return; closed = true; wait?.disconnect(); watch?.disconnect(); row?.remove(); }
  };
}
