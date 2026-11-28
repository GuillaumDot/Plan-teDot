vec3 pdComputeOceanAbsorption(float height,float river,vec2 uv){
  float depth=clamp((.55-height)*9.,0.,4.);
  vec3 transmission=exp(-uAbsorption*depth);
  float reef=pdMask(PD_REEF,uv,vec3(.4)).r;
  vec3 bottom=mix(vec3(.015,.085,.14),uReef,reef);
  vec3 water=mix(vec3(.006,.032,.08),bottom,transmission);
  float sand=pdMask(PD_SEDIMENT,uv,vec3(.5)).r;
  return mix(water,uSediment,river*sand*exp(-depth*1.7)*.65);
}
vec3 pdPerturbOceanWaveNormal(vec3 n,float phase,float bass,float distanceFade){
  vec3 slope=vec3(cos(n.z*63.+phase),sin(dot(n,vec3(47.,23.,0.))-phase*.7),cos(n.y*59.+phase*.93));
  return normalize(n+(slope-n*dot(slope,n))*.039*(1.+.28*bass)*distanceFade);
}
vec3 pdComputeIcySurfaceAndSSS(vec3 base,float ice,float fissure,float nl,float nv){
  float scatter=(1.-ice)*fissure*pow(1.-nv,2.)*smoothstep(-.18,.36,nl);
  return base+vec3(.022,.12,.17)*scatter;
}
vec3 pdComputePolarAurora(vec3 n,float nl,float phase,float high){
  float magnetic=dot(n,normalize(vec3(.12,.98,.08)));
  float altitude=abs(magnetic)-uIceParams.z+.013*sin(atan(n.z,n.x)*5.+phase*.21);
  float oval=exp(-altitude*altitude*6500.);
  float curtain=pdMask(PD_AURORA,pdSphereUV(n),vec3(.5)).r;
  return mix(vec3(.025,.24,.115),vec3(.10,.045,.23),smoothstep(-.008,.018,altitude))*oval*curtain*(1.-smoothstep(-.25,.02,nl))*(1.+.16*high);
}
