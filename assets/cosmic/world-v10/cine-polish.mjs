// PlanèteDot V10.6 · Lot 2 (Dot, avec Dot Design, 10/12/2026) : plans cinématiques et immersion, module autonome branché au Lot 3.
// Seulement sous ?world10=1&cosmic=1 (retours ?cpack106=0, ?cpack105=0, ?cpack=0 : cineEnabled() = false, rien n'est appliqué).
// Aucune boucle d'image propre, aucun DOM par image : cineBreath et stageWaveParams sont des calculs purs sans allocation,
// createCineCapFader ne touche au DOM qu'au changement de piste ou de plan (puis une fois, 3,2 s plus tard, pour le fondu à 0).
import {v106Flag} from './v106-flags.mjs';
export const cineEnabled = search => v106Flag(search);
export const CINECAP_MS = 3200;              // #cineCap : visible 3,2 s au changement de piste / plan, puis image pure
export const REDUCED_FADE_S = .18;           // « réduire les animations » : coupe franche remplacée par un fondu de 0,18 s
export const NIGHT_CAP = 0x5B / 255;         // plafond des émissions hors soleil (#5B ≈ 0,357)
// Respiration de la caméra : deux harmoniques lentes et incommensurables (0,11 Hz et 0,29 Hz), amplitude totale ≤ 1,6 % de la distance.
export const BREATH = Object.freeze({a1: .011, f1: .11 * 2 * Math.PI, a2: .005, f2: .29 * 2 * Math.PI, p2: 1.7});
export function cineBreath(t, baseDist, reduced) {
  if (reduced || !(t === t) || !(baseDist === baseDist)) return baseDist;
  return baseDist * (1 + BREATH.a1 * Math.sin(t * BREATH.f1) + BREATH.a2 * Math.sin(t * BREATH.f2 + BREATH.p2));
}
// pdDirCam (index.html) : sous prefers-reduced-motion, une coupe 'cut' ne flashe plus (POST.flash = 0) mais fond en 0,18 s,
// sans aberration chromatique ni flou de mouvement (POST.ca = 0, POST.mb = 0). Renvoie true si la coupe a été adoucie.
export function cineReducedCut(st, POST, time, reduced = true) {
  if (!reduced || !st || !POST) return false;
  POST.flash = 0; POST.ca = 0;
  if (POST.mb && typeof POST.mb === 'object'){ POST.mb[0] = 0; POST.mb[1] = 0; } else POST.mb = 0;   // index.html : POST.mb = [x, y], remis à zéro sur place
  st.fin = (time === time ? time : 0) + REDUCED_FADE_S;
  return true;
}
// #cineCap : show(key) l'affiche quand la piste ou le plan change (même clé : rien), hide() la masque ; fondu automatique à 3,2 s.
// En « réduire les animations », transition coupée (apparition et disparition franches, mêmes durées d'affichage).
export function createCineCapFader(el, {reduced = false, setT = setTimeout, clearT = clearTimeout, ms = CINECAP_MS} = {}) {
  let key = null, timer = null, shown = false, isReduced = !!reduced;
  const apply = on => {
    if (!el || shown === on) return; shown = on;
    try {
      if (el.style){ el.style.transition = isReduced ? 'none' : ''; el.style.opacity = on ? '1' : '0'; }
      if (el.classList) el.classList.toggle('pdCapOn', on);
      if (el.setAttribute) el.setAttribute('aria-hidden', on ? 'false' : 'true');
    } catch (_){}
  };
  const clear = () => { if (timer !== null){ try { clearT(timer); } catch (_){} timer = null; } };
  const fade = () => { timer = null; apply(false); };
  return {
    show(k) {
      if (k !== undefined && k === key && shown) return false;
      key = k; clear(); apply(true); timer = setT(fade, ms); return true;
    },
    hide() { clear(); apply(false); },
    setReduced(r) { isReduced = !!r; },
    dispose() { clear(); apply(false); key = null; },
    get shown() { return shown; },
    get pending() { return timer !== null; }
  };
}
// Ondes de stade (cosmic-social writeWaves / blitz.waves) : anneau blanc fin, opacité ≤ 0,35, côté nuit ≤ #5B.
// Paramètres figés et partagés (aucune allocation) ; coupés en « réduire les animations ».
export const WAVE_STAGE = Object.freeze({on: true, ms: 900, opacity: .35, night: NIGHT_CAP, width: .012});
export const WAVE_TAP = Object.freeze({on: true, ms: 400, opacity: .35, night: NIGHT_CAP, width: .008});
export const WAVE_OFF = Object.freeze({on: false, ms: 0, opacity: 0, night: 0, width: 0});
export function stageWaveParams(kind, reduced) {
  if (reduced) return WAVE_OFF;
  return kind === 'stage' ? WAVE_STAGE : kind === 'tap' ? WAVE_TAP : WAVE_OFF;
}
// Opacité d'une onde à l'instant u ∈ [0, 1] de sa vie (montée 15 %, descente douce), bornée par p.opacity et, côté nuit, par p.night.
export function waveAlpha(p, u, night) {
  if (!p.on || !(u >= 0 && u <= 1)) return 0;
  const a = (u < .15 ? u / .15 : 1 - (u - .15) / .85) * p.opacity;
  return night && a > p.night ? p.night : a;
}
