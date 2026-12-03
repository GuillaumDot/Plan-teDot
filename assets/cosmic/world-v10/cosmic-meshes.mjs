// Pack cosmique · LOT 2 (Claude, 02/12/2026) : maillages procéduraux de la tranche verticale (dessins originaux).
// Pur calcul : aucun DOM, aucun GL. Unité = u (un adulte mesure 1 u ; porte 1,35 u ; étage 1,9 u ; caisse 0,42 u ; roue 0,75 u).
// Volumes francs à arêtes chanfreinées, normales par face, occlusion ambiante cuite dans chaque sommet (rayons contre les volumes
// de l'objet et le sol). Repère du maillage : +y en haut, +z vers l'avant (porte, visage, capot), pied au sol en y = 0.
import {PART} from './cosmic-contracts.mjs';
// Sommet de 20 octets : position float32 ×3, normale int8 ×3 (+1 octet libre), infos uint8 ×4 = matériau, occlusion, organe, réserve.
export const VERTEX_BYTES = 20;
export const MAT = Object.freeze({STONE: 0, PLASTER: 1, TIMBER: 2, ROOF: 3, GLASS: 4, DOOR: 5, METAL: 6, LAMP: 7, SKIN: 8, CLOTH_TOP: 9,
  CLOTH_BOTTOM: 10, HAIR: 11, PAINT: 12, RUBBER: 13, EXHAUST: 14, CRATE: 15, BRICK: 16, SHOE: 17, HEADLIGHT: 18});
export const MESH_KIND = Object.freeze({HOUSE: 0, HUMAN: 1, VEHICLE: 2});
// Budgets (triangles) de la tranche : maison, habitant, véhicule.
export const MESH_BUDGET = Object.freeze([4200, 700, 1800]);
function builder() {
  const pos = [], nrm = [], info = [], idx = [], boxes = [], owner = [];
  const B = {pos, nrm, info, idx, boxes, owner, cur: -1, poly};
  const vert = (p, n, mat, part) => { pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); info.push(mat, 255, part, 0); owner.push(B.cur); return pos.length / 3 - 1; };
  // Toutes les faces sont orientées d'après leur normale (sens direct vu de l'extérieur) : aucun biseau ni coin éliminé par le tri des faces.
  function poly(points, n, mat, part) {
    let gx = 0, gy = 0, gz = 0;   // normale de Newell du contour
    for (let i = 0; i < points.length; i++){ const p = points[i], q = points[(i + 1) % points.length];
      gx += (p[1] - q[1]) * (p[2] + q[2]); gy += (p[2] - q[2]) * (p[0] + q[0]); gz += (p[0] - q[0]) * (p[1] + q[1]); }
    const pts = gx * n[0] + gy * n[1] + gz * n[2] < 0 ? points.slice().reverse() : points;
    const b = vert(pts[0], n, mat, part); let prev = vert(pts[1], n, mat, part);
    for (let i = 2; i < pts.length; i++){ const c = vert(pts[i], n, mat, part); idx.push(b, prev, c); prev = c; }
  }
  // Face découpée en nu × nv cellules (les grandes faces reçoivent ainsi une occlusion qui varie sur leur surface).
  B.grid = (at, nu, nv, n, mat, part) => {
    const base = pos.length / 3, p0 = at(0, 0), pu = at(1, 0), pv = at(0, 1);
    const du = [pu[0] - p0[0], pu[1] - p0[1], pu[2] - p0[2]], dv = [pv[0] - p0[0], pv[1] - p0[1], pv[2] - p0[2]];
    const flip = (du[1] * dv[2] - du[2] * dv[1]) * n[0] + (du[2] * dv[0] - du[0] * dv[2]) * n[1] + (du[0] * dv[1] - du[1] * dv[0]) * n[2] < 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) vert(at(i / nu, j / nv), n, mat, part);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++){
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1;
      if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
    }
  };
  return B;
}
const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const mulM = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
const ID = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);
const rotX = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; };   // colonnes : images des axes x, y, z
const rotY = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
// Boîte chanfreinée : 6 faces, 12 biseaux, 8 coins (polyèdre convexe à normales franches). chamfer = 0 : boîte simple.
const NO_OPT = Object.freeze({});
// opt.grid : taille maximale d'une cellule (u) ; opt.skip : faces cachées à omettre, ex. '-y+y'.
function box(B, center, half, mat, part, chamfer = 0, rot = ID, occluder = true, opt = NO_OPT) {
  const [hx, hy, hz] = half, c = Math.max(0, Math.min(chamfer, hx * .45, hy * .45, hz * .45));
  const grid = opt.grid || Infinity, skip = opt.skip || '';
  const P = (x, y, z) => { const r = mulM(rot, [x, y, z]); return [center[0] + r[0], center[1] + r[1], center[2] + r[2]]; };
  const Nn = v => norm3(mulM(rot, v));
  const h = [hx, hy, hz], ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const cells = len => Math.max(1, Math.ceil(len / grid));
  B.cur = occluder ? B.boxes.length : -1;
  for (let a = 0; a < 3; a++) for (const s of [1, -1]){
    if (skip.includes((s > 0 ? '+' : '-') + 'xyz'[a])) continue;
    const u = (a + 1) % 3, v = (a + 2) % 3, eu = h[u] - c, ev = h[v] - c;
    B.grid((fu, fv) => { const p = [0, 0, 0]; p[a] = s * h[a]; p[u] = -eu + 2 * eu * fu; p[v] = -ev + 2 * ev * fv; return P(...p); },
      cells(2 * eu), cells(2 * ev), Nn(ax[a].map(x => x * s)), mat, part);
  }
  if (c > 0){
    for (let a = 0; a < 3; a++){
      const u = (a + 1) % 3, v = (a + 2) % 3;   // biseau le long de l'axe a, entre les faces u et v
      for (const su of [1, -1]) for (const sv of [1, -1]){
        const p0 = [0, 0, 0], p1 = [0, 0, 0], p2 = [0, 0, 0], p3 = [0, 0, 0];
        p0[a] = -(h[a] - c); p0[u] = su * h[u]; p0[v] = sv * (h[v] - c);
        p1[a] = h[a] - c; p1[u] = su * h[u]; p1[v] = sv * (h[v] - c);
        p2[a] = h[a] - c; p2[u] = su * (h[u] - c); p2[v] = sv * h[v];
        p3[a] = -(h[a] - c); p3[u] = su * (h[u] - c); p3[v] = sv * h[v];
        const n = [0, 0, 0]; n[u] = su; n[v] = sv;
        const ea = h[a] - c;
        // Biseau : bande le long de l'axe a, de la face u (fv = 0) à la face v (fv = 1).
        B.grid((fa, fv) => { const p = [0, 0, 0]; p[a] = -ea + 2 * ea * fa; p[u] = su * (h[u] - c * fv); p[v] = sv * (h[v] - c * (1 - fv)); return P(...p); },
          cells(2 * ea), 1, Nn(n), mat, part);
      }
    }
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]){
      const q = [[sx * hx, sy * (hy - c), sz * (hz - c)], [sx * (hx - c), sy * hy, sz * (hz - c)], [sx * (hx - c), sy * (hy - c), sz * hz]];
      B.poly(q.map(p => P(...p)), Nn([sx, sy, sz]), mat, part);
    }
  }
  // Volume orienté (centre, rotation, demi-tailles) pour la cuisson de l'occlusion ; ses propres sommets ne s'en occultent pas.
  if (occluder) B.boxes.push({c: center.slice(), r: rot.slice(), h: [hx, hy, hz]});
  B.cur = -1;
}
// Prisme à n pans (roues, tonneau, poteau, échappement) ; axis = 'x' ou 'y'.
function prism(B, center, radius, length, sides, axis, mat, part, capMat = mat) {
  const ring = (t) => { const pts = []; for (let i = 0; i < sides; i++){ const a = 2 * Math.PI * i / sides, c = Math.cos(a) * radius, s = Math.sin(a) * radius;
    pts.push(axis === 'x' ? [center[0] + t, center[1] + c, center[2] + s] : [center[0] + c, center[1] + t, center[2] + s]); } return pts; };
  const lo = ring(-length / 2), hi = ring(length / 2);
  B.cur = B.boxes.length;
  for (let i = 0; i < sides; i++){
    const j = (i + 1) % sides, a = 2 * Math.PI * (i + .5) / sides, n = axis === 'x' ? [0, Math.cos(a), Math.sin(a)] : [Math.cos(a), 0, Math.sin(a)];
    B.poly([lo[i], lo[j], hi[j], hi[i]], n, mat, part);
  }
  B.poly(hi.slice(), axis === 'x' ? [1, 0, 0] : [0, 1, 0], capMat, part);
  B.poly(lo.slice().reverse(), axis === 'x' ? [-1, 0, 0] : [0, -1, 0], capMat, part);
  const r = radius * Math.cos(Math.PI / sides), l = length / 2;   // boîte inscrite : pas de faux contact sur les pans
  B.boxes.push({c: center.slice(), r: ID, h: axis === 'x' ? [l, r, r] : [r, l, r]});
  B.cur = -1;
}
// Fenêtre en retrait : vitre (émissive la nuit) un peu derrière un cadre en saillie et un appui ; face = +z, +x ou -x.
function windowAt(B, x, y, z, w, h, facing = 'z+') {
  const r = facing === 'z+' ? ID : facing === 'z-' ? rotY(Math.PI) : facing === 'x+' ? rotY(Math.PI / 2) : rotY(-Math.PI / 2);
  const at = (lx, ly, lz) => { const p = mulM(r, [lx, ly, lz]); return [x + p[0], y + p[1], z + p[2]]; };
  box(B, at(0, 0, .015), [w, h, .02], MAT.GLASS, PART.BODY, 0, r, false);
  box(B, at(0, h + .05, .06), [w + .08, .05, .065], MAT.TIMBER, PART.BODY, .015, r, false);
  box(B, at(0, -h - .06, .09), [w + .12, .06, .1], MAT.TIMBER, PART.BODY, .015, r, false);
  for (const s of [-1, 1]) box(B, at(s * (w + .04), 0, .06), [.045, h, .065], MAT.TIMBER, PART.BODY, 0, r, false);
  box(B, at(0, 0, .04), [.02, h, .03], MAT.TIMBER, PART.BODY, 0, r, false);   // meneau
}
// Maison à 3 strates : socle ancré dans la pente (descend 0,6 u sous le sol), murs à ouvertures en retrait, toit débordant et objets.
export const HOUSE_LAMP = Object.freeze([1.05, 2.02, 2.62]);   // lanterne près de la porte (repère du maillage)
function buildHouse() {
  const B = builder();
  box(B, [0, -.15, 0], [2.45, .45, 2.05], MAT.STONE, PART.BODY, .07, ID, true, {grid: .7, skip: '-y'});                      // strate 1 : socle
  box(B, [0, .06, 2.3], [.6, .09, .28], MAT.STONE, PART.BODY, .03);                         // marche
  box(B, [0, 2.2, 0], [2.3, 1.9, 1.9], MAT.PLASTER, PART.BODY, .06, ID, true, {grid: .55, skip: '-y+y'});                       // strate 2 : murs (2 étages de 1,9 u)
  box(B, [0, 2.2, 0], [2.36, .07, 1.96], MAT.TIMBER, PART.BODY, .02, ID, false);           // bandeau d'étage
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(B, [sx * 2.31, 2.2, sz * 1.91], [.1, 1.9, .1], MAT.TIMBER, PART.BODY, .02, ID, false);
  // Porte (1,35 u) en retrait dans son cadre, auvent.
  box(B, [0, .3 + .675, 1.9], [.43, .675, .05], MAT.DOOR, PART.BODY, .015, ID, false);
  box(B, [0, 1.72, 1.98], [.56, .07, .09], MAT.TIMBER, PART.BODY, .02, ID, false);
  for (const s of [-1, 1]) box(B, [s * .5, .98, 1.98], [.06, .68, .09], MAT.TIMBER, PART.BODY, .015, ID, false);
  box(B, [0, 1.98, 2.25], [.75, .05, .36], MAT.ROOF, PART.EXHAUST, .02, rotX(-.28), true);
  // Fenêtres : rez-de-chaussée, étage, côtés, arrière.
  for (const x of [-1.45, 1.45]) windowAt(B, x, 1.2, 1.9, .34, .4);
  for (const x of [-1.45, 0, 1.45]) windowAt(B, x, 3.1, 1.9, .34, .42);
  for (const s of [-1, 1]) for (const y of [1.2, 3.1]) windowAt(B, s * 2.3, y, .2, .32, .4, s > 0 ? 'x+' : 'x-');
  for (const x of [-1.1, 1.1]) windowAt(B, x, 3.1, -1.9, .32, .4, 'z-');
  // Strate 3 : toit à deux pans (35°) débordant de 0,45 u, pignons, faîtage, cheminée.
  const pitch = 35 * Math.PI / 180, span = 1.9 + .45, rise = span * Math.tan(pitch), slab = span / Math.cos(pitch);
  for (const s of [1, -1]){
    const r = rotX(s * pitch);
    box(B, [0, 4.02 + rise / 2 + .07, s * span / 2], [2.78, .075, slab / 2], MAT.ROOF, PART.EXHAUST, .03, r, true, {grid: .7});
  }
  for (const sx of [1, -1]){
    const tri = [[sx * 2.3, 4.1, 1.9], [sx * 2.3, 4.1, -1.9], [sx * 2.3, 4.1 + 1.9 * Math.tan(pitch), 0]];
    if (sx < 0) tri.reverse();
    B.poly(tri, [sx, 0, 0], MAT.PLASTER, PART.BODY);
  }
  box(B, [0, 4.02 + rise + .1, 0], [2.84, .08, .1], MAT.TIMBER, PART.EXHAUST, .02, ID, false);
  box(B, [1.25, 5.25, -.75], [.27, .95, .27], MAT.BRICK, PART.EXHAUST, .03, ID, true, {grid: .5, skip: '-y'});
  box(B, [1.25, 6.22, -.75], [.33, .05, .33], MAT.STONE, PART.EXHAUST, .015, ID, false);
  // Objets : lanterne, caisses, tonneau, banc.
  prism(B, [HOUSE_LAMP[0], 1.0, HOUSE_LAMP[2]], .045, 2.0, 6, 'y', MAT.METAL, PART.TURRET);
  box(B, [HOUSE_LAMP[0], HOUSE_LAMP[1], HOUSE_LAMP[2]], [.11, .15, .11], MAT.LAMP, PART.TURRET, .02, ID, false);
  box(B, [HOUSE_LAMP[0], HOUSE_LAMP[1] + .18, HOUSE_LAMP[2]], [.15, .03, .15], MAT.METAL, PART.TURRET, .01, ID, false);
  box(B, [-1.95, .21, 2.45], [.21, .21, .21], MAT.CRATE, PART.TURRET, .025);
  box(B, [-1.5, .21, 2.6], [.21, .21, .21], MAT.CRATE, PART.TURRET, .025, rotY(.4));
  box(B, [-1.85, .62, 2.48], [.19, .2, .19], MAT.CRATE, PART.TURRET, .025, rotY(.2));
  prism(B, [-2.6, .3, 1.35], .23, .6, 10, 'y', MAT.CRATE, PART.TURRET, MAT.TIMBER);
  box(B, [-.95, .42, 2.32], [.5, .04, .15], MAT.TIMBER, PART.TURRET, .015);
  for (const s of [-1, 1]) box(B, [-.95 + s * .4, .2, 2.32], [.04, .2, .12], MAT.TIMBER, PART.TURRET, 0, ID, false);
  return finish(B, {length: 2.2, ground: true});
}
// Habitant (adulte 1 u ; l'enfant est la même silhouette à l'échelle 0,62 de l'instance).
function buildHuman() {
  const B = builder();
  for (const s of [-1, 1]){
    box(B, [s * .066, .245, 0], [.056, .225, .066], MAT.CLOTH_BOTTOM, PART.WHEELS, .015, ID, true, {grid: .12, skip: '+y-y'});   // jambes
    box(B, [s * .066, .026, .025], [.062, .026, .092], MAT.SHOE, PART.WHEELS, .01);
    box(B, [s * .185, .635, 0], [.042, .165, .048], MAT.CLOTH_TOP, PART.BODY, .012);       // bras
    box(B, [s * .185, .445, .005], [.034, .035, .036], MAT.SKIN, PART.BODY, .01, ID, false); // mains
  }
  box(B, [0, .64, 0], [.142, .175, .088], MAT.CLOTH_TOP, PART.BODY, .03, ID, true, {grid: .12});                  // torse
  box(B, [0, .825, 0], [.036, .022, .036], MAT.SKIN, PART.BODY, 0, ID, false);              // cou
  box(B, [0, .915, .005], [.076, .086, .081], MAT.SKIN, PART.BODY, .025);                   // tête
  box(B, [0, .99, -.012], [.082, .036, .084], MAT.HAIR, PART.EXHAUST, .018);                 // cheveux
  return finish(B, {length: .35, ground: true});
}
// Véhicule « porte-convoi » à 4 organes : châssis (BODY), roues (WHEELS), échappement (EXHAUST), mât capteur tournant (TURRET).
export const VEHICLE_PIVOT = Object.freeze([0, 1.43, .45]);
function buildVehicle() {
  const B = builder();
  box(B, [0, .56, 0], [.76, .18, 1.55], MAT.PAINT, PART.BODY, .06, ID, true, {grid: .45});
  box(B, [0, 1.08, .52], [.68, .34, .62], MAT.PAINT, PART.BODY, .07, ID, true, {grid: .4, skip: '-y'});
  box(B, [0, 1.12, 1.15], [.6, .22, .03], MAT.GLASS, PART.BODY, 0, ID, false);
  for (const s of [-1, 1]) box(B, [s * .69, 1.12, .52], [.02, .2, .45], MAT.GLASS, PART.BODY, 0, ID, false);
  for (const s of [-1, 1]) box(B, [s * .7, .88, -.78], [.05, .14, .72], MAT.METAL, PART.BODY, .015);
  box(B, [0, .88, -1.48], [.7, .14, .05], MAT.METAL, PART.BODY, .015);
  box(B, [0, 1.0, -.82], [.32, .26, .36], MAT.CRATE, PART.BODY, .03);
  box(B, [0, .5, 1.6], [.7, .1, .06], MAT.METAL, PART.BODY, .02);                             // pare-chocs
  for (const s of [-1, 1]) box(B, [s * .5, .64, 1.56], [.11, .06, .025], MAT.HEADLIGHT, PART.BODY, .01, ID, false);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]){
    prism(B, [sx * .84, .375, sz * 1.02], .375, .3, 12, 'x', MAT.RUBBER, PART.WHEELS, MAT.RUBBER);
    prism(B, [sx * .9, .375, sz * 1.02], .16, .3, 8, 'x', MAT.METAL, PART.WHEELS);
  }
  prism(B, [.56, 1.1, -1.38], .07, 1.0, 8, 'y', MAT.EXHAUST, PART.EXHAUST);
  prism(B, [VEHICLE_PIVOT[0], VEHICLE_PIVOT[1] + .07, VEHICLE_PIVOT[2]], .22, .14, 10, 'y', MAT.METAL, PART.TURRET);
  box(B, [VEHICLE_PIVOT[0], VEHICLE_PIVOT[1] + .38, VEHICLE_PIVOT[2]], [.04, .25, .04], MAT.METAL, PART.TURRET, 0);
  box(B, [VEHICLE_PIVOT[0], VEHICLE_PIVOT[1] + .66, VEHICLE_PIVOT[2] + .03], [.3, .12, .045], MAT.PAINT, PART.TURRET, .02);
  box(B, [VEHICLE_PIVOT[0], VEHICLE_PIVOT[1] + .66, VEHICLE_PIVOT[2] + .08], [.08, .05, .02], MAT.HEADLIGHT, PART.TURRET, 0, ID, false);
  return finish(B, {length: .9, ground: true});
}
// Directions fixes de la demi-sphère (Fibonacci, 16 rayons), tirées vers la normale à la cuisson.
const HEMI = (() => { const d = new Float64Array(48); for (let i = 0; i < 16; i++){ const z = 1 - (i + .5) / 16, r = Math.sqrt(1 - z * z), a = i * 2.399963;
  d[i * 3] = Math.cos(a) * r; d[i * 3 + 1] = Math.sin(a) * r; d[i * 3 + 2] = z; } return d; })();
// Distance d'entrée du rayon dans le volume orienté b (ou maxT s'il le manque) ; la transposée de la rotation ramène au repère local.
function rayBox(ox, oy, oz, dx, dy, dz, b, maxT) {
  const r = b.r, qx = ox - b.c[0], qy = oy - b.c[1], qz = oz - b.c[2];
  let t0 = 1e-4, t1 = maxT;
  for (let k = 0; k < 3; k++){
    const lo = r[k * 3] * qx + r[k * 3 + 1] * qy + r[k * 3 + 2] * qz, ld = r[k * 3] * dx + r[k * 3 + 1] * dy + r[k * 3 + 2] * dz;
    const inv = 1 / (ld || 1e-12); let ta = (-b.h[k] - lo) * inv, tb = (b.h[k] - lo) * inv;
    if (ta > tb){ const t = ta; ta = tb; tb = t; }
    if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return maxT;
  }
  return t0;
}
function finish(B, {length = 1, ground = true}) {
  const n = B.pos.length / 3, ao = new Uint8Array(n), boxes = B.boxes, nb = boxes.length;
  const rad = boxes.map(b => Math.hypot(b.h[0], b.h[1], b.h[2])), cand = new Int32Array(nb);
  for (let i = 0; i < n; i++){
    const Nx = B.nrm[i * 3], Ny = B.nrm[i * 3 + 1], Nz = B.nrm[i * 3 + 2];
    const ox = B.pos[i * 3] + Nx * .012, oy = B.pos[i * 3 + 1] + Ny * .012, oz = B.pos[i * 3 + 2] + Nz * .012, self = B.owner[i];
    // Tangentes de la demi-sphère.
    let tx, ty, tz; if (Math.abs(Ny) < .9){ tx = Nz; ty = 0; tz = -Nx; } else { tx = 1; ty = 0; tz = 0; }
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const bx = Ny * tz - Nz * ty, by = Nz * tx - Nx * tz, bz = Nx * ty - Ny * tx;
    let nc = 0;
    for (let k = 0; k < nb; k++){
      if (k === self) continue;
      const b = boxes[k];
      if (Math.hypot(ox - b.c[0], oy - b.c[1], oz - b.c[2]) - rad[k] < length) cand[nc++] = k;
    }
    let occ = 0;
    for (let r = 0; r < HEMI.length; r += 3){
      const hx = HEMI[r], hy = HEMI[r + 1], hz = HEMI[r + 2];
      const dx = tx * hx + bx * hy + Nx * hz, dy = ty * hx + by * hy + Ny * hz, dz = tz * hx + bz * hy + Nz * hz;
      let near = length;
      if (ground && dy < 0 && oy >= 0) near = Math.min(near, -oy / dy);
      for (let q = 0; q < nc; q++) near = rayBox(ox, oy, oz, dx, dy, dz, boxes[cand[q]], near);
      if (near < length) occ += 1 - near / length;   // contact proche = plus sombre ; loin = presque rien
    }
    ao[i] = Math.round(255 * Math.max(.28, 1 - 1.1 * occ / (HEMI.length / 3)));
  }
  const data = new ArrayBuffer(n * VERTEX_BYTES), f = new Float32Array(data), s8 = new Int8Array(data), u8 = new Uint8Array(data);
  for (let i = 0; i < n; i++){
    const o = i * VERTEX_BYTES;
    f[o / 4] = B.pos[i * 3]; f[o / 4 + 1] = B.pos[i * 3 + 1]; f[o / 4 + 2] = B.pos[i * 3 + 2];
    for (let k = 0; k < 3; k++) s8[o + 12 + k] = Math.max(-127, Math.min(127, Math.round(B.nrm[i * 3 + k] * 127)));
    u8[o + 16] = B.info[i * 4]; u8[o + 17] = ao[i]; u8[o + 18] = B.info[i * 4 + 2]; u8[o + 19] = 0;
  }
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++){ const v = B.pos[i * 3 + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  if (n > 65535) throw RangeError('Mesh too large for 16-bit indices');
  return {vertices: data, indices: new Uint16Array(B.idx), vertexCount: n, triangles: B.idx.length / 3, min, max, ao};
}
let cache = null;
// Construits une seule fois (au premier gros plan sous drapeau), puis partagés.
export function sliceMeshes() {
  if (!cache) cache = Object.freeze([buildHouse(), buildHuman(), buildVehicle()]);
  return cache;
}
