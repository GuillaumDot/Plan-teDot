// PlanèteDot V10.6 · Lot 1 (Dot, avec Dot Visuels et Dot Son & Com, 10/12/2026) : drapeau unique du lot.
// Seulement sous ?world10=1&cosmic=1 ; retours arrière : ?cpack106=0 (tout V10.6), ?cpack105=0 (V10.5 et suivants) ou ?cpack=0.
// Sans drapeau (V9, V10 sans ?cosmic=1, Node) : false, et chaque module garde son rendu V10.5.0 à l'identique.
export const V106_KEYS = Object.freeze(['cpack', 'cpack105', 'cpack106']);
export function v106Flag(search = globalThis.location?.search){
  try { const q = new URLSearchParams(search || ''); return q.get('world10') === '1' && q.get('cosmic') === '1' && !V106_KEYS.some(k => q.get(k) === '0'); }
  catch (_){ return false; }
}
// PlanèteDot V10.7 (Dot, avec Dot Visuels, Dot Design et Dot Son & Com, 10/12/2026) : reliefs orbitaux en volume, atlas de surface,
// pack cosmique au maximum. Mêmes conditions que V10.6 ; retour V10.6.0 à l'identique : ?cpack107=0 (ou ?cpack106=0, ?cpack105=0, ?cpack=0).
export const V107_KEYS = Object.freeze([...V106_KEYS, 'cpack107']);
export function v107Flag(search = globalThis.location?.search){
  try { const q = new URLSearchParams(search || ''); return q.get('world10') === '1' && q.get('cosmic') === '1' && !V107_KEYS.some(k => q.get(k) === '0'); }
  catch (_){ return false; }
}
// PlanèteDot V10.8 (Dot, avec Dot Visuels, Dot Design et Dot Son & Com, 24/12/2026) : lumières revalorisées, planètes 3D hors visite,
// interface harmonisée. Mêmes conditions que V10.7 ; retour V10.7.1 à l'identique : ?cpack108=0 (ou ?cpack107=0 … ?cpack=0).
export const V108_KEYS = Object.freeze([...V107_KEYS, 'cpack108']);
export function v108Flag(search = globalThis.location?.search){
  try { const q = new URLSearchParams(search || ''); return q.get('world10') === '1' && q.get('cosmic') === '1' && !V108_KEYS.some(k => q.get(k) === '0'); }
  catch (_){ return false; }
}
// PlanèteDot V10.9 (Dot, 24/12/2026) : planètes photo réalistes comme en V9, en mieux (Guillaume : « gardes l’aspect photo réaliste
// des planètes de la v9 », « Mais en mieux »). Mêmes conditions que V10.8 ; retour V10.8.0 à l'identique : ?cpack109=0 (ou ?cpack108=0 … ?cpack=0).
export const V109_KEYS = Object.freeze([...V108_KEYS, 'cpack109']);
export function v109Flag(search = globalThis.location?.search){
  try { const q = new URLSearchParams(search || ''); return q.get('world10') === '1' && q.get('cosmic') === '1' && !V109_KEYS.some(k => q.get(k) === '0'); }
  catch (_){ return false; }
}
// PlanèteDot V10.10 (Claude, 30/12/2026) : budget du rendu photo, garde anti-plantage et descente continue vers le sol. Mêmes conditions que
// V10.9 ; retour V10.9.0 à l'identique : ?cpack110=0 (ou ?cpack109=0 … ?cpack=0).
export const V110_KEYS = Object.freeze([...V109_KEYS, 'cpack110']);
export function v110Flag(search = globalThis.location?.search){
  try { const q = new URLSearchParams(search || ''); return q.get('world10') === '1' && q.get('cosmic') === '1' && !V110_KEYS.some(k => q.get(k) === '0'); }
  catch (_){ return false; }
}
// V10.11 : verre dépoli calculé par la 3D, planètes plus nettes et plus belles ; retour V10.10 : ?cpack111=0 (ou ?cpack110=0 …).
export function v111Flag(search = globalThis.location?.search){
  if (!v110Flag(search)) return false; try { return new URLSearchParams(search || '').get('cpack111') !== '0'; } catch (_){ return false; }
}
