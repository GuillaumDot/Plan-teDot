import { mergeGeometries } from "./geo-primitives.mjs";

export const CHARACTER_HEIGHTS = Object.freeze({ adulte: 1, femme: 0.94, enfant: 0.62 });
export const CHARACTER_MATERIALS = Object.freeze({
  suit: 21, armor: 22, boots: 1, collar: 6, visor: 2, helmet: 23, insignia: 3
});

const FRONT = [1, 0, 0, 0];
const VISOR = [1, 1, 0, 0, 0, 0, 0, 1];

// Section horizontale [y, demi-largeur, demi-profondeur, centreX, centreZ].
function section(row, sides) {
  const [y, w, d, x = 0, z = 0] = row;
  const radius = 1 / Math.cos(Math.PI / sides);
  return Array.from({ length: sides }, (_, i) => {
    const a = (2 * i - 1) * Math.PI / sides;
    return [x + w * Math.sin(a) * radius, y, z + d * Math.cos(a) * radius];
  });
}

function facets(faces, partId) {
  const vertices = faces.reduce((sum, f) => sum + f[0].length, 0);
  const triCount = vertices - 2 * faces.length;
  const positions = new Float32Array(3 * vertices), normals = new Float32Array(3 * vertices);
  const ao = new Float32Array(vertices), materialIds = new Uint8Array(vertices);
  const partIds = new Uint8Array(vertices).fill(partId), indices = new Uint16Array(3 * triCount);
  let vertex = 0, index = 0;
  for (const [points, material, exposure] of faces) {
    const first = vertex;
    for (const p of points) positions.set(p, 3 * vertex++);
    const [a,b,c] = points;
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const len = Math.hypot(nx,ny,nz);
    const normal = [nx/len, ny/len, nz/len];
    for (let v = first; v < vertex; v++) normals.set(normal, 3*v);
    ao.fill(exposure, first, vertex);
    materialIds.fill(material, first, vertex);
    for (let v = first+1; v+1 < vertex; v++) {
      indices[index++] = first;
      indices[index++] = v;
      indices[index++] = v+1;
    }
  }
  return { positions, normals, ao, partIds, materialIds, indices, triCount };
}

function block(rows, bands, partId = 0, sides = 4) {
  const rings = rows.map(row => section(row, sides));
  const faces = [[rings[0].slice().reverse(), bands[0][0], 0.42]];
  for (let j = 0; j < bands.length; j++) {
    const [base, accent = base, mask = FRONT] = bands[j];
    for (let i = 0; i < sides; i++) {
      const k = (i+1) % sides;
      faces.push([[rings[j][i], rings[j][k], rings[j+1][k], rings[j+1][i]],
        mask[i] ? accent : base, i === 0 ? 0.96 : 0.83]);
    }
  }
  faces.push([rings[rings.length-1], bands[bands.length-1][0], 1]);
  return facets(faces, partId);
}

function ambientLimb(x, bottom, top, width, material, partId, lean) {
  const ring = section([bottom, width, width, x], 3);
  const tip = [x+lean, top, 0];
  const faces = [[ring.slice().reverse(), material, 0.48]];
  for (let i = 0; i < 3; i++) faces.push([[ring[i], ring[(i+1)%3], tip], material, 0.86]);
  return facets(faces, partId);
}

function ambientBody(low, middle, high, width, depth, base, front, partId) {
  const edge = section([middle,width,depth], 4), faces = [];
  for (let i = 0; i < 4; i++) {
    const j = (i+1)%4;
    faces.push([[edge[j],edge[i],[0,low,0]], base, 0.65],
      [[edge[i],edge[j],[0,high,0]], i === 0 ? front : base, 0.96]);
  }
  return facets(faces, partId);
}

function make(profile, level, strata, overrides) {
  if (!Object.prototype.hasOwnProperty.call(CHARACTER_HEIGHTS, profile)) throw new RangeError("Profil");
  const m = Object.assign({}, CHARACTER_MATERIALS, overrides);
  for (const key of Object.keys(CHARACTER_MATERIALS)) {
    if (!Number.isInteger(m[key]) || m[key] < 0 || m[key] > 255) throw new RangeError(key);
  }
  const parts = [];
  if (level === 0) {
    parts.push(ambientBody(0.33,0.65,0.83,0.128,0.072,m.suit,m.armor,0),
      ambientBody(0.76,0.90,1,0.087,0.082,m.helmet,m.visor,3));
    for (const s of [-1,1]) {
      const id = s < 0 ? 1 : 2;
      parts.push(ambientLimb(s*0.070,0,0.53,0.037,m.boots,id,-s*0.019),
        ambientLimb(s*0.155,0.40,0.73,0.023,m.armor,3-id,-s*0.04));
    }
  } else {
    const hero = level === 2;
    parts.push(block([[0.39,.102,.069],[.51,.100,.072],[.69,.144,.085],[.765,.106,.066]],
      [[m.suit],[m.suit,m.armor],[m.armor,m.collar]]));
    const head = [[.745,.067,.067],[.809,.098,.090],[.931,.105,.097],[1,.074,.070]];
    if (hero) for (const row of head) row[2] = .92 * row[1];
    parts.push(block(head,
      [[m.collar],[m.helmet,m.visor,hero ? VISOR : FRONT],[m.helmet]],3,hero ? 8 : 4));
    for (const s of [-1,1]) {
      const id = s < 0 ? 1 : 2;
      parts.push(block([[0,.048,.077,s*.069,.020],[.142,.044,.053,s*.067,0],
        [.439,.054,.064,s*.059,0]], [[m.boots],[m.suit]],id));
      parts.push(block([[.389,.033,.039,s*.177,.036],[.535,.039,.045,s*.173,.024],
        [.719,.054,.056,s*.143,0]], [[m.boots],[m.armor]],3-id));
    }
    if (hero) {
      if (strata >= 2) parts.push(block([[.50,.075,.038,0,-.078],[.66,.100,.052,0,-.089],
        [.72,.076,.044,0,-.080]],[[m.boots],[m.armor]]));
      if (strata >= 3) parts.push(block([[.634,.062,.060,-.145,0],[.711,.069,.066,-.145,0],
        [.750,.044,.048,-.134,0]],[[m.collar],[m.helmet]],2));
      if (strata >= 4) parts.push(block([[.611,.028,.011,.058,.081],[.650,.028,.011,.058,.084]],
        [[m.insignia]]));
    }
  }
  const mesh = mergeGeometries(parts), h = CHARACTER_HEIGHTS[profile];
  for (let i = 0; i < mesh.positions.length; i++) mesh.positions[i] *= h;
  return mesh;
}

export function createPNJAmbiance(profile = "adulte", materials) { return make(profile,0,0,materials); }
export function createPNJHeroique(profile = "adulte", materials) { return make(profile,1,0,materials); }
export function createHeros(profile = "adulte", strata = 4, materials) {
  if (!Number.isInteger(strata) || strata < 1 || strata > 4) throw new RangeError("Strate 1 à 4");
  return make(profile,2,strata,materials);
}
