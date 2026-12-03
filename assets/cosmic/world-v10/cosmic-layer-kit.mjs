// Pack cosmique · LOT 4 (Claude, 02/12/2026) : outils de la couche cosmique, sortis de cosmic-layer.mjs (verrou : fichiers ≤ 350 lignes).
// Tempo des habitants, lumière du site, rayons du ciel, garde de l'état WebGL, orientation des faces : aucune allocation par image
// (tampons et objets créés une seule fois, puis réécrits en place).
// LOT 6 : remplissage du CosmicPack (createPackFiller) sorti à son tour de la couche. LOT 8 : ombres portées et lanterne (placeLights).
import {PACK, writePackAudio} from './cosmic-contracts.mjs';
import {HOUSE_LAMP} from './cosmic-meshes.mjs';
// Teintes d'atmosphère du moteur (tableau privé de renderer.mjs, même ordre de familles), pour le ciel et la brume.
const TINTS = [[.18, .45, 1], [.12, .65, 1], [.45, .38, .3], [1, .25, .08], [.4, .7, 1], [.9, .65, .4], [.5, .3, 1]];
const WARM = [1, .62, .32], NIGHT_SKY = [.006, .008, .016], NIGHT_ZENITH = [.0015, .0025, .007], NIGHT_HORIZON = [.008, .01, .02], BOUNCE = [.16, .17, .1], WHITE = [1, 1, 1];
export const clamp01 = x => x > 0 ? (x < 1 ? x : 1) : 0;
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Tempo des habitants : intervalles entre kicks (médiane), ramené entre 70 et 135 BPM ; sans musique, battement lent à 0,15 Hz.
// phase et amp nourrissent uBeat.x/y, turret uBeat.z (rotation continue des organes) ; bpm pour le diagnostic.
export function createTempo() {
  const intervals = new Float32Array(8), sorted = new Float32Array(8);
  let lastKick = 0, kickT = -1, quietT = 0, nInt = 0, iInt = 0, bpmTarget = 0;
  const T = {phase: 0, amp: 0, bpm: 96, turret: 0,
    update(aud, dt, reduced, time) {
      const kick = aud ? aud[4] : 0, level = aud ? aud[3] : 0;
      if (kick > .55 && lastKick <= .35){
        const iv = kickT >= 0 ? time - kickT : 0;
        if (iv > .22 && iv < 1.6){
          intervals[iInt] = iv; iInt = (iInt + 1) % 8; nInt = Math.min(8, nInt + 1);
          // médiane des derniers intervalles (au plus 8), seulement à chaque nouveau kick ; tri par insertion en place
          if (nInt >= 3){
            for (let a = 0; a < nInt; a++){ const v = intervals[a]; let b = a - 1; while (b >= 0 && sorted[b] > v){ sorted[b + 1] = sorted[b]; b--; } sorted[b + 1] = v; }
            let bp = 60 / sorted[nInt >> 1]; while (bp > 135) bp /= 2; while (bp < 70) bp *= 2; bpmTarget = bp;
          }
        }
        kickT = time;
      }
      lastKick = kick;
      if (bpmTarget > 0) T.bpm += (bpmTarget - T.bpm) * Math.min(1, dt * 1.5);
      quietT = level > .02 ? 0 : quietT + dt;
      const playing = quietT < 1.2, rate = playing ? T.bpm / 60 : .15;
      T.phase = (T.phase + dt * rate) % 1024;
      const target = reduced ? 0 : playing ? .35 + .65 * Math.min(1, 1.2 * (aud ? aud[0] : 0) + .5 * kick) : .22;
      T.amp += (target - T.amp) * Math.min(1, dt * 6);
      if (!reduced) T.turret = (T.turret + dt * .35) % (40 * Math.PI);   // 40π : tous les multiples du shader (0,5 ; 0,6 ; 0,9 ; 1,3 ; 2) bouclent sans saut
    }};
  return T;
}
// Ciel, soleil, brume pour l'heure du site (le soleil suit la rotation de la planète) : écrit U (objets), G (sol) et S (ciel).
export function siteLighting(frame, family, siteUp, U, G, S) {
  const L = frame.light, ll = Math.sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]) || 1;
  U.light[0] = L[0] / ll; U.light[1] = L[1] / ll; U.light[2] = L[2] / ll;
  const elev = U.light[0] * siteUp[0] + U.light[1] * siteUp[1] + U.light[2] * siteUp[2];
  const day = smooth(-.08, .12, elev), night = 1 - smooth(-.15, .05, elev), dusk = Math.exp(-(((elev - .02) / .12) ** 2));
  const si = Math.max(0, Math.min(3, Number.isFinite(frame.sunIntensity) ? frame.sunIntensity : 1));
  const sc = frame.sunColor?.length === 3 ? frame.sunColor : WHITE, t = TINTS[family] || TINTS[0];
  for (let k = 0; k < 3; k++){
    const s = Math.max(0, Math.min(2, sc[k])) * si, warm = WARM[k];
    G.sunRad[k] = s; U.sun[k] = s * day * (1 - .35 * dusk + .35 * dusk * warm);
    U.sky[k] = (t[k] * .16 + .035) * day + NIGHT_SKY[k] * night + .05 * dusk * warm;
    U.bounce[k] = BOUNCE[k] * s * Math.max(0, elev) * .6;
    S.zenith[k] = (t[k] * .32 + .015) * day + NIGHT_ZENITH[k] * night;
    S.horizon[k] = (t[k] * .22 + .26) * day + NIGHT_HORIZON[k] * night + .25 * dusk * warm;
    S.sunCol[k] = s * (1 - .5 * dusk + .5 * dusk * warm);
    G.tint[k] = t[k];
    U.fog[k] = S.horizon[k] * .9;
  }
  U.night = night; S.night = night; G.night = night;
  S.alpha[0] = 1; S.alpha[1] = .35;
  return elev;
}
// Rayons du ciel tirés de la matrice finale (fenêtre comprise) : inverse 3×3 des lignes x, y, w de la projection (colonnes dans S).
export function skyRays(m, S) {
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[3], h = m[7], i = m[11];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return false;
  const k = 1 / det;
  S.rayR[0] = A * k; S.rayR[1] = B * k; S.rayR[2] = C * k;
  S.rayU[0] = -(b * i - c * h) * k; S.rayU[1] = (a * i - c * g) * k; S.rayU[2] = -(a * h - b * g) * k;
  S.rayF[0] = (b * f - c * e) * k; S.rayF[1] = -(a * f - c * d) * k; S.rayF[2] = (a * e - b * d) * k;
  return true;
}
// Orientation à l'écran d'un triangle tourné vers le haut au site : fixe la face avant (le repère historique peut être miroir).
// Trois points du sol : le site, 1 u à l'est, 1 u au nord (colonnes 0 et 1 de m = est et nord, colonne 3 = site).
export function upFacingIsCCW(m) {
  const aw = m[15], ax = m[12] / aw, ay = m[13] / aw;
  const bw = m[3] + m[15], bx = (m[0] + m[12]) / bw - ax, by = (m[1] + m[13]) / bw - ay;
  const cw = m[7] + m[15], cx = (m[4] + m[12]) / cw - ax, cy = (m[5] + m[13]) / cw - ay;
  return bx * cy - by * cx > 0;
}
// État WebGL des passes du pack : relevé une seule fois par image (les requêtes d'état coûtent cher sur iPhone), remis tel quel
// avant le dessin planète du moteur et à la fin : le compositeur et le moteur V10 ne voient aucune différence.
const UNITS = 5;
export function createStateGuard() {
  const SV = {program: null, vao: null, array: null, unit: 0, blend: false, cull: false, depth: false, depthMask: true, depthFunc: 0, front: 0, cullMode: 0,
    srcRGB: 0, dstRGB: 0, srcA: 0, dstA: 0, eqRGB: 0, eqA: 0, tex: new Array(UNITS * 3).fill(null)};
  return {
    save(gl) {
      SV.program = gl.getParameter(gl.CURRENT_PROGRAM); SV.vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING); SV.array = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
      SV.unit = gl.getParameter(gl.ACTIVE_TEXTURE); SV.blend = gl.isEnabled(gl.BLEND); SV.cull = gl.isEnabled(gl.CULL_FACE); SV.depth = gl.isEnabled(gl.DEPTH_TEST);
      SV.depthMask = gl.getParameter(gl.DEPTH_WRITEMASK); SV.depthFunc = gl.getParameter(gl.DEPTH_FUNC); SV.front = gl.getParameter(gl.FRONT_FACE); SV.cullMode = gl.getParameter(gl.CULL_FACE_MODE);
      SV.srcRGB = gl.getParameter(gl.BLEND_SRC_RGB); SV.dstRGB = gl.getParameter(gl.BLEND_DST_RGB); SV.srcA = gl.getParameter(gl.BLEND_SRC_ALPHA); SV.dstA = gl.getParameter(gl.BLEND_DST_ALPHA);
      SV.eqRGB = gl.getParameter(gl.BLEND_EQUATION_RGB); SV.eqA = gl.getParameter(gl.BLEND_EQUATION_ALPHA);
      for (let i = 0; i < UNITS; i++){ gl.activeTexture(gl.TEXTURE0 + i); SV.tex[i * 3] = gl.getParameter(gl.TEXTURE_BINDING_2D); SV.tex[i * 3 + 1] = gl.getParameter(gl.TEXTURE_BINDING_CUBE_MAP); SV.tex[i * 3 + 2] = gl.getParameter(gl.SAMPLER_BINDING); }
    },
    restore(gl) {
      for (let i = 0; i < UNITS; i++){ gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, SV.tex[i * 3]); gl.bindTexture(gl.TEXTURE_CUBE_MAP, SV.tex[i * 3 + 1]); gl.bindSampler(i, SV.tex[i * 3 + 2]); }
      gl.activeTexture(SV.unit); gl.useProgram(SV.program); gl.bindVertexArray(SV.vao); gl.bindBuffer(gl.ARRAY_BUFFER, SV.array);
      SV.blend ? gl.enable(gl.BLEND) : gl.disable(gl.BLEND); SV.cull ? gl.enable(gl.CULL_FACE) : gl.disable(gl.CULL_FACE); SV.depth ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST);
      gl.depthMask(SV.depthMask); gl.depthFunc(SV.depthFunc); gl.frontFace(SV.front); gl.cullFace(SV.cullMode);
      gl.blendFuncSeparate(SV.srcRGB, SV.dstRGB, SV.srcA, SV.dstA); gl.blendEquationSeparate(SV.eqRGB, SV.eqA);
    },
    // Les passes du pack lisent leurs textures sans objet échantillonneur (ceux de l'appli ou du moteur ne s'appliquent pas).
    samplers(gl) { for (let i = 0; i < UNITS; i++) gl.bindSampler(i, null); }
  };
}
// CosmicPack de l'image (un seul envoi, bloc uniforme du LOT 1) : caméra, foyer, audio, qualité, arbitre, climat, corps,
// cône sans nuages, ambiance. La banque tactique (16..23) et l'arbitre du Blitz sont ajoutés ensuite par cosmic-blitz.mjs.
// LOT 7 : sig = les 4 signaux musicaux (B, M, A, drop) de music-reactivity-4sig.mjs ; sans eux, copie du paquet V10 comme avant.
export function createPackFiller() {
  let lastAu = null, auB = null;
  return function fillPack(p, frame, st, G, U, gas, patchRadius, sig) {
    const au = frame.fp?.aud?.u, s = G.site;
    p.fill(0);
    p[PACK.CAMERA * 4] = 1 - st.dive; p[PACK.CAMERA * 4 + 1] = st.p3; p[PACK.CAMERA * 4 + 2] = st.p4;
    p[PACK.FOCUS * 4] = Math.atan2(s[2], s[0]); p[PACK.FOCUS * 4 + 1] = Math.asin(Math.max(-1, Math.min(1, s[1]))); p[PACK.FOCUS * 4 + 2] = patchRadius; p[PACK.FOCUS * 4 + 3] = G.view[2];
    if (sig){ const o = PACK.AUDIO * 4; p[o] = sig[0]; p[o + 1] = sig[1]; p[o + 2] = sig[2]; p[o + 3] = sig[3]; }
    else if (au){ if (au !== lastAu){ lastAu = au; auB = au.subarray(4); } writePackAudio(p, au, auB); }
    p[PACK.QUALITY * 4] = frame.tier; p[PACK.QUALITY * 4 + 1] = 1; p[PACK.QUALITY * 4 + 3] = (frame.time || 0) % 3600;
    p[PACK.ARBITER * 4] = 1;
    p[PACK.CLIMATE * 4] = s[1] >= 0 ? 1 : -1; p[PACK.CLIMATE * 4 + 3] = au ? au[7] : 0;
    p[PACK.BODY * 4] = gas ? 1 : 0;
    p[PACK.CLOUD_CONE * 4] = s[0]; p[PACK.CLOUD_CONE * 4 + 1] = s[1]; p[PACK.CLOUD_CONE * 4 + 2] = s[2]; p[PACK.CLOUD_CONE * 4 + 3] = patchRadius;
    p[PACK.AMBIENT * 4] = U.bounce[0]; p[PACK.AMBIENT * 4 + 1] = U.bounce[1]; p[PACK.AMBIENT * 4 + 2] = U.bounce[2]; p[PACK.AMBIENT * 4 + 3] = U.night;
  };
}
// LOT 8 (sorti de cosmic-layer.mjs, placeLayout) : ombres portées de la tranche (ordre des emplacements) puis du monument, aucune pour la
// flotte ; lanterne près de la porte du foyer principal (celle de la maison du LOT 2, sinon devant la porte de la maquette du monde).
// À la disposition seulement (jamais par image). Renvoie true si la lanterne est posée (lamp = x, y, z dans le repère du site).
export function placeLights(items, table, G, gasMode, mainK, lamp, maxCasters) {
  G.casterCount = 0;
  if (!gasMode) [...items.keys()].sort((a, b) => items[a].n - items[b].n).forEach(k => {
    const it = items[k]; if (G.casterCount >= maxCasters || !(it.stage === 1 || it.role === 'monument') || it.role === 'prop') return;
    const t = table[it.model], c = G.casterCount * 4;
    G.casters[c] = it.x; G.casters[c + 1] = it.z; G.casters[c + 2] = .45 * ((t.max[0] - t.min[0]) + (t.max[2] - t.min[2])) / 2 * it.sc; G.casters[c + 3] = t.max[1] * it.sc;
    G.casterCount++;
  });
  if (mainK < 0) return false;
  const it = items[mainK], t = table[it.model], Lm = t.key === 'maison' ? HOUSE_LAMP : [0, Math.min(2.1, .45 * t.max[1]), t.max[2] + .3];
  const c = Math.cos(it.yaw), sn = Math.sin(it.yaw), x = Lm[0] * it.sc, z = Lm[2] * it.sc;
  lamp[0] = it.x + c * x + sn * z; lamp[1] = Lm[1] * it.sc + .05; lamp[2] = it.z - sn * x + c * z;
  return true;
}
