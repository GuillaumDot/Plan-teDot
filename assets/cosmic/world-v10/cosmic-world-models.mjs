// Pack cosmique · LOT 3 (Claude, 02/12/2026) : catalogue des maquettes des mondes pour le tampon commun (mega-vbo-factory.mjs).
// Chaque entrée : {key, anim, role, world, build, worlds?, lift?, water?} ; build() renvoie l'interface standard de src/vbo/geo-primitives.mjs.
// Rôles : 'foyer', 'atelier', 'monument' (au sol, mondes à surface) ; 'citadelle', 'navette', 'collecteur', 'escorteur' (flotte gazeuse,
// jamais au sol) ; 'vehicule' et 'cargo' (véhicules au sol) ; 'homme', 'femme', 'enfant', 'ambiance' (habitants) ; clés des héros ;
// LOT 5 : 'arbre', 'rocher', 'cristal', 'feu', 'caisse', 'pont' (micro-props, src/vbo/micro-props.mjs) ;
// LOT 8 : 'capsule', 'asteroide-a', 'asteroide-b', 'meteore', 'trainee' (src/vbo/orbital-events-vbo.mjs).
// Sur Terre, le foyer reste la maison à 3 strates du LOT 2 et le véhicule de la tranche reste le porte-convoi (entrées '*' de la fabrique).
import {ANIM, buildMegaVBO} from './mega-vbo-factory.mjs';
import {BUILDING_WORLDS, createFoyer, createAtelier, createMonument, createCitadelleAnneau} from '../../../src/vbo/buildings-7worlds.mjs';
import {createCamionCargo, createPorteGuerre, createBarge, createChenillette, createNavetteFoyer, createCollecteur, createEscorteur} from '../../../src/vbo/vehicles-fleet.mjs';
import {createHomme, createFemme, createEnfant, createSilhouette, HEROES} from '../../../src/vbo/characters-heroes.mjs';
import {PROP_MODELS} from '../../../src/vbo/micro-props.mjs';
import {EVENT_MODELS} from '../../../src/vbo/orbital-events-vbo.mjs';
const entry = (role, world, anim, build, extra = {}) => Object.freeze({key: role + '-' + world, anim, role, world, build, ...extra});
export const WORLD_MODELS = Object.freeze([
  ...BUILDING_WORLDS.filter(w => w !== 'earth').map(w => entry('foyer', w, ANIM.BUILDING, () => createFoyer(w))),
  ...BUILDING_WORLDS.map(w => entry('atelier', w, ANIM.BUILDING, () => createAtelier(w))),
  ...BUILDING_WORLDS.map(w => entry('monument', w, ANIM.BUILDING, () => createMonument(w))),
  entry('citadelle', 'gas', ANIM.SHIP, createCitadelleAnneau),
  // LOT 4 : un véhicule par monde (le porte-guerre sert la Rocheuse et la Volcanique ; la barge ne se pose que sur l'eau).
  entry('cargo', 'earth', ANIM.VEHICLE, createCamionCargo, {key: 'camion-cargo'}),
  entry('vehicule', 'rock', ANIM.VEHICLE, createPorteGuerre, {key: 'porte-guerre', worlds: ['volcanic']}),
  entry('vehicule', 'aquatic', ANIM.VEHICLE, createBarge, {key: 'barge', water: true}),
  entry('vehicule', 'ice', ANIM.VEHICLE, createChenillette, {key: 'chenillette'}),
  // Flotte gazeuse ; la navette-foyer vole aussi au-dessus du village spectral.
  entry('navette', 'gas', ANIM.SHIP, createNavetteFoyer, {key: 'navette-foyer', worlds: ['spectralMetallic'], lift: 1.4}),
  entry('collecteur', 'gas', ANIM.SHIP, createCollecteur, {key: 'collecteur'}),
  entry('escorteur', 'gas', ANIM.SHIP, createEscorteur, {key: 'escorteur'}),
  // Habitants (cercle héroïque à leur taille réelle, cercle d'ambiance) et héros par strates (valables sur tous les mondes).
  entry('homme', '*', ANIM.HUMAN, createHomme, {key: 'homme'}),
  entry('femme', '*', ANIM.HUMAN, createFemme, {key: 'femme'}),
  entry('enfant', '*', ANIM.HUMAN, createEnfant, {key: 'enfant'}),
  entry('ambiance', '*', ANIM.HUMAN, createSilhouette, {key: 'silhouette'}),
  ...Object.entries(HEROES).map(([k, h]) => entry(k, '*', h.creature ? ANIM.CREATURE : ANIM.HUMAN, h.build, {key: k})),
  // LOT 5 : micro-props d'ambiance par biome (arbres, rochers, cristaux, feu de camp, caisse, pont), immobiles (la flamme vacille).
  ...PROP_MODELS.map(p => entry(p.role, p.world, ANIM.BUILDING, p.build, {key: p.key, ...(p.worlds ? {worlds: p.worlds} : {})})),
  // LOT 8 : événements orbitaux (capsule-émissaire, ceinture d'astéroïdes, météore, traînée d'entrée) : tranche d'instances « événements »,
  // valables sur tous les mondes, jamais posées par la disposition du village.
  ...EVENT_MODELS.map(e => entry(e.role, '*', e.anim === 'ship' ? ANIM.SHIP : ANIM.ROCK, e.build, {key: e.key, events: true, orbit: !!e.orbit}))
]);
// Fabrique du tampon commun (maquettes du LOT 2 et des 7 mondes) : Worker module (comme la cuisson V10), repli sur le fil principal.
export function loadWorldAtlas() {
  return new Promise((resolve, reject) => {
    let worker = null;
    const local = () => { try { resolve(buildMegaVBO(WORLD_MODELS)); } catch (e){ reject(e); } };
    try { worker = new Worker(new URL('./cosmic-models-worker.mjs', import.meta.url), {type: 'module'}); }
    catch (_){ local(); return; }
    const done = () => { try { worker.terminate(); } catch (_){ /* rien */ } };
    worker.onmessage = ({data}) => { done(); if (data?.ok) resolve(data.atlas); else reject(Error(data?.error || 'maquettes indisponibles')); };
    worker.onerror = e => { done(); local(); e.preventDefault?.(); };
    worker.postMessage(1);
  });
}
