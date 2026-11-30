vec3 pdRenderMiniGalaxyField(float radius,float spiral,float knots,float dust){
  float ridge=pow(.5+.5*spiral,3.)*exp(-2.8*radius);
  vec3 radiance=vec3(0.55,0.62,0.71)*ridge*(0.22+0.32*dust)+vec3(0.77,0.72,0.61)*knots*0.24;
  return any(isnan(radiance))||any(isinf(radiance))?vec3(0.0):max(radiance,vec3(0.0));
}
vec3 pdRenderAndromedaRG8(vec2 disc,vec2 signals){
  float r=length(disc*vec2(1.,2.7));
  vec3 bulge=vec3(1.,.87,.65)*exp(-r*11.)*.83;
  vec3 oldStars=vec3(.53,.48,.42)*exp(-r*2.7)*.20;
  vec3 young=vec3(.61,.72,.94)*signals.g*.44;
  vec3 base=(bulge+oldStars)*(1.0-smoothstep(0.85,1.0,length(disc)));
  vec3 radiance=((bulge+oldStars)*exp(-signals.r*1.7)+young)*(1.0-smoothstep(0.85,1.0,length(disc)));
  return any(isnan(radiance))||any(isinf(radiance))?base:max(radiance,base*0.25);
}
