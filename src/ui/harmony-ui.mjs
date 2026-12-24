// PlanèteDot V10.8 · Lot 3 (Dot, avec Dot Design et Dot Son & Com, 24/12/2026) : interface globale revalorisée et harmonisée.
// Un seul verre (compromis des verres V10.6 et V10.7), 4 rayons (999 / 14 / 20 / 28 px), textes lus ≥ 12 px, bouton fermer 44 px,
// un seul rythme (courbe --e-out, 160 / 320 / 600 ms), apparitions sans flou (fondu + translation), toasts plus calmes et annoncés.
// Classe pd108 sur <html>, seulement sous ?world10=1&cosmic=1 ; retour V10.7.1 à l'identique : ?cpack108=0 (ou ?cpack107=0 … ?cpack=0).
// Verrous : aucun backdrop-filter, aucun flou, #1e8bf1 jamais ajouté, focus clavier existant inchangé, bleus #0a84ff / #3aa8ff intacts.
import {v108Flag} from '../../assets/cosmic/world-v10/v106-flags.mjs';
export const HARMONY_CLASS = 'pd108', HARMONY_STYLE_ID = 'pdV108';
export const harmonyFlag = v108Flag;
export const HGLASS = Object.freeze({bg: 'linear-gradient(180deg,rgba(22,28,44,.80) 0%,rgba(9,13,22,.86) 100%)', border: '1px solid rgba(255,255,255,.13)',
  shadow: 'inset 0 1px 0 rgba(255,255,255,.15),0 10px 28px rgba(0,0,0,.42)', solid: 'rgba(10,14,26,.96)', solidBorder: '1px solid rgba(255,255,255,.32)'});
const H = 'html.pd108', E = 'var(--e-out,cubic-bezier(.16,1,.3,1))';
const SURF = '.glass,#dock,#sheet,#gp,#card,#mpanel,#tuto,#rx9m,#evo,#toast,.mc,.pdSo .g,.pdSoPill,.pdSoSheet,.pdZ-card,.pdZ-detail,.pdZ-n,.lab.zu,#pd10Tag .c,#pdRec .pill,.pdOcBtn,.pdSoStar,.pdSoCode,.pdBzGo,.auth-card';
const sc = list => list.split(',').map(c => H + ' ' + c.trim()).join(',');
const G = `background:${HGLASS.bg};border:${HGLASS.border};box-shadow:${HGLASS.shadow}`;
export const HARMONY_CSS = `${H}{--e-out:cubic-bezier(.16,1,.3,1);--r-pill:999px;--r-ctl:14px;--r-card:20px;--r-sheet:28px}
${sc(SURF)}{${G}}
${H} .pdZ-card[data-sign="ghost"]{background:linear-gradient(180deg,rgba(22,28,44,.66),rgba(9,13,22,.52))}
${H} #top .circ.glass{background:transparent;border:0;box-shadow:none}
@media (prefers-contrast:more),(prefers-reduced-transparency:reduce){${sc(SURF)}{background:${HGLASS.solid};border:${HGLASS.solidBorder}}}
${sc('#toast,.chip,.btn,.lab.zu,#pd10Tag .c,#pdRec .pill,.pdZ-n,.pdSoPill,.pdSoStar,.pdSoCode,.pdBzGo,#filters .chip')}{border-radius:var(--r-pill)}
${sc('input,select,textarea,.tr,.pdSoCode,.auth-card input')}{border-radius:var(--r-ctl)}
${sc('.pdZ-card,.pdZ-detail,#gp,#card,.mc,#evo,#tuto,#rx9m,#mpanel,.auth-card')}{border-radius:var(--r-card)}
${sc('#sheet,.pdSoSheet')}{border-radius:var(--r-sheet) var(--r-sheet) 0 0}
${sc('.tr .m span,.mc .k,.mc .meta,.cnt,.cnt span,.lab.zn b,.auth-kicker,.auth-card small,.pdZ-card small,.pdZ-card time')}{font-size:12px}
${sc('.x')}{width:44px;height:44px;min-width:44px;min-height:44px}
${sc('#sheet,#sheet.off,#dock,#dock.down,#card,#card.off,#gp,#gp.off,#mpanel,#mpanel.off,#toast,#tuto,#evo,.pdZ-card,.mc')}{transition-timing-function:${E};animation-timing-function:${E}}
${sc('#sheet,#gp,#mpanel,#dock')}{transition-duration:.32s}
${sc('#card')}{transition-duration:.32s}
${sc('#toast')}{transition:opacity .22s ${E},transform .22s ${E}}
${sc('#toast.hide')}{transition:opacity .32s ${E},transform .32s ${E};filter:none;transform:translate(-50%,8px)}
${sc('#dock.down,#sheet.off,#gp.off,#card.off,#mpanel.off,.hide')}{filter:none}
${sc('#sheet.off')}{transform:translate(-50%,12%) translateY(8px)}
${sc('#gp.off,#card.off')}{transform:translateY(8px)}
@keyframes pdSwap108{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
${sc('#sbody.swap')}{animation-name:pdSwap108}
${sc('#np.swap .t')}{animation:pdSwap108 .32s ${E}}
${sc('#tuto.swap,#evo.pop')}{animation-timing-function:${E};animation-duration:.32s}
${H} #pdIntroImg{filter:brightness(1.7);transition:opacity 1.1s ease,transform 1.5s ${E}}
${H} #pdIntroImg.in{filter:none}
@keyframes pdRise108{from{opacity:0;transform:translateY(48px) scale(.94)}to{opacity:1;transform:none}}
@keyframes pdLeave108{to{opacity:0;transform:translateY(-8px) scale(1.04)}}
${H} #authGate.rise .auth-card{animation-name:pdRise108}
${H} #authGate.leave .auth-card{animation-name:pdLeave108}
${sc('.pdZ-card')}{left:0;top:0;translate:var(--pd8x,0px) var(--pd8y,0px)}
@media (prefers-reduced-motion:reduce){${sc('#sheet,#gp,#card,#mpanel,#dock,#toast,.pdZ-card,.mc')}{transition-duration:.01s;animation-duration:.01s}${sc('#sheet.off,#gp.off,#card.off,#toast.hide')}{transform:none}${H} #authGate.rise .auth-card,${H} #authGate.leave .auth-card{animation:none}}`;
// Toast : 2 600 ms pour une confirmation, 4 500 ms pour un message qui demande une action ; durée explicite conservée.
const ACTION = /touche|relance|reconnecte|quitte|ajoute|colle|écris|avant|pour |indisponible|invalide|privée|pas pu|impossible/i;
export function toastMs(m, ms){ if (ms !== 4200) return ms; return ACTION.test(String(m)) ? 4500 : 2600; }
function tuneToasts(win, doc){
  const t = typeof doc.getElementById === 'function' ? doc.getElementById('toast') : null;
  if (t){ t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); }
  const orig = win.toast; if (typeof orig !== 'function' || orig.pd108) return;
  const wrapped = function(m, ms = 4200){ return orig.call(this, m, toastMs(m, ms)); }; wrapped.pd108 = true; win.toast = wrapped;
}
export function mountHarmonyUi({doc = globalThis.document ?? null, search = globalThis.location?.search ?? ''} = {}){
  if (!doc?.documentElement || !harmonyFlag(search)) return null;
  const win = doc.defaultView || globalThis, root = doc.documentElement; root.classList.add(HARMONY_CLASS);
  let style = doc.getElementById(HARMONY_STYLE_ID);
  if (!style){ style = doc.createElement('style'); style.id = HARMONY_STYLE_ID; style.textContent = HARMONY_CSS; (doc.head || root).appendChild(style); }
  tuneToasts(win, doc);
  return {dispose(){ root.classList.remove(HARMONY_CLASS); style.remove(); }};
}
