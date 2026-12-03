// Pack cosmique · LOT 2 (Claude, 02/12/2026) : caméra de plongée orbite → vue 3/4 (P3) → ras du sol (P4).
// Pur calcul : aucun DOM, aucun GL, aucune boucle. Sorties préallouées et réutilisées (aucune allocation par image).
// Repère : coordonnées objet de la planète (rayon 1). L'image est exprimée dans le « carré de la planète » du compositeur V10
// (scene-bridge.mjs : la sphère y a un rayon de 0,92, la partie visible de l'écran y est le rectangle de visibleWindow).
// À plongée 0, la projection reproduit l'orthographique historique (sceneFrame) : la plongée commence sans saut.
export const UNIT = 1 / 600;            // 1 u (un adulte) en rayons planétaires : échelle « maquette », planète de 600 u de rayon
export const DIVE_P3 = .6;              // valeur de plongée de la vue 3/4
export const DIVE_FAR = 1000;           // rayons : à cette distance, la perspective ne se distingue pas de l'orthographique (écart < 0,1 %)
export const DIVE_VIEW = Object.freeze({
  p3: Object.freeze({pitch: 45 * Math.PI / 180, dist: 30, fov: 50 * Math.PI / 180}),
  p4: Object.freeze({pitch: 83 * Math.PI / 180, dist: 8.5, fov: 55 * Math.PI / 180}),
  targetHeight: 1.1,                    // u : hauteur visée (épaules d'un adulte)
  turntable: .04                        // rad/s : la caméra tourne lentement autour du foyer quand personne ne touche l'écran
});
// Zoom de l'appli (pz) : 0,2 = gros plan historique. En dessous, le même pincement continue en plongée jusqu'à 0,08.
export const DIVE_PZ_TOP = .2, DIVE_PZ_MIN = .08;
const clamp01 = x => x > 0 ? (x < 1 ? x : 1) : 0;
const smoother = x => { const t = clamp01(x); return t * t * t * (t * (t * 6 - 15) + 10); };
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
export function diveFromZoom(pz) {
  if (!Number.isFinite(pz) || pz >= DIVE_PZ_TOP) return 0;
  return clamp01(Math.log(DIVE_PZ_TOP / Math.max(pz, DIVE_PZ_MIN)) / Math.log(DIVE_PZ_TOP / DIVE_PZ_MIN));
}
// Paliers du pack (MASTER_BUILD_V2 §3) : 1 orbite, 2 approche, 3 vue 3/4, 4 ras du sol. Hystérésis de ±0,05 aux seuils.
export function palierOf(prev, lod, dive) {
  if (lod !== 2 && lod !== null && lod !== undefined) return 1;
  const d = clamp01(dive);
  let p = prev >= 2 && prev <= 4 ? prev : d < .45 ? 2 : d < .85 ? 3 : 4;
  if (p === 2 && d > .5) p = 3;
  if (p === 3 && d > .9) p = 4;
  if (p === 4 && d < .8) p = 3;
  if (p === 3 && d < .4) p = 2;
  return p;
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function setNorm(o, x, y, z) { const l = Math.sqrt(x * x + y * y + z * z) || 1; o[0] = x / l; o[1] = y / l; o[2] = z / l; return o; }
function cross(o, a, b) { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; }
// Point de la sphère sous le centre de la fenêtre visible (repère objet), à partir des axes de la vue historique.
export function pointUnderWindow(R0, U0, F0, cx, cy, out) {
  let qx = cx / .92, qy = cy / .92; const r2 = qx * qx + qy * qy;
  if (r2 > .96){ const k = Math.sqrt(.96 / r2); qx *= k; qy *= k; }
  const qz = Math.sqrt(Math.max(0, 1 - qx * qx - qy * qy));
  return setNorm(out, R0[0] * qx + U0[0] * qy + F0[0] * qz, R0[1] * qx + U0[1] * qy + F0[1] * qz, R0[2] * qx + U0[2] * qy + F0[2] * qz);
}
export function createDiveCamera() {
  const R0 = new Float64Array(3), U0 = new Float64Array(3), F0 = new Float64Array(3), prevF = new Float64Array(3), P = new Float64Array(3);
  const S = new Float64Array(3), N = new Float64Array(3), E = new Float64Array(3), Nh = new Float64Array(3), down = new Float64Array(3);
  const F = new Float64Array(3), Uc = new Float64Array(3), Rc = new Float64Array(3), hint = new Float64Array(3), C = new Float64Array(3), T = new Float64Array(3), tmp = new Float64Array(3);
  const out = {mvp: new Float32Array(16), eye: new Float32Array(3), site: new Float32Array(3), east: new Float32Array(3), north: new Float32Array(3),
    rayR: new Float32Array(3), rayU: new Float32Array(3), rayF: new Float32Array(3), near: 0, far: 0, altitude: 0, dive: 0, p3: 0, p4: 0, pitch: 0, focal: 0, hasSite: false, siteKey: -1};
  let active = false, hasPrev = false, yaw = 0, idle = 0;
  function reset() { active = false; hasPrev = false; yaw = 0; out.hasSite = false; out.siteKey = -1; }
  // basis = [x, y, z] de sceneFrame (coordonnées vue des axes objet) ; win = fenêtre locale [x0, y0, x1, y1] ou null (carré entier).
  // pick(P, out) : choisit le site de la plongée près de P (renvoie une clé >= 0 si un foyer y est posé, sinon -1 et laisse out = P).
  // lock (LOT 6, Diorama Nord du Blitz) : {w 0..1, x, y, z (cible, repère du site, u), pitch, fov, halfW, halfH (grille, u), shift, below} :
  // la vue glisse vers un cadrage 3/4 tourné vers le nord, la grille entière dans la largeur, sa cible à shift (fenêtre, -1..1).
  function update({basis, win = null, dive = 0, dt = 0, gesture = false, reduced = false, pick = null, lock = null}) {
    const d = clamp01(dive);
    if (!(d > 0)){ idle += Math.max(0, dt || 0); if (idle > .5) reset(); return null; }
    idle = 0;
    if (!Array.isArray(basis) || basis.length !== 3) return null;
    for (let k = 0; k < 3; k++){ R0[k] = basis[k][0]; U0[k] = basis[k][1]; F0[k] = basis[k][2]; }
    const hand = dot(cross(tmp, U0, F0), R0) < 0 ? -1 : 1;
    const lx0 = win ? win[0] : -1, ly0 = win ? win[1] : -1, lx1 = win ? win[2] : 1, ly1 = win ? win[3] : 1;
    const cx = (lx0 + lx1) / 2, cy = (ly0 + ly1) / 2, hx = (lx1 - lx0) / 2, hy = (ly1 - ly0) / 2;
    if (!(hx > 0 && hy > 0) || !(Number.isFinite(cx) && Number.isFinite(cy) && Number.isFinite(hx) && Number.isFinite(hy))) return null;   // sans tableau par image
    if (!active){
      pointUnderWindow(R0, U0, F0, cx, cy, P);
      S[0] = P[0]; S[1] = P[1]; S[2] = P[2];
      const key = typeof pick === 'function' ? pick(P, S) : -1;
      setNorm(S, S[0], S[1], S[2]);
      // Cap « nord » du site : le haut de l'écran projeté sur le plan tangent (la caméra s'incline vers l'avant, sans pivoter).
      const k = dot(U0, S);
      setNorm(N, U0[0] - S[0] * k, U0[1] - S[1] * k, U0[2] - S[2] * k);
      if (!(Math.abs(dot(N, S)) < .5)) cross(N, S, R0);
      cross(E, N, S); setNorm(E, E[0], E[1], E[2]);
      active = true; yaw = 0; hasPrev = false; out.hasSite = key >= 0; out.siteKey = key;
    }
    const s1 = clamp01(d / DIVE_P3), s2 = clamp01((d - DIVE_P3) / (1 - DIVE_P3)), e1 = smoother(s1), e2 = smoother(s2);
    const {p3, p4} = DIVE_VIEW;
    // Cap : glissé du doigt (la vue historique tourne, on en tire un lacet) puis lente rotation de présentation.
    const yawW = smooth(.35, .9, s1);
    if (hasPrev && gesture && yawW > 0) yaw -= ((F0[0] - prevF[0]) * R0[0] + (F0[1] - prevF[1]) * R0[1] + (F0[2] - prevF[2]) * R0[2]) * 1.6;
    else if (!gesture && !reduced && yawW > 0) yaw += Math.min(.05, Math.max(0, dt || 0)) * DIVE_VIEW.turntable * yawW;
    yaw %= 2 * Math.PI; prevF[0] = F0[0]; prevF[1] = F0[1]; prevF[2] = F0[2]; hasPrev = true;
    // Écran étroit (téléphone en portrait) : la vue au ras du sol recule un peu pour garder le foyer entier dans la largeur.
    const narrow = Math.max(1, Math.min(1.25, .62 * hy / hx));
    const fov = lerp(p3.fov, p4.fov, e2), D3 = p3.dist * UNIT, D4 = p4.dist * narrow * UNIT;
    const f3 = hy / Math.tan(p3.fov / 2), f4 = hy / Math.tan(fov / 2);
    let D = Math.exp(s2 > 0 ? lerp(Math.log(D3), Math.log(D4), e2) : lerp(Math.log(DIVE_FAR), Math.log(D3), e1));
    const M = Math.exp(s2 > 0 ? lerp(Math.log(f3 / D3), Math.log(f4 / D4), e2) : lerp(Math.log(.92), Math.log(f3 / D3), e1));
    let f = M * D, pitch = s2 > 0 ? lerp(p3.pitch, p4.pitch, e2) : p3.pitch * smooth(.25, 1, s1), y = yaw * yawW;
    const lw = lock && lock.w > 0 ? clamp01(lock.w) : 0;
    if (lw > 0){   // Diorama Nord : distance qui loge la grille (largeur, puis profondeur au-dessus du HUD), cap vers le nord par le plus court
      const tf = Math.tan(lock.fov / 2), Dl = Math.max(lock.halfW * 1.1 * hy / (hx * tf), lock.halfH * Math.sin(lock.pitch) * 1.15 / (lock.below * tf)) * UNIT;
      D = Math.exp(lerp(Math.log(D), Math.log(Dl), lw)); f = Math.exp(lerp(Math.log(f), Math.log(hy / tf), lw)); pitch = lerp(pitch, lock.pitch, lw);
      y -= Math.atan2(Math.sin(y), Math.cos(y)) * lw;
    }
    // Cible : part du point sous le centre de l'écran (P, ce que montre la vue historique) et glisse vers le site choisi (S).
    const a = smooth(0, .55, s1), b = smooth(.04, .5, s1), hT = lerp(DIVE_VIEW.targetHeight * e1, lw > 0 ? lock.y : 0, lw) * UNIT, cy0 = Math.cos(y), sy0 = Math.sin(y);
    setNorm(T, lerp(P[0], S[0], b), lerp(P[1], S[1], b), lerp(P[2], S[2], b));
    if (lw > 0) setNorm(T, lerp(T[0], S[0] + (E[0] * lock.x + N[0] * lock.z) * UNIT, lw), lerp(T[1], S[1] + (E[1] * lock.x + N[1] * lock.z) * UNIT, lw),
      lerp(T[2], S[2] + (E[2] * lock.x + N[2] * lock.z) * UNIT, lw));
    for (let k = 0; k < 3; k++){ Nh[k] = N[k] * cy0 + E[k] * sy0; down[k] = lerp(F0[k], T[k], a); hint[k] = lerp(U0[k], Nh[k], a); }
    setNorm(down, down[0], down[1], down[2]);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    setNorm(F, down[0] * cp - Nh[0] * sp, down[1] * cp - Nh[1] * sp, down[2] * cp - Nh[2] * sp);
    setNorm(hint, hint[0], hint[1], hint[2]);
    for (let k = 0; k < 3; k++) Uc[k] = hint[k] * cp + down[k] * sp;
    const u = dot(Uc, F); setNorm(Uc, Uc[0] - F[0] * u, Uc[1] - F[1] * u, Uc[2] - F[2] * u);
    cross(Rc, Uc, F); setNorm(Rc, Rc[0] * hand, Rc[1] * hand, Rc[2] * hand);
    for (let k = 0; k < 3; k++) C[k] = T[k] * (1 + hT) + F[k] * D;
    const cl = Math.sqrt(C[0] * C[0] + C[1] * C[1] + C[2] * C[2]), alt = cl - 1, horizon = Math.sqrt(Math.max(cl * cl - 1, 0));
    const far = Math.min(horizon * 1.02 + 6 * UNIT, cl + 1), near = Math.max(1e-6, Math.min(alt * .25, D * .1));
    const A = -(far + near) / (far - near), B = -2 * far * near / (far - near);
    // Point principal : là où la vue historique montre P (le centre de la fenêtre, sauf si celui-ci tombe hors du disque),
    // puis le centre de la fenêtre, pour que le foyer finisse au milieu de l'écran.
    const px = lerp(lerp(.92 * dot(R0, P), cx, b), cx, lw), py = lerp(lerp(.92 * dot(U0, P), cy, b), cy + (lw > 0 ? lock.shift * hy : 0), lw);
    const tR = -dot(Rc, C), tU = -dot(Uc, C), tF = -dot(F, C), m = out.mvp;
    for (let c = 0; c < 3; c++){ m[c * 4] = f * Rc[c] - px * F[c]; m[c * 4 + 1] = f * Uc[c] - py * F[c]; m[c * 4 + 2] = A * F[c]; m[c * 4 + 3] = -F[c]; }
    m[12] = f * tR - px * tF; m[13] = f * tU - py * tF; m[14] = A * tF + B; m[15] = -tF;
    for (let k = 0; k < 3; k++){ out.eye[k] = C[k]; out.site[k] = S[k]; out.east[k] = E[k]; out.north[k] = N[k];
      out.rayR[k] = Rc[k] * hx / f; out.rayU[k] = Uc[k] * hy / f; out.rayF[k] = -F[k] + (Rc[k] * (cx - px) + Uc[k] * (cy - py)) / f; }
    out.near = near; out.far = far; out.altitude = alt / UNIT; out.dive = d; out.p3 = e1; out.p4 = e2 * (1 - lw); out.pitch = pitch; out.focal = f;
    return out;
  }
  return {update, reset, get active() { return active; }};
}
