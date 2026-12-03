// Pack cosmique · LOT 5 (Claude, 03/12/2026) : pas de marche des habitants autour des obstacles du village, pour
// demographics-512.mjs. Obstacle = rectangle orienté (centre x, z ; demi-côtés hx, hz ; cos, sin du cap de la maquette) arrondi
// d'une marge de 0,2 u : les marges qui se recouvrent ferment les passages trop étroits. Le pas vers le but est pris s'il est
// libre ; sinon le marcheur longe le bord de l'ensemble des obstacles (suivi de mur, passage à l'obstacle voisin dans les angles
// rentrants), dans le sens au détour le plus court (essai à 11 u dans les deux sens au premier contact), et ne quitte le bord que
// plus près du but qu'il ne l'a jamais été pendant le contournement (pas de va-et-vient dans les recoins). État : 32 bits par
// habitant. Pur calcul, sans import ni allocation.
export const OB_F = 6, MARGIN = .2;
const clamp = (v, h) => v < -h ? -h : v > h ? h : v;
const NP = new Float64Array(4);   // normale sortante au point le plus proche (repère du site), posée par dist() : NP[0], NP[1] ;
// arrivée de crawl() : NP[2], NP[3] (un nombre rangé dans une variable de module serait mis en boîte par V8 à chaque écriture)
// Distance signée de (x, z) au rectangle d'indice o (négative dedans).
function dist(ob, o, x, z) {
  const c = ob[o + 4], s = ob[o + 5], hx = ob[o + 2], hz = ob[o + 3], ex = x - ob[o], ez = z - ob[o + 1];
  const lx = c * ex - s * ez, lz = s * ex + c * ez, qx = lx - clamp(lx, hx), qz = lz - clamp(lz, hz), q = Math.sqrt(qx * qx + qz * qz);
  let ux = 0, uz = 0, d;
  if (q > 1e-9){ ux = qx / q; uz = qz / q; d = q; }
  else if (hx - Math.abs(lx) < hz - Math.abs(lz)){ ux = lx < 0 ? -1 : 1; d = Math.abs(lx) - hx; }
  else { uz = lz < 0 ? -1 : 1; d = Math.abs(lz) - hz; }
  NP[0] = c * ux + s * uz; NP[1] = c * uz - s * ux;
  return d;
}
// Obstacle le plus enfoncé dans sa marge en (x, z), au-delà de la tolérance tol : indice × OB_F, ou -1 si le point est libre.
function deepest(ob, n, x, z, tol) {
  let best = -1, bd = MARGIN - tol;
  for (let o = 0; o < n * OB_F; o += OB_F){ const d = dist(ob, o, x, z); if (d < bd){ bd = d; best = o; } }
  return best;
}
// Plus courte distance d'un coin du rectangle o au rectangle q (l'écart de deux rectangles disjoints est le plus petit des deux sens).
function cornerGap(ob, o, q) {
  const c = ob[o + 4], s = ob[o + 5]; let g = Infinity;
  for (let k = 0; k < 4; k++){ const lx = (k & 1 ? 1 : -1) * ob[o + 2], lz = (k & 2 ? 1 : -1) * ob[o + 3]; g = Math.min(g, dist(ob, q, ob[o] + c * lx + s * lz, ob[o + 1] - s * lx + c * lz)); }
  return g;
}
// Passages ambigus (écart de 0,25 à 0,45 u : marges qui se recouvrent à peine, ou couloir de quelques cm) fermés en grossissant le
// plus petit des deux obstacles jusqu'à 0,2 u d'écart : le détour estimé (pas de 0,35 u) ne saute plus un passage que la marche
// trouve fermé. Une fois par disposition (jamais dans la boucle).
export function closeGaps(ob, n) {
  for (let pass = 0, grown = 1; pass < 3 && grown; pass++){
    grown = 0;
    for (let a = 0; a < n * OB_F; a += OB_F) for (let b = a + OB_F; b < n * OB_F; b += OB_F){
      const g = Math.min(cornerGap(ob, a, b), cornerGap(ob, b, a)), k = ob[a + 2] * ob[a + 3] < ob[b + 2] * ob[b + 3] ? a : b;
      if (g >= .25 && g < .45){ ob[k + 2] += g - .2; ob[k + 3] += g - .2; grown++; }
    }
  }
}
// Point (x, z) hors de tous les rectangles agrandis de pad ?
export function clearOf(ob, n, x, z, pad) {
  for (let o = 0; o < n * OB_F; o += OB_F){
    const ex = x - ob[o], ez = z - ob[o + 1];
    if (Math.abs(ob[o + 4] * ex - ob[o + 5] * ez) < ob[o + 2] + pad && Math.abs(ob[o + 5] * ex + ob[o + 4] * ez) < ob[o + 3] + pad) return false;
  }
  return true;
}
let pw = -1;   // obstacle longé à l'arrivée de crawl()
// Pas de longueur step le long du bord de l'obstacle w (indice × OB_F) depuis (x, z), sens +1 trigonométrique ou -1 ; dans un
// angle rentrant, on passe à l'obstacle voisin, même sens ; au coin, projections alternées. Faux si le marcheur reste bloqué.
function crawl(ob, n, x, z, w, sense, step) {
  let k = 0;
  for (let it = 0, prev = -1; it < 3; it++){
    dist(ob, w, x, z); const wx = NP[0], wz = NP[1];
    NP[2] = x - sense * wz * step; NP[3] = z + sense * wx * step;   // tangente (−nz, nx)
    const dd = dist(ob, w, NP[2], NP[3]); NP[2] += NP[0] * (MARGIN - dd); NP[3] += NP[1] * (MARGIN - dd);   // ramené sur le bord arrondi (coins compris)
    k = deepest(ob, n, NP[2], NP[3], 1e-6);
    if (k < 0 || k === w){ k = -1; break; }
    if (k === prev) break;   // retour vers l'obstacle d'avant : on est au coin
    prev = w; w = k;
  }
  for (let it = 0; k >= 0 && it < 4; it++){ const dd = dist(ob, k, NP[2], NP[3]); NP[2] += NP[0] * (MARGIN - dd); NP[3] += NP[1] * (MARGIN - dd); k = deepest(ob, n, NP[2], NP[3], .02); }
  pw = w;
  return k < 0;
}
// Détour estimé en longeant le bord dans un sens : pas de 0,35 u jusqu'au point d'où l'on repart droit vers le but, plus la ligne
// droite restante ; bloqué ou introuvable en 11 u : pénalisé.
function cost(ob, n, x, z, gx, gz, w, sense) {
  let hd = Math.sqrt((gx - x) * (gx - x) + (gz - z) * (gz - z));
  for (let s = 1; s <= 32; s++){
    if (!crawl(ob, n, x, z, w, sense, .35)) return 100 + s;
    x = NP[2]; z = NP[3]; w = pw;
    const dg = Math.sqrt((gx - x) * (gx - x) + (gz - z) * (gz - z)), e = Math.min(.35, dg) / (dg || 1);
    if (dg < hd){ if (deepest(ob, n, x + (gx - x) * e, z + (gz - z) * e, 1e-6) < 0) return s * .35 + dg; hd = dg; }
  }
  return 32 + hd;
}
// Un pas de (x, z) vers (gx, gz), de longueur step ; out[0], out[1] = position atteinte ; frames = images écoulées. state (32 bits) :
// sens (bits 0-1 : 1 trigonométrique, 2 horaire), images sans contact (3-7), obstacle longé + 1 (8-15), distance au but la plus
// courte depuis le début du contournement en 1/512 u (16-31 ; 0 = pas de contournement). Renvoie le nouvel état (non signé).
export function steer(ob, n, x, z, gx, gz, step, state, out, frames = 1) {
  const dg = Math.sqrt((gx - x) * (gx - x) + (gz - z) * (gz - z)), d = dg || 1;
  let sense = state & 3 ? 3 - 2 * (state & 3) : 0, quiet = state >> 3 & 31, w = ((state >> 8 & 255) - 1) * OB_F, hd = (state >>> 16) / 512;
  if (w >= n * OB_F){ w = -OB_F; sense = 0; hd = 0; }
  let cx = x + (gx - x) / d * step, cz = z + (gz - z) / d * step;
  const k = deepest(ob, n, cx, cz, 1e-6), along = hd > 0 && w >= 0 && dist(ob, w, x, z) <= MARGIN + step;   // contournement en cours
  if (k < 0 && (!along || dg < hd)){ hd = 0; quiet = Math.min(31, quiet + frames); }   // pas libre : on quitte le bord
  else {
    if (!along){   // début du contournement (obstacle tout juste quitté : même sens)
      if (w !== k || quiet >= 20 || !sense) sense = cost(ob, n, x, z, gx, gz, k, 1) <= cost(ob, n, x, z, gx, gz, k, -1) ? 1 : -1;
      w = k; hd = dg;
    }
    quiet = 0; hd = Math.min(hd, dg);
    if (crawl(ob, n, x, z, w, sense, step * .8)){ cx = NP[2]; cz = NP[3]; } else { cx = x; cz = z; }   // bloqué : on attend sur place
    w = pw;
  }
  out[0] = cx; out[1] = cz;
  return !sense || quiet >= 20 ? 0 : ((sense > 0 ? 1 : 2) | quiet << 3 | (w / OB_F + 1) << 8 | (hd > 0 ? Math.min(65535, Math.max(1, Math.round(hd * 512))) : 0) << 16) >>> 0;
}
