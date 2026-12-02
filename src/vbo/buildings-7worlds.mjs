// Pack cosmique · LOT 3 (Claude, 02/12/2026) : bâtiments des 7 mondes, en remplacement des fichiers annoncés par ChatGPT (non livrés).
// Six mondes à surface × (foyer, atelier, monument) + la Citadelle d'Anneau de la géante gazeuse (flotte, jamais posée au sol).
// Chaque générateur renvoie l'interface standard de geo-primitives.mjs ; il est appelé une seule fois par session (Worker).
// Cotes communes : porte 1,35 u en retrait de 0,12 u, étage 1,9 u, façade vers +z ; organe 3 = pièce tournante (pivot fourni).
// Dessins originaux : aucune reprise de jeu, de film ou de marque.
import {createGeo, box, chamferBox, lathe, cylinder, cone, dome, orb, ring, gable, panel, opening, pane, finish} from './geo-primitives.mjs';
// Matières : index du tableau MATS du shader des instances (0 à 18 : LOT 2 ; 19 à 31 : matières des mondes).
export const MAT = Object.freeze({STONE: 0, PLASTER: 1, TIMBER: 2, ROOF: 3, GLASS: 4, DOOR: 5, METAL: 6, LAMP: 7, PAINT: 12, CRATE: 15, BRICK: 16,
  ICE: 19, SNOW: 20, CORAL: 21, PEARL: 22, BASALT: 23, LAVA: 24, RUST: 25, CRYSTAL: 26, OBSIDIAN: 27, HULL: 28, ENGINE: 29, CANVAS: 30, BRASS: 31});
export const BUILDING_WORLDS = Object.freeze(['earth', 'aquatic', 'rock', 'volcanic', 'ice', 'spectralMetallic']);
// Budgets (triangles) : foyers et ateliers ≤ 240, monuments ≤ 430, citadelle ≤ 600.
export const BUILDING_BUDGET = Object.freeze({foyer: 240, atelier: 240, monument: 430, citadelle: 600});
const M = MAT, PI = Math.PI, X = 0, Y = 1, Z = 2;
const door = (g, at, yaw = 0, frameMat = M.TIMBER) => opening(g, {at, yaw}, .9, 1.35, {frameMat, fillMat: M.DOOR});
const around = (n, fn) => { for (let k = 0; k < n; k++) fn(k * 2 * PI / n, k); };
// Pales d'un rotor (organe 3) autour d'un moyeu regardant +z : renvoie le pivot.
function rotor(g, hub, n, len, w, mat, phase = 0) {
  around(n, a => { a += phase; box(g, {at: [hub[0] - Math.sin(a) * (len + .2), hub[1] + Math.cos(a) * (len + .2), hub[2] + .3], roll: a, mat, part: 3}, [w, len, .02]); });
  return [hub[0], hub[1], hub[2], Z];
}
const FOYERS = {
  // Terre : la maison à 3 strates du LOT 2 reste le foyer ; celle-ci sert de repli compact.
  earth(g) {
    chamferBox(g, {at: [0, .2, 0], mat: M.STONE}, [2.1, .2, 1.8], .15, '-y');
    box(g, {at: [0, 1.4, 0], mat: M.PLASTER}, [1.9, 1.0, 1.6], '-y+y');
    gable(g, {at: [0, 2.4, 0], mat: M.ROOF}, [2.2, 1.3, 1.9]);
    box(g, {at: [1.1, 3.4, -.7], mat: M.BRICK}, [.22, .65, .22], '-y');
    door(g, [-.6, .4, 1.6]);
    pane(g, {at: [.9, 1.5, 1.6]}, .7, .6); pane(g, {at: [1.9, 1.5, 0], yaw: PI / 2}, .7, .6);
  },
  // Océanique : maison sur pilotis, terrasse, échelle et toit de chaume.
  aquatic(g) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cylinder(g, {at: [sx * 1.5, 0, sz * 1.25 + .2], mat: M.TIMBER}, .13, 1.32, 5, '');
    box(g, {at: [0, 1.4, .25], mat: M.TIMBER}, [1.9, .1, 1.75]);
    chamferBox(g, {at: [0, 2.45, -.3], mat: M.CORAL}, [1.45, .95, 1.15], .3, '-y+y');
    cone(g, {at: [0, 3.4, -.3], mat: M.CANVAS}, 2.0, 1.7, 8, 'b', PI / 8);
    door(g, [0, 1.5, .85]);
    pane(g, {at: [-.85, 2.55, .85]}, .5, .5); pane(g, {at: [1.45, 2.55, -.3], yaw: PI / 2}, .6, .5);
    for (const s of [-1, 1]) box(g, {at: [s * .35, .75, 2.2], mat: M.TIMBER}, [.05, .75, .05], '-y');
    for (const y of [.5, 1.0]) box(g, {at: [0, y, 2.2], mat: M.TIMBER}, [.33, .035, .04]);
    for (const s of [-1, 1]){ box(g, {at: [s * 1.15, 1.85, 1.95], mat: M.TIMBER}, [.7, .04, .04]); box(g, {at: [s * 1.82, 1.67, 1.95], mat: M.TIMBER}, [.04, .18, .04], '-y'); }
  },
  // Rocheuse : abri de pierre au toit de tôle, cheminée, fût et tôle de récupération.
  rock(g) {
    chamferBox(g, {at: [0, 1.1, 0], mat: M.STONE}, [2.0, 1.1, 1.6], .45, '-y+y');
    gable(g, {at: [0, 2.2, 0], mat: M.RUST}, [2.25, .75, 1.85]);
    box(g, {at: [1.1, 2.75, -.6], mat: M.STONE}, [.25, .65, .25], '-y'); box(g, {at: [1.1, 3.45, -.6], mat: M.RUST}, [.33, .06, .33]);
    door(g, [0, 0, 1.6], 0, M.RUST);
    pane(g, {at: [1.05, 1.35, 1.6]}, .6, .5); pane(g, {at: [2.0, 1.35, 0], yaw: PI / 2}, .6, .5);
    lathe(g, {at: [-1.6, 0, 2.0], mat: M.RUST}, [[.28, 0], [.31, .35], [.28, .7]], 6, {caps: 't'});
    box(g, {at: [-2.15, .6, .3], mat: M.METAL, roll: .25}, [.03, .6, .5], '-y');
    chamferBox(g, {at: [2.5, .3, 1.4], mat: M.STONE, yaw: .5}, [.45, .3, .38], .16, '-y');
    chamferBox(g, {at: [-2.6, .22, -1.0], mat: M.STONE, yaw: 1.1}, [.35, .22, .3], .12, '-y');
  },
  // Volcanique : dôme de basalte, entrée voûtée, évent et fentes de lave.
  volcanic(g) {
    chamferBox(g, {at: [0, .2, 0], mat: M.STONE}, [2.1, .2, 2.1], .6, '-y');
    dome(g, {at: [0, .4, 0], mat: M.BASALT}, 1.9, 2.0, 8, 3);
    lathe(g, {at: [.7, 1.9, -.5], mat: M.OBSIDIAN}, [[.25, 0], [.2, .95]], 6, {caps: ''}); cone(g, {at: [.7, 2.85, -.5], mat: M.LAVA}, .2, .14, 6, '');
    box(g, {at: [0, 1.07, 1.65], mat: M.BASALT}, [.72, .85, .5], '-y');
    door(g, [0, .4, 2.15], 0, M.OBSIDIAN);
    for (const s of [-1, 1]) box(g, {at: [s * 1.525, 1.05, .994], mat: M.LAVA, yaw: s * .993}, [.26, .07, .05]);
    for (let k = 0; k < 3; k++){ const a = 2.2 + k * 1.1; cone(g, {at: [2.3 * Math.cos(a), 0, 2.3 * Math.sin(a)], mat: M.OBSIDIAN, roll: .25 * (k - 1)}, .2, .9 + .25 * k, 4, ''); }
  },
  // Glaciaire : igloo, tunnel d'entrée, fenêtre de glace, traîneau et lanterne.
  ice(g) {
    dome(g, {at: [0, 0, 0], mat: M.SNOW}, 2.0, 2.3, 8, 3);
    chamferBox(g, {at: [0, .78, 2.0], mat: M.SNOW}, [.85, .78, .8], .25, '-y');
    door(g, [0, 0, 2.8], 0, M.ICE);
    box(g, {at: [1.43, 1.2, .96], mat: M.ICE, yaw: .98}, [.32, .26, .07]);
    lathe(g, {at: [-.6, 1.9, -.4], mat: M.METAL}, [[.12, 0], [.12, .85]], 5, {caps: 't'});
    for (const [x, z, a] of [[-2.35, 1.3, .4], [2.5, -1.2, 1.2]]) chamferBox(g, {at: [x, .25, z], mat: M.SNOW, yaw: a}, [.5, .25, .35], .15, '-y');
    box(g, {at: [2.0, .2, 2.4], mat: M.TIMBER}, [.32, .06, .7]); for (const s of [-1, 1]) box(g, {at: [2.0 + s * .28, .07, 2.4], mat: M.METAL}, [.03, .06, .75], '-y');
    box(g, {at: [1.2, .8, 3.0], mat: M.TIMBER}, [.04, .8, .04], '-y'); box(g, {at: [1.2, 1.72, 3.0], mat: M.LAMP}, [.12, .14, .12]);
  },
  // Arcanique spectrale : capsule sur pieds, coupole nacrée, antenne de cristal, rampe.
  spectralMetallic(g) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, {at: [sx * 1.15, .45, sz * .95], mat: M.METAL}, [.1, .45, .1], '-y+y');
    chamferBox(g, {at: [0, 1.65, 0], mat: M.HULL}, [1.7, .75, 1.4], .45);
    dome(g, {at: [0, 2.4, 0], mat: M.PEARL}, 1.62, 1.1, 8, 3);
    box(g, {at: [.6, 3.6, -.4], mat: M.METAL}, [.04, .5, .04]); lathe(g, {at: [.6, 4.1, -.4], mat: M.CRYSTAL}, [[0, 0], [.16, .2], [0, .55]], 4, {caps: ''});
    door(g, [0, .9, 1.4], 0, M.BRASS);
    box(g, {at: [0, .45, 2.05], mat: M.METAL, pitch: .55}, [.5, .04, .62]);
    pane(g, {at: [1.05, 1.85, 1.4]}, .5, .4); box(g, {at: [-1.05, 1.85, 1.42], mat: M.CRYSTAL}, [.35, .06, .03], '-z');
  }
};
const ATELIERS = {
  // Terre : moulin-atelier de charpente, ailes de toile sur le pignon (organe 3).
  earth(g) {
    chamferBox(g, {at: [0, .15, 0], mat: M.STONE}, [2.1, .15, 1.7], .12, '-y');
    box(g, {at: [0, 1.25, 0], mat: M.TIMBER}, [1.9, .95, 1.5], '-y+y');
    gable(g, {at: [0, 2.2, 0], mat: M.ROOF}, [2.15, 1.3, 1.75]);
    door(g, [-.7, .3, 1.5]);
    pane(g, {at: [.85, 1.35, 1.5]}, .7, .55); pane(g, {at: [1.9, 1.35, 0], yaw: PI / 2}, .9, .55);
    lathe(g, {at: [0, 3.0, 1.78], mat: M.METAL, part: 3, pitch: PI / 2}, [[.2, 0], [.2, .22], [0, .36]], 6, {caps: ''});
    box(g, {at: [1.65, .35, 2.15], mat: M.CRATE}, [.3, .3, .3], '-y');
    return [null, null, rotor(g, [0, 3.0, 1.78], 4, .7, .2, M.CANVAS, .3)];
  },
  // Océanique : halle des filets sur pilotis, barque, séchoir et grue tournante.
  aquatic(g) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cylinder(g, {at: [sx * 1.9, 0, sz * 1.5], mat: M.TIMBER}, .14, 1.02, 5, '');
    box(g, {at: [0, 1.1, 0], mat: M.TIMBER}, [2.25, .1, 1.85]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, {at: [sx * 2.0, 2.2, sz * 1.55], mat: M.TIMBER}, [.09, 1.0, .09], '-y+y');
    box(g, {at: [0, 2.2, -1.6], mat: M.TIMBER}, [1.95, 1.0, .06], '-y');
    gable(g, {at: [0, 3.2, 0], mat: M.CANVAS}, [2.4, 1.0, 1.9]);
    chamferBox(g, {at: [-.4, 1.45, .1], mat: M.TIMBER}, [.5, .22, 1.25], .35);
    for (const s of [-1, 1]) box(g, {at: [1.35 + s * .45, 1.75, 1.3], mat: M.TIMBER}, [.04, .55, .04], '-y');
    panel(g, {at: [1.35, 1.9, 1.3], mat: M.CANVAS}, .42, .35);
    lathe(g, {at: [-1.6, 1.2, 1.3], mat: M.CRATE}, [[.25, 0], [.29, .3], [.25, .6]], 6, {caps: 't'});
    box(g, {at: [2.8, 1.5, 1.0], mat: M.TIMBER}, [.07, 1.5, .07], '-y');
    box(g, {at: [3.3, 2.95, 1.0], mat: M.METAL, part: 3}, [.6, .05, .05]); box(g, {at: [3.82, 2.6, 1.0], mat: M.METAL, part: 3}, [.025, .32, .025]);
    return [null, null, [2.8, 2.95, 1.0, Y]];
  },
  // Rocheuse : ferronnerie, toit de tôle, haute cheminée, enclume et grue de ferraille (organe 3).
  rock(g) {
    chamferBox(g, {at: [0, 1.4, 0], mat: M.STONE}, [2.0, 1.4, 1.5], .3, '-y+y');
    chamferBox(g, {at: [0, 2.88, 0], mat: M.RUST}, [2.25, .1, 1.75], .35);
    lathe(g, {at: [-1.15, 2.9, -.65], mat: M.BRICK}, [[.38, 0], [.3, 1.8], [.4, 2.1]], 6, {caps: 't'});
    opening(g, {at: [.45, 0, 1.5]}, 1.3, 1.6, {frameMat: M.METAL, fillMat: M.DOOR});
    pane(g, {at: [-1.05, 1.6, 1.5]}, .6, .5);
    box(g, {at: [2.6, 1.8, 1.3], mat: M.RUST}, [.09, 1.8, .09], '-y');
    box(g, {at: [3.45, 3.5, 1.3], mat: M.METAL, part: 3}, [1.05, .07, .07]); box(g, {at: [2.15, 3.5, 1.3], mat: M.STONE, part: 3}, [.22, .16, .16]);
    box(g, {at: [4.3, 2.95, 1.3], mat: M.METAL, part: 3}, [.025, .55, .025]);
    box(g, {at: [-.4, .3, 2.3], mat: M.STONE}, [.25, .3, .2], '-y'); box(g, {at: [-.4, .67, 2.3], mat: M.METAL}, [.38, .07, .14]);
    chamferBox(g, {at: [1.5, .25, 2.4], mat: M.RUST, yaw: .4}, [.5, .25, .35], .15, '-y');
    return [null, null, [2.6, 3.5, 1.3, Y]];
  },
  // Volcanique : forge, grande cheminée rougeoyante, rigole de lave vers le creuset.
  volcanic(g) {
    chamferBox(g, {at: [0, 1.3, 0], mat: M.BASALT}, [2.1, 1.3, 1.6], .3, '-y+y');
    chamferBox(g, {at: [0, 2.68, 0], mat: M.OBSIDIAN}, [2.3, .08, 1.8], .35);
    lathe(g, {at: [-1.1, 2.76, -.6], mat: M.STONE}, [[.55, 0], [.4, 1.8], [.5, 2.1]], 8, {caps: ''});
    cone(g, {at: [-1.1, 4.8, -.6], mat: M.LAVA}, .45, .08, 8, '');
    box(g, {at: [1.2, .05, 2.25], mat: M.LAVA}, [.2, .05, .7], '-y');
    for (const s of [-1, 1]) box(g, {at: [1.2 + s * .28, .12, 2.25], mat: M.BASALT}, [.08, .12, .75], '-y');
    lathe(g, {at: [1.2, 0, 3.3], mat: M.METAL}, [[.45, 0], [.6, .6], [.52, .7]], 8, {caps: ''}); cone(g, {at: [1.2, .62, 3.3], mat: M.LAVA}, .5, .05, 8, '');
    opening(g, {at: [-.6, 0, 1.6]}, 1.2, 1.5, {frameMat: M.METAL, fillMat: M.DOOR});
    pane(g, {at: [1.1, 1.45, 1.6]}, .6, .5);
    box(g, {at: [-.6, .3, 2.6], mat: M.STONE}, [.25, .3, .2], '-y'); box(g, {at: [-.6, .67, 2.6], mat: M.METAL}, [.38, .07, .14]);
  },
  // Glaciaire : atelier de blocs de glace, toit de neige, éolienne à trois pales (organe 3).
  ice(g) {
    chamferBox(g, {at: [0, 1.2, 0], mat: M.ICE}, [2.0, 1.2, 1.5], .35, '-y+y');
    chamferBox(g, {at: [0, 2.52, 0], mat: M.SNOW}, [2.2, .12, 1.7], .45);
    door(g, [-.6, 0, 1.5]);
    pane(g, {at: [.95, 1.35, 1.5]}, .6, .5);
    lathe(g, {at: [1.4, 2.64, -.85], mat: M.METAL}, [[.1, 0], [.07, 2.4]], 5, {caps: ''});
    box(g, {at: [1.4, 5.1, -.7], mat: M.METAL}, [.14, .14, .35]);
    cone(g, {at: [1.4, 5.1, -.33], mat: M.METAL, part: 3, pitch: PI / 2}, .15, .25, 5, '');
    for (const [x, z] of [[-1.7, 1.95], [-1.15, 2.25]]) box(g, {at: [x, .3, z], mat: M.ICE}, [.28, .28, .28], '-y');
    return [null, null, rotor(g, [1.4, 5.1, -.37], 3, .85, .08, M.PEARL)];
  },
  // Arcanique spectrale : fonderie des échos, coupole, pylône de cristal et anneau tournant (organe 3).
  spectralMetallic(g) {
    chamferBox(g, {at: [0, 1.3, 0], mat: M.HULL}, [2.0, 1.3, 1.6], .5, '-y');
    dome(g, {at: [0, 2.6, 0], mat: M.PEARL}, 1.5, 1.05, 8, 3);
    lathe(g, {at: [1.75, 0, 2.0], mat: M.METAL}, [[.3, 0], [.18, 3.2]], 6, {caps: 't'});
    lathe(g, {at: [1.75, 3.2, 2.0], mat: M.CRYSTAL}, [[0, 0], [.2, .22], [0, .6]], 4, {caps: ''});
    ring(g, {at: [1.75, 3.45, 2.0], mat: M.BRASS, part: 3, pitch: .5}, .48, .62, .04, 8);
    opening(g, {at: [-.55, 0, 1.6]}, 1.1, 1.5, {frameMat: M.BRASS, fillMat: M.DOOR});
    box(g, {at: [.75, 1.3, 1.62], mat: M.CRYSTAL}, [.08, 1.05, .04], '-z');
    pane(g, {at: [1.3, 1.5, 1.6]}, .5, .45);
    return [null, null, [1.75, 3.45, 2.0, Y]];
  }
};
const MONUMENTS = {
  // Terre : beffroi de brique, cloche de laiton, flèche ; l'aiguille de l'horloge tourne (organe 3).
  earth(g) {
    chamferBox(g, {at: [0, .2, 0], mat: M.STONE}, [2.2, .2, 2.2], .35, '-y');
    chamferBox(g, {at: [0, .55, 0], mat: M.STONE}, [1.85, .15, 1.85], .3, '-y');
    chamferBox(g, {at: [0, 3.7, 0], mat: M.BRICK}, [1.4, 3.0, 1.4], .2, '-y+y');
    chamferBox(g, {at: [0, 6.82, 0], mat: M.STONE}, [1.6, .12, 1.6], .25);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, {at: [sx * 1.15, 7.95, sz * 1.15], mat: M.STONE}, [.22, 1.01, .22], '-y+y');
    lathe(g, {at: [0, 7.25, 0], mat: M.BRASS}, [[.55, 0], [.45, .35], [.3, .9], [0, 1.05]], 8, {caps: 'b'});
    chamferBox(g, {at: [0, 9.08, 0], mat: M.STONE}, [1.6, .12, 1.6], .25);
    cone(g, {at: [0, 9.2, 0], mat: M.ROOF}, 1.35, 3.2, 8, 'b', PI / 8);
    box(g, {at: [0, 12.65, 0], mat: M.METAL}, [.04, .3, .04]); box(g, {at: [.22, 12.85, 0], mat: M.BRASS}, [.34, .06, .015]);
    for (const [at, yaw] of [[[0, 5.6, 1.42], 0], [[1.42, 5.6, 0], PI / 2]]) chamferBox(g, {at, yaw, pitch: PI / 2, mat: M.PEARL}, [.5, .03, .5], .15, '-y');
    box(g, {at: [0, 5.78, 1.47], mat: M.METAL, part: 3}, [.025, .2, .012]); box(g, {at: [.1, 5.6, 1.47], mat: M.METAL}, [.13, .025, .012]);
    door(g, [0, .7, 1.4], 0, M.STONE);
    pane(g, {at: [0, 3.2, 1.4]}, .35, .9); pane(g, {at: [1.4, 3.2, 0], yaw: PI / 2}, .35, .9);
    box(g, {at: [0, .3, 2.5], mat: M.STONE}, [.7, .1, .3], '-y');
    return [null, null, [0, 5.6, 1.47, Z]];
  },
  // Océanique : phare des marées sur son rocher, galerie, lentilles tournantes (organe 3), maison du gardien.
  aquatic(g) {
    const ph = -PI / 8, T = [[1.25, 0], [1.13, 2.1], [1.02, 4.2], [.9, 6.2]];
    lathe(g, {mat: M.STONE}, [[2.4, 0], [2.1, .55], [1.6, .9]], 8, {caps: 't', phase: ph});
    [M.PLASTER, M.BRICK, M.PLASTER].forEach((mat, k) => lathe(g, {at: [0, .9, 0], mat}, [T[k], T[k + 1]], 8, {caps: '', phase: ph}));
    lathe(g, {at: [0, 7.1, 0], mat: M.STONE}, [[1.35, 0], [1.35, .14]], 8, {phase: ph});
    ring(g, {at: [0, 7.6, 0], mat: M.METAL}, 1.2, 1.3, .14, 8, ph);
    lathe(g, {at: [0, 7.24, 0], mat: M.METAL}, [[.32, 0], [.4, .4], [.32, .8]], 6);
    for (const s of [-1, 1]) box(g, {at: [s * .45, 7.64, 0], mat: M.LAMP, part: 3}, [.12, .16, .2]);
    around(4, a => box(g, {at: [.62 * Math.cos(a + PI / 4), 7.79, .62 * Math.sin(a + PI / 4)], mat: M.METAL}, [.05, .55, .05], '-y+y'));
    lathe(g, {at: [0, 8.34, 0], mat: M.ROOF}, [[.85, 0], [.15, .7], [0, .85]], 8, {caps: 'b', phase: ph});
    door(g, [0, .9, 1.16], 0, M.STONE);
    pane(g, {at: [0, 3.4, 1.06]}, .35, .7); pane(g, {at: [1.0, 5.3, 0], yaw: PI / 2}, .35, .7);
    box(g, {at: [2.9, .65, -.4], mat: M.PLASTER}, [.7, .65, .85], '-y'); gable(g, {at: [2.9, 1.3, -.4], mat: M.ROOF}, [.8, .55, .95]);
    return [null, null, [0, 7.64, 0, Y]];
  },
  // Rocheuse : arche des Anciens, gong de laiton, cercle de pierres levées et torches.
  rock(g) {
    chamferBox(g, {at: [0, .18, 0], mat: M.STONE}, [3.3, .18, 1.6], .45, '-y');
    chamferBox(g, {at: [0, .5, 0], mat: M.STONE}, [2.9, .14, 1.3], .35, '-y');
    for (const s of [-1, 1]) chamferBox(g, {at: [s * 2.05, 3.0, 0], mat: M.STONE}, [.6, 2.36, .6], .18, '-y+y');
    chamferBox(g, {at: [0, 5.76, 0], mat: M.STONE}, [2.95, .4, .75], .2);
    box(g, {at: [0, 6.4, 0], mat: M.BRASS}, [.38, .25, .5], '-y');
    lathe(g, {at: [0, 3.35, -.08], mat: M.BRASS, pitch: PI / 2}, [[.9, 0], [.9, .16], [0, .16]], 10, {caps: 'b'});
    for (const s of [-1, 1]) box(g, {at: [s * .55, 4.85, 0], mat: M.METAL}, [.03, .95, .03]);
    around(6, (a, k) => chamferBox(g, {at: [4.3 * Math.cos(a), .9 + (k % 2) * .3, 3.4 * Math.sin(a)], mat: M.STONE, yaw: -a}, [.32, .9 + (k % 2) * .3, .28], .1, '-y'));
    for (const s of [-1, 1]){ box(g, {at: [s * 3.0, 1.0, 1.15], mat: M.TIMBER}, [.05, .5, .05], '-y'); cone(g, {at: [s * 3.0, 1.5, 1.15], mat: M.LAMP}, .14, .35, 5); }
    box(g, {at: [0, .5, 1.32], mat: M.BRASS}, [.9, .1, .02], '-z');
  },
  // Volcanique : obélisque d'obsidienne, runes de lave, braseros et couronne de laiton tournante (organe 3).
  volcanic(g) {
    chamferBox(g, {at: [0, .2, 0], mat: M.STONE}, [2.7, .2, 2.7], .75, '-y');
    chamferBox(g, {at: [0, .55, 0], mat: M.BASALT}, [2.15, .15, 2.15], .55, '-y');
    chamferBox(g, {at: [0, 4.2, 0], mat: M.OBSIDIAN}, [.75, 3.5, .75], .2, '-y+y');
    cone(g, {at: [0, 7.7, 0], mat: M.BRASS}, 1.06, 1.1, 4, '', PI / 4);
    around(4, a => box(g, {at: [.77 * Math.sin(a), 3.0, .77 * Math.cos(a)], yaw: a, mat: M.LAVA}, [.1, 1.3, .02], '-z'));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]){
      lathe(g, {at: [sx * 1.65, .7, sz * 1.65], mat: M.METAL}, [[.12, 0], [.4, .45], [.42, .55]], 6, {caps: ''});
      cone(g, {at: [sx * 1.65, 1.2, sz * 1.65], mat: M.LAVA}, .35, .6, 6);
    }
    ring(g, {at: [0, 6.6, 0], mat: M.BRASS, part: 3, pitch: .35}, 1.15, 1.32, .05, 10);
    around(4, a => box(g, {at: [2.45 * Math.cos(a), .7, 2.45 * Math.sin(a)], mat: M.BASALT, yaw: -a}, [.22, .5, .22], '-y'));
    return [null, null, [0, 6.6, 0, Y]];
  },
  // Glaciaire : aiguille de givre, cœur de cristal, éclats, porte de glace et halo tournant (organe 3).
  ice(g) {
    lathe(g, {mat: M.SNOW}, [[3.0, 0], [2.6, .5], [1.9, .8]], 10, {caps: 't'});
    lathe(g, {at: [0, .8, 0], mat: M.ICE}, [[1.1, 0], [.85, 3.0], [.55, 6.0], [0, 9.0]], 6, {caps: ''});
    lathe(g, {at: [0, 3.0, 0], mat: M.CRYSTAL}, [[.99, 0], [.95, .6]], 6, {caps: ''});
    around(6, (a, k) => cone(g, {at: [1.75 * Math.cos(a + PI / 6), .75, 1.75 * Math.sin(a + PI / 6)], mat: M.ICE, pitch: .35, yaw: PI / 2 - a - PI / 6}, .3, 1.5 + .4 * (k % 2), 4, ''));
    ring(g, {at: [0, 5.4, 0], mat: M.CRYSTAL, part: 3, pitch: .3}, 1.35, 1.52, .05, 10);
    for (const s of [-1, 1]) chamferBox(g, {at: [s * 1.0, 1.3, 2.6], mat: M.ICE}, [.25, 1.0, .25], .08, '-y');
    box(g, {at: [0, 2.42, 2.6], mat: M.ICE}, [1.3, .12, .28]);
    for (const s of [-1, 1]){ box(g, {at: [s * 2.0, .7, 2.9], mat: M.TIMBER}, [.04, .7, .04], '-y'); box(g, {at: [s * 2.0, 1.52, 2.9], mat: M.LAMP}, [.12, .14, .12]); }
    return [null, null, [0, 5.4, 0, Y]];
  },
  // Arcanique spectrale : astrolabe, orbe de cristal flottant, méridien fixe et anneau incliné tournant (organe 3).
  spectralMetallic(g) {
    chamferBox(g, {at: [0, .2, 0], mat: M.HULL}, [2.6, .2, 2.6], .8, '-y');
    chamferBox(g, {at: [0, .55, 0], mat: M.METAL}, [2.0, .15, 2.0], .6, '-y');
    lathe(g, {at: [0, .7, 0], mat: M.BRASS}, [[.9, 0], [.55, 1.5], [.8, 1.9]], 8, {caps: 't'});
    orb(g, {at: [0, 3.9, 0], mat: M.CRYSTAL}, 1.0, 8, 4);
    ring(g, {at: [0, 3.9, 0], mat: M.BRASS, part: 3, pitch: .45}, 1.42, 1.58, .06, 12);
    ring(g, {at: [0, 3.9, 0], mat: M.BRASS, pitch: PI / 2}, 1.82, 1.96, .06, 12);
    for (const s of [-1, 1]) box(g, {at: [s * 1.89, 2.2, 0], mat: M.BRASS}, [.07, 1.5, .07], '-y');
    return [null, null, [0, 3.9, 0, Y]];
  }
};
function build(table, kind) {
  return world => {
    const fn = table[world];
    if (!fn) throw RangeError(kind + ' inconnu pour le monde ' + world);
    const g = createGeo(), pivots = fn(g) || null;
    return finish(g, {ao: {length: 1.2, ground: true}, pivots});
  };
}
export const createFoyer = build(FOYERS, 'foyer');
export const createAtelier = build(ATELIERS, 'atelier');
export const createMonument = build(MONUMENTS, 'monument');
// Géante gazeuse : Citadelle d'Anneau (verrou gazeuse : rien au sol). Moyeu habité, coupole, anneau et rayons qui tournent
// lentement (organe 2), nacelles qui s'inclinent au kick (organe 1), balise qui tourne avec les basses (organe 3).
export function createCitadelleAnneau() {
  const g = createGeo();
  lathe(g, {mat: M.HULL}, [[.35, -1.9], [1.1, -1.0], [1.6, 0], [1.3, 1.2], [.9, 1.6]], 10, {caps: 'b'});
  cone(g, {at: [0, -1.9, 0], mat: M.ENGINE, pitch: PI}, .3, .3, 8, '');
  dome(g, {at: [0, 1.6, 0], mat: M.GLASS}, .9, .85, 8, 3);
  lathe(g, {at: [0, .5, 0], mat: M.GLASS}, [[1.49, 0], [1.43, .25]], 10, {caps: ''});
  ring(g, {mat: M.HULL, part: 2}, 4.2, 4.8, .25, 16);
  around(4, a => box(g, {at: [2.9 * Math.cos(a), 0, 2.9 * Math.sin(a)], yaw: -a, mat: M.METAL, part: 2}, [1.35, .12, .18]));
  around(4, a => { a += PI / 4; box(g, {at: [4.5 * Math.cos(a), .45, 4.5 * Math.sin(a)], yaw: -a, mat: M.PEARL, part: 2}, [.45, .25, .38]); });
  for (const s of [-1, 1]){
    chamferBox(g, {at: [s * 2.1, -1.0, -.2], mat: M.HULL, part: 1}, [.35, .35, 1.0], .12);
    box(g, {at: [s * 2.1, -1.0, -1.25], mat: M.ENGINE, part: 1}, [.26, .26, .05]);
    box(g, {at: [s * 1.65, -.85, -.2], mat: M.METAL, part: 1}, [.45, .08, .2]);
  }
  box(g, {at: [0, 2.85, 0], mat: M.METAL}, [.05, .45, .05]); box(g, {at: [0, 3.32, 0], mat: M.ENGINE, part: 3}, [.5, .05, .05]);
  return finish(g, {ao: {length: 1.5, ground: false}, pivots: [[0, -.85, -.2, X], [0, 0, 0, Y], [0, 3.32, 0, Y]]});
}
// Noms affichables (diagnostic, documentation).
export const BUILDING_NAMES = Object.freeze({
  foyer: {earth: 'Maison à 3 strates (LOT 2)', aquatic: 'Maison sur pilotis', rock: 'Abri de pierre', volcanic: 'Dôme de basalte', ice: 'Igloo', spectralMetallic: 'Capsule arcanique'},
  atelier: {earth: 'Moulin-atelier', aquatic: 'Halle des filets', rock: 'Ferronnerie', volcanic: 'Forge volcanique', ice: 'Atelier du givre', spectralMetallic: 'Fonderie des échos'},
  monument: {earth: 'Beffroi', aquatic: 'Phare des marées', rock: 'Arche des Anciens', volcanic: "Obélisque d'obsidienne", ice: 'Aiguille de givre', spectralMetallic: 'Astrolabe spectral'},
  citadelle: {gas: "Citadelle d'Anneau"}
});
