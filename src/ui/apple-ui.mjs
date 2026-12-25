// PlanèteDot V10.6 · Lot 3 (Dot, avec Dot Design, 10/12/2026) : interface « verre Apple » sans flou, menu des galaxies,
// bandes et titre cinématiques, bouton fermer 44 px. Seulement sous ?world10=1&cosmic=1 (classe pd106 sur <html>, à côté de pdThumb).
// Retours arrière : ?cpack106=0 (tout V10.6), ?cpackUi=0 (interface), ?cpack105=0 ou ?cpack=0. Sans drapeau : rien n'est injecté (V9 intacte).
// V10.7 : verre unifié des messages de zone (zone-glass.mjs, classe pd107) monté ici aussi ; ?cpack107=0 : V10.6.0 à l'identique.
import {mountZoneGlass} from './zone-glass.mjs?v=10.7.0';
import {mountHarmonyUi} from './harmony-ui.mjs?v=10.8.0';   // V10.8 : interface harmonisée (?cpack108=0 : V10.7.1 à l'identique)
import {createSecondaryPlanets} from '../../assets/cosmic/world-v10/secondary-planets.mjs?v=10.9.0';   // V10.9 (était ?v=10.8.0 en V10.8) : planètes 3D hors visite
// Verrous : aucun flou d’arrière-plan (verre simulé par dégradé translucide, filet lumineux de 1 px et reflet intérieur en haut),
// #1e8bf1 seulement en trait de 2 px, aucune boucle d'image (le titre #cineCap est suivi par un MutationObserver, rien par image).
export const APPLE_UI_KEYS = Object.freeze(['cpack', 'cpack105', 'cpack106', 'cpackUi']);
export const APPLE_CLASS = 'pd106', APPLE_STYLE_ID = 'pdV106';
export function appleUiFlag(search = globalThis.location?.search) {
  try { const q = new URLSearchParams(search || ''); return q.get('world10') === '1' && q.get('cosmic') === '1' && !APPLE_UI_KEYS.some(k => q.get(k) === '0'); }
  catch (_){ return false; }
}
const S = 'html.pdThumb.pd106';
const scoped = list => list.split(',').map(c => S + ' ' + c.trim()).join(',');
// Verre : mêmes surfaces que la V10.5 (.glass, dock, feuille) et les pilules du HUD à une main (CTRL de thumb-hud.mjs).
export const GLASS_SEL = '.glass,#dock,#sheet,.pdOcBtn,.pdSoPill,.pdSoStar,.pdSoCode,.pdBzGo';
export const GLASS = Object.freeze({
  bg: 'linear-gradient(180deg,rgba(28,36,56,.78) 0%,rgba(10,14,26,.86) 100%)',
  border: '1px solid rgba(255,255,255,.13)',
  shadow: 'inset 0 1px 0 rgba(255,255,255,.16),0 10px 28px rgba(0,0,0,.48)',
  solid: 'rgba(10,14,26,.96)', solidBorder: '1px solid rgba(255,255,255,.32)'
});
export const CHIP_MASK = 'linear-gradient(90deg,transparent,#000 14px,#000 calc(100% - 14px),transparent)';
export const APPLE_CSS = `${scoped(GLASS_SEL)}{background:${GLASS.bg};border:${GLASS.border};box-shadow:${GLASS.shadow}}
${S} #dock{border-color:rgba(255,255,255,.18)}
${S} #top .circ.glass{background:transparent;border:0;box-shadow:none}
@media (prefers-contrast:more),(prefers-reduced-transparency:reduce){${scoped(GLASS_SEL)}{background:${GLASS.solid};border:${GLASS.solidBorder};box-shadow:none}}
${S} #filters{transform:none;-webkit-mask-image:${CHIP_MASK};mask-image:${CHIP_MASK}}
${S} #filters .chip{min-height:36px;padding:0 14px;font-size:13px;border-radius:18px;position:relative}
${S} #filters .chip::before{content:'';position:absolute;inset:-4px 0}
${S} .mc{transition:transform 280ms var(--e-out),opacity 280ms var(--e-out),border-color 280ms var(--e-out)}
${S} .mc.sel{border:2px solid #1e8bf1;transform:translateY(-4px) scale(1.02)}
${S} .mc:not(.sel){opacity:.68;transform:scale(.96)}
${S} .mc h4{font-size:17px;font-weight:600;letter-spacing:-.015em}
${S} .mc .meta{font-size:12px;font-variant-numeric:tabular-nums}
${S} #gp .chips .chip{min-height:36px}
${S} .lb{transition:height 900ms var(--e-out)}
${S} body.cine .lb{height:clamp(28px,6.5vh,56px)}
${S} #cineCap{bottom:calc(64px + var(--sab));transition:opacity 600ms ease}
${S} #cineCap b{font-size:19px;font-weight:600}
${S} #cineCap span{display:block;margin-top:4px;font-size:12px;text-transform:uppercase;letter-spacing:.12em}
${S} #cineCap.pdCineFade{opacity:0}
${S} .pdSoX{min-width:44px;min-height:44px;width:44px;height:44px;border-radius:22px}
@media (prefers-reduced-motion:reduce){${S} .mc,${S} .lb,${S} #cineCap{transition:none}${S} .mc.sel,${S} .mc:not(.sel){transform:none}}`;
// Branche le fondu du titre (createCineCapFader de cine-polish.mjs) sur les changements de texte de #cineCap.
// Aucun minuteur ni image tant que le titre ne change pas ; même texte déjà affiché : rien.
function wireCineCap(doc, createFader, reducedMq) {
  const el = doc.getElementById('cineCap'), MO = doc.defaultView?.MutationObserver ?? globalThis.MutationObserver;
  if (!el || typeof createFader !== 'function' || typeof MO !== 'function') return null;
  const fader = createFader(el, {reduced: !!(reducedMq && reducedMq.matches)});
  const onMq = () => fader.setReduced(!!reducedMq.matches);
  if (reducedMq?.addEventListener) reducedMq.addEventListener('change', onMq);
  const mo = new MO(() => { const k = (el.textContent || '').trim(); if (k) fader.show(k); });
  mo.observe(el, {childList: true, characterData: true, subtree: true});
  return {fader, dispose() { mo.disconnect(); if (reducedMq?.removeEventListener) reducedMq.removeEventListener('change', onMq); fader.dispose(); }};
}
// mountAppleUi : classe pd106 + <style id="pdV106"> injecté une seule fois ; renvoie {dispose, cap} ou null sans drapeau.
export function mountAppleUi({doc = globalThis.document ?? null, search = globalThis.location?.search ?? '', createFader = null} = {}) {
  if (!doc?.documentElement || !appleUiFlag(search)) return null;
  const root = doc.documentElement; root.classList.add(APPLE_CLASS);
  let style = doc.getElementById(APPLE_STYLE_ID), own = false;
  if (!style){ style = doc.createElement('style'); style.id = APPLE_STYLE_ID; style.textContent = APPLE_CSS; (doc.head || root).appendChild(style); own = true; }
  const mq = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
  const cap = wireCineCap(doc, createFader, mq), zone = mountZoneGlass({doc, search});
  const harmony = mountHarmonyUi({doc, search});
  try { const cv = typeof doc.getElementById === 'function' ? doc.getElementById('gl') : null; if (harmony && cv) createSecondaryPlanets(cv.getContext ? cv.getContext('webgl2') : null, globalThis.PD108G || null, {search, canvas: cv}); } catch (e){ console.warn('[PlanèteDot V10.8] planètes secondaires :', e && e.message); }
  let closed = false;
  return {
    cap, zone,
    dispose() { if (closed) return; closed = true; if (cap) cap.dispose(); if (zone) zone.dispose(); root.classList.remove(APPLE_CLASS); if (own) style.remove(); }
  };
}
