// Pack cosmique · LOT 3 · essais unitaires (Node, sans navigateur) : node --test tests/cosmic-lot3.test.mjs
// Maquettes des mondes (interface standard, CCW extérieur, occlusion 0,35 à 1, budgets), tampon commun (< 1,6 Mio), village.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGeo, box, chamferBox, lathe, ring, gable, dome, orb, finish, auditGeometry, mergeGeometries} from '../src/vbo/geo-primitives.mjs';
import {BUILDING_WORLDS, BUILDING_BUDGET, createFoyer, createAtelier, createMonument, createCitadelleAnneau} from '../src/vbo/buildings-7worlds.mjs';
import {buildMegaVBO, findModel, auditModel, MEGA_BUDGET_BYTES, ANIM} from '../assets/cosmic/world-v10/mega-vbo-factory.mjs';
import {WORLD_MODELS} from '../assets/cosmic/world-v10/cosmic-world-models.mjs';
import {stageSlots, siteFrame, slotDirection, FLEET_SLOTS} from '../assets/cosmic/world-v10/cosmic-village.mjs';
import {UNIT} from '../assets/cosmic/world-v10/cosmic-dive.mjs';
// Volume signé d'un maillage fermé : > 0 si toutes ses faces sont CCW vues de l'extérieur.
const volume = m => { let v = 0; const P = m.positions, I = m.indices;
  for (let t = 0; t < I.length; t += 3){ const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); }
  return v / 6; };
const standard = (m, label) => {
  assert.ok(m.positions instanceof Float32Array && m.normals instanceof Float32Array && m.ao instanceof Float32Array, label + ' : tableaux flottants');
  assert.ok(m.partIds instanceof Uint8Array && m.materialIds instanceof Uint8Array && m.indices instanceof Uint16Array, label + ' : tableaux entiers');
  const n = m.positions.length / 3;
  assert.equal(m.normals.length, n * 3); assert.equal(m.ao.length, n); assert.equal(m.partIds.length, n); assert.equal(m.materialIds.length, n);
  assert.equal(m.triCount, m.indices.length / 3, label + ' : triCount');
  assert.ok(m.indices.every(i => i < n), label + ' : indices dans la maquette');
  const a = auditGeometry(m);
  assert.equal(a.reversed, 0, label + ' : faces retournées'); assert.equal(a.degenerate, 0, label + ' : triangles dégénérés');
  assert.ok(a.aoMin >= .35 - 1e-6 && a.aoMax <= 1, label + ' : occlusion ' + a.aoMin + '…' + a.aoMax);
  assert.ok(m.partIds.every(p => p <= 3) && m.materialIds.every(k => k <= 31), label + ' : organes et matières connus');
};
test('primitives fermées : CCW vu de l\'extérieur (volume signé positif)', () => {
  const cases = [g => box(g, {at: [1, 2, 3], yaw: .4}, [1, 2, 3]), g => chamferBox(g, {pitch: .7}, [1, 1, 1], .3), g => lathe(g, {roll: 1.1}, [[1, 0], [.6, 2]], 7),
    g => lathe(g, {}, [[1, 0], [0, 2]], 5), g => ring(g, {pitch: .4}, 1, 1.5, .2, 9), g => gable(g, {yaw: 2}, [1, 1, 2]), g => dome(g, {}, 1, 1, 8, 3, 'b'), g => orb(g, {at: [0, 2, 0]}, 1, 8, 4)];
  for (const f of cases){ const g = createGeo(); f(g); const m = finish(g); standard(m, 'primitive'); assert.ok(volume(m) > 0); }
  const two = mergeGeometries([finish((() => { const g = createGeo(); box(g, {}, [1, 1, 1]); return g; })()), finish((() => { const g = createGeo(); box(g, {at: [3, 0, 0]}, [1, 1, 1]); return g; })())]);
  assert.equal(two.triCount, 24); assert.equal(two.indices[36], 24, 'indices recalés'); assert.ok(Math.abs(volume(two) - 16) < 1e-4);
});
test('bâtiments des 6 mondes et Citadelle d\'Anneau : interface standard et budgets', () => {
  for (const w of BUILDING_WORLDS){
    for (const [role, make] of [['foyer', createFoyer], ['atelier', createAtelier], ['monument', createMonument]]){
      const m = make(w), label = role + ' ' + w;
      standard(m, label);
      assert.ok(m.triCount <= BUILDING_BUDGET[role], label + ' : ' + m.triCount + ' triangles');
      let minY = Infinity; for (let i = 1; i < m.positions.length; i += 3) minY = Math.min(minY, m.positions[i]);
      assert.ok(minY > -.05, label + ' : posé sur le sol (y ≥ 0)');
      if (m.partIds.includes(3)) assert.ok(m.pivots && m.pivots[2] && m.pivots[2].length === 4, label + ' : pivot de l\'organe 3');
    }
  }
  const c = createCitadelleAnneau();
  standard(c, 'citadelle'); assert.ok(c.triCount <= BUILDING_BUDGET.citadelle);
  assert.deepEqual([...new Set(c.partIds)].sort(), [0, 1, 2, 3]); assert.equal(c.pivots.length, 3);
  assert.throws(() => createFoyer('gas'), /inconnu/, 'verrou gazeuse : aucun foyer au sol');
});
test('tampon commun : 60 maquettes (LOT 5 : 16 micro-props ; LOT 8 : 5 événements), < 1,6 Mio, indices 16 bits, maquettes par monde', () => {
  const a = buildMegaVBO(WORLD_MODELS);
  assert.equal(a.table.length, 60); assert.ok(a.bytes < MEGA_BUDGET_BYTES && a.bytes < 1.6 * 1048576, a.bytes + ' octets');
  assert.ok(a.indices instanceof Uint16Array);
  for (const w of BUILDING_WORLDS) for (const r of ['atelier', 'monument']) assert.equal(a.table[findModel(a.table, w, r)].world, w, r + ' ' + w);
  assert.equal(a.table[findModel(a.table, 'earth', 'foyer')].key, 'maison', 'Terre : la maison du LOT 2 reste le foyer');
  assert.equal(a.table[findModel(a.table, 'ice', 'foyer')].key, 'foyer-ice');
  const k = findModel(a.table, 'gas', 'citadelle'); assert.equal(a.table[k].anim, ANIM.SHIP); assert.equal(findModel(a.table, 'gas', 'monument'), -1);
  // plages : chaque maquette garde ses indices, aucune ne déborde
  for (const t of a.table){ const idx = a.indices.subarray(t.firstIndex, t.firstIndex + t.indexCount);
    assert.ok(idx.every(i => i >= t.firstVertex && i < t.firstVertex + t.vertexCount), t.key + ' : plage'); }
  for (const d of WORLD_MODELS){ const r = auditModel(require20(a, d.key)); assert.equal(r.reversed, 0, d.key); }
});
// Une maquette du tampon commun, ré-extraite au format encodé (pour auditModel).
function require20(a, key) {
  const t = a.table.find(x => x.key === key), B = 20;
  const vertices = a.vertices.slice(t.firstVertex * B, (t.firstVertex + t.vertexCount) * B);
  return {vertices, indices: Uint16Array.from(a.indices.subarray(t.firstIndex, t.firstIndex + t.indexCount), i => i - t.firstVertex)};
}
test('village : stades, repère du site, flotte hors de l\'anneau', () => {
  assert.deepEqual([1, 2, 3, 4].map(s => stageSlots(s).length), [5, 11, 21, 36]);   // LOT 4 : héros, véhicule, habitants
  const S = [0, 0, 1], basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], N = [0, 0, 0], E = [0, 0, 0], d = [0, 0, 0];
  siteFrame(S, basis, N, E);
  assert.deepEqual(N.map(v => Math.round(v * 1e6) / 1e6), [0, 1, 0], 'nord = haut de l\'écran'); assert.ok(Math.abs(E[0] - 1) < 1e-9, 'est = nord × site');
  slotDirection(S, N, E, 10, 0, d); assert.ok(Math.abs(Math.atan2(d[0], d[2]) - 10 * UNIT) < 1e-5, '10 u à l\'est (plan tangent)');
  const c = FLEET_SLOTS.find(s => s.role === 'citadelle');
  for (const s of FLEET_SLOTS) if (s !== c) assert.ok(Math.hypot(s.x - c.x, s.z - c.z) > 5.5, s.role + ' hors de l\'anneau');
});
