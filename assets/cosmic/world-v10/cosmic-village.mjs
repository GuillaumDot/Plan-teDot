// Pack cosmique · LOT 3 (Claude, 02/12/2026) : village du gros plan (tables des stades, flotte gazeuse, choix du site).
// Pur calcul : aucun DOM, aucun GL. Extrait de cosmic-layer.mjs (qui le réexporte) pour garder des fichiers courts.
// Repère du site : x est, z nord, y haut, en u (1 u = un adulte, UNIT de cosmic-dive.mjs) ; cap 0 = façade vers le nord.
import {UNIT} from './cosmic-dive.mjs';
// Disposition de la tranche (repère du site : x est, z nord, en u ; cap 0 = façade vers le nord) : la maison face au foyer,
// le véhicule garé de trois quarts entre le foyer et la maison. Le « nord » est le haut de l'écran au début de la plongée :
// la vue au ras du sol regarde la maison. Tout tient dans ±2,6 u de large, la largeur visible d'un téléphone en portrait.
export const SLICE_LAYOUT = Object.freeze([
  Object.freeze({kind: 0, x: -.4, z: 4.3, yaw: Math.PI, scale: 1, pose: 0}),
  Object.freeze({kind: 1, x: -1.15, z: .35, yaw: Math.PI - .35, scale: 1, pose: 0}),
  Object.freeze({kind: 1, x: .3, z: .05, yaw: Math.PI + .45, scale: .96, pose: 1}),
  Object.freeze({kind: 1, x: -.45, z: -.55, yaw: Math.PI + .1, scale: .62, pose: 2}),
  Object.freeze({kind: 2, x: 1.55, z: 1.95, yaw: -2.45, scale: 1, pose: 0})
]);
// Stades (MASTER_BUILD_V2 §3) : 1 campement (la tranche), 2 hameau, 3 bourg, 4 citadelle. Chaque stade ajoute ses emplacements
// derrière et autour du foyer : au ras du sol on voit le foyer et sa famille, en vue 3/4 tout le village (±13 u, jusqu'à 16 u au nord).
export const STAGE_SLOTS = Object.freeze([
  {stage: 2, role: 'atelier', x: 7.4, z: 6.8, yaw: Math.PI + .5, scale: 1},
  {stage: 2, role: 'foyer', x: -8, z: 7.6, yaw: Math.PI - .35, scale: .95},
  {stage: 2, role: 'habitant', x: 5.4, z: 3.9, yaw: Math.PI + .9, scale: 1, pose: 0},
  {stage: 2, role: 'habitant', x: -6.1, z: 4.6, yaw: Math.PI - .6, scale: .62, pose: 2},
  {stage: 2, role: 'habitant', x: -8.6, z: 3.9, yaw: Math.PI - .2, scale: 1, pose: 1},
  {stage: 3, role: 'monument', x: 1.6, z: 16, yaw: Math.PI, scale: 1},
  {stage: 3, role: 'foyer', x: -6.8, z: 14.6, yaw: Math.PI - .15, scale: 1},
  {stage: 3, role: 'vehicule', x: 4.6, z: 10.4, yaw: 2.2, scale: 1},
  {stage: 3, role: 'habitant', x: .2, z: 11.4, yaw: Math.PI, scale: 1, pose: 1},
  {stage: 3, role: 'habitant', x: 2.9, z: 12, yaw: Math.PI + .4, scale: 1, pose: 0},
  {stage: 3, role: 'habitant', x: -7.6, z: 11.4, yaw: Math.PI + .3, scale: .62, pose: 2},
  {stage: 4, role: 'foyer', x: 9.8, z: 14.8, yaw: Math.PI + .55, scale: 1.05},
  {stage: 4, role: 'foyer', x: -12.4, z: 2.2, yaw: Math.PI / 2, scale: .95},
  {stage: 4, role: 'atelier', x: 13, z: 1, yaw: -Math.PI / 2, scale: 1},
  {stage: 4, role: 'habitant', x: 10.2, z: 4.6, yaw: -1.2, scale: 1, pose: 1},
  {stage: 4, role: 'habitant', x: -10.4, z: 5.4, yaw: 1.4, scale: .62, pose: 2},
  {stage: 4, role: 'habitant', x: -3.6, z: 9.8, yaw: Math.PI - .2, scale: 1, pose: 0},
  {stage: 4, role: 'habitant', x: 9, z: 11.6, yaw: Math.PI + .7, scale: 1, pose: 0},
  {stage: 4, role: 'habitant', x: 11.2, z: 11.9, yaw: Math.PI + .2, scale: .62, pose: 2},
  {stage: 4, role: 'habitant', x: -9.6, z: -.4, yaw: 1.9, scale: 1, pose: 1}
].map(o => Object.freeze(o)));
const ROLE_OF_KIND = Object.freeze(['foyer', 'habitant', 'vehicule']);
// Ère V10 de la planète (0 village … 5 âge spatial) → stade du pack.
export const stageOfEra = era => { const e = Math.max(0, Math.min(5, Math.trunc(Number(era)) || 0)); return e === 0 ? 1 : e <= 2 ? 2 : e === 3 ? 3 : 4; };
export const STAGE_GROW_SEC = 1.8;
// Emplacements d'un stade (le stade 1 = la tranche du LOT 2, toujours en tête : le foyer principal reste l'instance 0).
export function stageSlots(stage) {
  const out = SLICE_LAYOUT.map(L => ({stage: 1, role: ROLE_OF_KIND[L.kind], x: L.x, z: L.z, yaw: L.yaw, scale: L.scale, pose: L.pose}));
  for (const S of STAGE_SLOTS) if (S.stage <= stage) out.push({pose: 0, ...S});
  return out;
}
// Flotte gazeuse (au-dessus des nuages, y en u) : seules les maquettes présentes dans le tampon commun sont posées.
// LOT 3 : la Citadelle d'Anneau (anneau de 9,6 u) au centre ; navettes, collecteurs et escorteurs autour, hors de l'anneau.
export const FLEET_SLOTS = Object.freeze([
  {role: 'citadelle', x: 0, y: 3.5, z: 0, yaw: Math.PI, scale: 1},
  {role: 'navette', x: -7.5, y: 2.0, z: 4.5, yaw: Math.PI - .3, scale: 1},
  {role: 'collecteur', x: 7.8, y: 5.5, z: -3.0, yaw: Math.PI + .6, scale: 1},
  {role: 'escorteur', x: -6.0, y: 7.5, z: -6.5, yaw: Math.PI - .7, scale: 1},
  {role: 'escorteur', x: 6.5, y: 1.5, z: 7.0, yaw: Math.PI + .2, scale: .9}
].map(o => Object.freeze(o)));
// Mondes où l'on plonge jusqu'au sol (FAMILY_RULES.surfaceCiv des contrats).
export const SURFACE_FAMILIES = Object.freeze(['earth', 'aquatic', 'rock', 'volcanic', 'ice', 'spectralMetallic']);
// Carte cube cuite (faces +X,-X,+Y,-Y,+Z,-Z, comme bake.mjs) : texel sous une direction.
export function cubeTexel(d, size) {
  const x = d[0], y = d[1], z = d[2], ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let f, u, v;
  if (ax >= ay && ax >= az){ if (x > 0){ f = 0; u = -z / ax; v = -y / ax; } else { f = 1; u = z / ax; v = -y / ax; } }
  else if (ay >= az){ if (y > 0){ f = 2; u = x / ay; v = z / ay; } else { f = 3; u = x / ay; v = -z / ay; } }
  else if (z > 0){ f = 4; u = x / az; v = -y / az; } else { f = 5; u = -x / az; v = -y / az; }
  const px = Math.min(size - 1, Math.max(0, Math.floor((u + 1) / 2 * size))), py = Math.min(size - 1, Math.max(0, Math.floor((v + 1) / 2 * size)));
  return f * 1e8 + 4 * (py * size + px);
}
const isLandAt = (world, d) => {
  const t = cubeTexel(d, world.size), f = Math.floor(t / 1e8), i = t - f * 1e8, a = world.terrain[f];
  return a[i + 1] < 90 && a[i + 2] < 140;
};
// Recherche en anneaux autour du point visé (jusqu'à 0,3 rad) : renvoie le premier point accepté par ok(d, t, b).
function searchSite(P, ok, out) {
  const t = [0, 0, 0], b = [0, 0, 0], q = [0, 0, 0];
  const ax = Math.abs(P[1]) < .9 ? [0, 1, 0] : [1, 0, 0];
  t[0] = ax[1] * P[2] - ax[2] * P[1]; t[1] = ax[2] * P[0] - ax[0] * P[2]; t[2] = ax[0] * P[1] - ax[1] * P[0];
  let l = Math.hypot(t[0], t[1], t[2]); t[0] /= l; t[1] /= l; t[2] /= l;
  b[0] = P[1] * t[2] - P[2] * t[1]; b[1] = P[2] * t[0] - P[0] * t[2]; b[2] = P[0] * t[1] - P[1] * t[0];
  const at = (rho, a, o) => { const c = Math.cos(rho), s = Math.sin(rho), ca = Math.cos(a), sa = Math.sin(a);
    for (let k = 0; k < 3; k++) o[k] = P[k] * c + (t[k] * ca + b[k] * sa) * s; l = Math.hypot(o[0], o[1], o[2]); o[0] /= l; o[1] /= l; o[2] /= l; return o; };
  if (ok(P, t, b)){ out[0] = P[0]; out[1] = P[1]; out[2] = P[2]; return true; }
  for (let ring = 1; ring <= 30; ring++) for (let k = 0; k < 24; k++){
    at(ring * .01, (k + (ring & 1) * .5) * Math.PI / 12, q);
    if (ok(q, t, b)){ out[0] = q[0]; out[1] = q[1]; out[2] = q[2]; return true; }
  }
  return false;
}
// Six voisins à 0,02 rad (≈ 12 u) autour de d : test(e) compté sur chacun.
function neighbours(d, t, b, test) {
  let n = 0; const e = [0, 0, 0], tt = [0, 0, 0], c = Math.cos(.02), s = Math.sin(.02);
  for (let k = 0; k < 6; k++){ const a = k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j < 3; j++){ tt[j] = t[j] * ca + b[j] * sa; e[j] = d[j] * c + tt[j] * s; }
    if (test(e)) n++; }
  return n;
}
// Tous les points d'un cercle de rayon r (rad) autour de d passent test : le village entier tient sur le site.
function ringOk(d, t, b, r, n, test) {
  const e = [0, 0, 0], c = Math.cos(r), s = Math.sin(r);
  for (let k = 0; k < n; k++){ const a = (k + .5) * 2 * Math.PI / n, ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j < 3; j++) e[j] = d[j] * c + (t[j] * ca + b[j] * sa) * s;
    if (!test(e)) return false; }
  return true;
}
// Rayon du village complet (stade 4 : emplacements jusqu'à ≈ 18 u du foyer) en rad, marge comprise.
export const VILLAGE_REACH = 19 * UNIT;
// Site de la plongée sur earth : la terre ferme la plus proche du point visé (à l'intérieur des côtes, jusqu'à 0,3 rad), sinon aucun foyer.
// reach > 0 : on cherche d'abord un site où tout le cercle de ce rayon est à terre (le village ne déborde pas dans la mer).
export function findLand(world, P, out, reach = 0) {
  if (!world?.terrain?.length || !(world.size > 0)) return false;
  const land = e => isLandAt(world, e);
  // au moins cinq des six voisins à terre, sinon la côte passerait sous la maison
  const base = (d, t, b) => land(d) && neighbours(d, t, b, land) >= 5;
  if (reach > 0 && searchSite(P, (d, t, b) => base(d, t, b) && ringOk(d, t, b, reach, 12, land) && ringOk(d, t, b, reach / 2, 8, land), out)) return true;
  return searchSite(P, base, out);
}
// Règles des autres mondes (texels cuits : terrain = hauteur, eau, glace, métal ; climat = chaleur, humidité, nuages, émission).
const NO_CLIMATE = new Uint8Array(4);
const SITE_RULES = Object.freeze({
  aquatic: () => true,                        // pilotis : l'eau convient (une île proche reste préférée)
  rock: (a, c, i) => c[i + 3] < 80,           // pas sur une coulée
  volcanic: (a, c, i) => c[i + 3] < 50,       // à l'écart de la lave
  ice: () => true,
  spectralMetallic: (a, c, i) => c[i + 3] < 120
});
const texel = (world, d) => { const t = cubeTexel(d, world.size), f = Math.floor(t / 1e8); return [f, t - f * 1e8]; };
// Site sur un monde quelconque à surface : règle du monde au centre et chez cinq voisins sur six, relief doux (écart ≤ 20/255) ;
// sans site doux, le premier site permis ; aquatique : une île d'abord.
export function findSite(world, P, out, type = 'earth', reach = 0) {
  if (type === 'earth') return findLand(world, P, out, reach);
  if (!world?.terrain?.length || !(world.size > 0)) return false;
  const ok = siteRule(world, type);
  if (!ok) return false;
  if (type === 'aquatic' && findLand(world, P, out, reach)) return true;
  const h = d => { const [f, i] = texel(world, d); return world.terrain[f][i]; };
  const gentle = (d, t, b) => { if (!ok(d)) return false; const h0 = h(d); return neighbours(d, t, b, e => ok(e) && Math.abs(h(e) - h0) <= 20) >= 5; };
  if (reach > 0 && searchSite(P, (d, t, b) => gentle(d, t, b) && ringOk(d, t, b, reach, 12, ok), out)) return true;
  if (searchSite(P, gentle, out)) return true;
  return searchSite(P, d => ok(d), out);
}
// Règle de terrain d'un monde (earth : terre ferme), pour le site et pour chaque emplacement du village.
export function siteRule(world, type) {
  if (type === 'earth') return d => isLandAt(world, d);
  const rule = SITE_RULES[type];
  return rule ? d => { const [f, i] = texel(world, d); return rule(world.terrain[f], world.climate?.[f] || NO_CLIMATE, i); } : null;
}
// Stade forcé pour les essais : ?cosmicStage=1..4 (fixe) ou ?cosmicStage=demo (le village grandit d'un stade toutes les 7 s au sol).
export function stageParam(search) {
  try { const v = new URLSearchParams(search || '').get('cosmicStage'); if (v === 'demo') return -1; const n = Number(v); return n >= 1 && n <= 4 ? Math.trunc(n) : 0; } catch (_){ return 0; }
}
// Repère du site, comme la caméra de plongée (cosmic-dive.mjs) : nord = haut de l'écran (colonne U0 de basis) projeté
// sur le plan tangent en S, est = nord × S. Sert à vérifier le terrain sous chaque emplacement du village.
export function siteFrame(S, basis, N, E) {
  const U = [basis[0][1], basis[1][1], basis[2][1]], k = U[0] * S[0] + U[1] * S[1] + U[2] * S[2];
  for (let i = 0; i < 3; i++) N[i] = U[i] - S[i] * k;
  let l = Math.hypot(N[0], N[1], N[2]);
  if (!(l > 1e-6)){ const R = [basis[0][0], basis[1][0], basis[2][0]]; N[0] = S[1] * R[2] - S[2] * R[1]; N[1] = S[2] * R[0] - S[0] * R[2]; N[2] = S[0] * R[1] - S[1] * R[0]; l = Math.hypot(N[0], N[1], N[2]) || 1; }
  N[0] /= l; N[1] /= l; N[2] /= l;
  E[0] = N[1] * S[2] - N[2] * S[1]; E[1] = N[2] * S[0] - N[0] * S[2]; E[2] = N[0] * S[1] - N[1] * S[0];
  l = Math.hypot(E[0], E[1], E[2]) || 1; E[0] /= l; E[1] /= l; E[2] /= l;
}
// Direction de la planète sous l'emplacement (x est, z nord, en u) du site S.
export function slotDirection(S, N, E, x, z, out) {
  for (let i = 0; i < 3; i++) out[i] = S[i] + (E[i] * x + N[i] * z) * UNIT;
  const l = Math.hypot(out[0], out[1], out[2]); out[0] /= l; out[1] /= l; out[2] /= l;
  return out;
}
