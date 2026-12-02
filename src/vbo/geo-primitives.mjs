// Pack cosmique · LOT 3 (Claude, 02/12/2026) : primitives des maquettes procédurales du tampon commun (mega-vbo-factory.mjs).
// Interface standard d'une maquette : {positions: Float32Array, normals: Float32Array, ao: Float32Array, partIds: Uint8Array,
//   materialIds: Uint8Array, indices: Uint16Array, triCount: number} (+ pivots facultatifs des organes animés).
// Facettes : un sommet par coin de face, normale de la face ; ordre des sommets CCW vu de l'extérieur (imposé face par face) ;
// occlusion ambiante cuite par sommet entre 0,35 et 1. Pur calcul : aucun DOM, aucun GL.
// Repère d'une maquette : x largeur, y haut (sol en y = 0), z façade (la porte regarde +z) ; 1 u = un adulte.
// LOT 4 : moyeux par sommet (hubIds, 0 = pivot de l'organe ; 1 à 5 = pivots[3 + k - 1]) pour les roues, ailes et anneaux
// qui tournent chacun autour de leur propre axe ; pivot [x, y, z, axe] (0 x, 1 y, 2 z), axe + SWAY = balancement aller-retour.
export const AO_MIN = .35;
export const SWAY = 4;
// Matières (index du shader des instances) : 0 à 18 du LOT 2 (cosmic-meshes.mjs), 19 à 31 des mondes (LOT 3).
export const MAT = Object.freeze({STONE: 0, PLASTER: 1, TIMBER: 2, ROOF: 3, GLASS: 4, DOOR: 5, METAL: 6, LAMP: 7, SKIN: 8, CLOTH_TOP: 9,
  CLOTH_BOTTOM: 10, HAIR: 11, PAINT: 12, RUBBER: 13, EXHAUST: 14, CRATE: 15, BRICK: 16, SHOE: 17, HEADLIGHT: 18,
  ICE: 19, SNOW: 20, CORAL: 21, PEARL: 22, BASALT: 23, LAVA: 24, RUST: 25, CRYSTAL: 26, OBSIDIAN: 27, HULL: 28, ENGINE: 29, CANVAS: 30, BRASS: 31});
// Face seule d'une boîte (vitre, phare, emblème) : quad orienté vers face ('+z', '-x'…), centré en o.at, demi-tailles h.
export function quad(g, o, h, face) { box(g, o, h, ['+x', '-x', '+y', '-y', '+z', '-z'].filter(f => f !== face).join('')); }
// Repère d'une pièce : roulis (axe z), tangage (axe x), cap (axe y, même sens que le shader des instances), puis translation.
export function xform(o = {}) {
  const at = o.at || [0, 0, 0], cr = Math.cos(o.roll || 0), sr = Math.sin(o.roll || 0), cp = Math.cos(o.pitch || 0), sp = Math.sin(o.pitch || 0);
  const cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0);
  const v = p => {
    const x = p[0] * cr - p[1] * sr, y = p[0] * sr + p[1] * cr, z = p[2];
    const y2 = y * cp - z * sp, z2 = y * sp + z * cp;
    return [x * cy + z2 * sy, y2, -x * sy + z2 * cy];
  };
  return {v, p: q => { const r = v(q); return [r[0] + at[0], r[1] + at[1], r[2] + at[2]]; }};
}
export function createGeo() { return {pos: [], nrm: [], part: [], mat: [], hub: [], idx: [], piece: [], boxes: [], occl: []}; }
// Une pièce : ses faces convexes sont émises dans son repère. hint = direction extérieure approximative de la face :
// l'ordre des sommets est retourné s'il le faut pour que la face soit CCW vue de l'extérieur (normale de Newell).
export function solid(g, o, body) {
  const T = xform(o), id = g.boxes.length, bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  g.boxes.push(bb); g.occl.push(o.occlude !== false);
  const mat = o.mat ?? 0, part = o.part ?? 0, hub = o.hub ?? 0;
  body((pts, hint) => {
    let P = pts.map(T.p), nx = 0, ny = 0, nz = 0;
    const H = T.v(hint);
    for (let i = 0; i < P.length; i++){ const a = P[i], b = P[(i + 1) % P.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    if (nx * H[0] + ny * H[1] + nz * H[2] < 0){ P = P.reverse(); nx = -nx; ny = -ny; nz = -nz; }
    const base = g.pos.length / 3;
    for (const p of P){
      g.pos.push(p[0], p[1], p[2]); g.nrm.push(nx / l, ny / l, nz / l); g.part.push(part); g.mat.push(mat); g.hub.push(hub); g.piece.push(id);
      for (let k = 0; k < 3; k++){ if (p[k] < bb[k]) bb[k] = p[k]; if (p[k] > bb[k + 3]) bb[k + 3] = p[k]; }
    }
    for (let i = 1; i + 1 < P.length; i++) g.idx.push(base, base + i, base + i + 1);
  });
}
// Boîte centrée en o.at, demi-tailles h ; skip = faces omises ('-y', '+z-y'…) : posées sur le sol ou contre un mur.
export function box(g, o, h, skip = '') {
  solid(g, o, F => {
    for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]){
      if (skip.includes((sg > 0 ? '+' : '-') + 'xyz'[ax])) continue;
      const u = (ax + 1) % 3, w = (ax + 2) % 3, pts = [], n = [0, 0, 0];
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]){ const p = [0, 0, 0]; p[ax] = sg * h[ax]; p[u] = a * h[u]; p[w] = b * h[w]; pts.push(p); }
      n[ax] = sg; F(pts, n);
    }
  });
}
// Boîte chanfreinée : arêtes verticales coupées de c (prisme octogonal, 28 triangles fermé).
export function chamferBox(g, o, h, c, skip = '') {
  if (!(c > 0)) return box(g, o, h, skip);
  const [hx, hy, hz] = h, R = [[hx, -hz + c], [hx, hz - c], [hx - c, hz], [-hx + c, hz], [-hx, hz - c], [-hx, -hz + c], [-hx + c, -hz], [hx - c, -hz]];
  solid(g, o, F => {
    R.forEach((a, i) => { const b = R[(i + 1) % 8]; F([[a[0], -hy, a[1]], [b[0], -hy, b[1]], [b[0], hy, b[1]], [a[0], hy, a[1]]], [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]); });
    if (!skip.includes('+y')) F(R.map(([x, z]) => [x, hy, z]), [0, 1, 0]);
    if (!skip.includes('-y')) F(R.map(([x, z]) => [x, -hy, z]), [0, -1, 0]);
  });
}
// Solide de révolution autour de y (cylindre, tronc de cône, dôme, flèche, orbe) : profil [[r, y], …] de bas en haut ;
// r = 0 à une extrémité = pointe. caps : 'b' fond, 't' dessus. phase = angle de la première arête (rad).
export function lathe(g, o, profile, seg, {caps = 'bt', phase = 0} = {}) {
  const at = i => phase + i * 2 * Math.PI / seg;
  solid(g, o, F => {
    for (let j = 0; j + 1 < profile.length; j++){
      const [r0, y0] = profile[j], [r1, y1] = profile[j + 1], dr = r1 - r0, dy = y1 - y0;
      if ((r0 <= 0 && r1 <= 0) || (dr === 0 && dy === 0)) continue;
      for (let i = 0; i < seg; i++){
        const a = at(i), b = at(i + 1), m = (a + b) / 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        const hint = [Math.cos(m) * dy, -dr, Math.sin(m) * dy];
        if (r1 <= 0) F([[r0 * ca, y0, r0 * sa], [r0 * cb, y0, r0 * sb], [0, y1, 0]], hint);
        else if (r0 <= 0) F([[0, y0, 0], [r1 * cb, y1, r1 * sb], [r1 * ca, y1, r1 * sa]], hint);
        else F([[r0 * ca, y0, r0 * sa], [r0 * cb, y0, r0 * sb], [r1 * cb, y1, r1 * sb], [r1 * ca, y1, r1 * sa]], hint);
      }
    }
    const cap = (r, y, s) => { const pts = []; for (let i = 0; i < seg; i++) pts.push([r * Math.cos(at(i)), y, r * Math.sin(at(i))]); F(pts, [0, s, 0]); };
    const [rb, yb] = profile[0], [rt, yt] = profile[profile.length - 1];
    if (rb > 0 && caps.includes('b')) cap(rb, yb, -1);
    if (rt > 0 && caps.includes('t')) cap(rt, yt, 1);
  });
}
export const cylinder = (g, o, r, h, seg, caps = 'bt', phase = 0) => lathe(g, o, [[r, 0], [r, h]], seg, {caps, phase});
export const cone = (g, o, r, h, seg, caps = 'b', phase = 0) => lathe(g, o, [[r, 0], [0, h]], seg, {caps, phase});
// Dôme (demi-ellipsoïde de rayon r, hauteur h) en n bandes, pointe au sommet.
export function dome(g, o, r, h, seg, n = 3, caps = '') {
  const P = []; for (let i = 0; i <= n; i++){ const a = i / n * Math.PI / 2; P.push([i === n ? 0 : r * Math.cos(a), h * Math.sin(a)]); }
  lathe(g, o, P, seg, {caps});
}
// Orbe (sphère facettée de rayon r centrée en o.at), n bandes de pôle à pôle.
export function orb(g, o, r, seg, n = 4) {
  const P = []; for (let i = 0; i <= n; i++){ const a = -Math.PI / 2 + i / n * Math.PI; P.push([i === 0 || i === n ? 0 : r * Math.cos(a), r * Math.sin(a)]); }
  lathe(g, o, P, seg, {caps: ''});
}
// Anneau (couronne épaisse, demi-hauteur hh, axe y) : 8 triangles par facette. N'occulte pas (son volume est creux).
export function ring(g, o, rIn, rOut, hh, seg, phase = 0) {
  const P = (r, a, y) => [r * Math.cos(a), y, r * Math.sin(a)];
  solid(g, {occlude: false, ...o}, F => {
    for (let i = 0; i < seg; i++){
      const a = phase + i * 2 * Math.PI / seg, b = phase + (i + 1) * 2 * Math.PI / seg, m = (a + b) / 2, R = [Math.cos(m), 0, Math.sin(m)];
      F([P(rOut, a, -hh), P(rOut, b, -hh), P(rOut, b, hh), P(rOut, a, hh)], R);
      F([P(rIn, a, -hh), P(rIn, b, -hh), P(rIn, b, hh), P(rIn, a, hh)], [-R[0], 0, -R[2]]);
      F([P(rIn, a, hh), P(rIn, b, hh), P(rOut, b, hh), P(rOut, a, hh)], [0, 1, 0]);
      F([P(rIn, a, -hh), P(rIn, b, -hh), P(rOut, b, -hh), P(rOut, a, -hh)], [0, -1, 0]);
    }
  });
}
// Toit à deux pans : base en y = 0 (demi-largeur hx, demi-profondeur hz), faîtage de hauteur hy le long de z (pignons à ±z).
export function gable(g, o, [hx, hy, hz], skip = '') {
  solid(g, o, F => {
    F([[-hx, 0, -hz], [-hx, 0, hz], [0, hy, hz], [0, hy, -hz]], [-hy, hx, 0]);
    F([[hx, 0, -hz], [hx, 0, hz], [0, hy, hz], [0, hy, -hz]], [hy, hx, 0]);
    F([[-hx, 0, hz], [hx, 0, hz], [0, hy, hz]], [0, 0, 1]);
    F([[-hx, 0, -hz], [hx, 0, -hz], [0, hy, -hz]], [0, 0, -1]);
    if (!skip.includes('-y')) F([[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz]], [0, -1, 0]);
  });
}
// Panneau mince à deux faces (voile, drapeau, filet), centré en o.at dans le plan xy.
export function panel(g, o, hw, hh) {
  solid(g, o, F => { const q = [[-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0]]; F(q, [0, 0, 1]); F(q.map(p => p.slice()), [0, 0, -1]); });
}
// Ouverture en retrait (porte) sur un mur qui regarde +z (o.yaw le tourne) : o.at = bas de l'ouverture au nu du mur.
// Panneau au nu du mur, deux jambages et un linteau en saillie de depth : l'ouverture paraît en retrait de depth (28 triangles).
export function opening(g, o, w, h, {depth = .12, frame = .1, frameMat = 2, fillMat = 5} = {}) {
  const T = xform({at: o.at, yaw: o.yaw}), part = o.part ?? 0, yaw = o.yaw || 0;
  solid(g, {at: o.at, yaw, mat: fillMat, part}, F => F([[-w / 2, 0, .008], [w / 2, 0, .008], [w / 2, h, .008], [-w / 2, h, .008]], [0, 0, 1]));
  for (const s of [-1, 1]) box(g, {at: T.p([s * (w + frame) / 2, (h + frame) / 2, depth / 2]), yaw, mat: frameMat, part}, [frame / 2, (h + frame) / 2, depth / 2], '-z-y');
  box(g, {at: T.p([0, h + frame / 2, depth / 2]), yaw, mat: frameMat, part}, [w / 2, frame / 2, depth / 2], '-z');
}
// Fenêtre légère : vitre au nu du mur et appui en saillie (12 triangles) ; o.at = centre de la vitre.
export function pane(g, o, w, h, {mat = 4, frameMat = 2} = {}) {
  const T = xform({at: o.at, yaw: o.yaw}), yaw = o.yaw || 0;
  solid(g, {at: o.at, yaw, mat}, F => F([[-w / 2, -h / 2, .008], [w / 2, -h / 2, .008], [w / 2, h / 2, .008], [-w / 2, h / 2, .008]], [0, 0, 1]));
  box(g, {at: T.p([0, -h / 2 - .045, .05]), yaw, mat: frameMat}, [w / 2 + .07, .045, .05], '-z');
}
// Directions de la demi-sphère (Fibonacci, 16 rayons), comme l'occlusion des maquettes du LOT 2.
const HEMI = (() => { const d = []; for (let i = 0; i < 16; i++){ const z = 1 - (i + .5) / 16, r = Math.sqrt(1 - z * z), a = i * 2.399963; d.push([Math.cos(a) * r, Math.sin(a) * r, z]); } return d; })();
function rayBox(o, d, b, maxT) {
  let t0 = 1e-4, t1 = maxT;
  for (let k = 0; k < 3; k++){
    const inv = 1 / (d[k] || 1e-12); let ta = (b[k] - o[k]) * inv, tb = (b[k + 3] - o[k]) * inv;
    if (ta > tb){ const t = ta; ta = tb; tb = t; }
    if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return maxT;
  }
  return t0;
}
// Occlusion ambiante par sommet : 16 rayons contre les boîtes des autres pièces (et le sol y = 0 si ground), bornée à [min, 1].
export function bakeAO(g, {length = 1.2, ground = true, min = AO_MIN} = {}) {
  const n = g.pos.length / 3, ao = new Float32Array(n), near = [];
  for (let i = 0; i < n; i++){
    const N = [g.nrm[i * 3], g.nrm[i * 3 + 1], g.nrm[i * 3 + 2]], O = [0, 1, 2].map(k => g.pos[i * 3 + k] + N[k] * .012), self = g.piece[i];
    const t = Math.abs(N[1]) < .9 ? [N[2], 0, -N[0]] : [1, 0, 0], tl = Math.hypot(...t) || 1; t[0] /= tl; t[1] /= tl; t[2] /= tl;
    const b = [N[1] * t[2] - N[2] * t[1], N[2] * t[0] - N[0] * t[2], N[0] * t[1] - N[1] * t[0]];
    near.length = 0;
    g.boxes.forEach((B, k) => { if (k === self || !g.occl[k]) return;
      const dx = Math.max(B[0] - O[0], 0, O[0] - B[3]), dy = Math.max(B[1] - O[1], 0, O[1] - B[4]), dz = Math.max(B[2] - O[2], 0, O[2] - B[5]);
      if (dx * dx + dy * dy + dz * dz < length * length) near.push(B); });
    let occ = 0;
    for (const h of HEMI){
      const d = [0, 1, 2].map(k => t[k] * h[0] + b[k] * h[1] + N[k] * h[2]);
      let hit = length;
      if (ground && d[1] < 0 && O[1] >= 0) hit = Math.min(hit, -O[1] / d[1]);
      for (const B of near) hit = rayBox(O, d, B, hit);
      if (hit < length) occ += 1 - hit / length;
    }
    ao[i] = Math.max(min, Math.min(1, 1 - 1.1 * occ / HEMI.length));
  }
  return ao;
}
// Fin d'une maquette : interface standard (occlusion cuite), pivots facultatifs [[x, y, z, axe], …] des organes 1 à 3
// puis des moyeux 1 à 5 ; hubIds seulement si un moyeu sert.
export function finish(g, {ao = {}, pivots = null} = {}) {
  if (g.pos.length / 3 > 65535) throw RangeError('maquette trop grande pour des indices 16 bits');
  const m = {positions: new Float32Array(g.pos), normals: new Float32Array(g.nrm), ao: bakeAO(g, ao), partIds: Uint8Array.from(g.part),
    materialIds: Uint8Array.from(g.mat), indices: Uint16Array.from(g.idx), triCount: g.idx.length / 3};
  if (pivots) m.pivots = pivots;
  if (g.hub.some(h => h > 0)) m.hubIds = Uint8Array.from(g.hub);
  return m;
}
// Assemblage de maquettes à l'interface standard : sommets concaténés, indices recalés.
export function mergeGeometries(list) {
  const nv = list.reduce((a, m) => a + m.positions.length / 3, 0), ni = list.reduce((a, m) => a + m.indices.length, 0);
  if (nv > 65535) throw RangeError('assemblage trop grand pour des indices 16 bits');
  const out = {positions: new Float32Array(nv * 3), normals: new Float32Array(nv * 3), ao: new Float32Array(nv), partIds: new Uint8Array(nv),
    materialIds: new Uint8Array(nv), indices: new Uint16Array(ni), triCount: ni / 3};
  if (list.some(m => m.hubIds)) out.hubIds = new Uint8Array(nv);
  let v = 0, k = 0;
  for (const m of list){
    out.positions.set(m.positions, v * 3); out.normals.set(m.normals, v * 3); out.ao.set(m.ao, v); out.partIds.set(m.partIds, v); out.materialIds.set(m.materialIds, v);
    if (m.hubIds) out.hubIds.set(m.hubIds, v);
    for (let i = 0; i < m.indices.length; i++) out.indices[k + i] = m.indices[i] + v;
    v += m.positions.length / 3; k += m.indices.length;
  }
  return out;
}
// Contrôle : triangles dont l'ordre contredit la normale stockée, triangles dégénérés, plage d'occlusion.
export function auditGeometry(m) {
  const P = m.positions, N = m.normals, I = m.indices;
  let reversed = 0, degenerate = 0, aoMin = 1, aoMax = 0;
  for (let t = 0; t < I.length; t += 3){
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0];
    if (Math.hypot(x, y, z) < 1e-9){ degenerate++; continue; }
    if (x * N[a] + y * N[a + 1] + z * N[a + 2] <= 0) reversed++;
  }
  for (const q of m.ao){ if (q < aoMin) aoMin = q; if (q > aoMax) aoMax = q; }
  return {reversed, degenerate, aoMin, aoMax, triCount: m.triCount};
}
