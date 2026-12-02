// Adaptateurs facultatifs pour les descripteurs build() de cosmic-world-models.mjs.
import { MAT } from '../geo-primitives.mjs';
import { createFoyer, createAtelier, createMonument } from './buildings-7worlds.mjs';
import * as fleet from './fleet-gaseous.mjs';
import * as humans from './characters-heroes.mjs';

const worlds = new Map([
  ['earth', ['terre', MAT.PLASTER, MAT.ROOF, MAT.BRASS]],
  ['aquatic', ['aquatique', MAT.CORAL, MAT.PEARL, MAT.GLASS]],
  ['rock', ['roche', MAT.STONE, MAT.BASALT, MAT.METAL]],
  ['volcanic', ['volcanique', MAT.BASALT, MAT.OBSIDIAN, MAT.LAVA]],
  ['ice', ['glace', MAT.ICE, MAT.SNOW, MAT.GLASS]],
  ['spectralMetallic', ['spectrale-metallique', MAT.METAL, MAT.OBSIDIAN, MAT.CRYSTAL]]
]);
const buildings = new Map([['foyer', createFoyer], ['atelier', createAtelier], ['monument', createMonument]]);
export function buildBuilding(world, role) {
  if (!worlds.has(world) || !buildings.has(role)) throw new RangeError('Monde de surface ou rôle inconnu');
  const [family, wall, roof, accent] = worlds.get(world);
  return buildings.get(role)(family, {wall, roof, accent, base: MAT.STONE, glass: MAT.GLASS, trim: MAT.BRASS});
}

const ships = new Map([
  ['navette', [fleet.createNavetteFoyer, fleet.FLEET_PIVOTS.navetteFoyer]],
  ['collecteur', [fleet.createCollecteurLourd, fleet.FLEET_PIVOTS.collecteurLourd]],
  ['escorteur', [fleet.createEscorteurBlitz60s, fleet.FLEET_PIVOTS.escorteurBlitz60s]],
  ['citadelle', [fleet.createCitadelleAnneau, fleet.FLEET_PIVOTS.citadelleAnneau]]
]);
export function buildShip(role) {
  if (!ships.has(role)) throw new RangeError('Rôle de flotte inconnu');
  const [build, p] = ships.get(role);
  const g = build({hull: MAT.HULL, metal: MAT.METAL, glass: MAT.GLASS, ember: MAT.LAVA,
    tank: MAT.PAINT, crystal: MAT.CRYSTAL, trim: MAT.BRASS});
  // Les deux citernes du collecteur restent solidaires de leur berceau.
  g.pivots = [[p[3],p[4],p[5],0], [p[6],p[7],p[8],role === 'collecteur' ? -1 : 1],
    [p[9],p[10],p[11],role === 'collecteur' ? 2 : 1]];
  return g;
}

export function buildHuman(profile, level, strata = 4) {
  const materials = {suit: MAT.CLOTH_BOTTOM, armor: MAT.CLOTH_TOP, boots: MAT.SHOE,
    collar: MAT.BRASS, visor: MAT.GLASS, helmet: MAT.HULL, insignia: MAT.LAMP};
  let g;
  switch (level) {
    case 'ambiance': g = humans.createPNJAmbiance(profile, materials); break;
    case 'heroique': g = humans.createPNJHeroique(profile, materials); break;
    case 'heros': g = humans.createHeros(profile, strata, materials); break;
    default: throw new RangeError('Niveau de personnage inconnu');
  }
  const h = humans.CHARACTER_HEIGHTS[profile];
  for (let i = 0; i < g.partIds.length; i++) {
    const part = g.partIds[i], right = g.positions[3*i] > 0;
    if (part === 1) g.partIds[i] = right ? 3 : 1;
    else if (part === 2) g.partIds[i] = right ? 1 : 0;
    else g.partIds[i] = 0;
  }
  g.pivots = [[0,.44*h,0,0], [0,0,0,-1], [.14*h,.72*h,0,2]];
  return g;
}
