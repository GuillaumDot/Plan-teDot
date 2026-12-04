// Perf & rendu V10 · direction artistique par type de planète (Dot Visuels, perf-rendu-dot-visuels.md, 04/12/2026) et décision de
// Guillaume (04/12, t172u) : RÉALISME. Face éclairée physique (PBR + ACES, sans plafond) ; plafond #5B seulement pour ce qui luit
// sans soleil (côté nuit, ambiance, base du halo). #1e8bf1 n'apparaît jamais dans une planète.
// Valeurs : w = demi-largeur du terminateur en N·L ; rim = épaisseur du liseré en fraction du rayon ; halo / flare = « bloom »
// analytique (halo de limbe, lobe spéculaire élargi au palier 2) ; sss = bande sous-surface de Glacée ; couleurs en hex sRGB.
const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const lin = c => c.map(v => Math.pow(v, 2.2));
const aces = x => (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14);
// Valeur avant ACES qui s'affiche à la couleur voulue (le plancher de nuit est donné en couleur d'écran).
const preAces = c => lin(c).map(y => { let a = 0, b = 1; for (let i = 0; i < 40; i++){ const m = (a + b) / 2; if (aces(m) < y) a = m; else b = m; } return (a + b) / 2; });
function look(t){
  const atmo = hex(t.atmo), night = hex(t.night), sunset = hex(t.sunset || t.atmo);
  return Object.freeze({w: t.w, rim: t.rim, halo: t.halo, flare: t.flare || 0, sss: t.sss || 0, density: t.density ?? 1,
    atmoSRGB: Object.freeze(atmo), atmoLin: Object.freeze(lin(atmo)), nightPre: Object.freeze(preAces(night)), sunsetLin: Object.freeze(lin(sunset)), sunsetK: t.sunset ? 1 : 0});
}
// Clés : identifiants des types de l'appli (index.html) ; les types fusionnés par V10 (0 et 10 = rock, 6 et 9 = spectralMetallic)
// gardent ainsi chacun leur identité.
export const PLANET_LOOKS = Object.freeze({
  0: look({atmo: '#d8a868', rim: .025, w: .10, night: '#1a140f', halo: .10, density: .55}),                    // Tellurique
  1: look({atmo: '#7fb4e6', rim: .035, w: .15, night: '#081424', halo: .15, flare: .25}),                    // Océanique
  2: look({atmo: '#e3cfa8', rim: .06, w: .22, night: '#16121c', halo: .12, density: .8}),                     // Géante gazeuse
  3: look({atmo: '#cfe6ff', rim: .015, w: .12, night: '#0e1824', halo: .08, flare: .15, sss: .3, density: .6}), // Glacée
  4: look({atmo: '#b0603a', rim: .02, w: .08, night: '#140806', halo: .08, density: .6}),                     // Volcanique
  6: look({atmo: '#a98ee0', rim: .08, w: .30, night: '#1c1430', halo: .30, density: .9}),                     // Spectrale
  9: look({atmo: '#9aa8c0', rim: .008, w: .04, night: '#0e1016', halo: .05, flare: .20, density: .25}),        // Métallique
  10: look({atmo: '#000000', rim: 0, w: .02, night: '#0c0c0e', halo: 0, density: 0}),                          // Rocheuse (pas d'air)
  11: look({atmo: '#6fa8ff', rim: .03, w: .14, night: '#0a1018', halo: .12, flare: .20, sunset: '#ff9a5a'})   // Terre
});
// Repli par famille V10 (planète sans type d'appli connu) : earth, aquatic, rock, volcanic, ice, gas, spectralMetallic.
const BY_FAMILY = [11, 1, 10, 4, 3, 2, 6];
export function planetLook(appType, family){ return PLANET_LOOKS[appType] || PLANET_LOOKS[BY_FAMILY[family] ?? 11]; }
// Plafond #5B (0x5B = 91) pour ce qui luit sans soleil : valeur linéaire avant ACES telle que ACES(x) reste ≤ #5B après gamma 2,2.
export const UNLIT_CAP = .075;
export const EXPOSURE = .6;   // ACES (Narkowicz) à 0,6 ≈ ancien Reinhard dans les tons moyens, hautes lumières plus franches
