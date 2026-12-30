// PlanèteDot V10.10 · garde anti-plantage. Quand iOS tue la page ou reprend la carte pendant une visite ou un plan cinématique, aucune erreur
// n'est visible : on laisse un témoin pendant ces moments, retiré à la sortie normale. S'il est encore là au démarrage, le rendu photo
// passe en profil allégé pendant 24 h (niveau 1 : moitié moins de pixels ; niveau 2 après deux arrêts : finitions coupées aussi).
export const KEY = 'pdGfxLive', LOG = 'pdGfxStops', KEEP_MS = 864e5, RECENT_MS = 6e5, BEAT_MS = 4000;
export function readStops(store, t){ try { const a = JSON.parse(store.getItem(LOG) || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'number' && t - x < KEEP_MS && x <= t).slice(-5) : []; } catch (_){ return []; } }
export function createCrashGuard({store = null, canvas = null, win = globalThis, now = () => Date.now()} = {}){
  let st = store; if (!st){ try { st = win.localStorage || null; } catch (_){} }
  const put = (k, v) => { try { v === null ? st?.removeItem(k) : st?.setItem(k, v); } catch (_){} };
  const t0 = now(); let stops = st ? readStops(st, t0) : [], seen = 0, wrote = 0, live = false, timer = null;
  const stop = () => { stops.push(now()); stops = stops.slice(-5); put(LOG, JSON.stringify(stops)); };
  try { const m = Number(st?.getItem(KEY)); if (m > 0 && t0 - m < RECENT_MS && t0 >= m) stop(); } catch (_){}
  put(KEY, null);
  const level = Math.min(2, stops.length);
  const clear = () => { if (live){ live = false; wrote = 0; put(KEY, null); } };
  const hide = () => { if (win.document?.hidden) clear(); };
  const lost = () => { clear(); if (!win.document?.hidden) stop(); };
  // Témoin renouvelé toutes les 4 s au plus ; retiré 2 s après la dernière grande planète.
  function touch(){ const t = now(); seen = t; if (win.document?.hidden) return; if (!live || t - wrote > BEAT_MS){ live = true; wrote = t; put(KEY, String(t)); }
    if (timer === null && win.setInterval) timer = win.setInterval(() => { if (now() - seen > 2000){ clear(); win.clearInterval(timer); timer = null; } }, 1000); }
  win.addEventListener?.('pagehide', clear); win.document?.addEventListener?.('visibilitychange', hide); canvas?.addEventListener?.('webglcontextlost', lost);
  return {level, touch, clear, get live(){ return live; }, get stops(){ return stops.length; },
    dispose(){ clear(); if (timer !== null) win.clearInterval(timer); timer = null; win.removeEventListener?.('pagehide', clear); win.document?.removeEventListener?.('visibilitychange', hide); canvas?.removeEventListener?.('webglcontextlost', lost); }};
}
