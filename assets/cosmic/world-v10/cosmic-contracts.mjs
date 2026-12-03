// Pack cosmique · LOT 1 · contrats gelés (Claude, 02/12/2026).
// Module feuille : aucun import, aucun DOM, aucune ressource GPU, aucune boucle. Rien ne s'exécute tant que l'hôte ne l'appelle pas,
// et l'hôte ne l'appelle que sous un drapeau cosmique (éteint par défaut). La V10.0.7 sans drapeau ne charge pas ce fichier.
// Référence : docs/pack-cosmique/MASTER_BUILD_V2.md (section 1). Changer une taille ou un bit ici = nouvelle COSMIC_CONTRACT_VERSION.
export const COSMIC_CONTRACT_VERSION = 1;

// A. Bus mémoire « SharedWorldViews » : un seul ArrayBuffer, vues fixes, alloué une fois par session (jamais réalloué,
//    même après une perte de contexte WebGL : ce sont des données CPU). [nom, type, longueur, rôle]
export const VIEW_LAYOUT = Object.freeze([
  ['cells64', Float32Array, 64 * 6, '64 cellules × 6 : solide, liquide, gaz, affinité, densité, alerte'],
  ['regions6', Float32Array, 36, 'couplage amont → aval entre 6 régions (bassins versants de Natural World)'],
  ['zones6', Float32Array, 6 * 8, '6 zones × 8 : lon, lat, état, alerte, échelle du monument, stade, 2 réservés'],
  ['citizensPos', Float32Array, 512 * 8, '512 habitants × 8 : lat, lon, hauteur, cap, lat cible, lon cible, vitesse, phase ; 500..511 = voyageurs'],
  ['citizensMeta', Uint8Array, 512 * 32, '512 habitants × 32 octets : âge/sexe, métier, faction, 4 besoins, pose, objet, tenue, climat…'],
  ['heroes', Float32Array, 6 * 8, '6 héros × 8 : strate, famille, moral, recharge, région, cellule, échelle, réservé'],
  ['travelers', Float32Array, 12 * 8, '12 capsules × 8 : départ, arrivée, phase, emplacement, style, 3 réservés'],
  ['constellation', Float32Array, 6 * 72, '6 planètes × 72 flottants (288 o) : état de veille pour applyOfflineStep'],
  ['instPos', Float32Array, 1024 * 4, '1024 instances × (x, y, z, w) ; w = échelle | cap | phase sur 24 bits (packPosW)'],
  ['instMeta', Uint32Array, 1024, '1024 instances × uint32 (INSTANCE_BITS)'],
  ['battle', Float32Array, 256, 'grille 7 × 5 (35 × 4) + 12 piles × 8'],
  ['pack', Float32Array, 96, 'CosmicPack : 24 vec4, un seul envoi par image (bloc uniforme)']
]);
const alignedBytes = (T, len) => (T.BYTES_PER_ELEMENT * len + 15) & ~15;
export const VIEW_BYTES = VIEW_LAYOUT.reduce((n, [, T, len]) => n + alignedBytes(T, len), 0);
export const VIEW_BYTES_LIMIT = 62 * 1024;

export function allocateViews() {
  const buffer = new ArrayBuffer(VIEW_BYTES), views = {buffer};
  let offset = 0;
  for (const [name, T, len] of VIEW_LAYOUT){ views[name] = new T(buffer, offset, len); offset += alignedBytes(T, len); }
  return Object.freeze(views);
}

// B. Instances : 32 bits exacts par instance, décodés par & et >> dans le vertex shader (attribut uint, vertexAttribIPointer).
export const INSTANCE_BITS = Object.freeze({
  materialId: [0, 5], outfitOrRoofId: [5, 4], climateFXMask: [9, 3], factionCampId: [12, 3], riposteState: [15, 2],
  animPoseId: [17, 4], circleLodId: [21, 2], isHero: [23, 1], seedColor8: [24, 8]
});
export const TRAVELER_FACTION = 7, TRAVELER_SLOT_FIRST = 500, TRAVELER_SLOT_LAST = 511;
// Arguments positionnels : aucun objet créé dans les boucles chaudes.
export function packInstanceMeta(materialId, outfitOrRoofId, climateFXMask, factionCampId, riposteState, animPoseId, circleLodId, isHero, seedColor8) {
  return ((materialId & 31) | (outfitOrRoofId & 15) << 5 | (climateFXMask & 7) << 9 | (factionCampId & 7) << 12 | (riposteState & 3) << 15 |
    (animPoseId & 15) << 17 | (circleLodId & 3) << 21 | (isHero & 1) << 23 | (seedColor8 & 255) << 24) >>> 0;
}
export function unpackInstanceMeta(u, out) {
  out.materialId = u & 31; out.outfitOrRoofId = u >>> 5 & 15; out.climateFXMask = u >>> 9 & 7; out.factionCampId = u >>> 12 & 7;
  out.riposteState = u >>> 15 & 3; out.animPoseId = u >>> 17 & 15; out.circleLodId = u >>> 21 & 3; out.isHero = u >>> 23 & 1; out.seedColor8 = u >>> 24 & 255;
  return out;
}
// w de instPos : entier < 2^24, donc exact en float32. Échelle 0,25 u → 4 u (adulte = 1 u), cap 0 → 2π, phase 0 → 1.
export const INSTANCE_SCALE_MIN = .25, INSTANCE_SCALE_MAX = 4;
const q8 = v => v > 0 ? (v < 1 ? Math.round(v * 255) : 255) : 0;
export function packPosW(scale, yawRad, phase01) {
  const s = (scale - INSTANCE_SCALE_MIN) / (INSTANCE_SCALE_MAX - INSTANCE_SCALE_MIN), y = yawRad / (2 * Math.PI);
  return q8(s) + q8(y - Math.floor(y)) * 256 + q8(phase01 - Math.floor(phase01)) * 65536;
}
export function unpackPosW(w, out) {
  const v = w >>> 0;
  out.scale = INSTANCE_SCALE_MIN + (INSTANCE_SCALE_MAX - INSTANCE_SCALE_MIN) * (v & 255) / 255;
  out.yaw = 2 * Math.PI * (v >>> 8 & 255) / 255; out.phase = (v >>> 16 & 255) / 255;
  return out;
}

// C. CosmicPack : 24 vec4 (384 octets). Un bloc uniforme std140 partagé par tous les programmes du pack :
//    un seul bufferSubData par image, quel que soit le nombre de programmes. Repli tableau d'uniformes si le bloc est refusé.
export const PACK_VEC4 = 24, PACK_FLOATS = 96, PACK_BYTES = 384, PACK_BINDING = 3;
export const PACK = Object.freeze({
  CAMERA: 0,      // altitude caméra 0..1, voxelSnap01 (P3), microDetail01 (P4), voxelWave01
  FOCUS: 1,       // lon, lat, rayon de la lentille (rad), fondu de la lentille
  STAR: 2,        // activité solaire, phase orbitale, magnétosphère, verrouillage de marée
  AUDIO: 3,       // LOT 7 : basses, médiums, aigus, drop (src/audio/music-reactivity-4sig.mjs : spectre fftSize 256 de l'appli, jamais le lecteur)
  QUALITY: 4,     // palier 0..3, échelle de rendu (DRS), force du CAS, temps modulo 3600 s
  ARBITER: 5,     // poids : contemplation, fief, social, affrontement (w ≥ 0,5 = banque tactique)
  CLIMATE: 6,     // direction de Coriolis, force, densité moyenne, plafond OLED
  BODY: 7,        // géante gazeuse 0/1, teinte de l'étoile, ombre des anneaux, phase de la lune
  ZONES: 8,       // 8..13 : 6 zones (lon, lat, état et alerte, échelle du monument)
  CLOUD_CONE: 14, // origine xyz, angle du cône sans nuages
  AMBIENT: 15,    // rebond ambiant rgb, gain de la face nuit
  BANK: 16        // 16..23 : banque multiplexée (orbite/loupe ou tactique, selon ARBITER.w)
});
// highp explicite : sans lui, un vertex en highp et un fragment en mediump refusent de se lier (« precisions differ »),
// exactement le piège d'un pack partagé entre shaders de précisions différentes (vérifié sous WebGL2, tests/cosmic-lot1-browser.mjs).
export const COSMIC_PACK_UBO_GLSL = 'layout(std140) uniform CosmicPack { highp vec4 uCosmicPack[24]; };';
export const COSMIC_PACK_ARRAY_GLSL = 'uniform highp vec4 uCosmicPack[24];';
export const isTacticalBank = pack => pack[PACK.ARBITER * 4 + 3] >= .5;
// LOT 7 : les 4 signaux musicaux de CosmicPack[3], lus par ces noms dans les shaders du pack (à placer après le bloc uniforme).
// Préfixe cp : uAudA / uAudB gardent leur sens V10 (paquet de l'image) dans le moteur et le sol.
export const COSMIC_AUDIO_GLSL = `#define cpAudB uCosmicPack[3].x
#define cpAudM uCosmicPack[3].y
#define cpAudA uCosmicPack[3].z
#define cpAudDrop uCosmicPack[3].w`;
// Audio (repli sans les 4 signaux du LOT 7) : copie du paquet V10 (uAudA = basses, médiums, aigus, niveau ; uAudB = kick, phases, plafond).
export function writePackAudio(pack, audA, audB) {
  const o = PACK.AUDIO * 4;
  pack[o] = audA ? audA[0] : 0; pack[o + 1] = audA ? audA[1] : 0; pack[o + 2] = audA ? audA[2] : 0; pack[o + 3] = audB ? audB[0] : 0;
  return pack;
}

// D. Énumérations (noms originaux : aucune marque ni œuvre tierce dans le code).
export const STATE = Object.freeze({SOLID: 0, LIQUID: 1, GAS: 2});
export const DOCTRINES = Object.freeze(['PAIX_NATURE', 'ARCANIQUE_SPECTRALE', 'OCEANIQUE', 'GLACIAIRE', 'TEMPEREE_ROYAUME', 'GAZEUSE_ANNEAUX', 'ROCHEUSE_FERRAILLE']);
export const DOCTRINE = Object.freeze(Object.fromEntries(DOCTRINES.map((k, i) => [k, i])));
export const PART = Object.freeze({BODY: 0, WHEELS: 1, EXHAUST: 2, TURRET: 3});

// E. Familles physiques (clés de focused-host.mjs, legacyDescriptor) → doctrine par défaut et règles de civilisation.
//    Le passage « type 0..11 → famille » reste à un seul endroit : TYPES de focused-host.mjs.
//    Verrou gazeuse : aucune construction au sol ; seulement citadelles d'anneau et flotte (orbitalCiv).
//    Les étoiles et les types hors gros plan V10 (5 Cristalline, 7 Mystique, 8 Étoile) n'ont pas de famille, donc aucune civilisation.
export const FAMILY_RULES = Object.freeze({
  earth: Object.freeze({doctrines: Object.freeze([DOCTRINE.TEMPEREE_ROYAUME, DOCTRINE.PAIX_NATURE]), surfaceCiv: true, orbitalCiv: false}),
  aquatic: Object.freeze({doctrines: Object.freeze([DOCTRINE.OCEANIQUE]), surfaceCiv: true, orbitalCiv: false}),
  rock: Object.freeze({doctrines: Object.freeze([DOCTRINE.ROCHEUSE_FERRAILLE]), surfaceCiv: true, orbitalCiv: false}),
  volcanic: Object.freeze({doctrines: Object.freeze([DOCTRINE.ROCHEUSE_FERRAILLE]), surfaceCiv: true, orbitalCiv: false}),
  ice: Object.freeze({doctrines: Object.freeze([DOCTRINE.GLACIAIRE]), surfaceCiv: true, orbitalCiv: false}),
  gas: Object.freeze({doctrines: Object.freeze([DOCTRINE.GAZEUSE_ANNEAUX]), surfaceCiv: false, orbitalCiv: true}),
  spectralMetallic: Object.freeze({doctrines: Object.freeze([DOCTRINE.ARCANIQUE_SPECTRALE]), surfaceCiv: true, orbitalCiv: false})
});
// Graine existante (nombre ou texte) → entier 32 bits stable. Ne modifie jamais la planète ni sa sauvegarde.
export function seedHash(seed) {
  let h = 0x811c9dc5;
  const s = typeof seed === 'number' && Number.isFinite(seed) ? seed.toFixed(9) : String(seed ?? '');
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
// Doctrine dérivée à l'exécution, jamais écrite dans la sauvegarde (aucune migration). -1 = pas de civilisation.
export function civRules(family, seed, out) {
  const r = Object.prototype.hasOwnProperty.call(FAMILY_RULES, family) ? FAMILY_RULES[family] : null;
  out.doctrine = r ? r.doctrines[seedHash(seed) % r.doctrines.length] : -1;
  out.surfaceCiv = !!(r && r.surfaceCiv); out.orbitalCiv = !!(r && r.orbitalCiv);
  return out;
}

// F. Hasard déterministe pour les NOUVEAUX modules (mulberry32). Le socle garde ses tirages aléatoires existants ;
//    le terrain garde le hash entier de Natural World V2.2 (même monde en JS et en GLSL).
export function mulberry32(seed) {
  let a = seed | 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// Variante sans fermeture pour les boucles chaudes : l'état vit dans un Uint32Array(1) préalloué.
export function rngNext(state) {
  const a = state[0] = state[0] + 0x6D2B79F5 >>> 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

// G. Cadences dans la boucle existante (aucune seconde boucle) : 60 Hz chaque image, puis 15 Hz, 2 Hz et 0,2 Hz.
export const RATES_HZ = Object.freeze([60, 15, 2, .2]);
export const RATE = Object.freeze({FRAME: 1, HEROIC: 2, AMBIENT: 4, STATISTIC: 8});
export const createRateClock = () => new Float64Array(4);
// Renvoie un masque des cadences qui tombent à cette image. Le dt doit déjà être borné (dt ≤ 0,05 s dans frame()).
export function tickRates(clock, dt) {
  let mask = RATE.FRAME;
  const d = dt > 0 && dt < 1 ? dt : 0;
  for (let i = 1; i < 4; i++){ clock[i] += d; const p = 1 / RATES_HZ[i]; if (clock[i] >= p){ clock[i] -= p * Math.floor(clock[i] / p); mask |= 1 << i; } }
  return mask;
}

// H. Budget GPU du pack : une PART du budget V10 du palier (4 / 8 / 16 / 24 Mio, non cumulés), jamais un budget en plus.
//    Palier 0 : pas de rendu du pack (diagnostic seulement).
export const PACK_GPU_BUDGET_MIB = Object.freeze([0, 1, 2, 3]);
export const packBudgetBytes = tier => PACK_GPU_BUDGET_MIB[Math.max(0, Math.min(3, tier | 0))] * 1048576;

// Jumeau GLSL ES 3.00 des décodages ci-dessus (à inclure dans les shaders du pack ; testé par tests/cosmic-lot1-browser.mjs).
export const COSMIC_DECODE_GLSL = `uint cpBits(uint u, uint s, uint w){ return (u >> s) & ((1u << w) - 1u); }
uint cpMaterial(uint u){ return cpBits(u, 0u, 5u); }
uint cpOutfit(uint u){ return cpBits(u, 5u, 4u); }
uint cpClimateFx(uint u){ return cpBits(u, 9u, 3u); }
uint cpFaction(uint u){ return cpBits(u, 12u, 3u); }
uint cpRiposte(uint u){ return cpBits(u, 15u, 2u); }
uint cpPose(uint u){ return cpBits(u, 17u, 4u); }
uint cpCircleLod(uint u){ return cpBits(u, 21u, 2u); }
bool cpIsHero(uint u){ return cpBits(u, 23u, 1u) == 1u; }
float cpSeedColor(uint u){ return float(cpBits(u, 24u, 8u)) / 255.; }
vec3 cpPosW(float w){ uint v = uint(w); return vec3(${INSTANCE_SCALE_MIN.toFixed(2)} + ${(INSTANCE_SCALE_MAX - INSTANCE_SCALE_MIN).toFixed(2)} * float(v & 255u) / 255., 6.2831853 * float((v >> 8u) & 255u) / 255., float((v >> 16u) & 255u) / 255.); }`;
