import {createGeo, box, chamferBox, quad, cylinder, finish, MAT, SWAY} from '../geo-primitives.mjs';

const X = 0, Y = 1, Z = 2;
const block = (g, at, size, mat, part = 0, pitch = 0) => box(g, {at, mat, part, pitch}, size);

function axle(g, z, width, radius, hub) {
  const segments = 8, y = radius * Math.cos(Math.PI / segments);
  for (const sign of [-1, 1]) {
    const x = sign * width;
    cylinder(g, {at: [x - .085, y, z], roll: -Math.PI / 2, mat: MAT.RUBBER, part: 1, hub},
      radius, .17, segments, 'bt', Math.PI / segments);
    quad(g, {at: [x + sign * .086, y, z], mat: MAT.BRASS, part: 1, hub},
      [.001,radius * .62,radius * .16], sign < 0 ? '-x' : '+x');
  }
  return [0,y,z,X];
}

function cagedLamp(g, x, y, z) {
  block(g,[x,y,z],[.10,.09,.10],MAT.METAL,3);
  quad(g,{at:[x,y,z+.101],mat:MAT.HEADLIGHT,part:3},[.075,.064,.001],'+z');
  return [x,y,z,Y + SWAY];
}

export function createBuggy() {
  const g = createGeo();
  const front = axle(g,.72,.55,.27,1), rear = axle(g,-.69,.55,.27,2);
  chamferBox(g,{at:[0,.41,0],mat:MAT.PAINT},[.49,.14,.95],.16);
  block(g,[0,.64,-.16],[.27,.15,.25],MAT.CLOTH_TOP);
  for (const x of [-.40,.40]) block(g,[x,.79,-.08],[.032,.29,.035],MAT.METAL);
  block(g,[0,1.065,-.08],[.43,.035,.038],MAT.METAL);
  block(g,[0,.58,.55],[.38,.035,.26],MAT.HULL,0,-.12);
  cylinder(g,{at:[-.34,.51,-.66],mat:MAT.EXHAUST,part:2},.072,.36,5,'t');
  const lamp = cagedLamp(g,.27,1.16,-.08);
  return finish(g,{pivots:[front,[-.34,.51,-.66,Y],lamp,front,rear]});
}

export function createChariot() {
  const g = createGeo();
  const front = axle(g,.56,.52,.32,1), rear = axle(g,-.56,.52,.32,2);
  block(g,[0,.46,0],[.50,.09,.85],MAT.TIMBER);
  for (const x of [-.45,.45]) block(g,[x,.69,0],[.05,.17,.84],MAT.TIMBER);
  block(g,[0,.69,-.79],[.42,.17,.05],MAT.TIMBER);
  for (const x of [-.32,.32]) block(g,[x,.44,1.06],[.045,.047,.55],MAT.TIMBER,0,-.12);
  block(g,[0,.75,.15],[.21,.21,.21],MAT.CRATE,2);
  const lamp = cagedLamp(g,0,.65,.78);
  return finish(g,{pivots:[front,[0,.54,.15,Y],lamp,front,rear]});
}

export function createTraineau() {
  const g = createGeo();
  for (const x of [-.44,.44]) {
    chamferBox(g,{at:[x,.055,-.10],mat:MAT.METAL},[.083,.055,1.02],.046);
    block(g,[x,.155,1.10],[.083,.045,.24],MAT.METAL,0,-.44);
    for (const z of [-.65,.53]) block(g,[x,.20,z],[.055,.15,.06],MAT.BRASS);
  }
  chamferBox(g,{at:[0,.42,-.02],mat:MAT.PAINT},[.54,.12,.87],.16);
  block(g,[0,.64,-.48],[.35,.18,.27],MAT.CANVAS,2);
  block(g,[0,.61,.16],[.27,.09,.24],MAT.CLOTH_TOP);
  cylinder(g,{at:[0,.73,-.84],pitch:Math.PI/2,mat:MAT.METAL},.10,.23,6,'bt');
  for (const roll of [0,Math.PI/2]) box(g,{at:[0,.73,-.87],roll,mat:MAT.ENGINE,part:1},[.31,.045,.045]);
  const lamp = cagedLamp(g,0,.63,.67);
  return finish(g,{pivots:[[0,.73,-.87,Z],[0,.46,-.48,Y],lamp]});
}
