// Pack cosmique · LOT 6 (Claude, 03/12/2026) : ciblage tactile « zéro erreur » du Blitz, à un ou deux pouces.
// Pur calcul : aucun DOM (l'écouteur du HUD lui passe des points en pixels du canevas), aucune allocation par geste ni par image
// (tampons fixes). Repère : celui de la caméra de plongée (cosmic-dive.mjs) et du carré de la planète du compositeur V10.
// - Pose du pouce : rayon de l'écran vers le plan de la grille 7 × 5 (courbure de la planète comprise), case sous le doigt en O(1) ;
//   quand le doigt déborde de la grille, aimantation à 24 px (CSS) sur la case la plus proche ; aperçu (portée, cible, dégâts, combo)
//   tant que le pouce est posé (moteur : preview).
// - Relâchement : exécution immédiate de l'action montrée (moteur : commit), seulement si elle est restée la même ; si le terrain
//   l'a changée sous le doigt (cible tombée, pile prise), il faut la voir 0,25 s avant de la jouer.
// - Glissé hors de la grille (au-delà de l'aimantation) : annulation propre, rien n'est joué. pointercancel annule aussi.
// - Deux pouces : le premier vise ; un second doigt posé sur la grille est ignoré (le bouton Pouvoir du HUD reste au second pouce).
import {cellAtLocal, nearestCellLocal, cellLocal, ACT, HEX, PHASE} from './blitz-60s-engine.mjs';
export const MAGNET_PX = 24, CHANGE_SEE_SEC = .25, PLANET_UNITS = 600;
// Vue partagée avec la couche (remplie à chaque image par la couche cosmique ; aucun objet recréé) :
// carré de la planète à l'écran (centre bx, by, demi-côté R, en pixels du canevas), fenêtre visible (cx, cy, hx, hy), caméra de
// plongée (œil, rayons, matrice du carré), repère du site (site, est, nord), unité (rayon par u), centre de la grille (u), px par pixel CSS.
export function createTouchView() {
  const v3 = () => new Float64Array(3);
  return {ok: false, bx: 0, by: 0, R: 1, cx: 0, cy: 0, hx: 1, hy: 1, px: 1, unit: 1 / PLANET_UNITS, eye: v3(), rayR: v3(), rayU: v3(), rayF: v3(),
    site: v3(), east: v3(), north: v3(), mvp: new Float64Array(16), grid: v3()};
}
const dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
// Point de l'écran (pixels du canevas) → point du plan de la grille, repère de la grille (u) ; false si le rayon ne la croise pas.
// Le sol suit la sphère (chute d²/2R sous le plan tangent du site) : une seconde passe corrige l'intersection.
export function screenToGrid(V, X, Y, out) {
  const sx = (X - V.bx) / V.R, sy = (V.by - Y) / V.R, nx = (sx - V.cx) / V.hx, ny = (sy - V.cy) / V.hy;
  const dx = V.rayF[0] + nx * V.rayR[0] + ny * V.rayU[0], dy = V.rayF[1] + nx * V.rayR[1] + ny * V.rayU[1], dz = V.rayF[2] + nx * V.rayR[2] + ny * V.rayU[2];
  const S = V.site, u = V.unit, den = dot(S, dx, dy, dz);
  if (!(den < -1e-12)) return false;
  let lx = 0, lz = 0;
  for (let pass = 0; pass < 2; pass++){
    const g = V.grid, drop = pass ? ((g[0] + lx) ** 2 + (g[2] + lz) ** 2) / (2 * PLANET_UNITS) : 0, h = (g[1] - drop) * u;
    // plan : points P avec (P - site)·site = h (site unitaire)
    const t = (h + 1 - dot(S, V.eye[0], V.eye[1], V.eye[2])) / den;
    if (!(t > 0)) return false;
    const px = V.eye[0] + dx * t - S[0], py = V.eye[1] + dy * t - S[1], pz = V.eye[2] + dz * t - S[2];
    lx = dot(V.east, px, py, pz) / u - g[0]; lz = dot(V.north, px, py, pz) / u - g[2];
  }
  out[0] = lx; out[1] = lz; return true;
}
// Point du repère de la grille (u ; ly au-dessus du plan) → pixels du canevas ; false derrière la caméra.
export function gridToScreen(V, lx, lz, ly, out) {
  const g = V.grid, u = V.unit, x = g[0] + lx, z = g[2] + lz, y = g[1] + ly - (x * x + z * z) / (2 * PLANET_UNITS), m = V.mvp;
  const X = V.site[0] + (V.east[0] * x + V.site[0] * y + V.north[0] * z) * u, Y = V.site[1] + (V.east[1] * x + V.site[1] * y + V.north[1] * z) * u,
    Z = V.site[2] + (V.east[2] * x + V.site[2] * y + V.north[2] * z) * u;
  const w = m[3] * X + m[7] * Y + m[11] * Z + m[15];
  if (!(w > 1e-9)) return false;
  out[0] = V.bx + (m[0] * X + m[4] * Y + m[8] * Z + m[12]) / w * V.R; out[1] = V.by - (m[1] * X + m[5] * Y + m[9] * Z + m[13]) / w * V.R;
  return true;
}
// engine : moteur du Blitz (preview, commit, info, phase) ; V : vue de la couche (createTouchView).
export function createZeroMisclick(engine, V) {
  const g = new Float64Array(2), cc = new Float64Array(2), edge = new Float64Array(2);
  const S = {id: -1, cell: -1, act: 0, seen: 0, board: false, x: 0, y: 0, off: false, aimed: 0, cancels: 0, plays: 0};
  // Case visée par un point de l'écran : case exacte, sinon la plus proche si le doigt est à moins de 24 px de son bord ; -1 sinon.
  function locate(X, Y) {
    if (!V.ok || !screenToGrid(V, X, Y, g)) return -1;
    const c = cellAtLocal(g[0], g[1]);
    if (c >= 0) return c;
    const n = nearestCellLocal(g[0], g[1]);
    cellLocal(n, cc);
    const dx = g[0] - cc[0], dz = g[1] - cc[1], dl = Math.sqrt(dx * dx + dz * dz) || 1, rin = HEX * .866;   // bord (rayon inscrit) vers le doigt
    if (!gridToScreen(V, cc[0] + dx / dl * rin, cc[1] + dz / dl * rin, 0, edge)) return -1;
    return (X - edge[0]) ** 2 + (Y - edge[1]) ** 2 <= (MAGNET_PX * V.px) ** 2 ? n : -1;
  }
  function aim(X, Y) {
    S.x = X; S.y = Y;
    const c = locate(X, Y);
    S.off = c < 0;
    if (c === S.cell) return false;
    S.cell = c; S.act = engine.preview(c); S.seen = 0; S.board = false; S.aimed++;
    return true;
  }
  return {
    state: S,
    get aiming() { return S.id >= 0; }, get cell() { return S.cell; }, get act() { return S.act; }, get off() { return S.off; },
    // Pointeur posé (X, Y : pixels du canevas) ; renvoie true s'il devient le pouce de visée.
    down(id, X, Y) {
      if (S.id >= 0 || engine.phase !== PHASE.BATTLE) return false;
      S.id = id; S.cell = -2; aim(X, Y); return true;
    },
    move(id, X, Y) { return id === S.id ? aim(X, Y) : false; },
    // Relâché : renvoie l'action jouée (ACT.*) ou ACT.RIEN (annulé, hors grille, refusé, changé sous le doigt sans être vu).
    up(id, X, Y) {
      if (id !== S.id) return ACT.RIEN;
      aim(X, Y);
      const c = S.cell, a = S.act, unseen = S.board && S.seen < CHANGE_SEE_SEC;
      S.id = -1; S.cell = -1; S.off = false;
      if (c < 0 || a <= 0 || unseen){ engine.preview(-1); S.cancels++; return ACT.RIEN; }
      const r = engine.commit(c, a);
      if (r > 0) S.plays++; else S.cancels++;
      engine.preview(-1);
      return r;
    },
    cancel(id) { if (id !== S.id) return; S.id = -1; S.cell = -1; S.off = false; S.cancels++; engine.preview(-1); },
    // Chaque image : suit l'aperçu que le moteur recalcule à 15 Hz sous un doigt immobile (le terrain bouge) ; temps de lecture.
    frame(dt) {
      if (S.id < 0) return;
      if (engine.phase !== PHASE.BATTLE){ this.cancel(S.id); return; }
      const i = engine.info;
      if (S.cell >= 0 && i.cell === S.cell && i.act !== S.act){ S.act = i.act; S.seen = 0; S.board = true; }
      else S.seen += dt;
    }
  };
}
// Action prévue → libellé court du HUD (aucune chaîne fabriquée ici : table figée).
export const ACT_LABELS = Object.freeze({[ACT.REFUS]: 'Hors de portée', [ACT.RIEN]: '', [ACT.MOVE]: 'Déplacement', [ACT.ATTACK]: 'Attaque', [ACT.GUARD]: 'En garde',
  [ACT.SELECT]: 'Choisir cette pile', [ACT.POWER]: 'Pouvoir du héros'});
