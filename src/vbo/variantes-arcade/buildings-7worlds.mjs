import {
  addBeveledBox, addCylinder, addPrismRing, addRecessedWindow, mergeGeometries
} from "./geo-primitives.mjs";

export const BUILDING_WORLDS = Object.freeze([
  "terre", "aquatique", "roche", "volcanique", "glace", "gaz", "spectrale-metallique"
]);

const STOREY = 1.9, DOOR = 1.35, RECESS = 0.12;
const HALF_PI = Math.PI / 2;

function palette(world, overrides) {
  const i = BUILDING_WORLDS.indexOf(world);
  if (i < 0) throw new RangeError("Monde inconnu : " + world);
  const m = Object.assign({ base: 1, wall: 7 + 2 * i, roof: 8 + 2 * i,
    trim: 6, glass: 2, accent: [6, 2, 1, 3, 2, 6, 5][i] }, overrides);
  for (const key of ["base", "wall", "roof", "trim", "glass", "accent"]) {
    if (!Number.isInteger(m[key]) || m[key] < 0 || m[key] > 255) throw new RangeError(key);
  }
  return m;
}

// x, z en plan. y désigne la face inférieure de chaque volume.
function box(x, y, z, width, height, depth, materialId, bevel = 0) {
  return addBeveledBox({ x, y: y + height / 2, z, width, height, depth, bevel, materialId });
}

function drum(x, y, z, radius, height, segments, materialId) {
  return addCylinder({ x, y: y + height / 2, z, radius, height, segments, materialId });
}

function ring(x, y, z, outerRadius, innerRadius, height, segments, materialId, rx = 0, ry = 0) {
  return addPrismRing({ x, y, z, outerRadius, innerRadius, height, segments, materialId, rx, ry });
}

// Diamètres à la base, rapports au sommet et déport horizontal du sommet.
function taper(x, y, z, width, depth, height, sides, topX, id, topZ = topX, dx = 0) {
  const square = sides === 4;
  const g = addCylinder({ radius: square ? Math.SQRT2 : 1, height: 1, segments: sides,
    ry: square ? Math.PI / 4 : 0, materialId: id });
  const p = g.positions, n = g.normals;
  for (let i = 0; i < p.length; i += 3) {
    const top = p[i + 1] > 0;
    p[i] = x + p[i] * width * 0.5 * (top ? topX : 1) + (top ? dx : 0);
    p[i + 1] = top ? y + height : y;
    p[i + 2] = z + p[i + 2] * depth * 0.5 * (top ? topZ : 1);
  }
  for (let i = 0; i < g.indices.length; i += 3) {
    const a = 3 * g.indices[i], b = 3 * g.indices[i + 1], c = 3 * g.indices[i + 2];
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (!(length > 0)) throw new RangeError("Face dégénérée");
    for (let k = i; k < i + 3; k++) {
      const j = 3 * g.indices[k];
      n[j] = nx / length;
      n[j + 1] = ny / length;
      n[j + 2] = nz / length;
    }
  }
  return g;
}

function entrance(parts, floor, front, m) {
  const width = 1.27, bevel = 0.06, frame = 0.09, depth = 0.82;
  const height = DOOR + 2 * (frame + bevel), y = floor + height / 2;
  parts.push(
    addBeveledBox({ y, z: front - depth / 2, width, height, depth, bevel,
      openFront: true, materialId: m.wall }),
    addRecessedWindow({ y, z: front, width: width - 2 * bevel, height: height - 2 * bevel,
      frame, depth: RECESS, materialId: m.trim, paneMaterialId: m.glass })
  );
}

function foundation(parts, raised, floor, w, d, m) {
  if (!raised) {
    parts.push(box(0, -0.24, 0, w + 0.60, floor + 0.24, d + 0.92, m.base, 0.08));
    return;
  }
  for (const x of [-0.38 * w, 0.38 * w]) {
    for (const z of [-0.35 * d, 0.35 * d]) {
      parts.push(drum(x, -0.24, z, 0.26, floor + 0.16, 4, m.base));
    }
  }
  parts.push(box(0, floor - 0.20, 0, w + 0.72, 0.20, d + 0.96, m.trim));
}

function building(world, workshop, overrides) {
  const m = palette(world, overrides), parts = [];
  const raised = world === "aquatique" || world === "gaz";
  const f = raised ? 0.84 : 0.20, e = f + STOREY;
  const w = workshop ? 4.10 : 2.85, d = workshop ? 3.15 : 2.45;
  foundation(parts, raised, f, w, d, m);
  entrance(parts, f, d / 2 + 0.34, m);

  switch (world) {
    case "terre":
      parts.push(box(0, f - 0.02, 0, w, STOREY + 0.02, d, m.wall, 0.07));
      if (workshop) {
        for (const side of [-1, 1]) parts.push(taper(side * w / 4, e - 0.04, 0,
          w / 2 + 0.18, d + 0.52, 0.72, 4, 0.05, m.roof, 0.96, -0.40 * w / 2));
        parts.push(ring(w / 2 + 0.07, f + 0.76, 0.18, 0.72, 0.45, 0.24, 6, m.trim, HALF_PI, HALF_PI));
      } else {
        parts.push(taper(0, e - 0.04, 0, w + 0.52, d + 0.52, 0.86, 4, 0.08, m.roof, 0.80),
          drum(-0.74, e - 0.18, -0.42, 0.22, 1.10, 5, m.trim));
      }
      break;
    case "aquatique":
    case "gaz": {
      const gas = world === "gaz";
      parts.push(taper(0, f - 0.02, 0, w, d, STOREY + 0.02, 8, gas ? 1.08 : 0.96, m.wall),
        taper(0, e - 0.04, 0, w + 0.74, d + 0.72, gas ? 0.64 : 0.37, 8, gas ? 0.50 : 0.73, m.roof));
      if (gas) {
        parts.push(drum(0, e + 0.48, 0, 0.52, 0.52, 6, m.glass));
        if (workshop) parts.push(ring(0, e + 1.42, 0, 0.75, 0.53, 0.16, 5, m.trim, HALF_PI));
      } else if (workshop) {
        for (const x of [-0.95, 0.95]) parts.push(drum(x, e + 0.12, -0.20, 0.41, 0.77, 6, m.accent));
        parts.push(box(0, e + 0.76, -0.20, 2.02, 0.13, 0.21, m.trim));
      } else {
        parts.push(taper(-0.47, e + 0.27, -0.15, 0.50, 0.50, 0.41, 6, 1.80, m.accent));
      }
      break;
    }
    case "roche":
      parts.push(taper(0, f - 0.02, 0, w, d, STOREY + 0.02, 4, 0.85, m.wall),
        taper(0, e - 0.04, 0, w + 0.44, d + 0.40, 0.34, 4, 0.83, m.roof),
        taper(-0.12, e + 0.26, 0, w * 0.71, d * 0.72, 0.46, 4, 0.68, m.wall));
      for (const side of [-1, 1]) parts.push(taper(side * w * 0.45, f - 0.03, 0,
        0.78, d * 0.74, 1.47, 4, 0.46, m.base, 0.70, -side * 0.19));
      if (workshop) parts.push(ring(0, e + 0.98, 0, 0.76, 0.43, 0.32, 7, m.trim, HALF_PI));
      break;
    case "volcanique":
      parts.push(taper(0, f - 0.02, 0, w, d, STOREY + 0.02, 6, 0.94, m.wall),
        taper(0, e - 0.04, 0, w + 0.55, d + 0.55, 0.54, 6, 0.74, m.roof));
      for (const x of workshop ? [-0.84, 0.84] : [0]) {
        parts.push(ring(x, e + 0.68, -0.15, 0.56, 0.33, 0.48, workshop ? 5 : 6, m.accent));
      }
      break;
    case "glace":
      parts.push(taper(0, f - 0.02, 0, w, d, STOREY + 0.02, 8, 0.89, m.wall),
        taper(0, e - 0.04, 0, w + 0.44, d + 0.42, 0.48, 8, 0.72, m.roof),
        taper(0, e + 0.41, 0, (w + 0.44) * 0.72, (d + 0.42) * 0.72, 0.50, 8, 0.24, m.roof));
      if (workshop) {
        parts.push(drum(w * 0.45, f - 0.05, -0.4, 0.76, 1.06, 6, m.base),
          taper(w * 0.45, f + 0.98, -0.4, 1.66, 1.66, 0.66, 6, 0.45, m.glass));
      } else {
        parts.push(taper(0, e + 0.87, 0, 0.42, 0.42, 0.50, 5, 0.13, m.glass));
      }
      break;
    case "spectrale-metallique":
      parts.push(taper(0, f - 0.02, 0, w, d, STOREY + 0.02, 4, 0.90, m.wall, 0.92, 0.15),
        taper(0.15, e - 0.04, 0, w + 0.40, d + 0.46, 0.32, 4, 0.78, m.roof));
      for (const side of [-1, 1]) parts.push(taper(side * w * 0.42, f - 0.04, -0.18,
        0.65, 0.76, 2.91, 5, 0.10, m.accent, 0.10, side * 0.47));
      if (workshop) parts.push(drum(0.1, e + 0.23, 0, 0.56, 0.43, 6, m.base),
        ring(0.1, e + 1.15, 0, 0.81, 0.52, 0.20, 6, m.accent, HALF_PI));
      break;
  }
  return mergeGeometries(parts);
}

export function createFoyer(world, materials) { return building(world, false, materials); }
export function createAtelier(world, materials) { return building(world, true, materials); }

export function createMonument(world, overrides) {
  const m = palette(world, overrides), parts = [];
  const f = 0.62, crown = f + STOREY + 0.24;
  parts.push(box(0, -0.26, 0, 5.84, 0.54, 5.46, m.base, 0.10),
    taper(0, 0.25, 0, 5.40, 5.03, 0.37, 4, 0.91, m.trim),
    box(0, f - 0.03, 0, 3.86, STOREY + 0.03, 3.62, m.wall, 0.12),
    box(0, f + STOREY - 0.08, 0, 4.42, 0.32, 4.22, m.roof, 0.08));
  entrance(parts, f, 2.16, m);

  switch (world) {
    case "terre":
      for (const x of [-1.12, 1.12]) for (const z of [-1.02, 1.02]) {
        parts.push(drum(x, crown - 0.04, z, 0.27, STOREY, 6, m.wall));
      }
      parts.push(taper(0, crown + 1.83, 0, 4.0, 3.8, 0.36, 8, 0.87, m.trim),
        taper(0, crown + 2.16, 0, 3.12, 2.98, 0.97, 8, 0.36, m.roof),
        drum(0, crown + 3.10, 0, 0.46, 0.48, 6, m.glass),
        taper(0, crown + 3.55, 0, 1.13, 1.13, 0.41, 6, 0.14, m.trim));
      break;
    case "aquatique":
      parts.push(taper(0, crown - 0.04, 0, 2.80, 2.80, 2 * STOREY, 10, 0.58, m.wall),
        drum(0, crown + 3.72, 0, 0.85, 1.10, 10, m.glass),
        ring(0, crown + 3.83, 0, 1.30, 0.77, 0.23, 10, m.trim),
        taper(0, crown + 4.78, 0, 2.43, 2.43, 0.79, 10, 0.18, m.roof),
        drum(0, crown + 5.54, 0, 0.14, 0.37, 5, m.accent));
      break;
    case "roche":
      for (const x of [-1.13, 1.13]) for (const z of [-0.80, 0.80]) {
        parts.push(taper(x, crown - 0.05, z, 1.04, 1.12, 2.28, 7, 0.65, m.wall, 0.65, -x * 0.12));
      }
      parts.push(box(0, crown + 2.19, 0, 3.94, 0.66, 3.22, m.roof, 0.17),
        taper(0, crown + 2.83, 0, 2.84, 2.26, 0.62, 6, 0.76, m.wall),
        taper(0.10, crown + 3.41, 0, 1.50, 1.40, 1.38, 6, 0.25, m.trim));
      break;
    case "volcanique":
      parts.push(taper(0, crown - 0.05, 0, 3.65, 3.65, 2.12, 10, 0.65, m.wall),
        ring(0, crown + 2.23, 0, 1.38, 0.85, 0.44, 12, m.accent));
      for (const x of [-1.26, 1.26]) for (const z of [-1.14, 1.14]) {
        parts.push(taper(x, crown - 0.04, z, 0.69, 0.69, 2.9, 5, 0.58, m.roof));
      }
      break;
    case "glace":
      for (const [x, z, scale] of [[0,0,1.4], [-1.1,-0.6,0.79], [1.1,-0.6,0.82],
        [-0.82,0.95,0.64], [0.82,0.95,0.72]]) {
        const d = 0.94 * scale, h = 2.04 * scale;
        parts.push(taper(x, crown - 0.03, z, d, d, h, 6, 0.93, m.wall),
          taper(x, crown + h - 0.05, z, 0.93 * d, 0.93 * d, 1.49 * scale, 6, 0.07, m.glass));
      }
      break;
    case "gaz":
      parts.push(drum(0, crown - 0.04, 0, 0.88, 0.74, 7, m.wall),
        ring(0, crown + 2.30, 0, 1.82, 1.51, 0.27, 12, m.trim, HALF_PI),
        ring(0, crown + 2.30, 0, 1.65, 1.38, 0.22, 10, m.accent, HALF_PI, 1.08));
      break;
    case "spectrale-metallique":
      for (const x of [-1.06, 1.06]) parts.push(box(x, crown - 0.04, 0, 0.46, 3.68, 0.71, m.wall, 0.13));
      parts.push(box(0, crown - 0.05, 0, 2.57, 0.66, 0.94, m.roof, 0.12),
        taper(0, crown + 0.58, 0, 0.46, 0.46, 1.18, 6, 2.25, m.accent),
        taper(0, crown + 1.72, 0, 1.035, 1.035, 1.51, 6, 0.10, m.accent),
        ring(0, crown + 2.1, 0, 1.21, 0.94, 0.19, 6, m.trim));
      break;
  }
  return mergeGeometries(parts);
}
