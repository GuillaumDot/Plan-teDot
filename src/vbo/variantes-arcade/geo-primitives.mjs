const VRAM_LIMIT = 1.6 * 1024 * 1024;
const MIN_AO_F32 = 0.3500000238418579;
const SIDE_AO = [0.58, 0.58, 0.94, 0.94];

function positive(value, name) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(name);
}

function integer(value, min, max, name) {
  if (!Number.isInteger(value) || value < min || value > max) throw new RangeError(name);
}

function allocate(vertices, triangles) {
  if (vertices > 65535 || 30 * vertices + 6 * triangles >= VRAM_LIMIT) {
    throw new RangeError("Budget Mega-VBO");
  }
  const buffer = new ArrayBuffer(30 * vertices);
  return {
    positions: new Float32Array(buffer, 0, 3 * vertices),
    normals: new Float32Array(buffer, 12 * vertices, 3 * vertices),
    ao: new Float32Array(buffer, 24 * vertices, vertices),
    partIds: new Uint8Array(buffer, 28 * vertices, vertices),
    materialIds: new Uint8Array(buffer, 29 * vertices, vertices),
    indices: new Uint16Array(3 * triangles),
    triCount: triangles
  };
}

// +Y haut, +Z avant. Rotation X puis Y puis Z (radians), puis translation.
function writer(vertices, triangles, options) {
  const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0,
    partId = 0, materialId = 0, ao = 1 } = options;
  integer(partId, 0, 3, "partId");
  integer(materialId, 0, 255, "materialId");
  if (![x, y, z, rx, ry, rz, ao].every(Number.isFinite) || ao < 0.35 || ao > 1) {
    throw new RangeError("Pose ou AO");
  }
  const mesh = allocate(vertices, triangles);
  const { positions, normals, indices } = mesh;
  mesh.partIds.fill(partId);
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  let vertex = 0, index = 0;

  function face(points, shade = 1, material = materialId) {
    const first = vertex;
    for (let i = 0; i < points.length; i++, vertex++) {
      const [px, py, pz] = points[i];
      const ty = cx * py - sx * pz, tz = sx * py + cx * pz;
      const tx = cy * px + sy * tz;
      positions[3 * vertex] = x + cz * tx - sz * ty;
      positions[3 * vertex + 1] = y + sz * tx + cz * ty;
      positions[3 * vertex + 2] = z - sy * px + cy * tz;
      mesh.ao[vertex] = Math.max(MIN_AO_F32, ao * (typeof shade === "number" ? shade : shade[i]));
      mesh.materialIds[vertex] = material;
    }
    const a = 3 * first;
    let normal;
    for (let v = first + 1; v + 1 < vertex; v++) {
      const b = 3 * v, c = b + 3;
      const ux = positions[b] - positions[a], vx = positions[c] - positions[a];
      const uy = positions[b + 1] - positions[a + 1], vy = positions[c + 1] - positions[a + 1];
      const uz = positions[b + 2] - positions[a + 2], vz = positions[c + 2] - positions[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (v === first + 1) {
        const length = Math.hypot(nx, ny, nz);
        positive(length, "Face dégénérée en Float32");
        normal = [nx / length, ny / length, nz / length];
      } else if (!(nx * normal[0] + ny * normal[1] + nz * normal[2] > 0)) {
        throw new RangeError("Triangle dégénéré ou inversé en Float32");
      }
      indices[index++] = first;
      indices[index++] = v;
      indices[index++] = v + 1;
    }
    for (let v = first; v < vertex; v++) normals.set(normal, 3 * v);
  }
  return { mesh, face };
}

function rectangle(x, z, y) {
  return [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]];
}

function octagon(x, z, y, b) {
  return [[-x, y, z - b], [b - x, y, z], [x - b, y, z], [x, y, z - b],
    [x, y, b - z], [x - b, y, -z], [b - x, y, -z], [-x, y, b - z]];
}

export function addBeveledBox(options = {}) {
  const { width = 1, height = 1, depth = 1, openFront = false,
    bevel = 0.08 * Math.min(width, height, depth) } = options;
  const x = width / 2, y = height / 2, z = depth / 2, b = bevel;
  positive(x, "width");
  positive(y, "height");
  positive(z, "depth");
  if (!Number.isFinite(b) || b < 0 || b >= Math.min(x, y, z)) throw new RangeError("bevel");
  const { mesh, face } = writer((b ? 96 : 24) - (openFront ? 4 : 0),
    (b ? 44 : 12) - (openFront ? 2 : 0), options);
  const base = rectangle(x - b, z - b, -y), lid = rectangle(x - b, z - b, y);
  face(base.slice().reverse(), 0.35);
  face(lid);
  if (!b) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      if (i || !openFront) face([base[i], base[j], lid[j], lid[i]], SIDE_AO);
    }
    return mesh;
  }
  const low = octagon(x, z, b - y, b), high = octagon(x, z, y - b, b);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, a = 2 * i, e = a + 1, k = 2 * j;
    face([base[i], low[e], low[a]], 0.49);
    face([base[i], base[j], low[k], low[e]], 0.49);
    face([low[a], low[e], high[e], high[a]], SIDE_AO);
    if (i || !openFront) face([low[e], low[k], high[k], high[e]], SIDE_AO);
    face([high[a], high[e], lid[i]], 0.97);
    face([high[e], high[k], lid[j], lid[i]], 0.97);
  }
  return mesh;
}

function circle(radius, y, n) {
  return Array.from({ length: n }, (_, i) => {
    const angle = 2 * Math.PI * i / n;
    return [radius * Math.cos(angle), y, -radius * Math.sin(angle)];
  });
}

export function addCylinder(options = {}) {
  const { radius = 0.5, height = 1, segments: n = 8 } = options;
  positive(radius, "radius");
  positive(height, "height");
  integer(n, 3, 65535, "segments");
  const { mesh, face } = writer(6 * n, 4 * n - 4, options);
  const low = circle(radius, -height / 2, n), high = circle(radius, height / 2, n);
  face(low.slice().reverse(), 0.35);
  face(high);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    face([low[i], low[j], high[j], high[i]], SIDE_AO);
  }
  return mesh;
}

export function addPrismRing(options = {}) {
  const { outerRadius = 0.5, innerRadius = 0.35, height = 0.2, segments: n = 8 } = options;
  positive(innerRadius, "innerRadius");
  positive(outerRadius - innerRadius, "outerRadius");
  positive(height, "height");
  integer(n, 3, 65535, "segments");
  const { mesh, face } = writer(16 * n, 8 * n, options);
  const bottom = -height / 2, top = height / 2;
  const lo = circle(outerRadius, bottom, n), hi = circle(outerRadius, top, n);
  const li = circle(innerRadius, bottom, n), ti = circle(innerRadius, top, n);
  const innerAO = [0.38, 0.38, 0.72, 0.72], rimAO = [1, 1, 0.82, 0.82];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    face([lo[i], lo[j], hi[j], hi[i]], SIDE_AO);
    face([li[j], li[i], ti[i], ti[j]], innerAO);
    face([hi[i], hi[j], ti[j], ti[i]], rimAO);
    face([lo[j], lo[i], li[i], li[j]], 0.35);
  }
  return mesh;
}

// Panneau de façade dans XY. Sur une boîte openFront : largeur W−2b, hauteur H−2b, z=D/2.
export function addRecessedWindow(options = {}) {
  const { width = 0.8, height = 0.6, depth = 0.12, frame = 0.1 * Math.min(width, height),
    materialId = 0, paneMaterialId = materialId } = options;
  const x = width / 2, y = height / 2;
  positive(frame, "frame");
  positive(x - frame, "Largeur de l’ouverture");
  positive(y - frame, "Hauteur de l’ouverture");
  positive(depth, "depth");
  integer(paneMaterialId, 0, 255, "paneMaterialId");
  const { mesh, face } = writer(36, 18, options);
  function loop(w, h, z) {
    return [[-w, -h, z], [w, -h, z], [w, h, z], [-w, h, z]];
  }
  const outer = loop(x, y, 0), rim = loop(x - frame, y - frame, 0);
  const pane = loop(x - frame, y - frame, -depth);
  const frameAO = [1, 1, 0.88, 0.88], revealAO = [0.82, 0.82, 0.42, 0.42];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    face([outer[i], outer[j], rim[j], rim[i]], frameAO);
    face([rim[i], rim[j], pane[j], pane[i]], revealAO);
  }
  face(pane, 0.48, paneMaterialId);
  return mesh;
}

export function mergeGeometries(geometries) {
  const meshes = Array.isArray(geometries) ? geometries : Array.from(geometries);
  let vertices = 0, triangles = 0;
  for (const g of meshes) {
    const n = g.ao.length;
    if (!(g.indices instanceof Uint16Array) || !Number.isInteger(g.triCount) ||
        g.positions.length !== 3 * n || g.normals.length !== 3 * n || g.partIds.length !== n ||
        g.materialIds.length !== n || g.indices.length !== 3 * g.triCount) {
      throw new RangeError("Attributs incompatibles");
    }
    vertices += n;
    triangles += g.triCount;
  }
  const mesh = allocate(vertices, triangles);
  let vertex = 0, index = 0;
  for (const g of meshes) {
    mesh.positions.set(g.positions, 3 * vertex);
    mesh.normals.set(g.normals, 3 * vertex);
    mesh.ao.set(g.ao, vertex);
    mesh.partIds.set(g.partIds, vertex);
    mesh.materialIds.set(g.materialIds, vertex);
    for (const local of g.indices) {
      if (local >= g.ao.length) throw new RangeError("Indice hors maillage");
      mesh.indices[index++] = vertex + local;
    }
    vertex += g.ao.length;
  }
  return mesh;
}
