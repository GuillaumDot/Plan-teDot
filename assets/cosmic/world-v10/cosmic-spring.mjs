// Phase 5 (Dot, 03/12/2026) : ressort critique (ζ = 1) exact, partagé par la caméra du pack (plongée P1 → P4, inertie du cap).
// Solution fermée de x'' = ω²(cible − x) − 2ω x' : stable quel que soit dt, sans dépassement depuis le repos, interruptible (la vitesse
// est conservée quand la cible change en route). Même formule que le verrou Diorama Nord du Blitz (blitz-renderer-hud.mjs, ω = 9).
// Zéro allocation : tout l'état vit dans un Float64Array de 5 cases par ressort (position, vitesse, cible, ω, dt) ; aucun nombre décimal
// n'est passé en argument (sous Maglev/V8, un décimal passé à une fonction non intégrée est mis en boîte) : seuls le tableau et l'index.
export const SP = Object.freeze({X: 0, V: 1, TARGET: 2, OMEGA: 3, DT: 4, SIZE: 5});
// Temps de réponse : 98 % du chemin en ≈ 5,8 / ω secondes.
export const SPRING_SETTLE = 5.83;
// Plongée P1 → P4 (cosmic-layer.mjs) : ω = 10 au doigt (98 % en ≈ 0,58 s), 7 au relâché (≈ 0,83 s) ; position et vitesse gardées au changement.
export const DIVE_OMEGA = 10, DIVE_OMEGA_FREE = 7;
// Retour arrière : ?cosmicSpring=0 garde la plongée et le cap des LOT 2 à 8.
export const springFlag = search => { try { return new URLSearchParams(search || '').get('cosmicSpring') !== '0'; } catch (_){ return true; } };
export function createSprings(count, omega) {
  const S = new Float64Array(count * SP.SIZE);
  for (let i = 0; i < count; i++) S[i * SP.SIZE + SP.OMEGA] = omega;
  return S;
}
// Un pas : S[o + X], S[o + V] avancent vers S[o + TARGET] en S[o + DT] secondes (borné à 0,1 s). Renvoie 1 au repos sur la cible.
export function springStep(S, o) {
  const raw = S[o + SP.DT], d = raw > 0 ? (raw < .1 ? raw : .1) : 0, om = S[o + SP.OMEGA], target = S[o + SP.TARGET];
  const x0 = S[o + SP.X] - target, v0 = S[o + SP.V], k = v0 + om * x0, e = Math.exp(-om * d);
  const x = target + (x0 + k * d) * e, v = (v0 - om * k * d) * e;
  const dx = x - target;
  if ((dx < 0 ? -dx : dx) < 1e-4 && (v < 0 ? -v : v) < 1e-3){ S[o + SP.X] = target; S[o + SP.V] = 0; return 1; }
  S[o + SP.X] = x; S[o + SP.V] = v;
  return 0;
}
// Coupe franche (« réduire les animations », remise à zéro) : position posée, vitesse nulle.
export function springSnap(S, o) { S[o + SP.X] = S[o + SP.TARGET]; S[o + SP.V] = 0; }
