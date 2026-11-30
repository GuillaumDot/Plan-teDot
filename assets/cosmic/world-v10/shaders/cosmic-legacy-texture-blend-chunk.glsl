// #58 — fusion des textures historiques, sans double gamma (verrou #5B).
// À inclure une seule fois dans planet-fragment.glsl.

vec3 pdLegacySrgbToLinear(vec3 c) {
  vec3 v=max(c,vec3(0.0));
  return mix(pow((v+0.055)/1.055,vec3(2.4)),v/12.92,lessThanEqual(v,vec3(0.04045)));
}

// mix01 : 1 = planète historique, 0 = génération nouvelle.
// gammaCorrection01 : 1 = texture sRGB à convertir, 0 = texture déjà linéaire.
vec3 pdBlendLegacyTexture(vec3 legacyAlbedo, vec3 generatedAlbedo, float mix01, float gammaCorrection01) {
  vec3 legacy = legacyAlbedo;
  if(gammaCorrection01 > 0.5) legacy=pdLegacySrgbToLinear(legacyAlbedo);
  return mix(generatedAlbedo, legacy, clamp(mix01, 0.0, 1.0));
}
