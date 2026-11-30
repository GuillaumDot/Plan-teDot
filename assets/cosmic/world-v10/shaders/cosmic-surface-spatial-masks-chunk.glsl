// Pure GLSL ES 3.00 helpers. No uniforms, samplers or FBO.
struct PdSurfaceMasks {float land;float liquid;float ice;float alpine;float wetBiome;float dryBiome;float rockyBiome;float foundation;float opaque;float contactShadow;float gas;float cloud;float gasDensity;float smoke;float terrainShadow;};
PdSurfaceMasks pdBuildSurfaceMasks(bool gas,vec2 local,vec2 halfSize,bool socketValid,float water,float ice,float altitude,float slope,float humidity,float cloud,float gasDensity,float smoke,float terrainShadow){
 PdSurfaceMasks m=PdSurfaceMasks(0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.);
 m.cloud=clamp(cloud,0.,1.);
 if(gas){m.gas=1.;m.gasDensity=clamp(gasDensity,0.,1.);return m;}
 m.ice=clamp(ice,0.,1.);m.liquid=clamp(water,0.,1.)*(1.-m.ice);m.land=1.-m.liquid;
 float s=clamp(slope,0.,1.),h=clamp(humidity,0.,1.);
 m.alpine=m.land*smoothstep(.55,.85,altitude);m.wetBiome=m.land*h*(1.-s);m.dryBiome=m.land*(1.-h)*(1.-s);m.rockyBiome=m.land*s;
 if(socketValid&&all(greaterThan(halfSize,vec2(0.)))&&m.liquid<.01){
 float edge=max(abs(local.x)-halfSize.x,abs(local.y)-halfSize.y);
 m.foundation=step(edge,0.);m.opaque=m.foundation;
 m.contactShadow=.35*(1.-smoothstep(0.,max(.001,min(halfSize.x,halfSize.y)*.2),abs(edge)));
 }
 m.smoke=clamp(smoke,0.,1.);m.terrainShadow=m.land*clamp(terrainShadow,0.,1.);return m;
}
vec3 pdSpatialOpaqueLinear(vec3 base,vec3 solid,PdSurfaceMasks m){if(m.opaque>.01&&m.gas<.5)return solid;return base;}
