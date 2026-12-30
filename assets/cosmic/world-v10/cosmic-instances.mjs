import {v108Flag, v110Flag} from './v106-flags.mjs?v=10.10.0'; import {voxelVS, voxelFS} from './voxel-look.mjs?v=10.10.0';   // V10.8 : lumières revalorisées
// Pack cosmique · LOT 2 (Claude, 02/12/2026) : objets instanciés de la tranche (maison, foyer, véhicule).
// LOT 3 : un seul tampon de sommets et un seul tampon d'indices pour toutes les maquettes (mega-vbo-factory.mjs) ;
// chaque maquette garde sa plage d'indices et sa tranche d'instances (au plus MAX_INSTANCES), un appel de dessin par maquette présente.
// Un programme GLSL ES 3.00 (compileGuarded), occlusion cuite dans les sommets,
// les instances lues dans les vues partagées du LOT 1 (instPos : x est, y haut, z nord en u + échelle|cap|phase ; instMeta : 32 bits).
// Aucun objet créé par image. Le solide ne bouge jamais : seuls les organes 1 à 3
// (jambes, roues, échappement, cheveux, nacelles, modules) et la lumière suivent la musique ; les mâts et anneaux tournent lentement, sans le son.
// LOT 4 : toute l'animation des pièces est dans ce vertex shader (partId 0 à 3, moyeu propre par sommet dans aInfo.w,
// 8 pivots par maquette) ; classe CREATURE (dragons) ; héros (bit isHero) agrandis de 1,25 et cerclés d'or.
// LOT 5 : programme GLSL dans cosmic-instances-glsl.mjs ; 256 instances (habitants des cercles héroïque et d'ambiance, props) ;
// envoi partiel (bloc dynamique des habitants : positions et 32 bits) sans toucher aux tranches des maquettes.
// LOT 8 : tranche « événements » après les 256 du village (EVENT_FIRST, 64 instances) : capsules, ceinture d'astéroïdes, météores,
// traînées (maquettes marquées events) ; envoyée à part (setEvents) ; draw(u, mask) : 1 = village, 2 = événements du site, 4 = ceinture.
import {compileGuarded} from './cosmic-guard.mjs';
import {VS, FS} from './cosmic-instances-glsl.mjs';
import {VERTEX_BYTES, HOUSE_LAMP, VEHICLE_PIVOT} from './cosmic-meshes.mjs';
// Nombre d'instances par maquette dans la tranche : 1 maison, 3 habitants, 1 véhicule (indices 0, 1..3, 4).
export const SLICE_RANGES = Object.freeze([Object.freeze([0, 1]), Object.freeze([1, 3]), Object.freeze([4, 1])]);
export const SLICE_INSTANCES = 5;
// Instances au plus (tranches de toutes les maquettes) : 256 × 20 octets (LOT 5 : 104 habitants dessinés, héros, props, bâtiments).
export const MAX_INSTANCES = 256;
export const EVENT_FIRST = MAX_INSTANCES, EVENT_MAX = 64, GPU_INSTANCES = MAX_INSTANCES + EVENT_MAX;
// 8 pivots par maquette (organes 1 à 3, moyeux 1 à 5), tous fixes par défaut (w = -1).
const PIVOT_SLOTS = 8, NO_PIVOTS = new Float32Array(PIVOT_SLOTS * 4).map((v, i) => i % 4 === 3 ? -1 : 0);
const look = s => v110Flag() ? voxelFS(s) : s;   // V10.10 : matières en blocs, tonalité commune au sol et au ciel
export function createInstanceRenderer(gl, packGpu) {
  // V10.8 (Dot Visuels) : lanterne au sol à fenêtre lisse (portée R² = 2,4) et sodium #ffb35a ; ?cpack108=0 : texte V10.7.1 à l'identique.
  const built = compileGuarded(gl, v110Flag() ? voxelVS(VS) : VS, look(v108Flag() ? FS.replace('/ (dl + .6);', '/ (dl + .25) * pow(max(1. - dl / 2.4, 0.), 2.);').replace('vec3(1., .66, .34)', 'vec3(1., .702, .353)') : FS), 'cosmic-objets');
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
  gl.bindBuffer(gl.ARRAY_BUFFER, instPos); gl.bufferData(gl.ARRAY_BUFFER, GPU_INSTANCES * 16, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, instMeta); gl.bufferData(gl.ARRAY_BUFFER, GPU_INSTANCES * 4, gl.DYNAMIC_DRAW);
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
        const m = {vao, first: 0, count: t.indexCount, offset: t.firstIndex * indexBytes, n: 0, kind: t.anim | 0, pivots: NO_PIVOTS, triangles: t.triangles, events: !!t.events, orbit: !!t.orbit};
        if (t.pivots){ const pv = new Float32Array(NO_PIVOTS); t.pivots.forEach((q, k) => { if (q && k < PIVOT_SLOTS) pv.set([q[0], q[1], q[2], q[3] ?? 1], k * 4); }); m.pivots = pv; }
        else if (t.anim === 2){   // porte-convoi du LOT 2 : échappement qui respire autour de y = 1,1, mât capteur qui tourne
          m.pivots = new Float32Array(NO_PIVOTS); m.pivots.set([0, 1.1, 0, 1, VEHICLE_PIVOT[0], VEHICLE_PIVOT[1], VEHICLE_PIVOT[2], 1], 4);
        }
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
      for (let k = 0; k < models.length; k++){   // boucle sans fermeture : appelée aussi à 2 Hz quand les cercles changent
        const m = models[k]; if (m.events) continue;   // LOT 8 : la tranche des événements a son propre envoi (setEvents)
        const r = ranges[k], first = r ? Math.max(0, Math.min(instCount, r[0] | 0)) : 0, n = r ? Math.max(0, Math.min(instCount - first, r[1] | 0)) : 0;
        m.n = n;
        if (n > 0 && m.first !== first){ gl.bindVertexArray(m.vao); pointInstances(m, first); gl.bindVertexArray(null); }
      }
    } finally { gl.bindVertexArray(oldVAO); gl.bindBuffer(gl.ARRAY_BUFFER, oldArray); }
  }
  // Positions seules (croissance d'un stade : les bâtiments sortent du sol) : un envoi de 16 octets par instance, sans changer les tranches.
  // LOT 5 : à partir de l'instance first (bloc des habitants), avec leurs 32 bits (poses, tenues) si meta est donné.
  function updatePositions(pos, meta = null, first = 0) {
    if (closed || instCount <= first) return;
    const oldArray = gl.getParameter(gl.ARRAY_BUFFER_BINDING), n = instCount - first;
    gl.bindBuffer(gl.ARRAY_BUFFER, instPos); gl.bufferSubData(gl.ARRAY_BUFFER, first * 16, pos, first * 4, n * 4);
    if (meta){ gl.bindBuffer(gl.ARRAY_BUFFER, instMeta); gl.bufferSubData(gl.ARRAY_BUFFER, first * 4, meta, first, n); }
    gl.bindBuffer(gl.ARRAY_BUFFER, oldArray);
  }
  // LOT 8 : tranche des événements (instances EVENT_FIRST à EVENT_FIRST + count des vues partagées) ; ranges[k] = [première instance
  // (absolue), nombre] pour les maquettes events de la table. Un envoi par image tant que des événements bougent (≤ 64 × 20 octets).
  function setEvents(pos, meta, ranges, count) {
    if (closed || !ready) return;
    const n = Math.max(0, Math.min(EVENT_MAX, count | 0)), oldArray = gl.getParameter(gl.ARRAY_BUFFER_BINDING), oldVAO = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    try {
      gl.bindVertexArray(null);
      if (n > 0){ gl.bindBuffer(gl.ARRAY_BUFFER, instPos); gl.bufferSubData(gl.ARRAY_BUFFER, EVENT_FIRST * 16, pos, EVENT_FIRST * 4, n * 4);
        gl.bindBuffer(gl.ARRAY_BUFFER, instMeta); gl.bufferSubData(gl.ARRAY_BUFFER, EVENT_FIRST * 4, meta, EVENT_FIRST, n); }
      for (let k = 0; k < models.length; k++){
        const m = models[k]; if (!m.events) continue;
        const r = ranges[k], first = r ? Math.max(EVENT_FIRST, Math.min(EVENT_FIRST + n, r[0] | 0)) : EVENT_FIRST, c = r ? Math.max(0, Math.min(EVENT_FIRST + n - first, r[1] | 0)) : 0;
        m.n = c;
        if (c > 0 && m.first !== first){ gl.bindVertexArray(m.vao); pointInstances(m, first); gl.bindVertexArray(null); }
      }
    } finally { gl.bindVertexArray(oldVAO); gl.bindBuffer(gl.ARRAY_BUFFER, oldArray); }
  }
  // u : uniformes du site préparés par la couche (tableaux réutilisés). Renvoie le nombre d'appels de dessin.
  // mask : 1 = maquettes du village, 2 = événements du site (capsules, météores, traînées), 4 = ceinture d'astéroïdes (repère de la planète).
  function draw(u, mask = 3) {
    if (closed || !ready) return 0;
    gl.useProgram(program);
    gl.uniformMatrix4fv(loc.uMVP, false, u.mvp);
    gl.uniform3fv(loc.uEast, u.east); gl.uniform3fv(loc.uUp, u.up); gl.uniform3fv(loc.uNorth, u.north);
    gl.uniform3fv(loc.uEye, u.eye); gl.uniform3fv(loc.uLight, u.light);
    gl.uniform3fv(loc.uSun, u.sun); gl.uniform3fv(loc.uSky, u.sky); gl.uniform3fv(loc.uBounce, u.bounce);
    gl.uniform1f(loc.uNight, u.night); gl.uniform4fv(loc.uLamp, u.lamp); gl.uniform4fv(loc.uFog, u.fog); gl.uniform4fv(loc.uBeat, u.beat);
    let draws = 0;
    for (let k = 0; k < models.length; k++){
      const m = models[k];
      if (m.n <= 0 || !(mask & (m.events ? (m.orbit ? 4 : 2) : 1))) continue;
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
  return {upload, setInstances, updatePositions, setEvents, draw, dispose, error: null,
    get ready() { return ready && !closed; },
    get bytes() { return closed ? 0 : meshBytes + GPU_INSTANCES * 20; },
    get triangles() { return triangles; },
    // Triangles réellement dessinés à cette disposition (maquettes présentes × instances).
    get drawnTriangles() { return models.reduce((a, m) => a + m.n * m.triangles, 0); },
    get drawnModels() { return models.reduce((a, m) => a + (m.n > 0 ? 1 : 0), 0); },
    get eventInstances() { return models.reduce((a, m) => a + (m.events ? m.n : 0), 0); },
    get instances() { return instCount; }};
}
// Lanterne de la maison dans le repère du site (u), pour l'éclairage de nuit du sol et des habitants.
export function lampPosition(inst, out) {
  const yaw = inst.yaw, c = Math.cos(yaw), s = Math.sin(yaw), x = HOUSE_LAMP[0] * inst.scale, z = HOUSE_LAMP[2] * inst.scale;
  out[0] = inst.x + c * x + s * z; out[1] = HOUSE_LAMP[1] * inst.scale + .05; out[2] = inst.z - s * x + c * z;
  return out;
}
