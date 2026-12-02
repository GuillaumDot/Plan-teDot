import {
  addBeveledBox, addCylinder, addPrismRing, addRecessedWindow, mergeGeometries
} from "./geo-primitives.mjs";

export const FLEET_MATERIALS = Object.freeze({
  hull: 0, metal: 1, glass: 2, ember: 3, tank: 4, crystal: 5, trim: 6
});

export const BLITZ_CYCLE_SECONDS = 60;

// Pivots locaux XYZ par partId pour uniform3fv. Bascule sur X pour les nacelles.
// Rotation de l’organe 3 sur Y, ou sur Z pour la bouche du collecteur.
export const FLEET_PIVOTS = Object.freeze({
  navetteFoyer: Object.freeze([0,0,0, 0,0.82,-0.5, 0,1.66,-1.05, 0,2.38,-1.05]),
  collecteurLourd: Object.freeze([0,0,0, 0,0.78,-1.65, 0,1.76,-0.45, 0,0.96,3.04]),
  escorteurBlitz60s: Object.freeze([0,0,0, 0,0.74,-1.65, 0,1.1,-0.35, 0,1.15,1.28]),
  citadelleAnneau: Object.freeze([0,0,0, 0,1.18,0, 0,2.32,0, 0,3.24,0])
});

function palette(overrides) {
  const materials = Object.assign({}, FLEET_MATERIALS, overrides);
  for (const key of Object.keys(FLEET_MATERIALS)) {
    const id = materials[key];
    if (!Number.isInteger(id) || id < 0 || id > 255) throw new RangeError(key);
  }
  return materials;
}

const SECTION = [[1,0], [0.62,1], [-0.62,1], [-1,0], [-0.62,-1], [0.62,-1]];

// Stations de poupe à proue : [z, échelle, centreY, centreX].
function hull(stations, halfWidth, halfHeight, partId, material, deck = material) {
  const rings = stations.map(([z, scale, y, x = 0]) =>
    SECTION.map(([u, v]) => [x + u * halfWidth * scale, y + v * halfHeight * scale, z]));
  const spans = rings.length - 1;
  const vertices = 12 + 24 * spans, triCount = 8 + 12 * spans;
  const positions = new Float32Array(3 * vertices), normals = new Float32Array(3 * vertices);
  const ao = new Float32Array(vertices), materialIds = new Uint8Array(vertices);
  const partIds = new Uint8Array(vertices).fill(partId), indices = new Uint16Array(3 * triCount);
  let vertex = 0, index = 0;

  function face(points, id, exposure) {
    const first = vertex;
    for (const point of points) positions.set(point, 3 * vertex++);
    const a = 3 * first;
    const ux = positions[a + 3] - positions[a], vx = positions[a + 6] - positions[a];
    const uy = positions[a + 4] - positions[a + 1], vy = positions[a + 7] - positions[a + 1];
    const uz = positions[a + 5] - positions[a + 2], vz = positions[a + 8] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (!(length > 0)) throw new RangeError("Section dégénérée");
    const normal = [nx / length, ny / length, nz / length];
    for (let v = first; v < vertex; v++) normals.set(normal, 3 * v);
    materialIds.fill(id, first, vertex);
    ao.fill(exposure, first, vertex);
    for (let v = first + 1; v + 1 < vertex; v++) {
      indices[index++] = first;
      indices[index++] = v;
      indices[index++] = v + 1;
    }
  }

  face(rings[0].slice().reverse(), material, 0.53);
  face(rings[spans], material, 0.84);
  const shade = [0.85, 1, 0.85, 0.52, 0.38, 0.52];
  for (let s = 0; s < spans; s++) {
    const back = rings[s], front = rings[s + 1];
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      face([back[i], back[j], front[j], front[i]], i === 1 ? deck : material, shade[i]);
    }
  }
  return { positions, normals, ao, partIds, materialIds, indices, triCount };
}

function airlock(parts, y, z, width, depth, m) {
  const height = 1.71, bevel = 0.08, frame = 0.10;
  parts.push(
    addBeveledBox({ y, z, width, height, depth, bevel, openFront: true, materialId: m.hull }),
    addRecessedWindow({ y, z: z + depth / 2, width: width - 2 * bevel, height: height - 2 * bevel,
      frame, depth: 0.12, materialId: m.trim, paneMaterialId: m.glass })
  );
}

function nacelles(parts, pivots, offset, radius, length, segments, lip, m) {
  const y = pivots[4], z = pivots[5], rx = Math.PI / 2;
  for (const x of [-offset, offset]) {
    parts.push(addCylinder({ x, y, z, rx, segments, partId: 1, radius,
      height: length, ao: 0.84, materialId: m.metal }));
    if (lip) {
      parts.push(addPrismRing({ x, y, z: z - length / 2 - 0.06, rx, segments, partId: 1, height: 0.22,
        outerRadius: radius * 1.1, innerRadius: radius * 0.69, materialId: m.trim }));
    }
  }
}

export function createNavetteFoyer(overrides) {
  const m = palette(overrides);
  const parts = [hull([[-2.35,0.52,0.79], [-1.4,1,0.82], [1.12,1,0.84], [2.4,0.22,0.94]],
    1.18, 0.46, 0, m.hull)];
  airlock(parts, 2.02, 0.74, 1.38, 1.42, m);
  nacelles(parts, FLEET_PIVOTS.navetteFoyer, 1.31, 0.46, 1.68, 5, true, m);
  parts.push(
    addCylinder({ y: 1.66, z: -1.05, radius: 0.74, height: 1.12, segments: 6,
      partId: 2, materialId: m.ember }),
    addCylinder({ y: 2.38, z: -1.05, radius: 0.48, height: 0.36, segments: 5,
      partId: 3, materialId: m.trim })
  );
  return mergeGeometries(parts);
}

export function createCollecteurLourd(overrides) {
  const m = palette(overrides);
  const parts = [
    hull([[-3.14,0.64,0.92], [-1.35,1,0.94], [2.97,0.87,0.96]], 1.50, 0.58, 0, m.hull),
    hull([[0.55,0.72,1.74], [1.18,1,1.93], [2.57,0.46,1.65]], 0.79, 0.65, 0, m.glass, m.hull),
    addBeveledBox({ y: 1.24, z: -0.46, width: 3.62, height: 0.32, depth: 1.3,
      bevel: 0, materialId: m.metal })
  ];
  for (const x of [-1.34, 1.34]) {
    parts.push(hull([[-2.91,0.51,1.76,x], [-2.32,1,1.76,x], [1.32,1,1.76,x], [1.97,0.51,1.76,x]],
      0.77, 0.77, 2, m.tank, m.trim));
  }
  nacelles(parts, FLEET_PIVOTS.collecteurLourd, 1.60, 0.52, 2.12, 5, false, m);
  parts.push(addPrismRing({ y: 0.96, z: 3.04, rx: Math.PI / 2, outerRadius: 1.13,
    innerRadius: 0.71, height: 0.62, segments: 7, partId: 3, materialId: m.metal }));
  return mergeGeometries(parts);
}

export function createEscorteurBlitz60s(overrides) {
  const m = palette(overrides);
  const parts = [hull([[-2.92,0.41,0.7], [-1.87,1,0.76], [0.8,0.82,0.86], [3.58,0.09,0.77]],
    0.89, 0.39, 0, m.hull, m.glass)];
  for (const side of [-1, 1]) {
    parts.push(hull([[-2.65,0.19,0.83,2.47 * side], [-1.58,1,0.73,1.65 * side],
      [0.92,0.24,0.80,0.62 * side]], 1.09, 0.16, 0, m.metal, m.hull));
  }
  nacelles(parts, FLEET_PIVOTS.escorteurBlitz60s, 1.82, 0.33, 1.88, 4, true, m);
  parts.push(
    hull([[-1.42,0.13,1.15], [-0.35,1,1.35], [0.72,0.12,1.18]], 0.44, 0.49, 2, m.crystal),
    addCylinder({ y: 1.15, z: 1.28, radius: 0.3, height: 0.32, segments: 5,
      partId: 3, materialId: m.trim }),
    addBeveledBox({ y: 1.36, z: 1.28, width: 0.89, height: 0.14, depth: 0.18,
      bevel: 0, partId: 3, materialId: m.crystal })
  );
  return mergeGeometries(parts);
}

export function createCitadelleAnneau(overrides) {
  const m = palette(overrides);
  const parts = [
    addPrismRing({ y: 1.52, outerRadius: 6.15, innerRadius: 4.12, height: 1.12,
      segments: 16, materialId: m.hull }),
    addBeveledBox({ y: 1.52, width: 9.16, height: 0.48, depth: 0.64,
      bevel: 0, materialId: m.metal }),
    hull([[-0.94,0.32,2.10], [0,1,2.32], [0.94,0.32,2.10]], 0.75, 0.84, 2, m.crystal),
    addPrismRing({ y: 3.24, rx: Math.PI / 2, outerRadius: 1.66, innerRadius: 1.28,
      height: 0.30, segments: 8, partId: 3, materialId: m.trim })
  ];
  for (const [x, z] of [[-5.06,0], [5.06,0], [0,-5.06]]) {
    parts.push(
      addCylinder({ x, y: 1.86, z, radius: 0.91, height: 2 * 1.9, segments: 6, materialId: m.hull }),
      addCylinder({ x, y: 3.84, z, radius: 1.07, height: 0.26, segments: 6, materialId: m.trim })
    );
  }
  airlock(parts, 2.86, 5.09, 1.98, 1.64, m);
  nacelles(parts, FLEET_PIVOTS.citadelleAnneau, 5.96, 0.59, 2.28, 6, false, m);
  return mergeGeometries(parts);
}
