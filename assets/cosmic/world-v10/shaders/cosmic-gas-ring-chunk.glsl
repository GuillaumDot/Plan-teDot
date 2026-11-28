vec3 pdSampleGasGiantBands(vec3 n,vec3 center,vec3 tint,float time,vec3 env,float jets){
  float lat=asin(clamp(n.y,-1.,1.)), jet=sin(lat*jets);
  float flow=.065*time*jet, c=cos(flow),s=sin(flow);
  vec2 advected=mat2(c,-s,s,c)*n.xz;
  float shear=sin(dot(advected,vec2(4.1,-6.3))+lat*15.+.8*sin(lat*12.+time*.031));
  float bands=.5+.5*sin(lat*jets*2.+shear*(.32+.18*env.y));
  vec3 east=normalize(vec3(-center.z,0.,center.x)),north=cross(center,east);
  vec2 oval=vec2(dot(n,east)*4.3,dot(n,north)*9.)/(1.+.05*env.x);
  float d=length(oval),storm=(1.-smoothstep(.63,1.,d))*smoothstep(.8,.95,dot(n,center));
  float curl=.5+.5*cos(14.*d-atan(oval.y,oval.x+.00001)*2.);
  return mix(tint*(.47+.51*bands+.06*shear),tint*vec3(1.1,.80,.68)*(.7+.27*curl),storm);
}
float pdRingShadowOnPlanet(vec3 p,vec3 l,vec3 pole,vec2 radii){
  float dl=dot(l,pole);if(abs(dl)<.001||radii.y<=radii.x)return 1.;
  float t=-dot(p,pole)/dl;float r=length(p+l*t);
  if(t<=0.||r<=radii.x||r>=radii.y)return 1.;
  float u=(r-radii.x)/(radii.y-radii.x),lines=.61+.22*cos(u*52.);
  return 1.-lines*smoothstep(0.,.07,u)*(1.-smoothstep(.91,1.,u));
}
vec4 pdRenderPhotorealRing(vec3 pos,vec3 l,vec3 tint,float opacity,vec2 iceDust,float high){
  float t=-dot(pos,l),shadow=t>0.?smoothstep(.97,1.04,length(pos+t*l)):1.;
  float cosTheta=clamp(-l.z,-1.,1.),g=.52;
  float mie=(1.-g*g)/pow(max(.1,1.+g*g-2.*g*cosTheta),1.5);
  float ice=(.54+.32*max(l.z,0.))*(1.+.12*high*iceDust.x);
  vec3 light=mix(tint*ice,vec3(.75,.61,.48)*(.28+.22*mie),clamp(iceDust.y,0.,1.));
  return vec4(opacity*light*(.11+.89*shadow),opacity);
}
