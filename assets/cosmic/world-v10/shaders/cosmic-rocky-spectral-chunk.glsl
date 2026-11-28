float pdSampleHeightWithMicroDetail(sampler2D tex,vec2 uv,vec3 n){
  vec2 size=vec2(textureSize(tex,0)),p=uv*size-.5,cell=floor(p),f=fract(p);
  vec2 cubic=f*f*(3.-2.*f);
  float h=texture2D(tex,(cell+cubic+.5)/size).r;
  float footprint=length(fwidth(n))*110.;
  return h+.012*sin(dot(n,vec3(91.,53.,-72.))+h*9.)*(1.-smoothstep(.25,1.,footprint));
}
float pdOrenNayarDiffuse(vec3 n,vec3 l,vec3 v,float rough){
  float nl=max(dot(n,l),0.),nv=max(dot(n,v),.001),s=rough*rough;
  float a=1.-.5*s/(s+.33),b=.45*s/(s+.09);
  return nl*(a+b*max(0.,dot(l-n*nl,v-n*nv))/max(.1,max(nl,nv)));
}
vec3 pdEvaluateRockySurface(vec3 base,vec3 tint,float h,float bass){
  return mix(base,tint*(.26+.65*h),.42)*(1.+.035*bass*(1.-h));
}
vec3 pdThinFilmIridescence(float nv,float thickness){
  vec3 phase=6.2831853*2.*1.45*thickness*sqrt(.55+.45*nv*nv)/vec3(650.,530.,455.);
  return (.5+.5*cos(phase))*pow(1.-nv,4.);
}
vec3 pdEvaluateSpectralMetallicAccent(vec3 tint,float nv,float metal,float high){
  return tint*pdThinFilmIridescence(clamp(nv,0.,1.),270.+90.*metal)*metal*(.13+.02*high);
}
