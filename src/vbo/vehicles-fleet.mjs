// Pack cosmique · LOT 4 (Claude, 02/12/2026) : véhicules des mondes à surface et flotte de la géante gazeuse.
// Interface standard de geo-primitives.mjs (CCW vu de l'extérieur, occlusion cuite 0,35 à 1, indices 16 bits) + pivots et moyeux.
// 4 organes (partId) : 0 châssis, coque ou cabine (fixe) ; 1 roues ou nacelles de portance ; 2 échappements ou anneaux-prismes ;
// 3 tourelle, grue ou bannière. Chaque roue tourne autour de son propre essieu (moyeux 1 à 3, hubIds) ; le shader fait tout.
// Repère : x largeur, y haut (sol ou ligne d'eau en y = 0), z avant ; roue de poids lourd 0,75 u ; 1 u = un adulte.
// Dessins originaux : aucune reprise de film, de jeu ni de marque (le porte-guerre est un camion blindé de ferraille inventé).
import {createGeo, box, chamferBox, lathe, cylinder, cone, dome, ring, gable, panel, quad, finish, MAT, SWAY} from './geo-primitives.mjs';
const M = MAT, PI = Math.PI, X = 0, Y = 1, Z = 2;
// Budget (triangles) : 190 à 260 par maquette, véhicules au sol comme flotte.
export const VEHICLE_BUDGET = Object.freeze({min: 190, max: 260});
// Roue (organe 1, moyeu hub) : prisme à seg pans d'axe x centré en c ; face extérieure seule fermée (côté s = ±1)
// et croisillon de jante pour que la rotation se voie.
function wheel(g, c, r, w, hub, s, seg = 8) {
  cylinder(g, {at: [c[0] - w / 2, c[1], c[2]], roll: -PI / 2, mat: M.RUBBER, part: 1, hub}, r, w, seg, s > 0 ? 't' : 'b', PI / seg);
  const face = s > 0 ? '+x' : '-x', x = c[0] + s * (w / 2 + .008);
  quad(g, {at: [x, c[1], c[2]], mat: M.METAL, part: 1, hub}, [.005, r * .78, r * .16], face);
  quad(g, {at: [x, c[1], c[2]], mat: M.METAL, part: 1, hub}, [.005, r * .16, r * .78], face);
}
// Essieu : deux roues (gauche, droite) sur le même moyeu (rotation autour de l'axe x : la position en x ne compte pas).
// y = hauteur du moyeu ; au repos, une face du prisme est posée à plat sur le sol (y = r cos(π / seg)).
const axle = (g, x, y, z, r, w, hub, seg = 8) => { for (const s of [-1, 1]) wheel(g, [s * x, y, z], r, w, hub, s, seg); return [0, y, z, X]; };
const flat = (r, seg = 8) => r * Math.cos(PI / seg);
// Cheminée d'échappement (organe 2) : base en y0, hauteur h.
const stack = (g, at, r, h, seg = 6) => cylinder(g, {at, mat: M.EXHAUST, part: 2}, r, h, seg, 't');
const done = (g, pivots, ground = true) => finish(g, {ao: {length: 1, ground}, pivots});

// Camion cargo (Terre) : cabine peinte, plateau chargé, petite grue de levage à l'arrière, 2 essieux.
export function createCamionCargo() {
  const g = createGeo();
  box(g, {at: [0, .62, -.1], mat: M.METAL}, [.55, .1, 1.95]);
  chamferBox(g, {at: [0, 1.32, 1.35], mat: M.PAINT}, [.7, .55, .55], .14, '-y');
  quad(g, {at: [0, 1.52, 1.905], mat: M.GLASS}, [.56, .22, .005], '+z');
  for (const s of [-1, 1]) quad(g, {at: [s * .705, 1.55, 1.42], mat: M.GLASS}, [.005, .17, .3], s > 0 ? '+x' : '-x');
  box(g, {at: [0, .62, 2.0], mat: M.METAL}, [.7, .1, .06]);
  for (const s of [-1, 1]) quad(g, {at: [s * .45, .9, 1.905], mat: M.HEADLIGHT}, [.1, .06, .005], '+z');
  box(g, {at: [0, .82, -.85], mat: M.TIMBER}, [.7, .08, 1.2]);
  box(g, {at: [-.2, 1.25, -.45], mat: M.CRATE}, [.38, .35, .38], '-y');
  box(g, {at: [.12, 1.2, -1.42], mat: M.CRATE}, [.42, .3, .4], '-y');
  stack(g, [-.62, 1.0, .72], .06, 1.05);
  box(g, {at: [.52, 1.25, -1.9], mat: M.METAL, part: 3}, [.06, .35, .06], '-y');
  box(g, {at: [.52, 1.58, -1.42], mat: M.PAINT, part: 3}, [.05, .05, .5]);
  const y = flat(.375), h1 = axle(g, .7, y, 1.2, .375, .26, 1), h2 = axle(g, .7, y, -1.25, .375, .26, 2);
  return done(g, [h1, [-.62, 1.0, .72, Y], [.52, 1.25, -1.9, Y + SWAY], h1, h2]);
}
// Porte-guerre (Rocheuse, Volcanique) : camion blindé de ferraille, éperon à pointes, citerne, harpon en tourelle, 3 essieux.
export function createPorteGuerre() {
  const g = createGeo();
  box(g, {at: [0, .72, -.2], mat: M.RUST}, [.6, .12, 2.5]);
  chamferBox(g, {at: [0, 1.5, 1.65], mat: M.RUST}, [.78, .62, .7], .22, '-y');
  quad(g, {at: [0, 1.78, 2.355], mat: M.GLASS}, [.55, .09, .005], '+z');
  box(g, {at: [0, .8, 2.6], pitch: -.35, mat: M.METAL}, [.85, .32, .08]);
  for (const x of [-.5, 0, .5]) cone(g, {at: [x, .82, 2.66], pitch: PI / 2, mat: M.METAL}, .08, .42, 4, '');
  cylinder(g, {at: [0, 1.55, -2.55], pitch: PI / 2, mat: M.RUST}, .68, 2.75, 6, 'bt', PI / 6);
  for (const s of [-1, 1]) stack(g, [s * .62, 1.3, .78], .07, 1.3, 5);
  cylinder(g, {at: [0, 2.2, -1.1], mat: M.METAL, part: 3}, .3, .22, 6, 't');
  box(g, {at: [0, 2.5, -.75], mat: M.METAL, part: 3}, [.07, .07, .5]);
  const y = flat(.45, 6), h1 = axle(g, .78, y, 1.6, .45, .3, 1, 6), h2 = axle(g, .78, y, -.85, .45, .3, 2, 6), h3 = axle(g, .78, y, -1.85, .45, .3, 3, 6);
  return done(g, [h1, [0, 1.3, .78, Y], [0, 2.2, -1.1, Y + SWAY], h1, h2, h3]);
}
// Barge océanique : coque à étrave, timonerie, cargaison sous auvent, roue à aubes à la poupe, grue de proue ; ligne d'eau en y = 0.
export function createBarge() {
  const g = createGeo();
  chamferBox(g, {at: [0, .1, 0], mat: M.PAINT}, [1.05, .4, 2.5], .55, '-y');
  box(g, {at: [0, .52, -.1], mat: M.TIMBER}, [.9, .02, 2.1], '-y');
  box(g, {at: [0, 1.1, -1.55], mat: M.PLASTER}, [.55, .56, .5], '-y');
  box(g, {at: [0, 1.7, -1.55], mat: M.METAL}, [.65, .04, .6]);
  quad(g, {at: [0, 1.3, -1.045], mat: M.GLASS}, [.4, .16, .005], '+z');
  for (const s of [-1, 1]) quad(g, {at: [s * .555, 1.3, -1.55], mat: M.GLASS}, [.005, .16, .3], s > 0 ? '+x' : '-x');
  box(g, {at: [-.35, .86, .45], mat: M.CRATE}, [.32, .32, .32], '-y');
  box(g, {at: [.4, .81, 1.2], mat: M.CRATE}, [.28, .27, .28], '-y');
  gable(g, {at: [0, 1.22, .45], mat: M.CANVAS}, [.75, .4, .5], '-y');
  cylinder(g, {at: [-.45, .5, -2.85], roll: -PI / 2, mat: M.METAL, part: 1, hub: 1}, .12, .9, 6, 'bt');
  for (let k = 0; k < 4; k++){ const a = k * PI / 2 + PI / 4;
    box(g, {at: [0, .5 + .38 * Math.cos(a), -2.85 + .38 * Math.sin(a)], pitch: a, mat: M.TIMBER, part: 1, hub: 1}, [.42, .24, .025]); }
  stack(g, [.3, 1.74, -1.75], .08, .6);
  box(g, {at: [0, 1.15, 1.75], mat: M.METAL, part: 3}, [.06, .62, .06], '-y');
  box(g, {at: [0, 1.72, 1.15], mat: M.PAINT, part: 3}, [.05, .05, .65]);
  const h1 = [0, .5, -2.85, X];
  return done(g, [h1, [.3, 1.74, -1.75, Y], [0, .55, 1.75, Y + SWAY], h1], false);
}
// Chenillette glaciaire : chenilles, galets de roulement (organe 1), lame à neige, projecteur de toit qui balaie (organe 3).
export function createChenillette() {
  const g = createGeo();
  for (const s of [-1, 1]) box(g, {at: [s * .78, .3, 0], mat: M.RUBBER}, [.24, .3, 1.45]);
  chamferBox(g, {at: [0, 1.05, .15], mat: M.PAINT}, [.68, .42, 1.25], .22, '-y');
  quad(g, {at: [0, 1.25, 1.405], mat: M.GLASS}, [.5, .18, .005], '+z');
  for (const s of [-1, 1]) quad(g, {at: [s * .685, 1.25, .9], mat: M.GLASS}, [.005, .16, .32], s > 0 ? '+x' : '-x');
  for (const s of [-1, 1]) quad(g, {at: [s * .38, .9, 1.405], mat: M.HEADLIGHT}, [.08, .05, .005], '+z');
  box(g, {at: [0, .42, 1.78], pitch: -.25, mat: M.METAL}, [.95, .3, .05]);
  box(g, {at: [0, 1.55, -.75], mat: M.METAL}, [.55, .08, .45]);
  box(g, {at: [.05, 1.83, -.8], mat: M.CRATE}, [.34, .2, .3], '-y');
  stack(g, [-.5, 1.45, -.95], .06, .7);
  box(g, {at: [.35, 1.53, .8], mat: M.METAL, part: 3}, [.08, .06, .08], '-y');
  box(g, {at: [.35, 1.68, .85], mat: M.METAL, part: 3}, [.12, .09, .1]);
  quad(g, {at: [.35, 1.68, .955], mat: M.HEADLIGHT, part: 3}, [.09, .06, .005], '+z');
  const h1 = axle(g, 1.06, .3, .75, .26, .08, 1, 6), h2 = axle(g, 1.06, .3, -.75, .26, .08, 2, 6);
  return done(g, [h1, [-.5, 1.45, -.95, Y], [.35, 1.47, .8, Y + SWAY], h1, h2]);
}

// --- Flotte de la géante gazeuse (verrou gazeuse : aucune ne touche un sol ; le shader les fait flotter) ---
// Coque fuselée le long de z (profil [rayon, z] de l'arrière à l'avant).
const hull = (g, at, profile, seg, phase = 0, mat = M.HULL) => lathe(g, {at, pitch: PI / 2, mat}, profile, seg, {caps: 'bt', phase});
// Anneau-prisme (organe 2) autour de l'axe z, centré en at.
const prism = (g, at, rIn, rOut, seg = 6) => ring(g, {at, pitch: PI / 2, mat: M.CRYSTAL, part: 2}, rIn, rOut, .05, seg);

// Navette-foyer : coque, module d'habitation, verrière, deux nacelles de portance, anneau-prisme, fanion, dérives.
// Sert aussi de véhicule volant au monde spectral (lift : vole au-dessus de son emplacement).
export function createNavetteFoyer() {
  const g = createGeo();
  hull(g, [0, 0, 0], [[0, -1.7], [.45, -1.3], [.72, -.2], [.62, 1.0], [0, 1.85]], 6);
  box(g, {at: [0, .7, -.3], mat: M.PAINT}, [.42, .25, .75], '-y');
  for (const s of [-1, 1]) quad(g, {at: [s * .425, .75, -.3], mat: M.GLASS}, [.005, .08, .45], s > 0 ? '+x' : '-x');
  dome(g, {at: [0, .45, .95], mat: M.GLASS}, .32, .25, 6, 2);
  for (const s of [-1, 1]){
    box(g, {at: [s * 1.05, -.05, -.2], mat: M.HULL, part: 1}, [.22, .16, .6]);
    quad(g, {at: [s * 1.05, -.05, -.805], mat: M.ENGINE, part: 1}, [.16, .11, .005], '-z');
    box(g, {at: [s * .75, -.05, -.2], mat: M.METAL, part: 1}, [.1, .04, .12], '-x+x');
  }
  prism(g, [0, 0, -.55], .85, .98);
  box(g, {at: [0, 1.15, -.85], mat: M.METAL, part: 3}, [.025, .2, .025], '-y');
  panel(g, {at: [0, 1.22, -1.0], yaw: PI / 2, mat: M.CANVAS, part: 3}, .14, .07);
  for (const s of [-1, 1]) box(g, {at: [s * .32, .45, -1.1], mat: M.PAINT}, [.025, .2, .15]);   // dérives arrière
  quad(g, {at: [0, 0, -1.33], mat: M.ENGINE}, [.22, .22, .005], '-z');
  return done(g, [[0, -.05, -.2, X], [0, 0, -.55, Z], [0, .95, -.85, Y + SWAY]], false);
}
// Collecteur lourd : coque, passerelle, deux citernes de gaz, prise d'air, grand anneau-prisme, nacelles, grue de transbordement.
export function createCollecteur() {
  const g = createGeo();
  chamferBox(g, {at: [0, 0, 0], mat: M.HULL}, [.9, .55, 1.9], .3);
  box(g, {at: [0, .8, .9], mat: M.PAINT}, [.45, .25, .45], '-y');
  quad(g, {at: [0, .85, 1.355], mat: M.GLASS}, [.36, .1, .005], '+z');
  for (const s of [-1, 1]) quad(g, {at: [s * .455, .85, .9], mat: M.GLASS}, [.005, .1, .3], s > 0 ? '+x' : '-x');
  for (const s of [-1, 1]){
    cylinder(g, {at: [s * 1.25, -.1, -1.4], pitch: PI / 2, mat: M.PEARL}, .45, 2.6, 6, 'bt', PI / 6);
    quad(g, {at: [s * 1.25, -.1, -1.405], mat: M.ENGINE}, [.2, .2, .005], '-z');
    box(g, {at: [s * 1.25, -.75, .2], mat: M.HULL, part: 1}, [.25, .18, .45]);
    quad(g, {at: [s * 1.25, -.935, .2], mat: M.ENGINE, part: 1}, [.17, .005, .3], '-y');
    box(g, {at: [s * .95, .2, -.2], mat: M.METAL}, [.08, .3, .7], s > 0 ? '-x' : '+x');
  }
  cone(g, {at: [0, -.1, 1.9], pitch: PI / 2, mat: M.BRASS}, .55, .7, 6, 'b');
  prism(g, [0, 0, -.6], 1.95, 2.1);
  box(g, {at: [0, .85, -1.2], mat: M.METAL, part: 3}, [.08, .3, .08], '-y');
  box(g, {at: [0, 1.18, -.62], mat: M.PAINT, part: 3}, [.06, .06, .62]);
  box(g, {at: [0, .95, -.05], mat: M.CRATE, part: 3}, [.15, .15, .15]);
  return done(g, [[0, -.6, .2, X], [0, 0, -.6, Z], [0, .55, -1.2, Y + SWAY]], false);
}
// Escorteur (Blitz 60 s) : coque en losange, ailes en flèche, moteurs d'aile (nacelles), tourelle jumelée, anneau-prisme.
export function createEscorteur() {
  const g = createGeo();
  hull(g, [0, 0, 0], [[0, -1.5], [.42, -1.0], [.5, .2], [.3, 1.3], [0, 2.0]], 4, PI / 4);
  for (const s of [-1, 1]){
    box(g, {at: [s * .95, -.05, -.4], yaw: s * .35, mat: M.PAINT}, [.6, .04, .45]);
    cylinder(g, {at: [s * 1.5, -.05, -1.55], pitch: PI / 2, mat: M.HULL, part: 1}, .16, .95, 6, 'bt');
    quad(g, {at: [s * 1.5, -.05, -1.555], mat: M.ENGINE, part: 1}, [.11, .11, .005], '-z');
  }
  cylinder(g, {at: [0, .42, .35], mat: M.METAL, part: 3}, .22, .14, 6, 't');
  for (const s of [-1, 1]) box(g, {at: [s * .08, .52, .8], mat: M.METAL, part: 3}, [.035, .035, .4]);
  prism(g, [0, 0, -.9], .62, .74);
  dome(g, {at: [0, .3, .9], mat: M.GLASS}, .2, .16, 4, 2);
  quad(g, {at: [0, 0, -1.2], mat: M.ENGINE}, [.18, .18, .005], '-z');
  return done(g, [[0, -.05, -1.1, X], [0, 0, -.9, Z], [0, .42, .35, Y + SWAY]], false);
}
// Noms affichables (diagnostic, documentation).
export const VEHICLE_NAMES = Object.freeze({
  'camion-cargo': 'Camion cargo', 'porte-guerre': 'Porte-guerre de ferraille', barge: 'Barge océanique', chenillette: 'Chenillette glaciaire',
  'navette-foyer': 'Navette-foyer', collecteur: 'Collecteur lourd', escorteur: 'Escorteur Blitz'
});
