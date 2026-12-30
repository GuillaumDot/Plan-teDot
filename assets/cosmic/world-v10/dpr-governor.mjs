// Perf V10 · netteté adaptative du canevas (Dot Design, perf-rendu-dot-design.md §2, 04/12/2026). Seulement sous ?world10=1 ;
// sans drapeau, l'ancien régulateur V9 reste seul. Logique pure (aucun accès au DOM ni à WebGL), aucune allocation par image.
//  - plancher 1,0 (jamais en dessous : bords et chrome « bavent ») ; plafond 1,3 au palier 1, 1,65 au palier 2 (1,15 au palier 0) ;
//  - descente d'un pas de 0,15 si l'intervalle moyen dépasse 18 ms sur 1 s ;
//  - remontée d'un pas après 3 s d'affilée sans image manquée (< 17,5 ms) et un travail CPU par image < 12 ms ;
//    si la remontée fait redescendre dans les 6 s, plus d'essai pendant 30 s (puis 1, 2, 4, 8 min) ;
//  - jamais pendant un geste (pincement, orbite) ni dans les 2 s qui suivent un changement de scène : le changement attend le relâché ;
//  - V10.10.1 : départ à 1,3 au plus (la netteté monte ensuite si tout est fluide) ; trois pas d'un coup au-dessus de 26 ms ;
//  - ?dpr=1 (ou 1,3, 1,65…) fixe la netteté pour les essais.
export const DPR_FLOOR = 1, DPR_STEP = .15, DPR_START = 1.3, HEAVY_MS = 26, DPR_CEIL = Object.freeze([1.15, 1.3, 1.65]);
export const DOWN_MS = 18, UP_WORK_MS = 12, UP_FRAME_MS = 17.5, UP_HOLD_S = 3, SCENE_HOLD_MS = 2000;
export function dprFlag(search){
  try { const v = new URLSearchParams(search || '').get('dpr'); if (v === null || v === '') return null; const n = Number(v.replace(',', '.')); return Number.isFinite(n) && n >= .5 && n <= 3 ? n : null; } catch (_){ return null; }
}
export function createDprGovernor({tier = 2, device = 1, forced = null} = {}){
  const dev = Number.isFinite(device) && device > 0 ? device : 1;
  const ceil = Math.min(DPR_CEIL[Math.max(0, Math.min(2, tier | 0))], dev), floor = Math.min(DPR_FLOOR, dev);
  const g = {dpr: forced ? Math.min(forced, dev) : Math.min(ceil, DPR_START), ceil, floor, forced: !!forced, changes: 0,
    acc: 0, work: 0, n: 0, t: 0, okS: 0, sceneT: -1e9, upAt: -1e9, upFrom: 0, blockT: 0, back: 30000, pending: 0};
  // dt en s (intervalle entre deux images), work en ms (travail CPU de l'image), now en ms. Rend true si la netteté a changé.
  g.tick = function(dt, work, now, gesture, sceneChanged){
    if (g.forced) return false;
    if (sceneChanged) g.sceneT = now;
    g.acc += Math.min(dt * 1000, 40); g.work += work; g.n++; g.t += dt;
    if (g.t < 1){ return g.pending && !gesture && now - g.sceneT > SCENE_HOLD_MS ? apply(now) : false; }
    const avg = g.acc / g.n, wk = g.work / g.n; g.acc = g.work = g.n = g.t = 0;
    if (avg > DOWN_MS){ g.okS = 0; if (g.dpr > g.floor + 1e-6) g.pending = avg > HEAVY_MS ? -3 : -1; }
    else if (avg < UP_FRAME_MS && wk < UP_WORK_MS){ if (++g.okS >= UP_HOLD_S && g.dpr < g.ceil - 1e-6 && now >= g.blockT){ g.okS = 0; g.pending = 1; } }
    else g.okS = 0;
    if (!g.pending || gesture || now - g.sceneT < SCENE_HOLD_MS) return false;
    return apply(now);
  };
  function apply(now){
    const dir = g.pending; g.pending = 0;
    if (dir < 0){ if (now - g.upAt < 6000 && g.upFrom < g.dpr){ g.blockT = now + g.back; g.back = Math.min(g.back * 2, 480000); }
      g.dpr = Math.max(g.floor, Math.round((g.dpr + dir * DPR_STEP) * 100) / 100); }
    else { g.upFrom = g.dpr; g.upAt = now; g.dpr = Math.min(g.ceil, Math.round((g.dpr + DPR_STEP) * 100) / 100); }
    g.changes++; return true;
  }
  g.atFloor = () => g.dpr <= g.floor + 1e-6;
  return g;
}
