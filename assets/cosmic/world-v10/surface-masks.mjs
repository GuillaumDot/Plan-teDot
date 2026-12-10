// PlanèteDot V10.7 · atlas de surface (Dot, idée de Dot Visuels, 10/12/2026) : les masques encore en réserve du pack
// (assets/cosmic/world/detail-masks-v09/) réunis dans UNE seule texture RGBA 128² liée à l'unité 7 (libre partout dans l'appli) :
// R = strata (strates des pentes), G = canopy (grain des forêts), B = moraine (pieds de montagne), A = reef (récifs côtiers).
// Chaque masque n'apporte que sa luminance (moyenne R,G,B) : les hachures diagonales du pack sont adoucies par un flou 3×3
// et la lecture triplanaire du shader, qui ne s'en sert que pour des variations de ±10 %.
// Composition hors rendu (une fois, à la création) ; tant qu'elle n'est pas prête, une texture grise 1×1 neutre (0,5) est liée.
// Seulement sous ?world10=1&cosmic=1 ; ?cpack107=0 : jamais créé (V10.6.0 à l'identique).
import {trackResource} from './resource-registry.mjs';
export const SURFACE_UNIT = 7, SURFACE_SIZE = 128;
export const SURFACE_MASKS = Object.freeze(['strata', 'canopy', 'moraine', 'reef']);
export const SURFACE_FILES = Object.freeze(SURFACE_MASKS.map(n => 'assets/cosmic/world/detail-masks-v09/' + n + '.png'));
// Luminance d'un RGBA (Uint8ClampedArray / Uint8Array) de size², adoucie 3×3 (répétition sur les bords : texture REPEAT).
export function maskLuma(rgba, size = SURFACE_SIZE){
  const n = size * size, L = new Float32Array(n), out = new Uint8Array(n);
  for (let i = 0; i < n; i++) L[i] = (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) / 3;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++){
    let s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += L[((y + dy + size) % size) * size + ((x + dx + size) % size)];
    out[y * size + x] = Math.round(s / 9);
  }
  return out;
}
// Quatre luminances → un RGBA entrelacé (R, G, B, A dans l'ordre de SURFACE_MASKS) ; un masque absent vaut 128 (neutre).
export function packSurface(lumas, size = SURFACE_SIZE){
  const n = size * size, out = new Uint8Array(n * 4);
  for (let c = 0; c < 4; c++){ const m = lumas[c]; for (let i = 0; i < n; i++) out[i * 4 + c] = m ? m[i] : 128; }
  return out;
}
async function pixels(path, fetcher, size){
  const res = await fetcher(new URL('../../../' + path, import.meta.url));
  if (!res.ok){ trackResource(path, 'failed'); throw Error(path + ' : HTTP ' + res.status); }
  const blob = await res.blob(); trackResource(path, 'ready', blob.size);
  const bmp = await createImageBitmap(blob, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'});
  try {
    const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), {width: size, height: size});
    const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(bmp, 0, 0, size, size);
    return g.getImageData(0, 0, size, size).data;
  } finally { bmp.close?.(); }
}
// Restaure l'unité active et la texture de l'unité 7 (miroir gl-state sous ?world10=1 : aucune attente de la carte).
function withUnit7(gl, fn){
  const unit = gl.getParameter(gl.ACTIVE_TEXTURE); gl.activeTexture(gl.TEXTURE0 + SURFACE_UNIT);
  const old = gl.getParameter(gl.TEXTURE_BINDING_2D);
  try { return fn(); } finally { gl.bindTexture(gl.TEXTURE_2D, old); gl.activeTexture(unit); }
}
export function createSurfaceMasks(gl, {fetcher = (u, o) => fetch(u, o)} = {}){
  if (!gl || typeof gl.createTexture !== 'function') return null;   // sans contexte : rien (renderer garde la texture neutre)
  let texture = null, ready = false, closed = false;
  const keys = [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_ALIGNMENT, gl.UNPACK_COLORSPACE_CONVERSION_WEBGL];
  function upload(w, data){
    const prev = keys.map(k => gl.getParameter(k));
    try {
      [false, false, 1, gl.NONE].forEach((v, i) => gl.pixelStorei(keys[i], v));
      gl.bindTexture(gl.TEXTURE_2D, texture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, w, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      const mip = w > 1; if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mip ? gl.LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    } finally { keys.forEach((k, i) => gl.pixelStorei(k, prev[i])); }
  }
  withUnit7(gl, () => { texture = gl.createTexture(); if (!texture) throw Error('surface texture'); upload(1, new Uint8Array([128, 128, 128, 128])); });
  const promise = (async () => {
    if (typeof createImageBitmap !== 'function') return false;
    const lumas = await Promise.all(SURFACE_FILES.map(f => pixels(f, fetcher, SURFACE_SIZE).then(d => maskLuma(d), e => { console.warn('[PlanèteDot V10.7] masque de surface :', e?.message || e); return null; })));
    if (closed || gl.isContextLost() || !lumas.some(Boolean)) return false;
    withUnit7(gl, () => upload(SURFACE_SIZE, packSurface(lumas)));
    ready = true; return true;
  })().catch(e => { console.warn('[PlanèteDot V10.7] atlas de surface indisponible :', e?.message || e); return false; });
  return {
    get texture(){ return texture; }, get ready(){ return ready; }, promise, unit: SURFACE_UNIT,
    get bytes(){ return ready ? Math.ceil(SURFACE_SIZE * SURFACE_SIZE * 4 * 4 / 3) : 4; },
    dispose(){ if (!closed){ closed = true; if (texture) gl.deleteTexture(texture); texture = null; } }
  };
}
