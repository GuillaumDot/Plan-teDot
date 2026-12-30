// PlanèteDot V10.10 (Claude, 30/12/2026) · descente continue : la planète photo est « développée » en quatre cartes au moment où l'on approche
// (vue entière et gros plan tels qu'en orbite, puis région et site sans nuages), par petites tuiles étalées sur plusieurs images. La plongée
// (cosmic-layer, cosmic-ground) habille le sol avec ces cartes : mêmes côtes, mêmes couleurs, même lumière de l'orbite jusqu'au village.
// Le shader photo n'est plus recalculé pendant la plongée. Alpha des cartes = terre ferme (0 : mer ou lave).
// Pas d'attente de la carte : la lecture du masque passe par un tampon et une barrière. Aucune allocation par image hors cuisson.
export const LAYERS = 4, HALF = Object.freeze([1, .3, .3, .08]), TILE = 256, MASK = 48, MASK_HALF = .35, MASK_WIDE = .62, LAND_CELLS = 2.5;
export const NEEDS_LAND = Object.freeze([1, 4, 11]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Repère tangent au point c, le « nord » suivant up (haut de l'écran), même convention que siteFrame (est = nord × haut).
export function tangentFrame(c, up){ const k = dot(up, c); let n = [up[0] - c[0] * k, up[1] - c[1] * k, up[2] - c[2] * k]; if (Math.hypot(n[0], n[1], n[2]) < 1e-4) n = cross(c, Math.abs(c[1]) < .9 ? [0, 1, 0] : [1, 0, 0]); n = unit(n); return {e: unit(cross(n, c)), n}; }
// Meilleur site dans le masque : terre ferme sur tout le village, au plus près du point visé, de jour de préférence. null = pleine mer.
export function chooseSite(mask, size, half, c, e, n, light, cells = LAND_CELLS){
  const R = Math.ceil(cells); let best = null, bs = Infinity;
  for (let y = R; y < size - R; y++) for (let x = R; x < size - R; x++){
    const u = ((x + .5) / size * 2 - 1) * half, v = ((y + .5) / size * 2 - 1) * half, d2 = u * u + v * v; if (d2 >= half * half) continue;
    const z = Math.sqrt(1 - d2), p = [c[0] * z + e[0] * u + n[0] * v, c[1] * z + e[1] * u + n[1] * v, c[2] * z + e[2] * u + n[2] * v];
    const s = Math.sqrt(d2) + Math.max(0, .35 - dot(p, light)) * .5; if (s >= bs) continue;
    let ok = true; for (let j = -R; j <= R && ok; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= cells * cells && mask[((y + j) * size + x + i) * 4 + 3] < 200){ ok = false; break; }
    if (ok){ bs = s; best = p; } }
  return best;
}
export function createPhotoDescent(gl, SP, S, {tier = 1, load = null} = {}){
  const cap = SP.cap || SP.u; if (!cap.uBk || !cap.uVW) return null;
  const N = tier >= 2 ? 1024 : 768, per = N / TILE, NT = LAYERS * per * per;
  const X = new Float32Array(LAYERS * 3), Y = new Float32Array(LAYERS * 3), Z = new Float32Array(LAYERS * 3), O = new Float32Array(LAYERS * 3), M = new Float32Array(9);   // O = décalage x, y et demi-largeur
  const D = {state: 'idle', key: '', ready: false, land: false, size: N, texture: null, X, Y, Z, O, dayK: 1, site: [0, 0, 1], bakes: 0, tint: [.4, .6, 1], atmo: .5};
  let tex = null, fb = null, mTex = null, mFb = null, pbo = null, sync = null, tile = 0, J = null, waitN = 0, mBuf = null;
  const setLayer = (i, x, y, z, ox, oy) => { for (let k = 0; k < 3; k++){ X[i * 3 + k] = x[k]; Y[i * 3 + k] = y[k]; Z[i * 3 + k] = z[k]; } O[i * 3] = ox; O[i * 3 + 1] = oy; O[i * 3 + 2] = HALF[i]; };
  function alloc(){
    if (tex) return true;
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(N)) + 1, gl.RGBA8, N, N, LAYERS);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    fb = gl.createFramebuffer(); mTex = gl.createTexture(); const p = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.bindTexture(gl.TEXTURE_2D, mTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, MASK, MASK); gl.bindTexture(gl.TEXTURE_2D, p);
    mFb = gl.createFramebuffer(); const old = S.draw; gl.bindFramebuffer(gl.FRAMEBUFFER, mFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mTex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, old);
    pbo = gl.createBuffer(); mBuf = new Uint8Array(MASK * MASK * 4); D.texture = tex; if (!ok) D.state = 'off'; return ok;
  }
  // Vue demandée (repère de la planète) : axes R, U, F de la vue orbitale, point visé P, lumière L. Rend vrai quand les cartes sont prêtes.
  function request(id, type, basis, P, light, urgent){
    if (D.state === 'off') return false;
    if (J && J.id === id){
      const F0 = J.F, far = 1 - (basis[0][2] * F0[0] + basis[1][2] * F0[1] + basis[2][2] * F0[2]), pd = 1 - dot(P, J.P);
      if (far < .012 && pd < .006) return D.ready;   // ≈ 9° et 6° : mêmes cartes
      if (!urgent && !D.ready) return false;          // cuisson commencée pendant l'approche : on la laisse finir
      if (!urgent) return false;
    }
    const R = [basis[0][0], basis[1][0], basis[2][0]], Uu = [basis[0][1], basis[1][1], basis[2][1]], F = [basis[0][2], basis[1][2], basis[2][2]], p = unit([P[0], P[1], P[2]]);
    J = {id, type, R: unit(R), U: unit(Uu), F: unit(F), P: p, l: unit([light[0], light[1], light[2]])};
    if (sync){ gl.deleteSync(sync); sync = null; }
    D.ready = false; D.state = NEEDS_LAND.includes(type) ? 'mask' : 'site'; D.land = type !== 2; D.site = p; tile = 0; waitN = 0; if (D.state === 'site') layers(); return false;
  }
  function layers(){
    const s = D.site, f = tangentFrame(s, J.U), e = dot(J.l, s);
    setLayer(0, J.R, J.U, J.F, 0, 0); setLayer(1, J.R, J.U, J.F, dot(J.P, J.R), dot(J.P, J.U)); setLayer(2, f.e, f.n, s, 0, 0); setLayer(3, f.e, f.n, s, 0, 0);
    // Site dans l'ombre : cartes proches cuites avec un soleil haut, assombries ensuite à l'heure du site (dayK).
    J.l2 = e > .35 ? J.l : unit([J.l[0] * .5 + s[0] * .9, J.l[1] * .5 + s[1] * .9, J.l[2] * .5 + s[2] * .9]); const t = Math.max(0, Math.min(1, (e + .12) / .47)); D.dayK = e > .35 ? 1 : .1 + .9 * t * t * (3 - 2 * t);
    D.state = 'bake'; tile = 0;
  }
  function view(x, y, z, l, size, half, ox, oy, mode){ const u = SP.u;
    M.set(x, 0); M.set(y, 3); M.set(z, 6); gl.uniformMatrix3fv(u.uVW, false, M); gl.uniform3f(u.uL, dot(l, x), dot(l, y), dot(l, z)); const r = size / 2 / half;
    gl.uniform2f(u.uRes, size, size); gl.uniform1f(u.uR, r); gl.uniform2f(u.uC, size / 2 - ox * r, size / 2 + oy * r); gl.uniform1f(u.uBk, mode); }
  // Avance la cuisson ; SP est actif, ses uniformes viennent d'être écrits pour cette planète. Rend vrai si des uniformes ont été changés.
  function step(o){
    if (!J || !o.pd9 || o.pd9.id !== J.id || D.ready || D.state === 'idle' || D.state === 'off' || !alloc()) return false;
    if (D.state === 'wait'){
      const st = gl.getSyncParameter(sync, gl.SYNC_STATUS); if (st !== gl.SIGNALED && ++waitN < 40) return false;
      gl.deleteSync(sync); sync = null; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, mBuf); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const f = tangentFrame(J.P, J.U), s = J.wide ? chooseSite(mBuf, MASK, MASK_WIDE, J.P, f.e, f.n, J.l, 1.5) : chooseSite(mBuf, MASK, MASK_HALF, J.P, f.e, f.n, J.l) || chooseSite(mBuf, MASK, MASK_HALF, J.P, f.e, f.n, J.l, 1.5);
      if (!s && !J.wide){ J.wide = true; D.state = 'mask'; return false; }   // pleine mer : on cherche une côte plus loin
      D.land = !!s; D.site = s || J.P; layers(); return false; }
    const u = SP.u, old = S.draw, W = gl.canvas.width, H = gl.canvas.height;
    gl.disable(gl.BLEND); gl.uniform1f(u.uAng, 0); gl.uniform1f(u.uTilt, 0); gl.uniform1f(u.uQ, 2); gl.uniform1f(u.uAlpha, 1); gl.uniform2f(u.uRingK, 0, 0); gl.uniform1i(u.uOccN, 0);
    for (const k of ['uAudio', 'uHi', 'uMap', 'uPlay', 'uBeat', 'uLv', 'uBs', 'uFlash', 'uEvo', 'uTkHi']) if (u[k]) gl.uniform1f(u[k], 0);
    if (D.state === 'mask'){
      const f = tangentFrame(J.P, J.U); gl.bindFramebuffer(gl.FRAMEBUFFER, mFb); gl.viewport(0, 0, MASK, MASK); view(f.e, f.n, J.P, J.l, MASK, J.wide ? MASK_WIDE : MASK_HALF, 0, 0, 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, mBuf.length, gl.STREAM_READ); gl.readPixels(0, 0, MASK, MASK, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); D.state = 'wait'; waitN = 0;
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, N, N); gl.enable(gl.SCISSOR_TEST); let cur = -1;
      for (let n = load && load.f < .6 ? 1 : tier >= 2 ? 4 : 2; n > 0 && tile < NT; n--, tile++){
        const i = Math.floor(tile / (per * per)), t = tile % (per * per);
        if (i !== cur){ cur = i; gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, i); const k = i * 3; view(X.subarray(k, k + 3), Y.subarray(k, k + 3), Z.subarray(k, k + 3), i < 2 ? J.l : J.l2, N, O[k + 2], O[k], O[k + 1], i < 2 ? 1 : 2); }
        gl.scissor(t % per * TILE, Math.floor(t / per) * TILE, TILE, TILE); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.disable(gl.SCISSOR_TEST);
      if (tile >= NT){ gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); D.ready = true; D.state = 'ready'; D.bakes++; if (o.at) D.tint = [o.at[0], o.at[1], o.at[2]]; D.atmo = o.atmo ?? .5; }
    }
    gl.uniform1f(u.uBk, -1); gl.uniform2f(u.uRes, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, old); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); return true;
  }
  D.request = request; D.step = step; D.bytes = () => tex ? Math.round(N * N * LAYERS * 4 * 4 / 3) : 0;
  D.dispose = () => { if (tex) gl.deleteTexture(tex); if (fb) gl.deleteFramebuffer(fb); if (mTex) gl.deleteTexture(mTex); if (mFb) gl.deleteFramebuffer(mFb); if (pbo) gl.deleteBuffer(pbo); tex = fb = mTex = mFb = pbo = null; D.state = 'off'; D.ready = false; };
  return D;
}
