// V10.5 Lot B · physique : inertie à ressort de la planète pivotée + orbites képlériennes des satellites rapprochés.
// Seulement sous ?world10=1&cosmic=1 ; retours ?cpack105=0, ?cpackPhys=0 (ou ?cpack=0) : élan exponentiel et cercles V9 à l'identique.
// Aucune allocation au pas : tout l'état vit dans des Float64Array réservés une fois au chargement du module.
export const physFlag = (search = globalThis.location?.search) => {
  try { const q = new URLSearchParams(search || ''); return q.get('world10') === '1' && q.get('cosmic') === '1' && !['cpack', 'cpack105', 'cpackPhys'].some(k => q.get(k) === '0'); }
  catch (_){ return false; }
};
export const SPIN_MIN = .015;      // même seuil que l'élan V9
export const RETURN_K = .06;       // la planète revient doucement de 6 % du dernier élan (pose naturelle, sans rebond)
export const RETURN_RATE = 1.6;    // /s
// SPIN : [vitesse, accélération, angle parcouru, retour appliqué, dernière vitesse vue, actif]
export const SPIN = new Float64Array(6);
export function resetSpin(){ SPIN.fill(0); }
// Un pas d'inertie : ressort critique (ω = 2 × frottement V9, même distance totale que l'exponentielle), départ doux, arrêt sans à-coup,
// puis un léger retour vers la pose. piv = {w, ext} (objet PIV de index.html, modifié en place). Renvoie l'angle à appliquer ce pas.
export function spinStep(piv, dt){
  const S = SPIN, w = +piv.w || 0;
  if (!(dt > 0) || !Number.isFinite(dt)) return 0;
  if (w !== S[4]){ S[0] = w; S[1] = 0; S[2] = 0; S[3] = 0; S[5] = Math.abs(w) > SPIN_MIN ? 1 : 0; }
  if (!S[5]){ piv.w = 0; S[4] = 0; return 0; }
  const om = 2 * (piv.ext ? 2.4 : 3);
  S[1] += (-om * om * S[0] - 2 * om * S[1]) * dt; S[0] += S[1] * dt;
  let da = S[0] * dt; S[2] += da;
  if (Math.abs(S[0]) < .05){ const d = (-RETURN_K * S[2] - S[3]) * (1 - Math.exp(-dt * RETURN_RATE)); S[3] += d; da += d; }
  if (Math.abs(S[0]) < .002 && Math.abs(-RETURN_K * S[2] - S[3]) < 1e-4){ S[5] = 0; S[0] = 0; }
  if (!Number.isFinite(da)){ resetSpin(); piv.w = 0; return 0; }
  piv.w = S[0]; S[4] = piv.w;
  return da;
}
// KEPLER : [anomalie vraie déroulée (rad), rayon relatif r / a]
export const KEPLER = new Float64Array(2);
const TAU = Math.PI * 2;
// M = anomalie moyenne (croît avec le temps), e = excentricité (0 ≤ e < 0,3). Newton 4 itérations, angle continu d'un tour à l'autre.
export function keplerStep(M, e){
  const K = KEPLER;
  if (!Number.isFinite(M)){ K[0] = 0; K[1] = 1; return K; }
  e = e > 0 ? (e < .3 ? e : .3) : 0;
  const turns = Math.floor(M / TAU), m = M - turns * TAU;
  let E = m + e * Math.sin(m);
  for (let i = 0; i < 4; i++) E -= (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
  let nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  if (nu < 0) nu += TAU;
  K[0] = turns * TAU + nu; K[1] = 1 - e * Math.cos(E);
  return K;
}
// Excentricité légère par satellite (k = rang) : 0,05 / 0,08 / 0,11.
export const satEcc = k => .05 + (k % 3) * .03;
