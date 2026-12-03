// Pack cosmique · LOT 3 (Claude, 02/12/2026) : fabrique du tampon commun des maquettes (« Mega-VBO », exigence B24 du Master Build).
// Pur calcul : aucun DOM, aucun GL, aucune boucle. Exécutée une fois par session dans un Worker (cosmic-models-worker.mjs),
// avec repli sur le fil principal. Chaque générateur est appelé une seule fois ; chaque maquette garde sa plage d'indices
// avant la fusion ; toutes les maquettes partagent un seul tampon de sommets (20 octets, format de cosmic-meshes.mjs) et
// un seul tampon d'indices. Les instances réutilisent ces plages (drawElementsInstanced avec un décalage par maquette).
import {VERTEX_BYTES, sliceMeshes} from './cosmic-meshes.mjs';
import {AO_MIN} from '../../../src/vbo/geo-primitives.mjs';
// Classes d'animation du programme instancié (cosmic-instances.mjs). Le solide ne bouge jamais : seuls les organes 1 à 3 bougent.
// LOT 4 : CREATURE (dragons : ailes, queue, tête ; vol circulaire en pose 1).
// LOT 8 : ROCK (astéroïdes, météores, traînées : échelle non uniforme et culbute tirées de la graine, traînée étirée par la phase).
export const ANIM = Object.freeze({BUILDING: 0, HUMAN: 1, VEHICLE: 2, SHIP: 3, CREATURE: 4, ROCK: 5});
// Budget mémoire du tampon commun (moins de 1,6 Mio, indices compris).
export const MEGA_BUDGET_BYTES = Math.round(1.6 * 1048576);
// Maquettes de la tranche verticale (LOT 2), toujours aux trois premières places : le LOT 2 continue de fonctionner tel quel.
export const BASE_MODELS = Object.freeze([
  Object.freeze({key: 'maison', anim: ANIM.BUILDING, role: 'foyer', world: '*'}),
  Object.freeze({key: 'habitant', anim: ANIM.HUMAN, role: 'habitant', world: '*'}),
  Object.freeze({key: 'porte-convoi', anim: ANIM.VEHICLE, role: 'vehicule', world: '*'})
]);
const norm3 = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
// Directions fixes de la demi-sphère (Fibonacci, 16 rayons), comme cosmic-meshes.mjs.
const HEMI = (() => { const d = new Float64Array(48); for (let i = 0; i < 16; i++){ const z = 1 - (i + .5) / 16, r = Math.sqrt(1 - z * z), a = i * 2.399963;
  d[i * 3] = Math.cos(a) * r; d[i * 3 + 1] = Math.sin(a) * r; d[i * 3 + 2] = z; } return d; })();
// Entrée du rayon dans une boîte alignée (ou maxT s'il la manque).
function rayAABB(ox, oy, oz, dx, dy, dz, lo, hi, maxT) {
  let t0 = 1e-4, t1 = maxT;
  const o = [ox, oy, oz], d = [dx, dy, dz];
  for (let k = 0; k < 3; k++){
    const inv = 1 / (d[k] || 1e-12); let ta = (lo[k] - o[k]) * inv, tb = (hi[k] - o[k]) * inv;
    if (ta > tb){ const t = ta; ta = tb; tb = t; }
    if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return maxT;
  }
  return t0;
}
// Pièces d'une maquette quelconque : sommets soudés (1e-4 u), puis composantes connexes par triangles (union-find).
// Une pièce = une primitive assemblée (boîte, anneau, cylindre…) ; sa boîte englobante sert d'occulteur.
export function pieces(positions, indices) {
  const n = positions.length / 3, weld = new Int32Array(n), keys = new Map();
  for (let i = 0; i < n; i++){
    const k = Math.round(positions[i * 3] * 1e4) + ',' + Math.round(positions[i * 3 + 1] * 1e4) + ',' + Math.round(positions[i * 3 + 2] * 1e4);
    let w = keys.get(k); if (w === undefined){ w = keys.size; keys.set(k, w); } weld[i] = w;
  }
  const parent = new Int32Array(keys.size); for (let i = 0; i < parent.length; i++) parent[i] = i;
  const find = x => { while (parent[x] !== x){ parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < indices.length; t += 3){
    const a = find(weld[indices[t]]), b = find(weld[indices[t + 1]]), c = find(weld[indices[t + 2]]);
    if (b !== a) parent[b] = a; const r = find(a); if (find(c) !== r) parent[find(c)] = r;
  }
  const id = new Int32Array(n), roots = new Map();
  for (let i = 0; i < n; i++){ const r = find(weld[i]); let p = roots.get(r); if (p === undefined){ p = roots.size; roots.set(r, p); } id[i] = p; }
  const lo = [], hi = [];
  for (let p = 0; p < roots.size; p++){ lo.push([Infinity, Infinity, Infinity]); hi.push([-Infinity, -Infinity, -Infinity]); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++){ const v = positions[i * 3 + k], p = id[i]; if (v < lo[p][k]) lo[p][k] = v; if (v > hi[p][k]) hi[p][k] = v; }
  return {id, count: roots.size, lo, hi};
}
// Occlusion ambiante cuite par sommet (rayons contre les autres pièces et, au besoin, le sol y = 0), entre AO_MIN (0,35) et 1.
// Repli pour une géométrie livrée sans occlusion ; les maquettes de src/vbo arrivent déjà cuites.
export function bakeOcclusion(positions, normals, indices, {length = 1, ground = true} = {}) {
  const n = positions.length / 3, ao = new Uint8Array(n), P = pieces(positions, indices);
  const cand = new Int32Array(P.count), rad = P.lo.map((l, p) => Math.hypot(P.hi[p][0] - l[0], P.hi[p][1] - l[1], P.hi[p][2] - l[2]) / 2);
  const mid = P.lo.map((l, p) => [(l[0] + P.hi[p][0]) / 2, (l[1] + P.hi[p][1]) / 2, (l[2] + P.hi[p][2]) / 2]);
  for (let i = 0; i < n; i++){
    const Nx = normals[i * 3], Ny = normals[i * 3 + 1], Nz = normals[i * 3 + 2];
    const ox = positions[i * 3] + Nx * .012, oy = positions[i * 3 + 1] + Ny * .012, oz = positions[i * 3 + 2] + Nz * .012, self = P.id[i];
    let tx, ty, tz; if (Math.abs(Ny) < .9){ tx = Nz; ty = 0; tz = -Nx; } else { tx = 1; ty = 0; tz = 0; }
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const bx = Ny * tz - Nz * ty, by = Nz * tx - Nx * tz, bz = Nx * ty - Ny * tx;
    let nc = 0;
    for (let k = 0; k < P.count; k++){ if (k === self) continue; const m = mid[k]; if (Math.hypot(ox - m[0], oy - m[1], oz - m[2]) - rad[k] < length) cand[nc++] = k; }
    let occ = 0;
    for (let r = 0; r < HEMI.length; r += 3){
      const hx = HEMI[r], hy = HEMI[r + 1], hz = HEMI[r + 2];
      const dx = tx * hx + bx * hy + Nx * hz, dy = ty * hx + by * hy + Ny * hz, dz = tz * hx + bz * hy + Nz * hz;
      let near = length;
      if (ground && dy < 0 && oy >= 0) near = Math.min(near, -oy / dy);
      for (let q = 0; q < nc; q++) near = rayAABB(ox, oy, oz, dx, dy, dz, P.lo[cand[q]], P.hi[cand[q]], near);
      if (near < length) occ += 1 - near / length;
    }
    ao[i] = Math.round(255 * Math.max(AO_MIN, 1 - 1.1 * occ / (HEMI.length / 3)));
  }
  return ao;
}
// Géométrie → format 20 octets. src = interface standard {positions, normals, ao (0,35 à 1), partIds, materialIds, indices, triCount}
// (geo-primitives.mjs), ou ses formes réduites {positions, normals?, parts?, materials?, indices} ; material/part uniques possibles.
// Sans normales : facettes (un sommet par coin de triangle, normale de la face). Sans occlusion : cuite ici.
// LOT 4 : hubIds (moyeu propre de chaque sommet, 0 à 5) va dans le 4e octet d'info (jusqu'ici réservé, toujours 0).
export function encodeGeometry(src, {material = 0, part = 0, length = 1, ground = true} = {}) {
  let pos = Array.from(src.positions), nrm = src.normals ? Array.from(src.normals) : null, idx = Array.from(src.indices);
  const P = src.partIds || src.parts, Mt = src.materialIds || src.materials;
  let parts = P ? Array.from(P) : null, mats = Mt ? Array.from(Mt) : null, aoIn = src.ao ? Array.from(src.ao) : null, hubs = src.hubIds ? Array.from(src.hubIds) : null;
  if (pos.length % 3 || idx.length % 3) throw RangeError('géométrie mal formée');
  if (!nrm){
    const p2 = [], n2 = [], i2 = [], pa2 = parts ? [] : null, m2 = mats ? [] : null, a2 = aoIn ? [] : null, h2 = hubs ? [] : null;
    for (let t = 0; t < idx.length; t += 3){
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
      const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
      const fn = norm3(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      for (const v of [a, b, c]){ p2.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); n2.push(...fn); i2.push(i2.length); if (pa2) pa2.push(parts[v]); if (m2) m2.push(mats[v]); if (a2) a2.push(aoIn[v]); if (h2) h2.push(hubs[v]); }
    }
    pos = p2; nrm = n2; idx = i2; parts = pa2; mats = m2; aoIn = a2; hubs = h2;
  }
  const n = pos.length / 3;
  if (n > 65535) throw RangeError('maquette trop grande pour des indices 16 bits');
  for (let i = 0; i < n; i++){ const v = norm3(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]); nrm[i * 3] = v[0]; nrm[i * 3 + 1] = v[1]; nrm[i * 3 + 2] = v[2]; }
  const ao = aoIn ? Uint8Array.from(aoIn, v => Math.round(255 * Math.max(AO_MIN, Math.min(1, v)))) : bakeOcclusion(pos, nrm, idx, {length, ground});
  const data = new ArrayBuffer(n * VERTEX_BYTES), f = new Float32Array(data), s8 = new Int8Array(data), u8 = new Uint8Array(data);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++){
    const o = i * VERTEX_BYTES;
    for (let k = 0; k < 3; k++){ const v = pos[i * 3 + k]; f[o / 4 + k] = v; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v;
      s8[o + 12 + k] = Math.max(-127, Math.min(127, Math.round(nrm[i * 3 + k] * 127))); }
    u8[o + 16] = mats ? mats[i] & 255 : material & 255; u8[o + 17] = ao[i]; u8[o + 18] = (parts ? parts[i] : part) & 3; u8[o + 19] = hubs ? Math.min(5, hubs[i]) : 0;
  }
  return {vertices: data, indices: new Uint16Array(idx), vertexCount: n, triangles: idx.length / 3, min, max};
}
// Contrôle d'une maquette encodée : triangles dont l'ordre des sommets contredit la normale (faces retournées), triangles dégénérés.
export function auditModel(m) {
  const f = new Float32Array(m.vertices), s8 = new Int8Array(m.vertices), W = VERTEX_BYTES / 4, idx = m.indices;
  let reversed = 0, degenerate = 0;
  for (let t = 0; t < idx.length; t += 3){
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const ux = f[b * W] - f[a * W], uy = f[b * W + 1] - f[a * W + 1], uz = f[b * W + 2] - f[a * W + 2];
    const vx = f[c * W] - f[a * W], vy = f[c * W + 1] - f[a * W + 1], vz = f[c * W + 2] - f[a * W + 2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx, g = Math.hypot(gx, gy, gz);
    if (g < 1e-9){ degenerate++; continue; }
    let nx = 0, ny = 0, nz = 0; for (const v of [a, b, c]){ nx += s8[v * VERTEX_BYTES + 12]; ny += s8[v * VERTEX_BYTES + 13]; nz += s8[v * VERTEX_BYTES + 14]; }
    if (gx * nx + gy * ny + gz * nz < 0) reversed++;
  }
  return {reversed, degenerate, triangles: idx.length / 3};
}
// Fusion : un tampon de sommets, un tampon d'indices (recalés), la plage de chaque maquette conservée.
export function mergeModels(models) {
  let nv = 0, ni = 0;
  for (const m of models){ nv += m.vertexCount; ni += m.indices.length; }
  const vertices = new ArrayBuffer(nv * VERTEX_BYTES), bytes = new Uint8Array(vertices);
  const indices = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), table = [];
  let v = 0, k = 0;
  for (const m of models){
    bytes.set(new Uint8Array(m.vertices, 0, m.vertexCount * VERTEX_BYTES), v * VERTEX_BYTES);
    for (let i = 0; i < m.indices.length; i++) indices[k + i] = m.indices[i] + v;
    table.push({firstIndex: k, indexCount: m.indices.length, firstVertex: v, vertexCount: m.vertexCount, triangles: m.triangles, min: m.min, max: m.max});
    v += m.vertexCount; k += m.indices.length;
  }
  return {vertices, indices, table, vertexCount: nv, triangles: ni / 3, bytes: vertices.byteLength + indices.byteLength};
}
// Fabrique : maquettes du LOT 2 puis maquettes supplémentaires (descripteurs {key, anim, role, world, worlds?, lift?, water?, pivots?, build()}).
// build() renvoie soit une maquette déjà encodée (vertices de 20 octets), soit une géométrie (interface standard) pour encodeGeometry ;
// ses pivots (organes 1 à 3, puis moyeux 1 à 5) passent dans la table, avec worlds (autres mondes servis), lift (hauteur de vol
// au-dessus d'un emplacement au sol) et water (maquette posée sur l'eau seulement).
export function buildMegaVBO(extra = []) {
  const slice = sliceMeshes(), models = [], meta = [];
  BASE_MODELS.forEach((d, k) => { models.push(slice[k]); meta.push({key: d.key, anim: d.anim, role: d.role, world: d.world, pivots: null}); });
  for (const d of extra){
    const g = d.build();
    const m = g.vertices instanceof ArrayBuffer ? g : encodeGeometry(g, {material: d.material ?? 0, part: 0, length: d.aoLength ?? 1, ground: d.anim !== ANIM.SHIP});
    models.push(m); meta.push({key: d.key, anim: d.anim, role: d.role, world: d.world, worlds: d.worlds || null, lift: d.lift || 0, water: !!d.water,
      pivots: d.pivots || g.pivots || null, events: !!d.events, orbit: !!d.orbit});   // LOT 8 : tranche « événements » ; orbit = ceinture (repère de la planète)
  }
  const merged = mergeModels(models);
  merged.table.forEach((t, i) => Object.assign(t, meta[i]));
  if (merged.bytes > MEGA_BUDGET_BYTES) throw RangeError('tampon commun au-delà de 1,6 Mio : ' + merged.bytes);
  return merged;
}
// Recherche d'une maquette par monde et par rôle (monde principal ou liste worlds) ; à défaut, celle valable partout ('*').
export function findModel(table, world, role) {
  let any = -1;
  for (let i = 0; i < table.length; i++){ const t = table[i]; if (t.role !== role) continue;
    if (t.world === world || (t.worlds && t.worlds.includes(world))) return i; if (t.world === '*' && any < 0) any = i; }
  return any;
}
