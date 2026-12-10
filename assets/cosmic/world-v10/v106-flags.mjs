// PlanèteDot V10.6 · Lot 1 (Dot, avec Dot Visuels et Dot Son & Com, 10/12/2026) : drapeau unique du lot.
// Seulement sous ?world10=1&cosmic=1 ; retours arrière : ?cpack106=0 (tout V10.6), ?cpack105=0 (V10.5 et suivants) ou ?cpack=0.
// Sans drapeau (V9, V10 sans ?cosmic=1, Node) : false, et chaque module garde son rendu V10.5.0 à l'identique.
export const V106_KEYS = Object.freeze(['cpack', 'cpack105', 'cpack106']);
export function v106Flag(search = globalThis.location?.search){
  try { const q = new URLSearchParams(search || ''); return q.get('world10') === '1' && q.get('cosmic') === '1' && !V106_KEYS.some(k => q.get(k) === '0'); }
  catch (_){ return false; }
}
