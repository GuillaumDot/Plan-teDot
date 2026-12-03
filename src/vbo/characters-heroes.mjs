// Pack cosmique · LOT 4 (Claude, 02/12/2026) : habitants (silhouettes à 6 blocs, échelle 1:1) et héros par strates.
// Interface standard de geo-primitives.mjs (CCW vu de l'extérieur, occlusion cuite 0,35 à 1, indices 16 bits) + pivots et moyeux.
// Organes : 0 corps (fixe) ; 1 jambes (ailes des dragons) ; 2 cheveux, cape, pans de manteau (queue des dragons) ;
// 3 bras droit et objet tenu (tête des dragons). Pivots : [hanche, —, épaule droite (axe z)] ; dragons : moyeux 1 et 2 = ailes.
// Tailles : homme 1 u, femme 0,94 u, enfant 0,62 u ; cercle héroïque 90 à 140 triangles, cercle d'ambiance ~30 ;
// héros 140 à 220 triangles, agrandis de 1,25 et cerclés d'or par le shader (bit isHero). Couleurs des tenues : graine
// de l'instance (habitants) ou doctrine de la planète (héros, matière CLOTH_TOP). Dessins originaux, sans reprise d'œuvre existante.
import {createGeo, box, chamferBox, lathe, cylinder, cone, orb, gable, quad, finish, MAT} from './geo-primitives.mjs';
const M = MAT, PI = Math.PI, X = 0, Y = 1, Z = 2;
export const CITIZEN_BUDGET = Object.freeze({min: 90, max: 140, ambiance: 34});
export const HERO_BUDGET = Object.freeze({min: 140, max: 220});
// Proportions (u) : hanche, chaussure [hx, hy, hz], écart des jambes, jambe [hx, hz], bassin, buste (centre, demi-tailles),
// tête, cheveux, bras (écart, centre, demi-tailles), main.
const MAN = {hip: .47, shoe: [.06, .035, .085], legX: .075, leg: [.055, .06], pelvis: [.135, .05, .07], torsoY: .67, torso: [.155, .13, .085],
  headY: .885, head: [.07, .08, .075], hairY: .975, hair: [.078, .028, .085], armX: .2, armY: .64, arm: [.042, .15, .045], hand: .035};
const WOMAN = {hip: .44, shoe: [.052, .033, .078], legX: .065, leg: [.048, .052], skirt: [.17, .125, .16], torsoY: .62, torso: [.135, .1, .075],
  headY: .82, head: [.065, .075, .07], hairY: .915, hair: [.072, .025, .08], armX: .18, armY: .58, arm: [.038, .14, .04], hand: 0};
const CHILD = {hip: .27, shoe: [.04, .025, .06], legX: .05, leg: [.038, .042], pelvis: [.095, .04, .055], torsoY: .395, torso: [.1, .085, .06],
  headY: .535, head: [.065, .065, .065], hairY: .605, hair: [.07, .02, .072], armX: .13, armY: .37, arm: [.03, .1, .032], hand: 0, plain: true};
// Silhouette à 6 blocs (2 jambes, buste, tête, 2 bras) + chaussures, bassin ou jupe, cheveux, mains. o : matières et options.
// Renvoie les pivots [hanche, —, épaule droite].
function figure(g, P, o = {}) {
  const legMat = o.legMat ?? M.CLOTH_BOTTOM, armMat = o.armMat ?? (P.hand ? M.CLOTH_TOP : M.SKIN);
  for (const s of [-1, 1]){
    box(g, {at: [s * P.legX, P.shoe[1], P.shoe[2] * .25], mat: o.bootMat ?? M.SHOE, part: 1}, P.shoe, '-y');
    box(g, {at: [s * P.legX, (2 * P.shoe[1] + P.hip) / 2, 0], mat: legMat, part: 1}, [P.leg[0], (P.hip - 2 * P.shoe[1]) / 2, P.leg[1]], '+y-y');
  }
  if (o.coat) lathe(g, {at: [0, P.hip - o.coat[2], 0], mat: o.coatMat ?? M.CLOTH_TOP, part: o.coatPart ?? 2}, [[o.coat[0], 0], [o.coat[1], o.coat[2] + .06]], 6, {caps: 'b'});
  else if (P.skirt) lathe(g, {at: [0, P.hip - .08, 0], mat: legMat}, [[P.skirt[0], 0], [P.skirt[1], P.skirt[2]]], 6, {caps: 'b'});
  else box(g, {at: [0, P.hip + P.pelvis[1] - .02, 0], mat: legMat}, P.pelvis);
  const torsoMat = o.torsoMat ?? M.CLOTH_TOP;
  if (P.plain) box(g, {at: [0, P.torsoY, 0], mat: torsoMat}, P.torso, '-y');
  else chamferBox(g, {at: [0, P.torsoY, 0], mat: torsoMat}, P.torso, P.torso[0] * .27, '-y');
  box(g, {at: [0, P.headY, .005], mat: M.SKIN}, P.head, '-y');
  if (o.hair !== false) box(g, {at: [0, P.hairY, -.012], mat: M.HAIR, part: 2}, P.hair, '-y');
  for (const s of [-1, 1]){
    const part = s > 0 ? 3 : 0;
    box(g, {at: [s * P.armX, P.armY, 0], mat: armMat, part}, P.arm, '+y');
    if (P.hand && o.hands !== false) box(g, {at: [s * P.armX, P.armY - P.arm[1] - P.hand, 0], mat: M.SKIN, part}, [P.hand, P.hand, P.hand], '+y');
  }
  return [[0, P.hip, 0, X], null, [P.armX, P.armY + P.arm[1], 0, Z]];
}
const done = (g, pivots, ground = true) => finish(g, {ao: {length: .6, ground}, pivots});
// --- Habitants : cercle héroïque (à leur taille réelle) et cercle d'ambiance ---
export function createHomme() { const g = createGeo(); return done(g, figure(g, MAN)); }
export function createFemme() {
  const g = createGeo(), pv = figure(g, WOMAN);
  box(g, {at: [0, WOMAN.headY - .04, -.072], mat: M.HAIR, part: 2}, [.066, .11, .02], '+y');   // cheveux longs dans le dos
  return done(g, pv);
}
export function createEnfant() { const g = createGeo(); return done(g, figure(g, CHILD)); }
// Ambiance (~30 triangles) : jambes, buste, tête ; épaule sans bras (le shader ne fait pas saluer une silhouette).
export function createSilhouette() {
  const g = createGeo();
  box(g, {at: [0, .24, 0], mat: M.CLOTH_BOTTOM, part: 1}, [.12, .24, .06], '+y-y');
  box(g, {at: [0, .66, 0], mat: M.CLOTH_TOP}, [.16, .18, .085], '-y');
  box(g, {at: [0, .9, 0], mat: M.SKIN}, [.07, .08, .075], '-y');
  return done(g, [[0, .48, 0, X], null, [.16, .82, 0, Z]]);
}
// --- Héros par strates (MASTER_BUILD_V2 §4) ---
// Héros de Royaume : armure, casque à plumet (2), cape (2), bouclier, épée au poing (3) : il salue l'épée levée (pose 1).
export function createHerosRoyaume() {
  const g = createGeo();
  const pv = figure(g, MAN, {legMat: M.METAL, armMat: M.METAL, torsoMat: M.METAL, bootMat: M.METAL, hair: false, coat: [.18, .15, .14], coatMat: M.CLOTH_TOP, coatPart: 0});
  box(g, {at: [0, .955, -.005], mat: M.METAL}, [.078, .06, .085], '-y');
  box(g, {at: [0, 1.04, -.03], mat: M.CLOTH_TOP, part: 2}, [.02, .05, .07]);
  box(g, {at: [0, .58, -.11], mat: M.CLOTH_TOP, part: 2}, [.16, .24, .012], '+y');
  quad(g, {at: [0, .68, .091], mat: M.CLOTH_TOP}, [.09, .11, .003], '+z');
  box(g, {at: [-.25, .6, .06], mat: M.BRASS}, [.02, .14, .11]);
  quad(g, {at: [-.271, .6, .06], mat: M.CLOTH_TOP}, [.003, .08, .06], '-x');
  box(g, {at: [.2, .44, .26], mat: M.METAL, part: 3}, [.012, .03, .22]);
  box(g, {at: [.2, .44, .05], mat: M.BRASS, part: 3}, [.06, .02, .015]);
  return done(g, pv);
}
// Chef brigand (strate I) : bras nus, bandana (2), barbe, épaulières de fourrure à pointes, sacoches, hache (3).
export function createChefBrigand() {
  const g = createGeo();
  const pv = figure(g, MAN, {armMat: M.SKIN, hands: false, hair: false});
  box(g, {at: [0, .96, -.01], mat: M.CLOTH_TOP, part: 2}, [.08, .035, .088], '-y');
  box(g, {at: [0, .835, .07], mat: M.HAIR}, [.06, .045, .02], '+y');
  for (const s of [-1, 1]){
    box(g, {at: [s * .17, .8, 0], mat: M.HAIR}, [.07, .04, .09]);
    cone(g, {at: [s * .19, .84, 0], roll: -s * .6, mat: M.METAL}, .025, .1, 4, '');
    box(g, {at: [s * .14, .5, .05], mat: M.CRATE}, [.04, .05, .03], '+y');
  }
  box(g, {at: [.2, .5, .1], mat: M.TIMBER, part: 3}, [.015, .22, .015]);
  box(g, {at: [.2, .68, .16], mat: M.METAL, part: 3}, [.01, .07, .06]);
  return done(g, pv);
}
// Chef de convoi (pionnier, strate I ; héros de doctrine sur Rocheuse) : manteau long (2), écharpe (2), chapeau à lunettes, lanterne (3).
export function createChefConvoi() {
  const g = createGeo();
  const pv = figure(g, MAN, {hair: false, coat: [.2, .155, .17], coatMat: M.CLOTH_TOP});
  box(g, {at: [0, .79, .01], mat: M.PAINT, part: 2}, [.1, .03, .095]);
  cylinder(g, {at: [0, .945, 0], mat: M.TIMBER}, .15, .02, 6, 'bt');
  box(g, {at: [0, 1.0, 0], mat: M.TIMBER}, [.075, .04, .08], '-y');
  quad(g, {at: [0, 1.0, .081], mat: M.GLASS}, [.06, .018, .003], '+z');
  box(g, {at: [.2, .38, .06], mat: M.LAMP, part: 3}, [.04, .055, .04]);
  return done(g, pv);
}
// Tisseur de brume (strate II) : robe, capuche (2), deux perles de brume (2), bâton à cristal (3) ; pas de jambes, il flotte au tempo.
export function createTisseurBrume() {
  const g = createGeo();
  lathe(g, {mat: M.CLOTH_TOP}, [[.21, 0], [.17, .45], [.14, .7]], 8, {caps: 'b'});
  chamferBox(g, {at: [0, .78, 0], mat: M.CLOTH_TOP}, [.13, .09, .08], .035, '-y');
  box(g, {at: [0, .92, .02], mat: M.SKIN}, [.06, .07, .065], '-y');
  cone(g, {at: [0, .88, -.01], mat: M.CLOTH_TOP, part: 2}, .11, .26, 6, 'b');
  for (const s of [-1, 1]){
    box(g, {at: [s * .19, .72, 0], mat: M.CLOTH_TOP, part: s > 0 ? 3 : 0}, [.045, .14, .05], '+y');
    orb(g, {at: [s * .32, .95, -.1], mat: M.PEARL, part: 2}, .04, 4, 2);
  }
  box(g, {at: [.22, .7, .06], mat: M.TIMBER, part: 3}, [.018, .5, .018]);
  orb(g, {at: [.22, 1.25, .06], mat: M.CRYSTAL, part: 3}, .06, 6, 3);
  return done(g, [[0, .5, 0, X], null, [.19, .86, 0, Z]]);
}
// Amiral d'Anneau (géante gazeuse) : sur son disque de commandement flottant (sous y = 0), manteau (2), épaulettes, bicorne, longue-vue (3).
export function createAmiralAnneau() {
  const g = createGeo();
  const pv = figure(g, MAN, {hair: false, coat: [.19, .155, .17], coatMat: M.CLOTH_TOP});
  cylinder(g, {at: [0, -.1, 0], mat: M.PEARL}, .5, .1, 8, 'bt');
  cone(g, {at: [0, -.1, 0], pitch: PI, mat: M.ENGINE}, .25, .15, 6, '');
  for (const s of [-1, 1]) box(g, {at: [s * .17, .81, 0], mat: M.BRASS}, [.06, .02, .08]);
  gable(g, {at: [0, .955, 0], yaw: PI / 2, mat: M.CLOTH_BOTTOM}, [.06, .07, .13], '-y');
  box(g, {at: [.2, .47, .18], mat: M.BRASS, part: 3}, [.02, .02, .16]);
  return done(g, pv, false);
}
// Dragons (classe CREATURE) : corps (0), ailes (1, moyeux 1 gauche et 2 droite, battent en miroir), queue (2), cou et tête (3).
// Bébé dragon (strate II) : assis au sol, ailes courtes.
export function createBebeDragon() {
  const g = createGeo();
  chamferBox(g, {at: [0, .32, 0], mat: M.CLOTH_TOP}, [.17, .16, .26], .06);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, {at: [sx * .13, .09, sz * .15], mat: M.CLOTH_TOP}, [.05, .09, .05], '+y-y');
  box(g, {at: [0, .5, .26], pitch: -.4, mat: M.CLOTH_TOP, part: 3}, [.07, .1, .07]);
  box(g, {at: [0, .62, .38], mat: M.CLOTH_TOP, part: 3}, [.09, .08, .12]);
  box(g, {at: [0, .58, .54], mat: M.CLOTH_TOP, part: 3}, [.06, .045, .06], '-z');
  for (const s of [-1, 1]){
    quad(g, {at: [s * .091, .65, .42], mat: M.LAVA, part: 3}, [.005, .02, .02], s > 0 ? '+x' : '-x');
    cone(g, {at: [s * .05, .69, .3], pitch: -.7, mat: M.OBSIDIAN, part: 3}, .025, .14, 4, '');
    box(g, {at: [s * .3, .5, -.02], roll: s * .35, mat: M.CANVAS, part: 1, hub: s < 0 ? 1 : 2}, [.16, .012, .12]);
  }
  box(g, {at: [0, .26, -.38], mat: M.CLOTH_TOP, part: 2}, [.06, .06, .14]);
  box(g, {at: [0, .22, -.6], mat: M.CLOTH_TOP, part: 2}, [.035, .04, .1]);
  cone(g, {at: [0, .22, -.7], pitch: -PI / 2, mat: M.OBSIDIAN, part: 2}, .04, .1, 4, '');
  return done(g, [[0, .46, -.02, Z], [0, .28, -.24, Y], [0, .45, .22, X], [-.14, .46, -.02, Z], [.14, .46, -.02, Z]]);
}
// Dragon ancien (strate III) : grand corps fuselé, cou et tête à cornes, longue queue, grandes ailes ; vole en cercle (pose 1).
export function createDragonAncien() {
  const g = createGeo();
  lathe(g, {pitch: PI / 2, mat: M.CLOTH_TOP}, [[0, -1.0], [.38, -.6], [.48, .2], [.36, .9], [.22, 1.2]], 6, {caps: 't'});
  box(g, {at: [0, .1, 1.45], pitch: -.25, mat: M.CLOTH_TOP, part: 3}, [.14, .14, .35]);
  box(g, {at: [0, .25, 1.95], mat: M.CLOTH_TOP, part: 3}, [.18, .14, .26]);
  box(g, {at: [0, .1, 2.05], mat: M.CLOTH_TOP, part: 3}, [.13, .05, .22]);
  for (const s of [-1, 1]){
    cone(g, {at: [s * .1, .36, 1.8], pitch: -2.2, mat: M.OBSIDIAN, part: 3}, .05, .4, 4, '');
    quad(g, {at: [s * .181, .3, 2.05], mat: M.LAVA, part: 3}, [.005, .03, .04], s > 0 ? '+x' : '-x');
    const hub = s < 0 ? 1 : 2;
    box(g, {at: [s * 1.2, .18, -.1], roll: s * .1, mat: M.CANVAS, part: 1, hub}, [.95, .02, .55]);
    box(g, {at: [s * 2.5, .22, -.35], yaw: -s * .35, mat: M.CANVAS, part: 1, hub}, [.6, .02, .4]);
    box(g, {at: [s * 1.6, .24, .42], mat: M.OBSIDIAN, part: 1, hub}, [1.5, .035, .035]);
  }
  box(g, {at: [0, 0, -1.3], mat: M.CLOTH_TOP, part: 2}, [.2, .16, .35]);
  box(g, {at: [0, -.05, -1.9], mat: M.CLOTH_TOP, part: 2}, [.13, .1, .3]);
  box(g, {at: [0, -.08, -2.4], mat: M.CLOTH_TOP, part: 2}, [.07, .06, .22]);
  cone(g, {at: [0, -.08, -2.6], pitch: -PI / 2, mat: M.OBSIDIAN, part: 2}, .1, .3, 4, '');
  for (const z of [-.5, .1, .7]) cone(g, {at: [0, .4, z], pitch: -.5, mat: M.OBSIDIAN}, .07, .25, 3, '');
  return finish(g, {ao: {length: 1.2, ground: false}, pivots: [[0, .2, 0, Z], [0, 0, -.95, Y], [0, .05, 1.2, X], [-.35, .2, 0, Z], [.35, .2, 0, Z]]});
}
// Catalogue des héros : clé → {nom, fabrique, créature, vol}.
export const HEROES = Object.freeze({
  'heros-royaume': Object.freeze({name: 'Héros de Royaume', build: createHerosRoyaume}),
  'chef-brigand': Object.freeze({name: 'Chef brigand', build: createChefBrigand}),
  'chef-convoi': Object.freeze({name: 'Chef de convoi', build: createChefConvoi}),
  'tisseur-brume': Object.freeze({name: 'Tisseur de brume', build: createTisseurBrume}),
  'amiral-anneau': Object.freeze({name: "Amiral d'Anneau", build: createAmiralAnneau}),
  'bebe-dragon': Object.freeze({name: 'Bébé dragon', build: createBebeDragon, creature: true}),
  'dragon-ancien': Object.freeze({name: 'Dragon ancien', build: createDragonAncien, creature: true, flying: true})
});
