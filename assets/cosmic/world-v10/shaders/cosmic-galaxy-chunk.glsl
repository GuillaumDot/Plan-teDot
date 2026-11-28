vec3 pdRenderMiniGalaxyField(float radius,float spiral,float knots,float dust){
  float ridge=pow(.5+.5*spiral,3.)*exp(-2.8*radius);
  return vec3(.55,.62,.71)*ridge*(.22+.32*dust)+vec3(.77,.72,.61)*knots*.24;
}
vec3 pdRenderAndromedaRG8(vec2 disc,vec2 signals){
  float r=length(disc*vec2(1.,2.7));
  vec3 bulge=vec3(1.,.87,.65)*exp(-r*11.)*.83;
  vec3 oldStars=vec3(.53,.48,.42)*exp(-r*2.7)*.20;
  vec3 young=vec3(.61,.72,.94)*signals.g*.44;
  return ((bulge+oldStars)*exp(-signals.r*1.7)+young)*(1.-smoothstep(.85,1.,length(disc)));
}
