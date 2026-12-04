// Pack cosmique · LOT 6 (Claude, 03/12/2026) : rendu du Blitz de 60 s.
// 1. Bascule de caméra « Diorama Nord » : ressort critique (ζ = 1, 98 % en 0,65 s, interruptible), cadrage 3/4 vers le nord, grille
//    en bas de l'écran, village et monument (ou Citadelle d'Anneau) en toile de fond ; « réduire les animations » : coupe franche.
//    Les paramètres vont à la caméra de plongée (cosmic-dive.mjs, champ lock) : une seule caméra, aucune seconde boucle.
// 2. Grille 7 × 5 et anneaux de riposte et de ciblage (WebGL2) : un programme compilé à la demande au premier Blitz (compileGuarded),
//    2 appels de dessin instanciés (35 cases, 12 anneaux), 48 octets de sommets ; données lues dans views.battle par uniform4fv
//    (aucune copie, aucun tampon par image). Teintes sourdes, alpha plafonné, atténuées la nuit (verrou anti-néon « #5B » :
//    plafond OLED, aucune lueur additive, aucun discard).
//    LOT 8 : passe 2 du même programme = anneaux concentriques des ondes de choc (impacts d'astéroïdes, souffle dans les nuages) et de
//    contact (atterrissage des capsules), partagés : drawWaves, au plus 6 ondes, 1 appel instancié (orbital-events-vbo.mjs, SHOCK).
// 3. HUD OLED minimaliste (DOM) : chrono 60 s, remparts, barre ATB en bas, bouton Pouvoir du héros, aperçu du pouce, bilan ; verre
//    fumé rgba(14,18,24,.78) + bordure 1 px, AUCUN backdrop-filter ; zones sûres ; le lecteur (dock) reste accessible dessous.
//    Aucune chaîne créée par image : chiffres, positions et échelles viennent de tables figées ; textes refaits au geste seulement.
import {compileGuarded} from '../../assets/cosmic/world-v10/cosmic-guard.mjs';
import {HEX, HEX_W, ROW_H, GRID_HALF, BV, G, PHASE, RESULT, ACT, COMBO, COMBO_NAMES, SIDE, KIND, STACKS, cellLocal} from './blitz-60s-engine.mjs';
import {ACT_LABELS, gridToScreen} from './zero-misclick-input.mjs';
// Cadrage (téléphone en portrait) : inclinaison de la vue 3/4 du P3 (45°, 42° au-dessus de la flotte), grille entière dans la largeur
// avec 10 % de marge (les cases du bord restent loin des coins arrondis), posée bas (shift) près des pouces, village au-dessus.
export const DIORAMA = Object.freeze({sec: .65, omega: 9, omegaOut: 4.5, pitch: 45 * Math.PI / 180, pitchGas: 42 * Math.PI / 180, fov: 40 * Math.PI / 180, shift: -.3, below: .4, margin: 1.1});
// Verrou tactique de la caméra : lock.w (0 plongée libre → 1 Diorama Nord) suit un ressort critique exact (stable quel que soit dt).
export function createDioramaLock() {
  const lock = {w: 0, v: 0, fast: 0, x: 0, y: 0, z: 0, pitch: DIORAMA.pitch, fov: DIORAMA.fov, halfW: GRID_HALF[0] * DIORAMA.margin, halfH: GRID_HALF[1], shift: DIORAMA.shift, below: DIORAMA.below};
  // Phase 5 : entrée sèche (9), retour doux (4,5 : 98 % en 1,3 s) ; un doigt posé pendant le retour le rend sec (9) jusqu'au bout.
  return {lock, update(dt, on, reduced, grid, gas, touch) {
    if (on || lock.w <= 0) lock.fast = 0; else if (touch) lock.fast = 1;
    const target = on ? 1 : 0, d = Math.max(0, Math.min(.1, dt || 0)), om = on || lock.fast ? DIORAMA.omega : DIORAMA.omegaOut;
    if (reduced){ lock.w = target; lock.v = 0; }
    else {
      const x0 = lock.w - target, k = lock.v + om * x0, e = Math.exp(-om * d);
      lock.w = Math.max(0, Math.min(1, target + (x0 + k * d) * e)); lock.v = (lock.v - om * k * d) * e;
      if (Math.abs(lock.w - target) < 1e-4 && Math.abs(lock.v) < 1e-3){ lock.w = target; lock.v = 0; }
    }
    if (grid){ lock.x = grid[0]; lock.y = grid[1]; lock.z = grid[2]; }
    lock.pitch = gas ? DIORAMA.pitchGas : DIORAMA.pitch;
  }};
}
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
uniform mat4 uMVP;
uniform vec3 uEast, uUp, uNorth;
uniform vec4 uGrid;        // centre de la grille (repère du site, u), décollement au-dessus du sol (u)
uniform vec4 uUnits[12];   // x, z (repère de la grille, u), camp × 4 + riposte, éclat du coup reçu ; w < 0 : pile absente
uniform int uPass;         // 0 : cases ; 1 : anneaux des piles ; 2 : ondes (x, y, z du site, rayon × 512 + type + alpha × 0,95)
out vec2 vQ;
flat out int vI;
void main(){
  int i = gl_InstanceID; vec2 c; float r = ${HEX.toFixed(4)};
  if (uPass == 0){ int row = i / 7, col = i - row * 7; c = vec2((float(col) + .5 * float(row & 1) - 3.25) * ${HEX_W.toFixed(6)}, (float(row) - 2.) * ${ROW_H.toFixed(4)}); }
  else if (uPass == 1){ c = uUnits[i].xy; r = uUnits[i].w < 0. ? 0. : r * .8; }
  else { c = uUnits[i].xz; r = floor(floor(uUnits[i].w) / 8.) / 64.; }
  vec3 g = (uPass == 2 ? vec3(0., uUnits[i].y, 0.) : uGrid.xyz) + vec3(c.x + aCorner.x * r * 1.02, 0., c.y + aCorner.y * r * 1.02);
  float y = g.y - (g.x * g.x + g.z * g.z) / 1200. + uGrid.w;   // le sol suit la sphère (rayon 600 u)
  vQ = aCorner * 1.02; vI = i;
  gl_Position = uMVP * vec4(uEast * g.x + uUp * y + uNorth * g.z, 1.);
}`;
const FS = `#version 300 es
precision highp float; precision highp int;   // uPass : même précision qu'au vertex shader
in vec2 vQ;
flat in int vI;
uniform vec4 uCells[35];   // views.battle : état, occupant, marque, impact
uniform vec4 uUnits[12];
uniform int uPass;
uniform vec3 uLook;        // nuit, pulsation (0 en « réduire les animations »), temps (s)
out vec4 outColor;
const vec3 STATE_COL[3] = vec3[3](vec3(.6, .55, .46), vec3(.36, .55, .7), vec3(.72, .74, .8));
const vec4 MARK_COL[7] = vec4[7](vec4(0.), vec4(.84, .85, .8, .14), vec4(.85, .64, .36, .24), vec4(.9, .88, .82, .36), vec4(.66, .34, .3, .24),
  vec4(.84, .7, .42, .3), vec4(.52, .68, .88, .28));
void main(){
  float dim = 1. - .35 * uLook.x;
  if (uPass == 0){
    vec4 C = uCells[vI];
    vec2 a = abs(vQ);
    float d = max(a.x, a.x * .5 + a.y * .8660254) / .8660254;     // 1 au bord de l'hexagone (pointe en haut)
    float inside = 1. - smoothstep(.9, .93, d), edge = 1. - smoothstep(0., .045, abs(d - .92));
    int m = clamp(int(C.z + .5), 0, 6);
    vec4 mk = MARK_COL[m];
    vec3 col = m > 0 ? mk.rgb : STATE_COL[clamp(int(C.x + .5), 0, 2)];
    float al = inside * (.06 + mk.a) + edge * (.2 + .45 * mk.a + (m == 3 || m == 4 ? .2 : 0.));
    col = mix(col, vec3(.93, .91, .86), C.w * .6); al += inside * C.w * .4;
    outColor = vec4(min(col, vec3(.88)), min(al, .6) * dim);
  } else if (uPass == 2){
    // Onde : front au rayon, second anneau à 70 %, voile de poussière au centre ; sol (poussière), eau, nuages, contact ; alpha ≤ 0,55.
    vec4 W = uUnits[vI];
    float q = floor(W.w), kind = mod(q, 8.), a = (W.w - q) / .95, d = length(vQ);
    float front = 1. - smoothstep(0., .07, abs(d - .96)), inner = (1. - smoothstep(0., .05, abs(d - .7))) * .45, veil = (1. - smoothstep(.15, .96, d)) * .16;
    vec3 col = kind < .5 ? vec3(.8, .72, .58) : kind < 1.5 ? vec3(.66, .8, .88) : kind < 2.5 ? vec3(.88, .74, .52) : vec3(.74, .84, .96);
    outColor = vec4(min(col, vec3(.9)), min((front + inner + veil) * a, .55) * dim);
  } else {
    vec4 U = uUnits[vI];
    float side = floor(U.z / 4. + .01), rs = U.z - side * 4., d = length(vQ);
    float ring = 1. - smoothstep(0., .07, abs(d - .84));
    vec3 col = side < .5 ? vec3(.55, .71, .9) : vec3(.86, .48, .38);
    float a = rs > 2.5 ? .58 + .1 * uLook.y * sin(uLook.z * 6.) : rs > 1.5 ? .16 * step(.5, fract(atan(vQ.y, vQ.x) * 1.909859)) : rs > .5 ? .4 : 0.;
    col = mix(col, vec3(.93, .91, .88), U.w);
    outColor = vec4(min(col, vec3(.9)), min(ring * (a + .4 * U.w), .62) * dim);
  }
}`;
// Grille et anneaux : draw(U, battle, units, look) ; U = uniformes du site de la couche (mvp, est, haut, nord).
export function createBlitzGridRenderer(gl) {
  const built = compileGuarded(gl, VS, FS, 'cosmic-blitz');
  if (built.error) return {error: built.error, draw: () => 0, dispose() {}, bytes: 0};
  const program = built.program, loc = {};
  for (const n of ['uMVP', 'uEast', 'uUp', 'uNorth', 'uGrid', 'uUnits', 'uPass', 'uCells', 'uLook']) loc[n] = gl.getUniformLocation(program, n);
  const vao = gl.createVertexArray(), vbo = gl.createBuffer(), oldVao = gl.getParameter(gl.VERTEX_ARRAY_BINDING), oldBuf = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  gl.bindVertexArray(oldVao); gl.bindBuffer(gl.ARRAY_BUFFER, oldBuf);
  let closed = false;
  return {error: null, bytes: 48,
    // Appelé dans la passe du pack, après les objets opaques : profondeur lue (les piles et les bâtiments couvrent la grille), non écrite.
    draw(U, battle, units, look, lift) {
      if (closed) return 0;
      gl.useProgram(program); gl.bindVertexArray(vao);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniformMatrix4fv(loc.uMVP, false, U.mvp); gl.uniform3fv(loc.uEast, U.east); gl.uniform3fv(loc.uUp, U.up); gl.uniform3fv(loc.uNorth, U.north);
      gl.uniform4f(loc.uGrid, battle[BV.G + G.GX], battle[BV.G + G.GY], battle[BV.G + G.GZ], lift);
      gl.uniform4fv(loc.uCells, battle, 0, 140); gl.uniform4fv(loc.uUnits, units); gl.uniform3fv(loc.uLook, look);
      gl.uniform1i(loc.uPass, 0); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 35);
      gl.uniform1i(loc.uPass, 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, STACKS);
      gl.bindVertexArray(null);
      return 2;
    },
    // LOT 8 : ondes (passe 2) ; waves = (x, y, z, rayon|type|alpha) × n (writeWaves d'orbital-events-vbo.mjs) ; profondeur lue, non écrite.
    drawWaves(U, waves, n, look, lift) {
      if (closed || !(n > 0)) return 0;
      gl.useProgram(program); gl.bindVertexArray(vao);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniformMatrix4fv(loc.uMVP, false, U.mvp); gl.uniform3fv(loc.uEast, U.east); gl.uniform3fv(loc.uUp, U.up); gl.uniform3fv(loc.uNorth, U.north);
      gl.uniform4f(loc.uGrid, 0, 0, 0, lift); gl.uniform4fv(loc.uUnits, waves, 0, n * 4); gl.uniform3fv(loc.uLook, look);
      gl.uniform1i(loc.uPass, 2); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
      gl.bindVertexArray(null);
      return 1;
    },
    dispose() { if (closed) return; closed = true; gl.deleteVertexArray(vao); gl.deleteBuffer(vbo); gl.deleteProgram(program); }};
}
const CSS = `.pdBz{position:fixed;inset:0;z-index:5;pointer-events:none;color:rgba(234,238,244,.92);font:600 13px/1.3 -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.pdBz .g{background:rgba(14,18,24,.78);border:1px solid rgba(255,255,255,.14);box-shadow:none}
.pdBz button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.pdBzGo{position:fixed;right:14px;bottom:calc(92px + env(safe-area-inset-bottom,0px));padding:11px 16px;border-radius:22px;pointer-events:auto;display:none;letter-spacing:.02em}
.pdBzGo.on{display:block}
.pdBzPad,.pdBzTop,.pdBzBar,.pdBzPow,.pdBzTip,.pdBzEnd{display:none}
.pdBz.on .pdBzPad,.pdBz.on .pdBzTop,.pdBz.on .pdBzBar{display:block}
.pdBzPad{position:absolute;left:0;right:0;top:0;bottom:calc(84px + env(safe-area-inset-bottom,0px));pointer-events:auto;touch-action:none}
.pdBzTop{position:absolute;left:50%;top:calc(58px + env(safe-area-inset-top,0px));transform:translateX(-50%);padding:5px 6px 5px 14px;border-radius:18px;pointer-events:auto;white-space:nowrap}
.pdBzTop span{display:inline-block;vertical-align:middle}.pdBzT{font-size:22px;font-variant-numeric:tabular-nums;min-width:2.2ch;text-align:right;margin-right:8px}
.pdBzM{opacity:.7;font-size:11px;letter-spacing:.06em;margin-right:8px}.pdBzR{font-size:12px;margin-right:6px;color:rgba(214,196,160,.95)}
.pdBzX{width:32px;height:32px;border-radius:16px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);vertical-align:middle}
.pdBzBar{position:absolute;left:14px;right:88px;bottom:calc(98px + env(safe-area-inset-bottom,0px));height:30px;border-radius:15px}
.pdBzTrack{position:absolute;left:16px;right:16px;top:14px;height:2px;background:rgba(255,255,255,.16)}.pdBzGoal{position:absolute;right:10px;top:7px;width:2px;height:16px;background:rgba(255,255,255,.4)}
.pdBzC{position:absolute;top:-8px;width:18px;height:18px;margin-left:-9px;border-radius:9px;background:#8fb3e0;border:2px solid rgba(14,18,24,.9);display:none}
.pdBzC.v,.pdBzC.f{display:block}.pdBzC.f{background:#c97d6a}.pdBzC.h{width:22px;height:22px;top:-10px;margin-left:-11px;background:#d8bc80}
.pdBzC.r{box-shadow:0 0 0 2px rgba(234,238,244,.7)}.pdBzC.a{box-shadow:0 0 0 3px rgba(234,238,244,.95)}
.pdBzPow{position:absolute;right:14px;bottom:calc(92px + env(safe-area-inset-bottom,0px));width:62px;height:62px;border-radius:31px;overflow:hidden;pointer-events:auto;padding:0}
.pdBzPow i{position:absolute;left:0;right:0;bottom:0;height:100%;background:rgba(216,188,128,.28);transform-origin:50% 100%}
.pdBzPow b{position:relative;font-size:20px}.pdBzPow.r{border-color:rgba(216,188,128,.7)}.pdBzPow.a{background:rgba(58,48,30,.9);border-color:rgba(236,214,160,.95)}
.pdBzPow.on{display:block}
.pdBzTip{position:absolute;left:0;top:0;padding:7px 11px;border-radius:12px;max-width:240px;transform:translate(-50%,-100%);font-size:12.5px;white-space:pre-line;text-align:center}
.pdBzTip.on{display:block}.pdBzTip.x{color:rgba(214,170,160,.95)}
.pdBzEnd{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);padding:18px 22px 14px;border-radius:20px;text-align:center;pointer-events:auto;min-width:220px}
.pdBzEnd.on{display:block}.pdBzEnd h3{margin:0 0 6px;font-size:19px}.pdBzEnd p{margin:0 0 12px;opacity:.75;font-weight:500}
.pdBzEnd button{padding:9px 18px;border-radius:18px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06)}`;
// Tables figées (aucune chaîne créée par image) : secondes, positions de la barre ATB, remplissage du bouton Pouvoir.
const SECS = Array.from({length: 61}, (_, i) => String(i)), PCT = Array.from({length: 101}, (_, i) => i + '%');
const FILL = Array.from({length: 33}, (_, i) => 'scaleY(' + (i / 32).toFixed(4) + ')'), RAMP = ['', '♥', '♥♥', '♥♥♥'];
const CHIP = ['pdBzC', 'pdBzC v', 'pdBzC v r', 'pdBzC v r a', 'pdBzC f', 'pdBzC f r', 'pdBzC v h', 'pdBzC v h r', 'pdBzC v h r a'];
const RESULT_TEXT = {[RESULT.VICTOIRE]: 'Victoire', [RESULT.TENU]: 'Village tenu', [RESULT.BRECHE]: 'Brèche dans les remparts', [RESULT.DEFAITE]: 'Le village a plié'};
const ABILITY_TEXT = ['', 'Racines', 'Sortilège', 'Brume'], KIND_TEXT = ['Garde', 'Gardien', 'Héros', 'Dissonant', 'Meneur'];
const GO_BLITZ = '⚔\uFE0E Blitz 60 s', GO_PEACE = '❦ Tenir 60 s';   // planète de paix : le village tient 60 s sans armée offensive
// Texte de l'aperçu du pouce (au geste seulement, jamais par image) : action, dégâts ou contrôle, combo, riposte.
export function tipText(E) {
  const i = E.info, a = i.act;
  if (a === ACT.REFUS) return E.active < 0 && !E.armed ? 'En attente de la barre ATB' : 'Hors de portée';
  let s = (i.unit >= 0 ? KIND_TEXT[E.kind[i.unit]] + ' · ' : '') + (ACT_LABELS[a] || '');
  if ((a === ACT.ATTACK || a === ACT.POWER) && i.target >= 0){
    if (E.mode === 1) s += i.combo === COMBO.HARMONIE ? '\nHarmonie : le Dissonant se dissipe' : '\n' + (a === ACT.POWER ? 'Racines' : ABILITY_TEXT[i.ability]) + ' ' + Math.round(i.secs) + ' s';
    else s += '\n−' + Math.round(i.dmg * 100) + ' %' + (i.riposte > 0 ? ' · riposte −' + Math.round(i.riposte * 100) + ' %' : '');
  }
  if (i.combo >= COMBO.FUSION) s += '\n' + COMBO_NAMES[i.combo] + ' ×' + String(i.mult).replace('.', ',');
  return s;
}
// HUD : doc et canvas injectés (aucun accès global) ; on = {start, exit, power, sfx}.
export function createBlitzHud(doc, canvas, input, view, on) {
  if (!doc.getElementById('pdBzCss')){ const s = doc.createElement('style'); s.id = 'pdBzCss'; s.textContent = CSS; doc.head.appendChild(s); }
  const el = (tag, cls, parent, text) => { const e = doc.createElement(tag); e.className = cls; if (text) e.textContent = text; parent.appendChild(e); return e; };
  const root = el('div', 'pdBz', doc.body), go = el('button', 'pdBzGo g', root, GO_BLITZ), pad = el('div', 'pdBzPad', root);
  const top = el('div', 'pdBzTop g', root), chrono = el('span', 'pdBzT', top, '60'), modeEl = el('span', 'pdBzM', top, 'BLITZ'), ramp = el('span', 'pdBzR', top, RAMP[3]);
  const quit = el('button', 'pdBzX', top, '✕'), bar = el('div', 'pdBzBar g', root), track = el('div', 'pdBzTrack', bar);
  el('div', 'pdBzGoal', bar);
  const chips = Array.from({length: STACKS}, () => el('div', 'pdBzC', track)), pow = el('button', 'pdBzPow g', root), fill = el('i', '', pow);
  el('b', '', pow, '✦');
  const tip = el('div', 'pdBzTip g', root), end = el('div', 'pdBzEnd g', root), endH = el('h3', '', end), endP = el('p', '', end), back = el('button', '', end, 'Retour au village');
  go.setAttribute('aria-label', 'Lancer le Blitz de 60 secondes'); quit.setAttribute('aria-label', 'Quitter le Blitz'); pow.setAttribute('aria-label', 'Pouvoir du héros');
  const chipPos = new Int16Array(STACKS).fill(-1), chipCls = new Int8Array(STACKS).fill(-1), tp = new Float64Array(2), cc = new Float64Array(2);
  let rect = null, shown = false, offered = false, lastPeace = false, lastS = -1, lastFill = -1, lastPow = '', lastRamp = -1, lastImpacts = 0, lastTip = '', tipCell = -2, tipKey = -2, endShown = false, lastMode = -1;
  const measure = () => { rect = canvas.getBoundingClientRect(); view.px = rect.width > 0 ? canvas.width / rect.width : 1; };
  const sfx = name => { try { on.sfx?.(name); } catch (_){ /* son facultatif */ } };
  const toCanvas = (e, out) => { if (!rect) measure(); out[0] = (e.clientX - rect.left) * view.px; out[1] = (e.clientY - rect.top) * view.px; return out; };
  // Pouce de visée : capture du pointeur (le glissé hors du pavé reste suivi, puis annulé par la géométrie), rien d'autre ne reçoit le geste.
  pad.addEventListener('pointerdown', e => { toCanvas(e, tp); if (input.down(e.pointerId, tp[0], tp[1])){ try { pad.setPointerCapture(e.pointerId); } catch (_){ /* rien */ } } e.preventDefault(); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === input.state.id){ toCanvas(e, tp); if (input.move(e.pointerId, tp[0], tp[1])) sfx('tick'); } });
  pad.addEventListener('pointerup', e => { if (e.pointerId !== input.state.id) return; toCanvas(e, tp); const r = input.up(e.pointerId, tp[0], tp[1]); if (r > 0){ sfx('tap'); try { navigator.vibrate?.(10); } catch (_){ /* rien */ } } });
  pad.addEventListener('pointercancel', e => input.cancel(e.pointerId));
  pad.addEventListener('contextmenu', e => e.preventDefault());
  go.addEventListener('click', () => on.start?.());
  quit.addEventListener('click', () => on.exit?.()); back.addEventListener('click', () => on.exit?.());
  pow.addEventListener('click', () => { on.power?.(); sfx('sel'); });
  const onResize = () => { if (shown) measure(); };
  doc.defaultView?.addEventListener('resize', onResize);
  function placeTip(E) {
    const c = input.cell;
    if (c < 0 && !input.aiming){ if (tipCell !== -2){ tip.className = 'pdBzTip g'; tipCell = -2; lastTip = ''; tipKey = -2; } return; }
    // Texte refait seulement quand l'aperçu change (clé entière : case, action, combo, dégâts ou secondes, riposte, attente ATB).
    const i = E.info, v = E.mode === 1 ? Math.round(i.secs) : Math.round(i.dmg * 100);
    const key = input.off ? -1 : ((((c + 1) * 8 + i.act + 1) * 12 + i.combo) * 101 + v) * 202 + Math.round(i.riposte * 100) * 2 + (E.active < 0 ? 1 : 0);
    if (key !== tipKey){
      tipKey = key; const text = key < 0 ? 'Relâcher ici annule' : tipText(E);
      if (text !== lastTip){ tip.textContent = text; lastTip = text; tip.className = 'pdBzTip g on' + (key >= 0 && i.act <= 0 ? ' x' : ''); }
    }
    if (c === tipCell || !rect) return;
    tipCell = c;
    if (c >= 0){ cellLocal(c, cc); if (gridToScreen(view, cc[0], cc[1], 2.2, tp)){ tip.style.left = (rect.left + tp[0] / view.px) + 'px'; tip.style.top = (rect.top + tp[1] / view.px - 18) + 'px'; } }
    else { tip.style.left = (rect.left + input.state.x / view.px) + 'px'; tip.style.top = (rect.top + input.state.y / view.px - 64) + 'px'; }
  }
  return {
    root,
    offer(v, peace) {
      if (v !== offered){ offered = v; go.className = v ? 'pdBzGo g on' : 'pdBzGo g'; }
      if (v && !!peace !== lastPeace){ lastPeace = !!peace; go.textContent = lastPeace ? GO_PEACE : GO_BLITZ; go.setAttribute('aria-label', lastPeace ? 'Tenir 60 secondes' : 'Lancer le Blitz de 60 secondes'); }
    },
    get cssWidth() { return rect ? rect.width : 0; },
    show(v) {
      if (v === shown) return; shown = v; root.className = v ? 'pdBz on' : 'pdBz';
      if (v){ measure(); endShown = false; end.className = 'pdBzEnd g'; lastS = lastFill = lastRamp = lastMode = -1; lastPow = ''; chipPos.fill(-1); chipCls.fill(-1); sfx('whoosh'); }
      else { tip.className = 'pdBzTip g'; tipCell = -2; lastTip = ''; tipKey = -2; pow.className = 'pdBzPow g'; }
    },
    // Chaque image pendant le Blitz : seuls les éléments qui changent sont touchés (chaînes tirées des tables figées).
    update(E, battle) {
      if (!shown) return;
      const s = Math.max(0, Math.min(60, Math.ceil(E.timeLeft)));
      if (s !== lastS){ lastS = s; chrono.textContent = SECS[s]; }
      if (E.mode !== lastMode){ lastMode = E.mode; modeEl.textContent = E.mode === 1 ? 'TENIR' : 'BLITZ'; }
      if (E.ramparts !== lastRamp){ lastRamp = E.ramparts; ramp.textContent = RAMP[Math.max(0, Math.min(3, lastRamp))]; }
      for (let k = 0; k < STACKS; k++){
        const o = BV.STACK + k * 8, alive = battle[o] >= 0 && battle[o + 3] > 0, foe = battle[o + 1] === SIDE.DISSONANT, ready = battle[o + 4] >= 1;
        const cls = !alive ? 0 : foe ? (ready ? 5 : 4) : battle[o + 2] === KIND.HEROS ? (E.active === k ? 8 : ready ? 7 : 6) : E.active === k ? 3 : ready ? 2 : 1;
        if (cls !== chipCls[k]){ chipCls[k] = cls; chips[k].className = CHIP[cls]; }
        const p = alive ? Math.round(Math.min(1, battle[o + 4]) * 100) : -1;
        if (p !== chipPos[k] && p >= 0){ chipPos[k] = p; chips[k].style.left = PCT[p]; }
      }
      const hasHero = E.hero >= 0 && E.cell[E.hero] >= 0, pc = hasHero ? (E.armed ? 'pdBzPow g on a' : E.powerReady ? 'pdBzPow g on r' : 'pdBzPow g on') : 'pdBzPow g';
      if (pc !== lastPow){ lastPow = pc; pow.className = pc; }
      const f = Math.round(Math.min(1, battle[BV.G + G.POWER]) * 32);
      if (f !== lastFill){ lastFill = f; fill.style.transform = FILL[f]; }
      if (E.impacts !== lastImpacts){ lastImpacts = E.impacts; sfx('cut'); }
      placeTip(E);
      if (E.phase === PHASE.END && !endShown){
        endShown = true; tip.className = 'pdBzTip g'; tipCell = -2;
        const won = E.result === RESULT.VICTOIRE || E.result === RESULT.TENU;
        endH.textContent = E.mode === 1 && E.result === RESULT.VICTOIRE ? 'Harmonie rétablie' : RESULT_TEXT[E.result] || 'Fin du Blitz';
        endP.textContent = (E.mode === 1 ? E.downs + ' dissipé' + (E.downs > 1 ? 's' : '') : E.downs + ' Dissonant' + (E.downs > 1 ? 's' : '') + ' vaincu' + (E.downs > 1 ? 's' : '')) +
          ' · ' + E.combos + ' combo' + (E.combos > 1 ? 's' : '') + ' · ' + Math.round(60 - E.timeLeft) + ' s';
        end.className = 'pdBzEnd g on'; sfx(won ? 'confirm' : 'close');
      }
    },
    dispose() { doc.defaultView?.removeEventListener('resize', onResize); root.remove(); }
  };
}
// Position d'une pile dans le repère de la grille (u), avec son pas en cours (départ → arrivée en 0,35 s, adouci).
const ca = new Float64Array(2), cb = new Float64Array(2), pt = new Float64Array(2);
export function unitLocal(E, k, out) {
  const c = E.cell[k], f = E.from[k] >= 0 ? E.from[k] : c, t = E.moveT[k], e = t * t * (3 - 2 * t);
  cellLocal(f, ca); cellLocal(c, cb); out[0] = ca[0] + (cb[0] - ca[0]) * e; out[1] = ca[1] + (cb[1] - ca[1]) * e;
  return out;
}
// Anneaux des piles pour la passe GL (x, z repère de la grille, camp × 4 + riposte, éclat du coup reçu ; w < 0 : absente).
export function writeRings(E, battle, out) {
  for (let k = 0; k < STACKS; k++){
    const o = BV.STACK + k * 8, q = k * 4;
    if (battle[o] < 0 || battle[o + 3] <= 0){ out[q] = out[q + 1] = out[q + 2] = 0; out[q + 3] = -1; continue; }
    unitLocal(E, k, pt); out[q] = pt[0]; out[q + 1] = pt[1]; out[q + 2] = battle[o + 1] * 4 + battle[o + 5]; out[q + 3] = E.hitT[k];
  }
  return out;
}
