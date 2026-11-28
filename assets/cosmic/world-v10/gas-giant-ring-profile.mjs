export const GAS_RING_TIER_POLICY=Object.freeze([{jets:4,detail:0},{jets:6,detail:.4},{jets:8,detail:.75},{jets:10,detail:1}]);
export const GAS_PRESETS=Object.freeze({
  ammonia_jovian:[.76,.53,.36],pale_saturnian:[.83,.74,.55],
  methane_ice_giant:[.20,.53,.60],hot_silicate:[.61,.34,.24]
});
const palettes=Object.values(GAS_PRESETS);
export const gasPalette=seed=>palettes[(Math.abs(Math.floor(Number(seed)*997))||0)%palettes.length];
export const GAS_RING_PROFILE=Object.freeze({allowSurfaceCivilization:false,ringMask:'pack.detailMasks',chemistry:'condensate cloud decks',tierPolicy:GAS_RING_TIER_POLICY});
