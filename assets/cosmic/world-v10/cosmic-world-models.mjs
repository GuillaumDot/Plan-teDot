// Pack cosmique · LOT 3 (Claude, 02/12/2026) : catalogue des maquettes des mondes pour le tampon commun (mega-vbo-factory.mjs).
// Chaque entrée : {key, anim, role, world, build} ; build() renvoie l'interface standard de src/vbo/geo-primitives.mjs.
// Rôles : 'foyer', 'atelier', 'monument' (au sol, mondes à surface) ; 'citadelle' (flotte gazeuse, jamais au sol).
// Sur Terre, le foyer reste la maison à 3 strates du LOT 2 (entrée '*' de la fabrique) ; les personnages et héros viendront ensuite.
import {ANIM} from './mega-vbo-factory.mjs';
import {BUILDING_WORLDS, createFoyer, createAtelier, createMonument, createCitadelleAnneau} from '../../../src/vbo/buildings-7worlds.mjs';
const entry = (role, world, anim, build) => Object.freeze({key: role + '-' + world, anim, role, world, build});
export const WORLD_MODELS = Object.freeze([
  ...BUILDING_WORLDS.filter(w => w !== 'earth').map(w => entry('foyer', w, ANIM.BUILDING, () => createFoyer(w))),
  ...BUILDING_WORLDS.map(w => entry('atelier', w, ANIM.BUILDING, () => createAtelier(w))),
  ...BUILDING_WORLDS.map(w => entry('monument', w, ANIM.BUILDING, () => createMonument(w))),
  entry('citadelle', 'gas', ANIM.SHIP, createCitadelleAnneau)
]);
