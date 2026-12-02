// Pack cosmique · LOT 2 (Claude, 02/12/2026) : objets instanciés de la tranche (maison, foyer, véhicule).
// LOT 3 : un seul tampon de sommets et un seul tampon d'indices pour toutes les maquettes (mega-vbo-factory.mjs) ;
// chaque maquette garde sa plage d'indices et sa tranche d'instances (au plus MAX_INSTANCES), un appel de dessin par maquette présente.
// Un programme GLSL ES 3.00 (compileGuarded), occlusion cuite dans les sommets,
// les instances lues dans les vues partagées du LOT 1 (instPos : x est, y haut, z nord en u + échelle|cap|phase ; instMeta : 32 bits).
// Aucun objet créé par image. Le solide ne bouge jamais : seuls les organes 1 à 3
// (jambes, roues, échappement, cheveux, nacelles, modules) et la lumière suivent la musique ; les mâts et anneaux tournent lentement, sans le son.
import {COSMIC_PACK_UBO_GLSL, COSMIC_DECODE_GLSL} from './cosmic-contracts.mjs';
import {compileGuarded} from './cosmic-guard.mjs';
import {VERTEX_BYTES, HOUSE_LAMP, VEHICLE_PIVOT} from './cosmic-meshes.mjs';
const VS = `#version 300 es
precision highp float;
precision highp int;
${COSMIC_PACK_UBO_GLSL}
${COSMIC_DECODE_GLSL}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aInfo;
layout(location=3) in vec4 aInst;
layout(location=4) in uint aMeta;
uniform mat4 uMVP;
uniform vec3 uEast, uUp, uNorth;
uniform int uKind;    // classe d'animation (ANIM de mega-vbo-factory.mjs) : 0 bâtiment, 1 habitant, 2 véhicule, 3 vaisseau
uniform vec4 uPivots[3];   // pivots des organes 1 à 3 (repère de la maquette) ; w = axe 0 x, 1 y, 2 z ; w < 0 : organe fixe
uniform vec4 uBeat;   // phase du battement (tours), amplitude 0..1, angle lent, croissance
out vec3 vPos;
out vec3 vNrm;
out vec3 vInfo;
flat out uint vMeta;
vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
// Rotation d'un organe autour de son pivot (axe x, y ou z) ; la normale tourne avec lui.
void spin(inout vec3 p, inout vec3 n, vec4 pv, float a){
  if (pv.w < -.5) return;
  vec3 q = p - pv.xyz;
  if (pv.w < .5){ q.yz = rot2(q.yz, a); n.yz = rot2(n.yz, a); }
  else if (pv.w < 1.5){ q.xz = rot2(q.xz, a); n.xz = rot2(n.xz, a); }
  else { q.xy = rot2(q.xy, a); n.xy = rot2(n.xy, a); }
  p = q + pv.xyz;
}
void main(){
  vec3 sw = cpPosW(aInst.w);
  int part = int(aInfo.z * 255. + .5);
  vec3 p = aPos, n = aNrm;
  float amp = uBeat.y, beat = uBeat.x + sw.z;
  vec4 A = uCosmicPack[3];
  if (uKind == 1){
    // Habitants : rebond des genoux au tempo (borné 70 à 135 BPM côté CPU), cheveux qui suivent, salut de la pose 1.
    uint pose = cpPose(aMeta);
    float bounce = .5 - .5 * cos(6.2831853 * beat);
    float knee = amp * bounce * (pose == 2u ? .09 : .05);
    if (part == 1) p.y *= 1. - knee; else p.y -= .47 * knee;
    if (pose == 2u && part != 1) p.y += amp * .06 * max(0., sin(3.1415927 * fract(beat)));
    if (part == 2) p.x += .012 * amp * sin(6.2831853 * beat + p.y * 9.) * (1. + A.y);
    if (pose == 1u && aPos.x > .14 && aPos.y > .42 && aPos.y < .83){
      float a = 2.35 + .35 * sin(6.2831853 * beat * .5);
      vec2 q = rot2(p.xy - vec2(.185, .80), a); p.xy = q + vec2(.185, .80);
      n.xy = rot2(n.xy, a);
    }
    float sway = .1 * amp * sin(3.1415927 * beat);
    p.xz = rot2(p.xz, sway); n.xz = rot2(n.xz, sway);
  } else if (uKind == 2){
    // Véhicule : mât capteur (organe 3) en rotation lente ; roues (1) au ralenti du moteur ; échappement (2) qui respire au kick.
    if (part == 3) spin(p, n, uPivots[2], uBeat.z);
    if (part == 1) p.y += .012 * A.x * sin(uCosmicPack[4].w * 31. + p.z * 3.);
    if (part == 2) p.y = 1.1 + (p.y - 1.1) * (1. + .12 * A.w);
  } else if (uKind == 3){
    // Vaisseau (flotte gazeuse) : nacelles (1) qui s'inclinent au kick, module métier (2) qui tourne lentement,
    // organe actif (3) qui tourne plus vite avec les basses ; la coque flotte doucement (elle ne touche aucun sol).
    float ph = 6.2831853 * (uBeat.x * .25 + sw.z);
    if (part == 1) spin(p, n, uPivots[0], .12 * sin(ph) + .18 * amp * A.w);
    if (part == 2) spin(p, n, uPivots[1], uBeat.z * .5);
    if (part == 3) spin(p, n, uPivots[2], uBeat.z * 2. + 1.5 * amp * A.x);
    p.y += .06 * sin(ph * .5);
  } else {
    // Bâtiment : seul l'organe 3 (phare, astrolabe, éolienne…) tourne lentement s'il a un pivot ; les murs ne bougent jamais.
    if (part == 3) spin(p, n, uPivots[2], uBeat.z * .6);
  }
  float s = sw.x, yaw = sw.y;
  p *= s;
  vec2 h = rot2(p.xz, -yaw); n.xz = rot2(n.xz, -yaw);
  vec3 local = aInst.xyz + vec3(h.x, p.y, h.y);   // aInst.y < 0 : bâtiment encore sous terre (croissance d'un stade, 1,8 s)
  vPos = uEast * local.x + uUp * local.y + uNorth * local.z;
  vNrm = uEast * n.x + uUp * n.y + uNorth * n.z;
  vInfo = aInfo.xyz;
  vMeta = aMeta;
  gl_Position = uMVP * vec4(vPos, 1.);
}`;
const FS = `#version 300 es
precision highp float;
precision highp int;
${COSMIC_PACK_UBO_GLSL}
${COSMIC_DECODE_GLSL}
in vec3 vPos;
in vec3 vNrm;
in vec3 vInfo;
flat in uint vMeta;
uniform int uKind;
uniform vec3 uEye, uLight, uUp, uSun, uSky, uBounce;
uniform float uNight;
uniform vec4 uLamp;   // position de la lanterne (repère du site, u) et puissance
uniform vec4 uFog;    // couleur de l'air et densité par u
out vec4 outColor;
// Matières (linéaires) : albédo, rugosité. Index = MAT de cosmic-meshes.mjs (0 à 18), puis WORLD_MAT de mega-vbo-factory.mjs (19 à 31).
const vec4 MATS[32] = vec4[32](
  vec4(.33,.31,.28,.9), vec4(.74,.68,.58,.85), vec4(.27,.17,.10,.75), vec4(.42,.15,.09,.7), vec4(.035,.05,.065,.06),
  vec4(.22,.11,.06,.6), vec4(.52,.53,.55,.35), vec4(.9,.78,.55,.4), vec4(.5,.34,.24,.6), vec4(.5,.12,.08,.85),
  vec4(.1,.11,.14,.9), vec4(.08,.05,.03,.7), vec4(.66,.4,.06,.45), vec4(.035,.035,.04,.92), vec4(.22,.2,.18,.5),
  vec4(.43,.3,.16,.8), vec4(.42,.18,.11,.85), vec4(.07,.05,.04,.8), vec4(.8,.8,.74,.1),
  vec4(.55,.72,.85,.25), vec4(.86,.89,.92,.8), vec4(.72,.6,.48,.85), vec4(.78,.76,.72,.3), vec4(.06,.055,.05,.75),
  vec4(.2,.05,.01,.6), vec4(.36,.2,.11,.7), vec4(.42,.3,.68,.2), vec4(.03,.025,.04,.25), vec4(.6,.62,.66,.35),
  vec4(.05,.12,.16,.3), vec4(.7,.62,.48,.9), vec4(.62,.46,.16,.3));
const vec3 SKIN[6] = vec3[6](vec3(.53,.36,.25), vec3(.42,.27,.18), vec3(.30,.18,.11), vec3(.62,.45,.34), vec3(.2,.12,.08), vec3(.48,.33,.22));
const vec3 TOPS[8] = vec3[8](vec3(.55,.12,.08), vec3(.1,.22,.45), vec3(.12,.35,.18), vec3(.62,.45,.12), vec3(.35,.12,.4), vec3(.75,.72,.65), vec3(.08,.3,.38), vec3(.45,.22,.1));
const vec3 BOTTOMS[4] = vec3[4](vec3(.1,.11,.15), vec3(.2,.16,.12), vec3(.08,.14,.22), vec3(.25,.24,.22));
const vec3 HAIRS[5] = vec3[5](vec3(.03,.02,.015), vec3(.1,.06,.03), vec3(.3,.18,.08), vec3(.45,.35,.18), vec3(.2,.2,.2));
const vec3 PAINTS[4] = vec3[4](vec3(.66,.4,.06), vec3(.12,.3,.55), vec3(.55,.1,.07), vec3(.2,.35,.18));
const vec3 ROOFS[3] = vec3[3](vec3(.42,.15,.09), vec3(.15,.16,.18), vec3(.25,.3,.27));
void main(){
  int mat = int(vInfo.x * 255. + .5);
  float ao = vInfo.y;
  vec4 M = MATS[clamp(mat, 0, 31)];
  vec3 albedo = M.rgb; float rough = M.a, metal = mat == 6 || mat == 14 || mat == 25 || mat == 28 || mat == 31 ? .8 : 0.;
  uint seed = cpBits(vMeta, 24u, 8u), outfit = cpOutfit(vMeta);
  if (mat == 8) albedo = SKIN[int(seed % 6u)];
  else if (mat == 9) albedo = TOPS[int((seed * 7u + outfit) % 8u)];
  else if (mat == 10) albedo = BOTTOMS[int((seed / 3u) % 4u)];
  else if (mat == 11) albedo = HAIRS[int((seed * 3u + 1u) % 5u)];
  else if (mat == 12) albedo = PAINTS[int(outfit % 4u)];
  else if (mat == 3) albedo = ROOFS[int(outfit % 3u)];
  vec3 N = normalize(vNrm), V = normalize(uEye - vPos), L = normalize(uLight);
  float nl = max(dot(N, L), 0.), up = dot(N, uUp);
  vec3 H = normalize(L + V);
  float fres = .04 + .96 * pow(1. - max(dot(H, V), 0.), 5.);
  vec3 f0 = mix(vec3(.04), albedo, metal);
  float spec = pow(max(dot(N, H), 0.), mix(220., 6., rough)) * mix(1., .25, rough);
  vec3 direct = (albedo * (1. - metal) * (1. - fres) + mix(f0, vec3(1.), fres) * spec) * nl * uSun;
  // Ciel (demi-sphère) + rebond du sol, pondérés par l'occlusion cuite.
  vec3 ambient = albedo * ao * (uSky * (.6 + .4 * up) + uBounce * (.5 - .5 * up));
  // Lanterne : la nuit, une lumière chaude près de la porte (atténuation douce, pas d'ombre).
  vec3 toLamp = uLamp.xyz - vPos; float dl = dot(toLamp, toLamp);
  vec3 lamp = albedo * vec3(1., .66, .34) * uLamp.w * max(dot(N, toLamp * inversesqrt(max(dl, 1e-4))), 0.) / (dl + .6);
  vec4 Au = uCosmicPack[3];
  float cap = clamp(uCosmicPack[6].w, 0., .25);
  float pulse = 1. + min(.12 * Au.x + .08 * Au.w, min(.2, cap));
  vec3 emit = vec3(0.);
  if (mat == 4 && uKind == 0) emit = vec3(1., .6, .28) * 1.35 * uNight * pulse;        // fenêtres des bâtiments
  if (mat == 4 && uKind == 3) emit = vec3(.55, .8, 1.) * (.2 + 1.1 * uNight) * pulse;   // hublots de la flotte
  if (mat == 24) emit = vec3(1., .32, .06) * (.9 + .5 * Au.x);                          // lave et braises (volcanique)
  if (mat == 26) emit = vec3(.55, .35, 1.) * (.12 + .9 * uNight) * pulse;               // cristal arcanique
  if (mat == 29) emit = vec3(.3, .85, 1.) * (.6 + .9 * Au.w);                           // moteurs de la flotte, au kick
  if (mat == 7) emit = vec3(1., .72, .38) * (.15 + 3.2 * uNight) * pulse;               // lanterne
  if (mat == 18) emit = vec3(.95, .93, .85) * 2.2 * uNight;                             // phares
  if (mat == 14) emit = vec3(1., .42, .12) * (.05 + .55 * Au.w);                      // échappement qui rougeoie au kick
  if (mat == 4 && uKind == 2) emit = vec3(.08, .1, .12) * uNight;
  vec3 c = direct + ambient + lamp + emit;
  float dist = length(uEye - vPos);
  c = mix(c, uFog.rgb, 1. - exp(-dist * uFog.w));
  c = c / (1. + c);
  outColor = vec4(pow(max(c, vec3(0.)), vec3(1. / 2.2)), 1.);
}`;
// Nombre d'instances par maquette dans la tranche : 1 maison, 3 habitants, 1 véhicule (indices 0, 1..3, 4).
export const SLICE_RANGES = Object.freeze([Object.freeze([0, 1]), Object.freeze([1, 3]), Object.freeze([4, 1])]);
export const SLICE_INSTANCES = 5;
// Instances au plus (tranches de toutes les maquettes) : 64 × 20 octets.
export const MAX_INSTANCES = 64;
const NO_PIVOTS = new Float32Array([0, 0, 0, -1, 0, 0, 0, -1, 0, 0, 0, -1]);
export function createInstanceRenderer(gl, packGpu) {
  const built = compileGuarded(gl, VS, FS, 'cosmic-objets');
  if (built.error) return {error: built.error, ready: false, dispose() {}, bytes: 0};
  const program = built.program;
  packGpu.attach(program, 'cosmic-objets');
  const loc = {};
  for (const name of ['uMVP', 'uEast', 'uUp', 'uNorth', 'uKind', 'uPivots', 'uBeat', 'uEye', 'uLight', 'uSun', 'uSky', 'uBounce', 'uNight', 'uLamp', 'uFog'])
    loc[name] = gl.getUniformLocation(program, name);
  const instPos = gl.createBuffer(), instMeta = gl.createBuffer();
  let vbo = null, ibo = null, indexType = gl.UNSIGNED_SHORT, indexBytes = 2, meshBytes = 0;
  const models = [];   // {vao, first, count, offset, n, kind, pivots}
  let closed = false, ready = false, instCount = 0, triangles = 0;
  const prevArray = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
  gl.bindBuffer(gl.ARRAY_BUFFER, instPos); gl.bufferData(gl.ARRAY_BUFFER, MAX_INSTANCES * 16, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, instMeta); gl.bufferData(gl.ARRAY_BUFFER, MAX_INSTANCES * 4, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, prevArray);
  // Tranche d'instances d'une maquette : WebGL2 n'a pas de baseInstance, le décalage vit dans les pointeurs du VAO.
  function pointInstances(m, first) {
    gl.bindBuffer(gl.ARRAY_BUFFER, instPos); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 16, first * 16); gl.vertexAttribDivisor(3, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, instMeta); gl.enableVertexAttribArray(4); gl.vertexAttribIPointer(4, 1, gl.UNSIGNED_INT, 4, first * 4); gl.vertexAttribDivisor(4, 1);
    m.first = first;
  }
  // Envoi du tampon commun (une fois) : atlas = {vertices, indices, table} de mega-vbo-factory.mjs.
  function upload(atlas) {
    if (closed || ready) return ready;
    const oldVAO = gl.getParameter(gl.VERTEX_ARRAY_BINDING), oldArray = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    try {
      gl.bindVertexArray(null);
      vbo = gl.createBuffer(); ibo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, atlas.vertices, gl.STATIC_DRAW);
      indexType = atlas.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; indexBytes = atlas.indices.BYTES_PER_ELEMENT;
      meshBytes = atlas.vertices.byteLength + atlas.indices.byteLength;
      for (const t of atlas.table){
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX_BYTES, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, VERTEX_BYTES, 12);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, VERTEX_BYTES, 16);
        const m = {vao, first: 0, count: t.indexCount, offset: t.firstIndex * indexBytes, n: 0, kind: t.anim | 0, pivots: NO_PIVOTS, triangles: t.triangles};
        if (t.pivots){ const pv = new Float32Array(NO_PIVOTS); t.pivots.forEach((q, k) => { if (q && k < 3) pv.set([q[0], q[1], q[2], q[3] ?? 1], k * 4); }); m.pivots = pv; }
        else if (t.anim === 2) m.pivots = new Float32Array([0, 0, 0, -1, 0, 0, 0, -1, VEHICLE_PIVOT[0], VEHICLE_PIVOT[1], VEHICLE_PIVOT[2], 1]);
        pointInstances(m, 0);
        // Tampon d'indices commun, lié et rempli seulement à l'intérieur de nos VAO : le VAO par défaut de l'appli n'est jamais touché.
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        if (!models.length) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, atlas.indices, gl.STATIC_DRAW);
        models.push(m);
      }
      gl.bindVertexArray(null);
      triangles = atlas.triangles ?? atlas.table.reduce((a, t) => a + t.triangles, 0);
      ready = true;
    } finally { gl.bindVertexArray(oldVAO); gl.bindBuffer(gl.ARRAY_BUFFER, oldArray); }
    return ready;
  }
  // Instances : copie des vues partagées seulement quand le site change (ou pendant la croissance d'un stade).
  // ranges[k] = [première instance, nombre] pour la maquette k (dans l'ordre de la table) ; absent = aucune instance.
  function setInstances(pos, meta, count, ranges = SLICE_RANGES) {
    if (closed) return;
    instCount = Math.max(0, Math.min(MAX_INSTANCES, count | 0));
    const oldArray = gl.getParameter(gl.ARRAY_BUFFER_BINDING), oldVAO = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    try {
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, instPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos, 0, instCount * 4);
      gl.bindBuffer(gl.ARRAY_BUFFER, instMeta); gl.bufferSubData(gl.ARRAY_BUFFER, 0, meta, 0, instCount);
      models.forEach((m, k) => {
        const r = ranges[k], first = r ? Math.max(0, Math.min(instCount, r[0] | 0)) : 0, n = r ? Math.max(0, Math.min(instCount - first, r[1] | 0)) : 0;
        m.n = n;
        if (n > 0 && m.first !== first){ gl.bindVertexArray(m.vao); pointInstances(m, first); gl.bindVertexArray(null); }
      });
    } finally { gl.bindVertexArray(oldVAO); gl.bindBuffer(gl.ARRAY_BUFFER, oldArray); }
  }
  // Positions seules (croissance d'un stade : les bâtiments sortent du sol) : un envoi de 16 octets par instance, sans changer les tranches.
  function updatePositions(pos) {
    if (closed || instCount <= 0) return;
    const oldArray = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    gl.bindBuffer(gl.ARRAY_BUFFER, instPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos, 0, instCount * 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, oldArray);
  }
  // u : uniformes du site préparés par la couche (tableaux réutilisés). Renvoie le nombre d'appels de dessin.
  function draw(u) {
    if (closed || !ready || instCount <= 0) return 0;
    gl.useProgram(program);
    gl.uniformMatrix4fv(loc.uMVP, false, u.mvp);
    gl.uniform3fv(loc.uEast, u.east); gl.uniform3fv(loc.uUp, u.up); gl.uniform3fv(loc.uNorth, u.north);
    gl.uniform3fv(loc.uEye, u.eye); gl.uniform3fv(loc.uLight, u.light);
    gl.uniform3fv(loc.uSun, u.sun); gl.uniform3fv(loc.uSky, u.sky); gl.uniform3fv(loc.uBounce, u.bounce);
    gl.uniform1f(loc.uNight, u.night); gl.uniform4fv(loc.uLamp, u.lamp); gl.uniform4fv(loc.uFog, u.fog); gl.uniform4fv(loc.uBeat, u.beat);
    let draws = 0;
    for (let k = 0; k < models.length; k++){
      const m = models[k];
      if (m.n <= 0) continue;
      gl.uniform1i(loc.uKind, m.kind);
      gl.uniform4fv(loc.uPivots, m.pivots);
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, indexType, m.offset, m.n);
      draws++;
    }
    gl.bindVertexArray(null);
    return draws;
  }
  function dispose() {
    if (closed) return; closed = true; ready = false;
    for (const m of models) gl.deleteVertexArray(m.vao);
    if (vbo) gl.deleteBuffer(vbo); if (ibo) gl.deleteBuffer(ibo);
    models.length = 0; gl.deleteBuffer(instPos); gl.deleteBuffer(instMeta); gl.deleteProgram(program);
  }
  return {upload, setInstances, updatePositions, draw, dispose, error: null,
    get ready() { return ready && !closed; },
    get bytes() { return closed ? 0 : meshBytes + MAX_INSTANCES * 20; },
    get triangles() { return triangles; },
    // Triangles réellement dessinés à cette disposition (maquettes présentes × instances).
    get drawnTriangles() { return models.reduce((a, m) => a + m.n * m.triangles, 0); },
    get drawnModels() { return models.reduce((a, m) => a + (m.n > 0 ? 1 : 0), 0); },
    get instances() { return instCount; }};
}
// Lanterne de la maison dans le repère du site (u), pour l'éclairage de nuit du sol et des habitants.
export function lampPosition(inst, out) {
  const yaw = inst.yaw, c = Math.cos(yaw), s = Math.sin(yaw), x = HOUSE_LAMP[0] * inst.scale, z = HOUSE_LAMP[2] * inst.scale;
  out[0] = inst.x + c * x + s * z; out[1] = HOUSE_LAMP[1] * inst.scale + .05; out[2] = inst.z - s * x + c * z;
  return out;
}
