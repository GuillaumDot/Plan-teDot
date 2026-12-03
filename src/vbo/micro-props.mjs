// Pack cosmique · LOT 5 (Claude, 02/12/2026) : micro-props d'ambiance par biome pour le tampon commun (mega-vbo-factory.mjs).
// Interface standard de geo-primitives.mjs (CCW vu de l'extérieur, occlusion cuite 0,35 à 1, indices 16 bits), 12 à 30 triangles
// par prop, posés sur le sol (y = 0), 1 u = un adulte. Feuillages en CLOTH_TOP : le shader des instances les teinte selon le biome
// (matière d'instance PROP_INSTANCE_MAT, tenue = indice du biome). Flamme du feu de camp en LAVA (émissive), qui vacille au tempo.
// Pur calcul : aucun DOM, aucun GL. Dessins originaux (formes simples à facettes), aucune ressource tierce.
import {MAT as M, createGeo, box, quad, cylinder, cone, lathe, orb, panel, finish} from './geo-primitives.mjs';
export const PROP_BUDGET = Object.freeze({min: 12, max: 30});
export const CRATE_SIZE = .42;            // arête d'une caisse (u)
export const PROP_INSTANCE_MAT = 16;      // matière d'instance des props (couleur du feuillage par biome dans le shader)
// Biomes (tenue des instances de props et des héros) : ordre fixe partagé avec le shader (FOLIAGE, BIOME).
export const BIOMES = Object.freeze(['earth', 'aquatic', 'rock', 'volcanic', 'ice', 'spectralMetallic', 'gas']);
export const biomeIndex = world => Math.max(0, BIOMES.indexOf(world));
const PI = Math.PI;
const done = g => finish(g, {ao: {length: .6}});
// Arbres : un par monde (feuillu, palmier, cactus, arbre mort, sapin, arbre de cristal).
export function createArbre() {   // feuillu tempéré : tronc et houppier facetté (30 triangles)
  const g = createGeo();
  cylinder(g, {at: [0, 0, 0], mat: M.TIMBER}, .09, .95, 5, '');
  orb(g, {at: [0, 1.3, 0], mat: M.CLOTH_TOP}, .55, 5, 3);
  return done(g);
}
export function createPalmier() {   // tronc effilé, quatre palmes qui retombent (24 triangles)
  const g = createGeo(), droop = .55;
  lathe(g, {at: [0, 0, 0], mat: M.TIMBER}, [[.1, 0], [.06, 1.6]], 4, {caps: ''});
  for (let k = 0; k < 4; k++){
    const a = k * PI / 2 + .4, r = .5 * Math.cos(droop);
    panel(g, {at: [Math.sin(a) * r, 1.58 - .5 * Math.sin(droop), Math.cos(a) * r], yaw: a, pitch: PI / 2 + droop, mat: M.CLOTH_TOP}, .14, .5);
  }
  return done(g);
}
export function createCactus() {   // colonne côtelée et un bras levé (27 triangles)
  const g = createGeo();
  lathe(g, {at: [0, 0, 0], mat: M.CLOTH_TOP}, [[.15, 0], [.15, .75], [0, .92]], 5, {caps: ''});
  lathe(g, {at: [.1, .36, 0], roll: -.75, mat: M.CLOTH_TOP}, [[.07, 0], [.07, .3], [0, .38]], 4, {caps: ''});
  return done(g);
}
export function createArbreMort() {   // tronc calciné et trois branches nues (14 triangles)
  const g = createGeo();
  cone(g, {at: [0, 0, 0], mat: M.BASALT}, .13, 1.45, 5, '');
  for (let k = 0; k < 3; k++) cone(g, {at: [0, .55 + k * .22, 0], roll: -.95 + k * .12, yaw: k * 2.2 + .3, mat: M.BASALT}, .045, .55 - k * .08, 3, '');
  return done(g);
}
export function createSapin() {   // deux étages de branches et une coiffe de neige (30 triangles)
  const g = createGeo();
  cylinder(g, {at: [0, 0, 0], mat: M.TIMBER}, .07, .45, 4, '');
  cone(g, {at: [0, .35, 0], mat: M.CLOTH_TOP}, .55, .85, 5, 'b');
  cone(g, {at: [0, .85, 0], mat: M.CLOTH_TOP, yaw: .6}, .4, .7, 5, 'b');
  cone(g, {at: [0, 1.3, 0], mat: M.SNOW}, .2, .35, 4, 'b');
  return done(g);
}
export function createArbreCristal() {   // souche d'obsidienne et trois éclats de cristal (22 triangles, lumineux la nuit)
  const g = createGeo();
  cone(g, {at: [0, 0, 0], mat: M.OBSIDIAN}, .1, .7, 4, '');
  for (let k = 0; k < 3; k++) cone(g, {at: [0, .45, 0], roll: k === 0 ? 0 : .5, yaw: k * 2.1, mat: M.CRYSTAL}, .14, .75 - k * .12, 4, 'b');
  return done(g);
}
// Rocher : bloc principal et galet (27 triangles) ; matière selon le monde (pierre, basalte, glace, obsidienne).
export function createRocher(mat = M.STONE) {
  const g = createGeo();
  lathe(g, {at: [0, 0, 0], mat}, [[.45, 0], [.38, .3], [0, .42]], 5, {caps: '', phase: .3});
  lathe(g, {at: [.52, 0, .18], mat}, [[.22, 0], [.16, .14], [0, .2]], 4, {caps: ''});
  return done(g);
}
// Cristaux : quatre aiguilles inclinées (18 triangles) ; glace, cristal arcanique (lumineux) ou obsidienne.
export function createCristaux(mat = M.CRYSTAL) {
  const g = createGeo();
  cone(g, {at: [0, 0, 0], mat}, .16, .8, 5, '');
  cone(g, {at: [.18, 0, .05], roll: -.45, mat}, .11, .55, 5, '');
  cone(g, {at: [-.12, 0, .14], roll: .5, pitch: .3, mat}, .1, .45, 4, '');
  cone(g, {at: [.02, 0, -.17], pitch: -.5, mat}, .09, .4, 4, '');
  return done(g);
}
// Feu de camp : cercle de pierres (anneau à facettes) et flamme de lave (28 triangles).
export function createFeuDeCamp() {
  const g = createGeo();
  lathe(g, {at: [0, 0, 0], mat: M.STONE}, [[.48, 0], [.4, .13], [.28, 0]], 6, {caps: ''});
  cone(g, {at: [0, .02, 0], mat: M.LAVA}, .2, .5, 4, '');
  return done(g);
}
// Caisse de 0,42 u : cinq faces (posée au sol) et quatre sangles de métal (18 triangles).
export function createCaisse() {
  const g = createGeo(), h = CRATE_SIZE / 2;
  box(g, {at: [0, h, 0], mat: M.CRATE}, [h, h, h], '-y');
  for (const [f, x, z] of [['+z', 0, h + .003], ['-z', 0, -h - .003], ['+x', h + .003, 0], ['-x', -h - .003, 0]])
    quad(g, {at: [x, h, z], mat: M.METAL}, f[1] === 'z' ? [h * .98, .035, .003] : [.003, .035, h * .98], f);
  return done(g);
}
// Pont simple (passerelle de 3 u) : tablier de planches et deux bordures (20 triangles), le long de z.
export function createPont() {
  const g = createGeo();
  box(g, {at: [0, .12, 0], mat: M.TIMBER}, [.42, .05, 1.5]);
  for (const s of [-1, 1]) panel(g, {at: [s * .4, .27, 0], yaw: PI / 2, mat: M.TIMBER}, 1.5, .1);
  return done(g);
}
// Catalogue par biome : rôle → fabrique (mondes servis). Les mondes absents d'un rôle n'ont pas ce prop.
export const PROP_MODELS = Object.freeze([
  {key: 'arbre-feuillu', role: 'arbre', world: 'earth', build: createArbre},
  {key: 'palmier', role: 'arbre', world: 'aquatic', build: createPalmier},
  {key: 'cactus', role: 'arbre', world: 'rock', build: createCactus},
  {key: 'arbre-mort', role: 'arbre', world: 'volcanic', build: createArbreMort},
  {key: 'sapin', role: 'arbre', world: 'ice', build: createSapin},
  {key: 'arbre-cristal', role: 'arbre', world: 'spectralMetallic', build: createArbreCristal},
  {key: 'rocher', role: 'rocher', world: 'earth', worlds: ['aquatic', 'rock'], build: () => createRocher(M.STONE)},
  {key: 'rocher-basalte', role: 'rocher', world: 'volcanic', build: () => createRocher(M.BASALT)},
  {key: 'rocher-glace', role: 'rocher', world: 'ice', build: () => createRocher(M.ICE)},
  {key: 'rocher-obsidienne', role: 'rocher', world: 'spectralMetallic', build: () => createRocher(M.OBSIDIAN)},
  {key: 'cristaux-glace', role: 'cristal', world: 'ice', build: () => createCristaux(M.ICE)},
  {key: 'cristaux', role: 'cristal', world: 'spectralMetallic', build: () => createCristaux(M.CRYSTAL)},
  {key: 'cristaux-obsidienne', role: 'cristal', world: 'volcanic', build: () => createCristaux(M.OBSIDIAN)},
  {key: 'feu-de-camp', role: 'feu', world: '*', build: createFeuDeCamp},
  {key: 'caisse', role: 'caisse', world: '*', build: createCaisse},
  {key: 'pont', role: 'pont', world: 'aquatic', build: createPont}
].map(o => Object.freeze(o)));
