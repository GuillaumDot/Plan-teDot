// Pack cosmique · LOT 2 : plongée, maquettes, sol, site (node --test tests/cosmic-lot2.test.mjs). Aucun GPU : le rendu est vérifié
// par tests/cosmic-lot2-browser.mjs (Chromium) puis sur iPhone.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mulberry32} from '../assets/cosmic/world-v10/cosmic-contracts.mjs';
import {createDiveCamera, diveFromZoom, palierOf, UNIT, DIVE_VIEW, DIVE_PZ_TOP, DIVE_PZ_MIN} from '../assets/cosmic/world-v10/cosmic-dive.mjs';
import {sceneFrame} from '../assets/cosmic/world-v10/scene-bridge.mjs';
import {sliceMeshes, MESH_BUDGET, VERTEX_BYTES, MAT} from '../assets/cosmic/world-v10/cosmic-meshes.mjs';
import {groundNoise, NOISE_SIZE, patchGrid, PATCH_RADIUS} from '../assets/cosmic/world-v10/cosmic-ground.mjs';
import {cubeTexel, findLand, createCosmicLayer, cosmicFlag, SLICE_LAYOUT} from '../assets/cosmic/world-v10/cosmic-layer.mjs';
import {SLICE_INSTANCES, SLICE_RANGES} from '../assets/cosmic/world-v10/cosmic-instances.mjs';
import {bakeWorld, cubeDirection} from '../assets/cosmic/world-v10/bake.mjs';

// Bases de vue aléatoires mais reproductibles (colonnes = axes objet vus depuis la caméra historique, comme viewOf dans index.html).
function basisFrom(rnd) {
  const ax = rnd() * 6.3, ay = rnd() * 6.3, az = rnd() * 6.3;
  const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az);
  const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]], Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  const mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, _, k) => s + r[k] * B[k][j], 0)));
  const M = mul(Rz, mul(Ry, Rx));
  return [0, 1, 2].map(c => [M[0][c], M[1][c], M[2][c]]);
}
const project = (m, p) => { const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w, w]; };
const axes = basis => [[basis[0][0], basis[1][0], basis[2][0]], [basis[0][1], basis[1][1], basis[2][1]], [basis[0][2], basis[1][2], basis[2][2]]];

test('zoom → plongée : 0 au gros plan historique, 1 au plancher, monotone', () => {
  assert.equal(diveFromZoom(DIVE_PZ_TOP), 0); assert.equal(diveFromZoom(1), 0); assert.equal(diveFromZoom(1.8), 0);
  assert.equal(diveFromZoom(DIVE_PZ_MIN), 1); assert.equal(diveFromZoom(.01), 1); assert.equal(diveFromZoom(NaN), 0);
  let prev = -1; for (let z = .2; z >= .08 - 1e-9; z -= .002){ const d = diveFromZoom(z); assert.ok(d >= prev - 1e-12); prev = d; }
});

test('caméra : la plongée démarre sans saut (même image que la vue orthographique V10)', () => {
  const rnd = mulberry32(2026);
  let worst = 0;
  for (let t = 0; t < 200; t++){
    const basis = basisFrom(rnd), fr = sceneFrame({basis, light: [0, 0, 1]});
    const win = rnd() < .3 ? null : (() => { const x0 = -1 + rnd() * .8, y0 = -1 + rnd() * .8; return [x0, y0, Math.min(1, x0 + .4 + rnd() * .8), Math.min(1, y0 + .4 + rnd() * .8)]; })();
    const o = createDiveCamera().update({basis, win, dive: 1e-6, dt: .016});
    const [R0, U0, F0] = axes(basis), cx = win ? (win[0] + win[2]) / 2 : 0, cy = win ? (win[1] + win[3]) / 2 : 0, hx = win ? (win[2] - win[0]) / 2 : 1, hy = win ? (win[3] - win[1]) / 2 : 1;
    for (let i = 0; i < 40; i++){
      const lx = (cx + (rnd() * 2 - 1) * hx) / .92, ly = (cy + (rnd() * 2 - 1) * hy) / .92; if (lx * lx + ly * ly > .9) continue;
      const lz = Math.sqrt(1 - lx * lx - ly * ly), p = [0, 1, 2].map(k => R0[k] * lx + U0[k] * ly + F0[k] * lz);
      const a = project(fr.mvp, p), b = project(o.mvp, p);
      worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(hx, hy));
    }
  }
  assert.ok(worst < 2e-3, 'écart à plongée 0 : ' + worst);
});

test('caméra : descente continue, jamais sous le sol, vue 3/4 puis ras du sol', () => {
  const basis = basisFrom(mulberry32(7)), cam = createDiveCamera();
  let prevAlt = Infinity, prevMvp = null, minAlt = Infinity;
  for (let i = 1; i <= 400; i++){
    const d = i / 400, o = cam.update({basis, win: [-.46, -1, .46, 1], dive: d, dt: 0});
    assert.ok(o.altitude <= prevAlt + 1e-9, 'altitude qui remonte à ' + d); prevAlt = o.altitude; minAlt = Math.min(minAlt, o.altitude);
    assert.ok(o.near > 0 && o.far > o.near && Number.isFinite(o.focal));
    assert.ok(o.mvp.every(Number.isFinite));
    if (prevMvp){ // pas d'à-coup : l'image d'un point du site bouge peu d'un pas de 1/400
      const s = Array.from(o.site), a = project(prevMvp, s), b = project(o.mvp, s);
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < .05, 'saut du site à ' + d);
    }
    prevMvp = Float32Array.from(o.mvp);
    if (d === .6){ assert.equal(o.p3, 1); assert.ok(Math.abs(o.pitch - DIVE_VIEW.p3.pitch) < 1e-9); }
  }
  const o = cam.update({basis, win: [-.46, -1, .46, 1], dive: 1, dt: 0});
  assert.equal(o.p4, 1); assert.ok(Math.abs(o.pitch - DIVE_VIEW.p4.pitch) < 1e-9);
  assert.ok(minAlt > 1 && minAlt < 4, 'œil au ras du sol, au-dessus des têtes : ' + minAlt + ' u');
});

test('caméra : en portrait, tout le foyer tient dans la largeur de l\'écran au ras du sol', () => {
  const basis = basisFrom(mulberry32(11)), win = [-.46, -1, .46, 1], cx = 0, cy = 0, hx = .46, hy = 1;
  const o = createDiveCamera().update({basis, win, dive: 1, dt: 0});
  const S = o.site, E = o.east, N = o.north;
  for (const L of SLICE_LAYOUT){
    const h = L.kind === 0 ? 2.5 : L.kind === 2 ? .9 : .5;
    const p = [0, 1, 2].map(k => S[k] * (1 + h * UNIT) + (E[k] * L.x + N[k] * L.z) * UNIT), q = project(o.mvp, p);
    const nx = (q[0] - cx) / hx, ny = (q[1] - cy) / hy;
    assert.ok(Math.abs(nx) < .95 && Math.abs(ny) < .95 && q[3] > 0, 'objet ' + L.kind + ' hors cadre : ' + nx.toFixed(2) + ', ' + ny.toFixed(2));
  }
});

test('paliers : 2 approche, 3 vue 3/4, 4 ras du sol, hystérésis, 1 hors gros plan', () => {
  assert.equal(palierOf(1, 2, .3), 2); assert.equal(palierOf(2, 2, .55), 3); assert.equal(palierOf(3, 2, .95), 4);
  assert.equal(palierOf(4, 2, .82), 4, 'hystérésis à la remontée'); assert.equal(palierOf(4, 2, .75), 3); assert.equal(palierOf(3, 2, .38), 2);
  assert.equal(palierOf(4, 1, 1), 1); assert.equal(palierOf(3, null, .7), 3);
});

test('maquettes : budgets, format 20 octets, déterministes, occlusion bornée, faces orientées', async () => {
  const meshes = sliceMeshes(), again = (await import('../assets/cosmic/world-v10/cosmic-meshes.mjs?determinisme')).sliceMeshes();
  assert.equal(meshes.length, 3);
  meshes.forEach((m, k) => {
    assert.ok(m.triangles > 0 && m.triangles <= MESH_BUDGET[k], 'budget ' + k + ' : ' + m.triangles);
    assert.equal(m.vertices.byteLength, m.vertexCount * VERTEX_BYTES);
    assert.equal(m.indices.length, m.triangles * 3);
    assert.ok(m.indices.every(i => i < m.vertexCount));
    assert.deepEqual(new Uint8Array(m.vertices), new Uint8Array(again[k].vertices), 'mêmes octets à chaque construction');
    const f = new Float32Array(m.vertices), s8 = new Int8Array(m.vertices), u8 = new Uint8Array(m.vertices);
    let low = 0, bad = 0;
    for (let i = 0; i < m.vertexCount; i++){
      const o = i * VERTEX_BYTES, ao = u8[o + 17], mat = u8[o + 16];
      assert.ok(ao >= Math.round(.28 * 255) && ao <= 255); if (ao < 160) low++;
      assert.ok(mat <= Math.max(...Object.values(MAT)), 'matière inconnue');
      assert.ok(u8[o + 18] <= 3, 'organe 0..3');
      const nl = Math.hypot(s8[o + 12], s8[o + 13], s8[o + 14]) / 127; assert.ok(Math.abs(nl - 1) < .02, 'normale unitaire');
    }
    assert.ok(low > 0, 'l\'occlusion assombrit au moins les contacts');
    for (let t = 0; t < m.triangles; t++){
      const [a, b, c] = [0, 1, 2].map(j => m.indices[t * 3 + j]), P = i => [f[i * 5], f[i * 5 + 1], f[i * 5 + 2]], A = P(a), B = P(b), C = P(c);
      const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const n = [0, 1, 2].map(j => s8[a * 20 + 12 + j] + s8[b * 20 + 12 + j] + s8[c * 20 + 12 + j]);
      if (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] <= 0) bad++;
    }
    assert.equal(bad, 0, 'triangles à l\'envers dans la maquette ' + k);
  });
  assert.equal(SLICE_INSTANCES, 5); assert.deepEqual(SLICE_RANGES.map(r => r[1]), [1, 3, 1], '1 maison, 3 habitants, 1 véhicule');
});

test('sol : calotte de la vraie sphère, anneaux serrés au centre, triangles tournés vers le haut', () => {
  const {verts, idx} = patchGrid(), n = verts.length / 4;
  assert.ok(n < 65536 && idx.every(i => i < n));
  const r = i => Math.hypot(verts[i * 4 + 2], verts[i * 4 + 3]) * UNIT;
  assert.ok(Math.abs(r(n - 1) - PATCH_RADIUS) < 1e-6, 'bord à ' + PATCH_RADIUS + ' rad');
  assert.ok(r(1) / UNIT < .5, 'premier anneau sous un demi-pas');
  for (let t = 0; t < idx.length; t += 3){
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], X = i => verts[i * 4 + 2] * verts[i * 4 + 1], Y = i => verts[i * 4 + 3] * verts[i * 4 + 1];
    assert.ok((X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a)) > 0, 'triangle ' + t / 3);
  }
});

test('bruit du sol : déterministe, plein contraste, périodique (aucune couture en répétition)', () => {
  const a = groundNoise(), b = groundNoise();
  assert.equal(a.length, NOISE_SIZE * NOISE_SIZE * 2); assert.deepEqual(a, b);
  for (let ch = 0; ch < 2; ch++){
    let lo = 255, hi = 0, sum = 0, inner = 0, seam = 0;
    for (let y = 0; y < NOISE_SIZE; y++) for (let x = 0; x < NOISE_SIZE; x++){
      const v = a[(y * NOISE_SIZE + x) * 2 + ch]; lo = Math.min(lo, v); hi = Math.max(hi, v); sum += v;
      const right = a[(y * NOISE_SIZE + (x + 1) % NOISE_SIZE) * 2 + ch], d = Math.abs(right - v);
      if (x === NOISE_SIZE - 1) seam += d; else inner += d;
    }
    assert.equal(lo, 0); assert.equal(hi, 255);
    const mean = sum / (NOISE_SIZE * NOISE_SIZE); assert.ok(mean > 90 && mean < 165, 'moyenne ' + mean);
    assert.ok(seam / NOISE_SIZE < 2 * inner / (NOISE_SIZE * (NOISE_SIZE - 1)), 'couture visible au bord du motif');
  }
});

test('carte cube : cubeTexel est l\'inverse exact de la cuisson (bake.mjs)', () => {
  const rnd = mulberry32(5);
  for (const size of [32, 64, 128, 256]) for (let k = 0; k < 400; k++){
    const face = Math.floor(rnd() * 6), x = Math.floor(rnd() * size), y = Math.floor(rnd() * size);
    const d = cubeDirection(face, 2 * (x + .5) / size - 1, 2 * (y + .5) / size - 1), l = Math.hypot(...d);
    assert.equal(cubeTexel(d.map(v => v / l), size), face * 1e8 + 4 * (y * size + x));
  }
});

test('site du foyer : terre ferme à l\'intérieur des côtes, jamais dans l\'océan', () => {
  const world = bakeWorld('earth', 7, 64), out = [0, 0, 0], rnd = mulberry32(9);
  const land = d => { const t = cubeTexel(d, world.size), f = Math.floor(t / 1e8), i = t - f * 1e8; return world.terrain[f][i + 1] < 90 && world.terrain[f][i + 2] < 140; };
  let found = 0;
  for (let k = 0; k < 60; k++){
    const z = rnd() * 2 - 1, a = rnd() * 6.3, r = Math.sqrt(1 - z * z), P = [Math.cos(a) * r, z, Math.sin(a) * r];
    if (!findLand(world, P, out)) continue;
    found++;
    assert.ok(land(out), 'site dans l\'eau');
    assert.ok(Math.acos(Math.min(1, out[0] * P[0] + out[1] * P[1] + out[2] * P[2])) <= .3 + 1e-6, 'site trop loin du point visé');
  }
  assert.ok(found >= 40, 'terre trouvée ' + found + ' fois sur 60');
  const ocean = {size: 8, terrain: Array.from({length: 6}, () => new Uint8Array(8 * 8 * 4).fill(255))};
  assert.equal(findLand(ocean, [0, 0, 1], out), false, 'monde sans terre : pas de foyer');
});

test('couche : rien sans ?cosmic=1, et jamais de plongée sans GPU prêt', () => {
  assert.equal(cosmicFlag(''), false); assert.equal(cosmicFlag('?world10=1'), false); assert.equal(cosmicFlag('?world10=1&cosmic=1'), true);
  const basis = basisFrom(mulberry32(3)), off = createCosmicLayer({search: '?world10=1'}), frame = {mvp: new Float32Array(16)};
  assert.equal(off.enabled, false);
  assert.equal(off.prepare(frame, {basis, zoom: .08, delta: .016, tier: 2, lod: 2, type: 'earth'}), frame);
  assert.equal(off.diveable, false); assert.equal(frame.cosmic, undefined, 'sans drapeau, l\'image V10 n\'est pas touchée');
  const on = createCosmicLayer({search: '?world10=1&cosmic=1'}), f2 = {mvp: new Float32Array(16)};
  on.prepare(f2, {basis, zoom: .08, delta: .016, tier: 2, lod: 2, type: 'earth'});
  assert.equal(on.diveable, false, 'pas de contexte GL : pas de plongée'); assert.equal(f2.cosmic.active, false);
  assert.equal(on.stats.state, 'idle'); assert.equal(on.stats.healthText, 'pack éteint');
  on.prepare(f2, {basis, zoom: .08, delta: .016, tier: 2, lod: 2, type: 'gas'});
  assert.equal(on.diveable, false, 'géante gazeuse : pas de plongée');
  on.dispose(); assert.equal(on.stats.state, 'closed');
});
