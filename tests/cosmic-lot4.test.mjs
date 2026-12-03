// Pack cosmique · LOT 4 · essais unitaires (Node, sans navigateur) : node --test tests/cosmic-lot4.test.mjs
// Véhicules et flotte (190 à 260 triangles, 4 organes, moyeux), habitants 1:1 et héros, tampon commun, véhicule et héros de chaque monde.
import test from 'node:test';
import assert from 'node:assert/strict';
import {auditGeometry} from '../src/vbo/geo-primitives.mjs';
import * as V from '../src/vbo/vehicles-fleet.mjs';
import {createHomme, createFemme, createEnfant, createSilhouette, HEROES, CITIZEN_BUDGET, HERO_BUDGET} from '../src/vbo/characters-heroes.mjs';
import {buildMegaVBO, findModel, ANIM, MEGA_BUDGET_BYTES} from '../assets/cosmic/world-v10/mega-vbo-factory.mjs';
import {WORLD_MODELS} from '../assets/cosmic/world-v10/cosmic-world-models.mjs';
import {heroOf, slotLooks, stageSlots, FLEET_SLOTS, SURFACE_FAMILIES} from '../assets/cosmic/world-v10/cosmic-village.mjs';
// Interface standard, CCW, occlusion 0,35 à 1, organes 0 à 3, un pivot par moyeu employé ; renvoie [y min, y max].
const ok = (m, label) => {
  const n = m.positions.length / 3, a = auditGeometry(m);
  assert.ok(m.indices instanceof Uint16Array && m.normals.length === n * 3 && m.ao.length === n && m.partIds.length === n && m.materialIds.length === n, label + ' : interface');
  assert.equal(m.triCount, m.indices.length / 3, label + ' : triCount');
  assert.equal(a.reversed, 0, label + ' : faces retournées'); assert.equal(a.degenerate, 0, label + ' : triangles dégénérés');
  assert.ok(a.aoMin >= .35 - 1e-6 && a.aoMax <= 1, label + ' : occlusion ' + a.aoMin + '…' + a.aoMax);
  assert.ok(m.partIds.every(p => p <= 3), label + ' : organes 0 à 3');
  if (m.hubIds){
    assert.equal(m.hubIds.length, n);
    for (const h of new Set(m.hubIds)) if (h) assert.ok(h <= 5 && m.pivots[h + 2]?.length === 4, label + ' : pivot du moyeu ' + h);
  }
  let y0 = Infinity, y1 = -Infinity; for (let i = 1; i < m.positions.length; i += 3){ y0 = Math.min(y0, m.positions[i]); y1 = Math.max(y1, m.positions[i]); }
  return [y0, y1];
};
const GROUND = ['createCamionCargo', 'createPorteGuerre', 'createChenillette'], OTHERS = ['createBarge', 'createNavetteFoyer', 'createCollecteur', 'createEscorteur'];
test('véhicules et flotte : 190 à 260 triangles, 4 organes, roues posées au sol', () => {
  for (const k of [...GROUND, ...OTHERS]){
    const m = V[k](), [y0] = ok(m, k);
    assert.ok(m.triCount >= V.VEHICLE_BUDGET.min && m.triCount <= V.VEHICLE_BUDGET.max, k + ' : ' + m.triCount + ' triangles');
    assert.deepEqual([...new Set(m.partIds)].sort(), [0, 1, 2, 3], k + ' : 4 organes');
    if (GROUND.includes(k)) assert.ok(Math.abs(y0) < .01, k + ' : posé au sol (' + y0 + ')');
  }
});
test('habitants à leur taille réelle et héros par strates', () => {
  for (const [make, h] of [[createHomme, 1], [createFemme, .94], [createEnfant, .62]]){
    const m = make(), [y0, y1] = ok(m, make.name);
    assert.ok(Math.abs(y1 - h) < .02 && Math.abs(y0) < .01, make.name + ' : hauteur ' + y1);
    assert.ok(m.triCount >= CITIZEN_BUDGET.min && m.triCount <= CITIZEN_BUDGET.max, make.name + ' : ' + m.triCount + ' triangles');
  }
  const s = createSilhouette(); ok(s, 'silhouette'); assert.ok(s.triCount <= CITIZEN_BUDGET.ambiance, 'silhouette : ' + s.triCount);
  for (const [k, h] of Object.entries(HEROES)){
    const m = h.build(); ok(m, k);
    assert.ok(m.triCount >= HERO_BUDGET.min && m.triCount <= HERO_BUDGET.max, k + ' : ' + m.triCount + ' triangles');
  }
});
test('tampon commun : moyeux dans l\'octet 19, < 1,6 Mio, indices 16 bits, verrou gazeuse', () => {
  const a = buildMegaVBO(WORLD_MODELS), u8 = new Uint8Array(a.vertices);
  assert.ok(a.bytes < MEGA_BUDGET_BYTES && a.bytes < 1.6 * 1048576, a.bytes + ' octets');
  assert.ok(a.indices instanceof Uint16Array && a.vertexCount < 65536);
  const t = a.table.find(x => x.key === 'porte-guerre'), hubs = new Set();
  for (let v = t.firstVertex; v < t.firstVertex + t.vertexCount; v++) hubs.add(u8[v * 20 + 19]);
  assert.deepEqual([...hubs].sort(), [0, 1, 2, 3], 'porte-guerre : trois essieux');
  assert.ok(t.anim === ANIM.VEHICLE && t.pivots.length === 6);
  assert.equal(a.table.find(x => x.key === 'dragon-ancien').anim, ANIM.CREATURE);
  // Verrou gazeuse : la flotte n'appelle que des maquettes qui volent (vaisseaux, amiral sur son disque), aucun bâtiment des mondes.
  for (const S of FLEET_SLOTS){
    const k = slotLooks(S, 'gas', 5).map(r => findModel(a.table, 'gas', r)).find(i => i >= 0);
    assert.ok(k >= 0 && S.y > 1, S.role + ' : au-dessus des nuages');
    assert.ok(a.table[k].anim === ANIM.SHIP || a.table[k].key === 'amiral-anneau', S.role + ' : ' + a.table[k].key);
  }
  for (const r of ['atelier', 'monument']) assert.equal(findModel(a.table, 'gas', r), -1, 'gazeuse : aucun ' + r);
});
test('véhicule et héros de chaque monde', () => {
  const a = buildMegaVBO(WORLD_MODELS), S3 = stageSlots(3).find(S => S.role === 'vehicule' && S.stage === 3);
  const want = {earth: 'camion-cargo', rock: 'porte-guerre', volcanic: 'porte-guerre', aquatic: 'barge', ice: 'chenillette', spectralMetallic: 'navette-foyer'};
  for (const w of SURFACE_FAMILIES){
    const k = slotLooks(S3, w, 1).map(r => findModel(a.table, w, r)).find(i => i >= 0);
    assert.equal(a.table[k].key, want[w], w);
    for (const strata of [1, 2, 3]) for (const doctrine of [0, 4]){
      const h = heroOf(w, doctrine, strata); assert.ok(h && findModel(a.table, w, h) >= 0, w + ' strate ' + strata);
    }
  }
  assert.equal(heroOf('gas', 5, 1), 'amiral-anneau');
});
