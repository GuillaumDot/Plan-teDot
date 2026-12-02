import test from 'node:test';
import assert from 'node:assert/strict';
import {auditGeometry} from '../src/vbo/geo-primitives.mjs';
import * as vehicles from '../src/vbo/variantes-arcade/vehicles-ground.mjs';
import {loadWorldAtlas} from '../assets/cosmic/world-v10/cosmic-world-models.mjs';
import {findModel} from '../assets/cosmic/world-v10/mega-vbo-factory.mjs';

test('buggy, chariot et traîneau : échelle, quatre organes, budget et normales', () => {
  for (const build of Object.values(vehicles)) {
    const g = build(), audit = auditGeometry(g);
    assert.deepEqual(g,build());
    assert.equal(audit.reversed + audit.degenerate,0);
    assert(audit.aoMin >= .35-1e-6 && audit.aoMax <= 1);
    assert(g.triCount >= 190 && g.triCount <= 260);
    assert.deepEqual([...new Set(g.partIds)].sort(),[0,1,2,3]);
    assert(Math.abs(Math.min(...g.positions.filter((_,i) => i%3 === 1))) < 1e-5);
    for (const hub of new Set(g.hubIds)) if (hub) assert.equal(g.pivots[2+hub].length,4);
  }
});

test('la sélection arcade dessert les mondes, conserve la flotte et tient dans le palier 1', async () => {
  const standard = await loadWorldAtlas(false), arcade = await loadWorldAtlas(true);
  assert.equal(standard.table.length,39);
  assert.equal(arcade.table.length,41);
  assert(arcade.indices instanceof Uint16Array && arcade.bytes < 1048576);
  for (const [world,role,key] of [['earth','cargo','buggy'],['earth','foyer','foyer-earth'],
    ['rock','vehicule','chariot'],['volcanic','vehicule','porte-guerre'],['ice','vehicule','traineau'],
    ['aquatic','vehicule','barge'],['gas','citadelle','citadelle-gas'],['spectralMetallic','navette','navette-foyer']]) {
    assert.equal(arcade.table[findModel(arcade.table,world,role)]?.key,key);
  }
  assert.equal(findModel(arcade.table,'gas','atelier'),-1);
  assert(arcade.table.some(m => m.key === 'dragon-ancien'));
});
