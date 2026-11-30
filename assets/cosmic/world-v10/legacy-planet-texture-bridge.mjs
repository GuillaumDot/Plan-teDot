// #58 — Pont des planètes et textures existantes.
export const LEGACY_GENERATOR_VERSION = 0;
export const GAS_FAMILY_KEY = 'gazeuse';
export const ATLAS_ECHO_MAX = 0.18;
export const ATLAS_ECHO_PLANETS = 24;
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashPlanetSeed(planetId, epochIndex) {
  const text = String(planetId == null ? 'planet' : planetId) + ':' + (Number.isInteger(epochIndex) ? epochIndex : 0);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
export function countAtlasEcho(planets) {
  const list = Array.isArray(planets) ? planets : [];
  let n = 0;
  for (let i = 0; i < list.length; i += 1) {
    if (list[i] && list[i].planetId) n += 1;
  }
  const ratio = n >= ATLAS_ECHO_PLANETS ? 1 : n / ATLAS_ECHO_PLANETS;
  return Math.min(ATLAS_ECHO_MAX, Math.fround(ratio * ATLAS_ECHO_MAX));
}
export function hydrateLegacyPlanet(save) {
  if (!save || typeof save !== 'object') throw new TypeError('Legacy planet save required');
  const planetId = String(save.planetId || save.id || '');
  const epochIndex = Number.isInteger(save.epochIndex) ? save.epochIndex : 0;
  const familyKey = save.isGasGiant === true || save.familyIndex === 5 || save.familyKey === GAS_FAMILY_KEY || save.family === GAS_FAMILY_KEY ? GAS_FAMILY_KEY : (save.familyKey || save.family || 'terrestre');
  const rawStage = Number.isFinite(save.stage) ? Math.trunc(save.stage) : 1;
  const stage = rawStage < 1 ? 1 : rawStage > 5 ? 5 : rawStage;
  const rawPatine = Number.isFinite(save.patine) ? save.patine : 0;
  const patine = rawPatine < 0 ? 0 : rawPatine > 1 ? 1 : rawPatine;
  return Object.freeze({
    planetId, epochIndex, familyKey, stage, patine,
    isGasGiant: familyKey === GAS_FAMILY_KEY || save.isGasGiant === true,
    generatorVersion: Number.isInteger(save.generatorVersion) ? save.generatorVersion : LEGACY_GENERATOR_VERSION,
    textureAlreadyLinearizedByWebGL: save.textureAlreadyLinearizedByWebGL === true,
    seed: hashPlanetSeed(planetId, epochIndex)
  });
}
export function legacyTextureBlendUniforms(planet, textureAlreadyLinearizedByWebGL) {
  if (!planet) throw new TypeError('Hydrated planet required');
  const linear = textureAlreadyLinearizedByWebGL === true || planet.textureAlreadyLinearizedByWebGL === true;
  const isLegacy = planet.generatorVersion === LEGACY_GENERATOR_VERSION;
  return Object.freeze({
    legacyBlendMix01: isLegacy ? 1 : 0.35,
    legacyGammaCorrection01: linear ? 0 : 1,
    legacyStage01: (planet.stage - 1) / 4,
    legacyPatina01: planet.patine,
    legacyGasLock01: planet.isGasGiant ? 1 : 0
  });
}
export function resolveFamilyLock(planet) {
  if (!planet) throw new TypeError('Hydrated planet required');
  const gas = planet.isGasGiant === true || planet.familyKey === GAS_FAMILY_KEY;
  return Object.freeze({gas, allowSolidRelief: !gas, allowLandBiome: !gas, allowGroundSettlement: !gas, allowGroundArmy: !gas});
}
export function createPlanetRandom(planet) {
  if (!planet) throw new TypeError('Hydrated planet required');
  return mulberry32(planet.seed);
}

 // Allocate once, hydrate outside RAF. Explicit color-space metadata overrides save.
export function createLegacyTextureBridge(save){
 return {planet:hydrateLegacyPlanet(save),pack:new Float32Array(8)};
}
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true)return s;
 const p=s.pack,h=s.planet;
 if(input.enabled!==true){p.fill(0);return s;}
 const gas=h.isGasGiant||input.isGasGiant===true||input.familyKey===GAS_FAMILY_KEY||input.familyIndex===5;
 const linear=typeof input.textureAlreadyLinearizedByWebGL==='boolean'?input.textureAlreadyLinearizedByWebGL:h.textureAlreadyLinearizedByWebGL;
 p[0]=h.generatorVersion===0?1:.35;p[1]=linear?0:1;p[2]=(h.stage-1)/4;p[3]=h.patine;
 p[4]=gas?1:0;p[5]=1;p[6]=h.seed&65535;p[7]=h.seed>>>16;return s;
}
export function writeLegacyTextureInto(out,s,offset=0){for(let i=0;i<8;i++)out[offset+i]=s.pack[i];return out;}
