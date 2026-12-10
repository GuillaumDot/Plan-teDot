// Phase 5 (Dot, 03/12/2026) : HUD à une main et mode « Pochette Vivante » du diorama (pack cosmique, ?world10=1&cosmic=1).
// - HUD à une main : les contrôles du diorama sur une seule rangée au pouce, en bas d'écran, au-dessus du lecteur : Ambiance (coupure
//   d'Ocular Surround, LOT 7), Constellation et Code-Planète (LOT 8), lancement du Blitz (LOT 6, à droite). La pastille « Traces » passe
//   juste au-dessus, à gauche. Mise en page en CSS seulement (classe pdThumb sur <html>) : aucun élément déplacé, chaque module garde
//   ses boutons et ses écouteurs ; sans la classe (?cosmicHud=0), la disposition des LOT 6 à 8 revient telle quelle.
// - Pochette Vivante : une seule horloge de masquage pour toute l'appli. Le pack prend celle de l'interface V9.3 (window.PD93 : body.pd93z,
//   mêmes conditions de blocage) : 4 s après le DERNIER RELÂCHÉ, le HUD du pack et l'interface de l'appli s'effacent (0,8 s, 6 px vers le
//   bas pour la rangée du pouce), sauf le lecteur (dock à 50 %, jamais masqué). Retour en 0,12 s au moindre toucher, qui ne déclenche rien :
//   HUD masqué = aucun geste capté ; puis 350 ms d'insensibilité (Blitz, boutons du pack, tap() du canevas). Le glisser reste permis.
// - Diorama affiché : le réalisateur automatique de V9 (startCine après 11 à 45 s sans toucher) ne le quitte plus (PD93.dio).
// - Jamais masqué : geste en cours, Blitz, feuille sociale ouverte, lecteur en pause, conditions de l'appli (feuille, menu, guide, clavier,
//   champ actif, connexion), focus sur un contrôle du HUD (VoiceOver n'est pas détectable sur le Web : règle de repli), hors diorama.
// - « Réduire les animations » : simple fondu de 0,2 s (retour 0,08 s), sans glissement.
// Spec Dot Design et Dot Visuels (equipe/phase5-*.md) : cibles ≥ 44 × 44 px, Blitz ≥ 96 px de large, fonds ≥ 0,62 d'opacité, texte #E8ECF2
// ombré, #1e8bf1 seulement en trait de 2 px (focus clavier, Ambiance active), jamais en fond ; aucun backdrop-filter, aucun néon.
// V10.5 · Lot C : étiquettes du HUD à 35 % d'opacité tant que la planète tourne (élan ou glisser, host.spin), 100 % au repos ;
//   une seule classe (pdHudSpin) posée ou retirée au changement d'état. Retour : ?cpack105=0, ?cpackUi=0 (ou ?cpack=0).
// Aucun minuteur : le temps avance dans l'image du pack (io, Float64Array) ; frame() n'alloue rien et ne touche le DOM qu'au changement d'état.
export const POCHETTE_IDLE_SEC = 4, POCHETTE_OUT_SEC = .8, POCHETTE_IN_SEC = .12, WAKE_GUARD_SEC = .35, BLOCK_CHECK_SEC = .5;
export const THUMB_CLASS = 'pdThumb', IDLE_CLASS = 'pdHudIdle', SPIN_CLASS = 'pdHudSpin', SPIN_OPACITY = .35;
export const TH = Object.freeze({DT: 0, IDLE: 1, GUARD: 2, CHECK: 3});
// Retour arrière : ?cosmicHud=0 garde la disposition et le comportement des LOT 6 à 8 (et l'effaceur V9.3 de l'appli).
export const thumbFlag = search => { try { return new URLSearchParams(search || '').get('cosmicHud') !== '0'; } catch (_){ return true; } };
export const spinDimFlag = search => { try { const q = new URLSearchParams(search || ''); return !['cpack', 'cpack105', 'cpackUi'].some(k => q.get(k) === '0'); } catch (_){ return true; } };
const ROW = 'calc(92px + env(safe-area-inset-bottom,0px))', ROW2 = 'calc(144px + env(safe-area-inset-bottom,0px))';
const CTRL = '.pdOcBtn,.pdSoPill,.pdSoStar,.pdSoCode,.pdBzGo';
const scoped = (pre, list) => list.split(',').map(s => pre + ' ' + s).join(',');
const OUT_EASE = 'cubic-bezier(.4,0,.2,1)', IN_EASE = 'cubic-bezier(.2,.8,.2,1)';
export const THUMB_CSS = `html.pdThumb .pdOcBtn{left:14px;bottom:${ROW}}
html.pdThumb .pdSoStar{left:66px;bottom:${ROW}}
html.pdThumb .pdSoCode{left:146px;bottom:${ROW}}
html.pdThumb .pdSoPill{left:14px;bottom:${ROW2}}
html.pdThumb .pdBzGo{right:14px;bottom:${ROW};min-height:44px;min-width:96px;box-sizing:border-box}
@media (max-width:359px){html.pdThumb .pdBzGo{padding:11px 12px}}
${scoped('html.pdThumb', CTRL)}{min-height:44px;min-width:44px;box-sizing:border-box;color:#E8ECF2;text-shadow:0 1px 2px #000;font-size:13px;font-weight:600;
transition:opacity ${POCHETTE_IN_SEC}s ${IN_EASE},transform ${POCHETTE_IN_SEC}s ${IN_EASE},visibility 0s linear 0s}
${scoped('html.pdThumb', '.pdBzGo:active,.pdSoStar:active,.pdSoCode:active,.pdOcBtn:active')}{transform:scale(.96)}
${scoped('html.pdThumb', CTRL.split(',').map(c => c + ':focus-visible').join(','))}{outline:2px solid #1e8bf1;outline-offset:2px}
html.pdThumb .pdOcBtn.on:not(.m){box-shadow:0 0 0 2px #1e8bf1}
${scoped('html.pdThumb.pdHudSpin', CTRL)}{opacity:${SPIN_OPACITY};transition:opacity .3s ${OUT_EASE},transform ${POCHETTE_IN_SEC}s ${IN_EASE},visibility 0s linear 0s}
${scoped('html.pdThumb.pdHudIdle', CTRL)}{opacity:0;transform:translateY(6px);visibility:hidden;pointer-events:none!important;
transition:opacity ${POCHETTE_OUT_SEC}s ${OUT_EASE},transform ${POCHETTE_OUT_SEC}s ${OUT_EASE},visibility 0s linear ${POCHETTE_OUT_SEC}s}
@media (prefers-reduced-motion:reduce){${scoped('html.pdThumb', CTRL)}{transition:opacity .08s linear,visibility 0s linear 0s}
${scoped('html.pdThumb.pdHudSpin', CTRL)}{transition:opacity .08s linear,visibility 0s linear 0s}
${scoped('html.pdThumb.pdHudIdle', CTRL)}{transform:none;transition:opacity .2s linear,visibility 0s linear .2s}}`;
// host : pont de l'appli (window.PD93 d'index.html) ou null (essais, page sans l'appli) : l'horloge reste alors celle du pack seul.
export function createThumbHud({doc = globalThis.document ?? null, host = globalThis.PD93 ?? null, idleSec = POCHETTE_IDLE_SEC} = {}) {
  const root = doc?.documentElement;
  if (!root || typeof doc.createElement !== 'function') return null;
  if (!doc.getElementById('pdThumbCss')){ const s = doc.createElement('style'); s.id = 'pdThumbCss'; s.textContent = THUMB_CSS; (doc.head || root).appendChild(s); }
  root.classList.add(THUMB_CLASS);
  try { host?.own(true); } catch (_){ host = null; }
  const io = new Float64Array(4), EVENTS = ['pointerdown', 'touchstart', 'keydown', 'wheel'], UP = ['pointerup', 'pointercancel', 'touchend'], opts = {capture: true, passive: true};
  const dimOn = spinDimFlag(doc.defaultView?.location?.search ?? globalThis.location?.search ?? '');
  let spun = false, dims = 0, dio = false, hidden = false, wakes = 0, sleeps = 0, closed = false, focused = false, pressed = 0, blocked = false;
  const show = () => { if (!hidden) return; hidden = false; root.classList.remove(IDLE_CLASS); io[TH.GUARD] = WAKE_GUARD_SEC; try { host?.set(false); } catch (_){ /* rien */ } };
  // Moindre toucher (capture) : le HUD revient, rien ne se déclenche pendant 350 ms ; le compte des 4 s repart au relâché.
  const wake = () => { io[TH.IDLE] = 0; if (hidden){ wakes++; show(); } };
  const down = e => { if (e.type === 'pointerdown' || e.type === 'touchstart') pressed++; wake(); };
  const up = () => { pressed = 0; io[TH.IDLE] = 0; };
  const inHud = t => !!(t && typeof t.closest === 'function' && t.closest(CTRL));
  // Focus clavier ou lecteur d'écran seulement (:focus-visible) : un bouton touché garde le focus dans Chromium, il ne doit pas bloquer le masquage.
  const visibleFocus = t => { try { return typeof t.matches !== 'function' || t.matches(':focus-visible'); } catch (_){ return true; } };
  const onFocusIn = e => { focused = inHud(e.target) && visibleFocus(e.target); if (focused) wake(); }, onFocusOut = () => { focused = false; };
  // Insensibilité de 350 ms après un réveil : le double toucher rapide ne lance ni le Blitz ni un autre contrôle du pack.
  const onClick = e => { if (io[TH.GUARD] > 0 && inHud(e.target)){ e.preventDefault(); e.stopImmediatePropagation(); } };
  for (const ev of EVENTS) doc.addEventListener(ev, down, opts);
  for (const ev of UP) doc.addEventListener(ev, up, opts);
  doc.addEventListener('focusin', onFocusIn, true); doc.addEventListener('focusout', onFocusOut, true); doc.addEventListener('click', onClick, true);
  return {
    io,
    // Chaque image du pack : on = HUD du diorama présent ; hold = Blitz, feuille ouverte ou geste en cours (jamais masqué).
    frame(on, hold) {
      if (closed) return;
      if (dimOn){ let s = false; try { s = !!host && host.spin === true; } catch (_){ s = false; } if (s !== spun){ spun = s; dims++; root.classList.toggle(SPIN_CLASS, s); } }   // V10.5 : 35 % en rotation
      if (on !== dio){ dio = on; try { host?.dio?.(on); } catch (_){ /* rien */ } }   // diorama affiché : le réalisateur V9 ne l'interrompt pas (Pochette Vivante)
      const raw = io[TH.DT], dt = raw > 0 ? (raw < .25 ? raw : .25) : 0;
      if (io[TH.GUARD] > 0) io[TH.GUARD] -= dt;
      if (!on || hold || focused || pressed > 0){ io[TH.IDLE] = 0; show(); return; }
      io[TH.IDLE] += dt;
      if (hidden || io[TH.IDLE] < idleSec) return;
      // Conditions de l'appli et lecteur en pause : relues au plus toutes les 0,5 s pendant l'attente (lecture du DOM, jamais à chaque image).
      io[TH.CHECK] -= dt;
      if (io[TH.CHECK] <= 0){ io[TH.CHECK] = BLOCK_CHECK_SEC; try { blocked = !!host && (host.paused || host.blocked()); } catch (_){ blocked = true; } }
      if (blocked) return;
      hidden = true; sleeps++; io[TH.CHECK] = 0; root.classList.add(IDLE_CLASS); try { host?.set(true); } catch (_){ /* rien */ }
    },
    wake,
    get hidden() { return hidden; },
    get guarded() { return io[TH.GUARD] > 0; },
    get stats() { return {hidden, idle: Math.round(io[TH.IDLE] * 100) / 100, wakes, sleeps, shared: !!host, spin: spun, dims}; },   // diagnostic (hors boucle)
    dispose() {
      if (closed) return; closed = true; for (const ev of EVENTS) doc.removeEventListener(ev, down, opts); for (const ev of UP) doc.removeEventListener(ev, up, opts);
      doc.removeEventListener('focusin', onFocusIn, true); doc.removeEventListener('focusout', onFocusOut, true); doc.removeEventListener('click', onClick, true);
      show(); root.classList.remove(THUMB_CLASS); root.classList.remove(SPIN_CLASS); try { host?.own(false); } catch (_){ /* rien */ }
    }
  };
}
