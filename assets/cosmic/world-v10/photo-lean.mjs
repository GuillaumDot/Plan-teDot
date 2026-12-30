// PlanèteDot V10.10.1 (Claude, 30/12/2026) · chargement léger. Depuis V10.9 toutes les planètes sont dessinées par le shader photo de
// index.html, mais le moteur V10 continuait de compiler ses 8 programmes de planète et de lire environ 170 fichiers (atlas, terrains, modèles de
// villes) pendant l'écran de chargement : pic de mémoire et de calcul, page tuée par iOS. Ici, le moteur V10 ne garde que ce qui sert encore
// (monde pour la vie du village, maquettes, anneaux). Repli complet si le rendu photo est indisponible ; retour : ?lean=0 (ou ?cpack110=0).
import {v110Flag} from './v106-flags.mjs?v=10.10.0';
import {planetProfile} from './archetypes.mjs';
import {createPhotoGround} from './photo-ground.mjs?v=10.10.6';
export function leanWanted(search = globalThis.location?.search){ try { return v110Flag(search) && new URLSearchParams(search || '').get('lean') !== '0'; } catch (_){ return false; } }
export const photoReady = () => !!globalThis.PD110?.descent && globalThis.PD110.descent.state !== 'off';
// Attend (2 s au plus) que le budget photo soit branché ; vrai = rien du rendu de planète V10 ne sera nécessaire.
export async function leanMode(search, wait = globalThis.PD110P){ if (!leanWanted(search)) return false;
  if (!photoReady() && wait) await Promise.race([Promise.resolve(wait).catch(() => null), new Promise(r => setTimeout(r, 2000))]); return photoReady(); }
const no = async () => false, off = () => {};
// Même contrat que createPlanetRenderer, sans programme, carte, atlas ni modèle : la planète est déjà dessinée par le rendu photo.
export function createLeanRenderer(){
  return {lean: true, async prewarm(){ return {variants: 0, draws: 0}; }, draw: off, dispose: off,
    upload(world){ return {lean: true, maps: null, profile: planetProfile(world.type), type: world.type, family: -1, prog: null, size: world.size, detail: null, heightDetail: null, cityMesh: null, landmarks: null, vegetation: null, living: null,
      cities: (world.natural?.cities ?? []).slice(0, 16), ensureTraffic: () => null, loadLiving: no, loadVegetation: no, loadLandmarks: no, loadDetail: no, gpuBytes: () => 0, dispose: off}; }};
}
// Sol et ciel photo seuls, avec leur bruit (le sol et le ciel V10.8, plus lourds, ne sont pas compilés).
export function createLeanGround(gl, packGpu, noiseBytes, size){
  const noise = gl.createTexture(), unit = gl.getParameter(gl.ACTIVE_TEXTURE); gl.activeTexture(gl.TEXTURE0); const old = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const keys = [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_ALIGNMENT, gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_PIXELS], was = keys.map(k => gl.getParameter(k)), pbo = gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING);
  try { [false, false, 1, 0, 0, 0].forEach((v, i) => gl.pixelStorei(keys[i], v)); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.bindTexture(gl.TEXTURE_2D, noise);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, size, size, 0, gl.RG, gl.UNSIGNED_BYTE, noiseBytes); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  } finally { keys.forEach((k, i) => gl.pixelStorei(k, was[i])); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, pbo); gl.bindTexture(gl.TEXTURE_2D, old); gl.activeTexture(unit); }
  const photo = createPhotoGround(gl, packGpu, noise); if (photo.error){ gl.deleteTexture(noise); return {error: photo.error}; }
  return {error: null, lean: true, photo, bytes: photo.bytes + Math.ceil(size * size * 8 / 3), triangles: 0, drawGround: () => 0, drawSky: () => 0, dispose(){ photo.dispose(); gl.deleteTexture(noise); }};
}
