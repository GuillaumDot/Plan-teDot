vec3 pdRenderStarPhotosphere(vec3 historic,vec3 tint,float mu,float cell,float spot,float facula,float detail){
  float limb=.44+.56*mu;
  float convection=mix(.88,1.14,smoothstep(.18,.81,cell));
  vec3 local=tint*limb*convection*(1.-.70*spot)+tint*facula*.16;
  vec3 color=mix(historic,local,.38+.23*detail);
  return color*min(1.,1.55/max(.001,max(color.r,max(color.g,color.b))));
}
vec3 pdRenderStarCoronaAndProminences(vec3 tint,float r,float streamer,float arch,float bass){
  float d=max(0.,r-1.);
  return tint*(.17*streamer*exp(-3.8*d)+.15*arch*exp(-6.*d))*(1.+.18*bass)*(1.-smoothstep(1.8,2.75,r));
}
