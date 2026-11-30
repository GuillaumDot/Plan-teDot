// #64 — repère partagé, saut conditionnel des couches et compression soft-knee OLED.
// uCosmicPack[0] = repère pixel, [1] = audio, [2] = poids par canal, [3] = gagnant.
uniform highp vec4 uCosmicPack[24];
#define PD_SKIP_WEIGHT 0.01
#define PD_OLED_KNEE 0.72
float pdForegroundWeight() {
  return uCosmicPack[3].x;
}
float pdForegroundKind() {
  return uCosmicPack[3].y;
}
bool pdSkipLayer(float weight) {
  return weight < PD_SKIP_WEIGHT;
}
vec3 pdSoftLimitOledEmissive(vec3 emissive) {
  float peak = max(max(emissive.r, emissive.g), emissive.b);
  if (peak <= PD_OLED_KNEE) return emissive;
  float excess = peak - PD_OLED_KNEE;
  float compressed = PD_OLED_KNEE + excess / (1.0 + excess * 3.0);
  return emissive * (compressed / peak);
}
