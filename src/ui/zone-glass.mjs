// PlanèteDot V10.7 · Lot 2 (Dot, avec Dot Design et Dot Son & Com, 10/12/2026) : messages qui popent sur les zones, cohérents et fondus.
// Un seul verre sombre translucide (dégradé, filet lumineux de 1 px, reflet intérieur en haut, ombre douce), aucun flou d'arrière-plan,
// pour les bulles de zone (.pdZ-card, .pdZ-detail), l'étiquette d'évolution (.lab.zu), l'étiquette de ville (#pd10Tag), le toast et #evo.
// Entrée : fondu + 6 px de montée + échelle .97 → 1 en .42 s (cubic-bezier(.22,1,.36,1)) ; sortie .45 s avec une légère dérive vers le haut.
// « Réduire les animations » : fondu d'opacité seul. Seulement sous ?world10=1&cosmic=1 (classe pd107 sur <html>, style #pdV107) ;
// retours ?cpack107=0, ?cpackUi=0, ?cpack106=0, ?cpack105=0, ?cpack=0 : rien n'est injecté (V10.6.0 et V9 à l'identique).
export const ZONE_KEYS = Object.freeze(['cpack', 'cpack105', 'cpack106', 'cpack107', 'cpackUi']);
export const ZONE_CLASS = 'pd107', ZONE_STYLE_ID = 'pdV107';
export function zoneGlassFlag(search = globalThis.location?.search) {
  try { const q = new URLSearchParams(search || ''); return q.get('world10') === '1' && q.get('cosmic') === '1' && !ZONE_KEYS.some(k => q.get(k) === '0'); }
  catch (_){ return false; }
}
export const EASE = 'cubic-bezier(.22,1,.36,1)';
export const ZGLASS = Object.freeze({
  bg: 'linear-gradient(160deg,rgba(14,20,32,.80),rgba(9,13,22,.68))',
  border: '1px solid rgba(255,255,255,.13)',
  shadow: 'inset 0 1px 0 rgba(255,255,255,.14),0 8px 24px rgba(0,0,0,.34)',
  solid: 'rgba(10,14,26,.96)'
});
const H = 'html.pd107', G = `background:${ZGLASS.bg};border:${ZGLASS.border};box-shadow:${ZGLASS.shadow}`;
const TAG = `${H} #pd10Tag`;
export const ZONE_CSS = `${H} .pdZ-card,${H} .pdZ-card[data-sign],${H} .pdZ-card[data-kind]{${G};border-radius:16px;color:#e8ecf2;text-shadow:none;animation:pdZ7-in .42s ${EASE} backwards;transition:opacity .45s ease-out,transform .45s ease-out}
${H} .pdZ-card[data-kind="sent"]{border-right:${ZGLASS.border}}
${H} .pdZ-card[data-sign="ghost"]{background:linear-gradient(160deg,rgba(14,20,32,.66),rgba(9,13,22,.52))}
${H} .pdZ-card::before{content:"";position:absolute;left:16px;right:16px;top:0;height:1px;background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--rock) 55%,#fff),transparent);opacity:.7;pointer-events:none}
${H} .pdZ-card[data-kind="dot"]::before{background:linear-gradient(90deg,transparent,rgba(255,214,150,.75),transparent)}
${H} .pdZ-card::after{left:var(--pin);width:1px;height:8px;border:0;background:linear-gradient(to bottom,rgba(255,255,255,.35),transparent)}
${H} .pdZ-card.out{opacity:0;transform:translateY(-4px) scale(.98)}
${H} .pdZ-seal{border-radius:50%}
${H} .pdZ-seal::after{content:"";position:absolute;right:1px;top:1px;width:6px;height:6px;border-radius:50%;background:color-mix(in srgb,var(--rock) 45%,#fff);box-shadow:0 0 0 2px rgba(9,13,22,.8)}
${H} .pdZ-life{height:1.5px;bottom:4px;border-radius:1px;background:rgba(255,255,255,.22);opacity:1}
${H} .pdZ-n{position:absolute;top:-7px;right:-5px;min-width:20px;height:18px;padding:0 6px;box-sizing:border-box;border-radius:999px;${G};font:600 11px/16px system-ui,sans-serif;color:#e8ecf2;text-align:center;font-variant-numeric:tabular-nums}
${H} .pdZ-n[hidden]{display:none}
${H} .pdZ-detail{${G};border-radius:16px}
${H} .pdZ-detail[open]{animation:pdZ7-in .42s ${EASE}}
${H} .pdZ-detail::backdrop{background:rgba(0,0,0,.55)}
${H} .pdZ-detail li{border-bottom:1px solid rgba(255,255,255,.08)}
${H} .pdZ-detail button{${G};border-radius:999px}
${H} .lab.zu{${G};border-radius:999px;padding:4px 11px 5px;color:rgba(235,242,255,.88);transition:opacity .45s ${EASE}}
${H} #toast{${G};border-radius:999px;filter:none;transition:opacity .45s ${EASE},transform .45s ${EASE}}
${H} #toast.hide{filter:none;transform:translate(-50%,-6px)}
${H} #evo{${G};border-radius:16px}
${H} #evo.pop,${H}.pdThumb #evo.pop{animation:pdZ7-fade .42s ${EASE}}   /* #evo : déjà centré par transform, fondu seul */
${TAG}>div:nth-child(1){left:-4px!important;bottom:-4px!important;width:8px!important;height:8px!important;background:rgba(232,236,242,.85)!important;box-shadow:0 0 0 3px rgba(232,236,242,.14)!important}
${TAG}>div:nth-child(2){left:0!important;width:1px!important;background:linear-gradient(to top,rgba(255,255,255,.35),rgba(255,255,255,0))!important;box-shadow:none!important}
${TAG} .c{${G.replace(/;/g, '!important;')}!important;border-radius:999px!important;padding:5px 12px!important;color:#e8ecf2!important;font:600 12.5px/1.25 system-ui,sans-serif!important}
@media (prefers-reduced-motion:no-preference){${TAG}{transition:opacity .45s ${EASE}!important}}
@keyframes pdZ7-in{from{opacity:0;transform:translateY(6px) scale(.97)}to{opacity:1;transform:none}}
@keyframes pdZ7-fade{from{opacity:0}}
@media (prefers-reduced-motion:reduce){${H} .pdZ-card,${H} .pdZ-detail[open],${H} #evo.pop,${H}.pdThumb #evo.pop{animation:pdZ7-fade .3s ease-out backwards;transition:opacity .3s ease-out}${H} .pdZ-card.out{transform:none}${H} #toast.hide{transform:translateX(-50%)}${H} #toast{transition:opacity .3s ease-out}${H} .pdZ-life{display:none}}
@media (prefers-contrast:more),(prefers-reduced-transparency:reduce){${H} .pdZ-card,${H} .pdZ-detail,${H} .lab.zu,${H} #toast,${H} .pdZ-n{background:${ZGLASS.solid}}}`;
// Classe pd107 + <style id="pdV107"> injecté une seule fois ; renvoie {dispose} ou null sans drapeau.
export function mountZoneGlass({doc = globalThis.document ?? null, search = globalThis.location?.search ?? ''} = {}) {
  if (!doc?.documentElement || !zoneGlassFlag(search)) return null;
  const root = doc.documentElement; root.classList.add(ZONE_CLASS);
  let style = doc.getElementById(ZONE_STYLE_ID), own = false;
  if (!style){ style = doc.createElement('style'); style.id = ZONE_STYLE_ID; style.textContent = ZONE_CSS; (doc.head || root).appendChild(style); own = true; }
  let closed = false;
  return { dispose() { if (closed) return; closed = true; root.classList.remove(ZONE_CLASS); if (own) style.remove(); } };
}
