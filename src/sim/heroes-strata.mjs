// Pack cosmique · LOT 5 (Claude, 02/12/2026) : héros par strates — émergence selon le nombre de villes (strate I = 2 villes,
// II = 4, III = 6) et la loyauté moyenne des habitants (demographics-512.mjs). Feuille : seul import, les contrats gelés.
// Aucun DOM, aucun GL, aucune allocation après createHeroes. Sortie dans la vue partagée heroStateBuf (views.heroes, 6 × 8 f32 :
// strate, héros, moral, recharge s, région, cellule, échelle, puissance de zone ; lignes 0..2 = strates I..III, 3..5 réservées)
// et dans le uint32 d'instance (bit 23 isHero, tenue = biome d'évolution pour la teinte du shader).
// Triple impact chiffré : puissance de zone (somme bornée à 0,8), aura de moral et de loyauté (disques lus par la démographie),
// fiche de combat prête pour le Blitz de 60 s du LOT 6 (heroBlitzStats).
import {packInstanceMeta} from '../../assets/cosmic/world-v10/cosmic-contracts.mjs';
export const HERO_KINDS = Object.freeze(['heros-royaume', 'chef-brigand', 'bebe-dragon', 'dragon-ancien', 'chef-convoi', 'tisseur-brume', 'amiral-anneau']);
export const HERO = Object.freeze(Object.fromEntries(HERO_KINDS.map((k, i) => [k, i])));
export const STRATA_CITIES = Object.freeze([0, 2, 4, 6]);   // villes qu'il faut pour chaque strate (I, II, III)
export const STAGE_CITIES = Object.freeze([0, 1, 2, 4, 6]);  // villes d'un village selon son stade (repli sans villes naturelles)
export const strataOf = cities => cities >= 6 ? 3 : cities >= 4 ? 2 : cities >= 2 ? 1 : 0;
// Fiche par héros : puissance de zone, rayon d'aura (u), moral apporté, loyauté apportée, attaque, défense, vitesse, recharge (s).
export const HERO_SHEET = Object.freeze([
  [.25, 9, .2, .1, 14, 16, 1.1, 12],     // Héros de Royaume : rempart du royaume
  [.15, 6, .1, -.04, 16, 9, 1.4, 9],     // Chef brigand : frappe vite, la loyauté s'effrite autour de lui
  [.2, 7, .25, .08, 13, 10, 1.3, 11],    // Bébé dragon
  [.45, 14, .35, .14, 30, 26, 1.6, 18],  // Dragon ancien : légende de la strate III
  [.12, 8, .15, .08, 8, 12, 1.2, 10],    // Chef de convoi : pionnier, ravitaille
  [.22, 10, .2, .1, 11, 8, 1, 14],       // Tisseur de brume
  [.3, 12, .25, .12, 18, 20, 1, 15]      // Amiral d'Anneau (géante gazeuse)
].map(r => Object.freeze(r)));
// Gains par strate : puissance, attaque, défense, recharge.
const GAIN = Object.freeze([[1, 1, 1, 1], [1, 1, 1, 1], [1.2, 1.35, 1.35, .9], [1.5, 1.8, 1.8, .8]]);
export const EMERGE = Object.freeze([0, 0, .35, .42]);   // loyauté moyenne pour qu'une strate émerge (elle s'éteint 0,05 plus bas)
export const POWER_CAP = .8, HERO_SCALE = 1.25;
// Héros de la doctrine (strate II) par monde ; le bébé dragon devient le dragon ancien de la strate III et laisse sa place.
const SECOND = Object.freeze({earth: HERO['heros-royaume'], earthPaix: HERO['bebe-dragon'], aquatic: HERO['tisseur-brume'], ice: HERO['tisseur-brume'],
  spectralMetallic: HERO['tisseur-brume'], volcanic: HERO['bebe-dragon'], rock: HERO['chef-convoi']});
const GROWN = Object.freeze({earthPaix: HERO['tisseur-brume'], volcanic: HERO['chef-convoi']});
// Nombre de villes : villes naturelles de la planète (V10, Terre) selon l'ère, sinon selon le stade du village (ou ?cosmicStage).
// La flotte de la géante gazeuse (Citadelle et navette-foyer) compte pour deux cités orbitales : son amiral est de strate I.
export function cityCount({stage = 1, natural = 0, era = 5, forced = false, gas = false} = {}) {
  if (gas) return STRATA_CITIES[1];
  if (forced || !(natural > 0)) return STAGE_CITIES[Math.max(0, Math.min(4, stage | 0))];
  const e = Number.isFinite(era) ? Math.max(0, Math.min(5, era)) : 5;
  return Math.max(1, Math.min(natural, Math.round(natural * (e + 1) / 6)));
}
// Fiche de combat d'un héros à sa strate (Blitz de 60 s, LOT 6) ; out réutilisé.
export function heroBlitzStats(kind, strata, out = {}) {
  const S = HERO_SHEET[kind] || HERO_SHEET[0], G = GAIN[Math.max(1, Math.min(3, strata | 0))];
  out.kind = HERO_KINDS[kind] || HERO_KINDS[0]; out.strata = strata; out.power = S[0] * G[0]; out.aura = S[1]; out.morale = S[2]; out.loyalty = S[3];
  out.attack = S[4] * G[1]; out.defense = S[5] * G[2]; out.speed = S[6]; out.cooldown = S[7] * G[3];
  return out;
}
export function createHeroes(views) {
  const H = views.heroes, kinds = new Int8Array(4).fill(-1), pos = new Float32Array(8), aura = new Float32Array(12), stats = {};
  let key = 'earth', doctrine = 4, gas = false, biome = 0, region = 0, cell = 0, loyal = 0, zone = 0;
  // Nouveau site : o = {world, doctrine, gas, biome, lat, lon} (biome : indice du monde pour la teinte du shader).
  function reset(o) {
    key = o.world === 'earth' && o.doctrine === 0 ? 'earthPaix' : o.world; doctrine = o.doctrine | 0; gas = !!o.gas; biome = o.biome | 0;
    const lon = Number.isFinite(o.lon) ? o.lon : 0, lat = Number.isFinite(o.lat) ? o.lat : 0, u = (lon + Math.PI) / (2 * Math.PI);
    region = Math.min(5, Math.floor(u * 6)); cell = Math.min(7, Math.floor((lat + Math.PI / 2) / Math.PI * 8)) * 8 + Math.min(7, Math.floor(u * 8));
    kinds.fill(-1); pos.fill(0); aura.fill(0); H.fill(0); zone = 0;
  }
  const setSlot = (s, x, z) => { pos[s * 2] = x; pos[s * 2 + 1] = z; };   // emplacement de la strate s (repère du site, u)
  // Strate I : pionnier (chef de convoi) si la loyauté tient, chef de bande sinon (bascule avec hystérésis) ; strate II : héros
  // de la doctrine ; strate III : dragon ancien. Une strate n'émerge que si la précédente existe et si la loyauté le permet.
  function update(cities, L) {
    loyal = Number.isFinite(L) ? L : loyal;
    const want = gas ? 1 : strataOf(cities), was1 = kinds[1];
    const e1 = want >= 1, e2 = e1 && want >= 2 && loyal >= EMERGE[2] - (kinds[2] >= 0 ? .05 : 0), e3 = e2 && want >= 3 && loyal >= EMERGE[3] - (kinds[3] >= 0 ? .05 : 0);
    const C = HERO['chef-convoi'], B = HERO['chef-brigand'];
    const k1 = !e1 ? -1 : gas ? HERO['amiral-anneau'] : was1 === C ? (loyal < .45 ? B : C) : was1 === B ? (loyal > .6 ? C : B) : loyal >= .55 ? C : B;
    let k2 = -1;
    if (e2){ k2 = SECOND[key] ?? HERO['tisseur-brume']; if (k2 === HERO['bebe-dragon'] && e3) k2 = GROWN[key]; if (k2 === k1) k2 = k2 === C ? B : C; }
    const k3 = e3 ? HERO['dragon-ancien'] : -1;
    const changed = k1 !== kinds[1] || k2 !== kinds[2] || k3 !== kinds[3];
    kinds[1] = k1; kinds[2] = k2; kinds[3] = k3;
    write();
    return changed;
  }
  // heroStateBuf : une ligne par strate active ; aura (x, z, rayon, gain de loyauté) pour la démographie ; puissance de zone.
  function write() {
    H.fill(0); aura.fill(0); zone = 0;
    for (let s = 1; s <= 3; s++){
      const k = kinds[s]; if (k < 0) continue;
      const S = heroBlitzStats(k, s, stats), o = (s - 1) * 8, a = (s - 1) * 4;
      H[o] = s; H[o + 1] = k; H[o + 2] = Math.max(0, Math.min(1, .35 + .5 * loyal + S.morale)); H[o + 3] = S.cooldown;
      H[o + 4] = region; H[o + 5] = cell; H[o + 6] = HERO_SCALE; H[o + 7] = S.power; zone += S.power;
      aura[a] = pos[s * 2]; aura[a + 1] = pos[s * 2 + 1]; aura[a + 2] = S.aura; aura[a + 3] = S.loyalty;
    }
    zone = Math.min(POWER_CAP, zone);
  }
  // 32 bits de l'instance du héros de la strate s : matière 9, tenue = biome, climat du site, doctrine, pose (salut en I, vol du
  // dragon ancien), cercle héroïque, bit 23.
  function metaOf(s, fx, seed8) {
    const k = kinds[s], pose = k === HERO['dragon-ancien'] || (s === 1 && k !== HERO['amiral-anneau']) ? 1 : 0;
    return packInstanceMeta(9, biome, fx & 7, Math.max(0, Math.min(6, doctrine)), 0, pose, 0, 1, seed8 & 255);
  }
  return {reset, setSlot, update, metaOf, aura, kinds,
    kindOf: s => kinds[s] >= 0 ? HERO_KINDS[kinds[s]] : null,
    get strata() { return kinds[3] >= 0 ? 3 : kinds[2] >= 0 ? 2 : kinds[1] >= 0 ? 1 : 0; },
    get zonePower() { return zone; }, get loyalty() { return loyal; }};
}
