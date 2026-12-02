import {buildBuilding, buildHuman, buildShip} from './lot4.mjs';
import {createBuggy, createChariot, createTraineau} from './vehicles-ground.mjs';

export function arcadeCatalogue(standard) {
  const result = [];
  for (const model of standard) {
    const {role, world} = model;
    if (['foyer','atelier','monument'].includes(role)) {
      result.push({...model, build: () => buildBuilding(world, role)});
    } else if (['navette','collecteur','escorteur','citadelle'].includes(role)) {
      result.push({...model, build: () => buildShip(role)});
    } else if (['homme','femme','enfant','ambiance'].includes(role)) {
      const profile = role === 'homme' || role === 'ambiance' ? 'adulte' : role;
      result.push({...model, build: () => buildHuman(profile, role === 'ambiance' ? 'ambiance' : 'heroique')});
    } else if (model.key === 'camion-cargo') {
      result.push({...model, key: 'buggy', build: createBuggy});
    } else if (model.key === 'porte-guerre') {
      result.push({...model, world: 'volcanic', worlds: []},
        {...model, key: 'chariot', worlds: [], build: createChariot});
    } else if (model.key === 'chenillette') {
      result.push({...model, key: 'traineau', build: createTraineau});
    } else {
      result.push(model);
    }
  }
  const house = standard.find(m => m.role === 'foyer');
  result.push({...house, key:'foyer-earth', world:'earth', build: () => buildBuilding('earth','foyer')});
  return result;
}
