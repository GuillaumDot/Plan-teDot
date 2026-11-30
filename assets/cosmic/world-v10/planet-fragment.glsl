// Concatenate after precision declaration, materials.glsl and relief-atmosphere.glsl.
varying vec3 vDirection;
uniform samplerCube uTerrain;
uniform samplerCube uClimate;
uniform sampler2D uDetail;
uniform sampler2D uHeight;
uniform float uMicroStrength;
uniform float uDetailStrength;
uniform float uDetailAtlas;
uniform float uDetailInset;
uniform int uFamily;
uniform vec3 uLight;
uniform float uSunIntensity;
uniform vec3 uSunColor;
uniform vec3 uEye;
uniform vec3 uAtmosphereTint;
uniform float uAtmosphereDensity;
uniform float uRelief;
uniform float uShadowQuality;
uniform float uTexel;
uniform float uTime;
// Audio V10 (2 vec4, aucune texture) : uAudA=(basses, médiums, aigus, niveau) lissés 0..1 ; uAudB=(kick, phase des vagues, phase des cyclones, plafond de lumière).
// Les phases sont accumulées côté CPU (jamais temps × vitesse). L'audio ne change JAMAIS le terrain : il ne module que lumière, normales d'eau, phases et nuages.
uniform vec4 uAudA;
uniform vec4 uAudB;
uniform vec3 uStormCenter;
// Triplanar detail: no longitude seam or polar singularity. Mirrored repeat
// works on NPOT textures in WebGL 1 without changing sampler wrap modes.
vec2 detailUV(vec2 p){return 1.-abs(mod(p*4.,2.)-1.);}
vec2 atlasUV(vec2 p,vec2 tile){
 vec2 uv=detailUV(p);
 if(uDetailAtlas<.5)return uv;
 return tile*.5+vec2(uDetailInset)+uv*(.5-2.*uDetailInset);
}
vec3 detailRGB(vec3 n,vec2 tile){
 vec3 w=pow(abs(n),vec3(4.));w/=max(dot(w,vec3(1.)),.0001);
 vec3 a=texture2D(uDetail,atlasUV(n.yz,tile)).rgb;
 vec3 b=texture2D(uDetail,atlasUV(n.xz,tile)).rgb;
 vec3 c=texture2D(uDetail,atlasUV(n.xy,tile)).rgb;
 vec3 rgb=a*w.x+b*w.y+c*w.z;
 return rgb;
}
// Height values, not object-space normals. Project finite differences into
// the spherical tangent plane, with a bounded strength at atlas transitions.
float microHeight(vec3 n,vec2 tile){
 vec3 w=pow(abs(n),vec3(4.));w/=max(dot(w,vec3(1.)),.0001);
 #ifdef PD_ROCKY_SPECTRAL
 if(uFamily==2||uFamily==6)return pdSampleHeightWithMicroDetail(uHeight,atlasUV(n.yz,tile),n)*w.x+
   pdSampleHeightWithMicroDetail(uHeight,atlasUV(n.xz,tile),n)*w.y+pdSampleHeightWithMicroDetail(uHeight,atlasUV(n.xy,tile),n)*w.z;
 #endif
 return texture2D(uHeight,atlasUV(n.yz,tile)).r*w.x+
 texture2D(uHeight,atlasUV(n.xz,tile)).r*w.y+
 texture2D(uHeight,atlasUV(n.xy,tile)).r*w.z;
}
vec3 microRelief(vec3 n,vec3 base,vec2 tile,float strength){
 vec3 t=normalize(cross(abs(n.y)>.95?vec3(1.,0.,0.):vec3(0.,1.,0.),n)),b=cross(n,t);
 float e=.004;
 float h=microHeight(n,tile);
 float x=microHeight(normalize(n+t*e),tile)-h;
 float y=microHeight(normalize(n+b*e),tile)-h;
 return normalize(base-clamp(strength,0.,1.)*(t*clamp(x*3.,-.22,.22)+b*clamp(y*3.,-.22,.22)));
}

#ifdef PD_COSMIC_PACK_V1
// Opt-in ES 3.00 chunk. Host must define macro only after linking the pack.
highp vec2 pdUnpack2(highp float v){return vec2(floor(v)/255.0,fract(v)/0.996);}
struct PdSharedSurfaceFrame { vec3 direction; vec3 normal; float gas; float light; float viewCos; float solidMask; };
PdSharedSurfaceFrame pdBuildSharedSurfaceFrame(vec3 n,vec3 normal,vec3 l,vec3 v,vec4 terrain){
 float gas=uFamily==5?1.0:0.0;float mask=0.0;
 vec4 core=uCosmicPack[22],site=uCosmicPack[23];
 float w=site.w;
 if(gas<0.5 && w>0.01 && length(core.xyz)>0.9 && dot(n,normal)>0.96 && terrain.r>0.02 && ((uFamily!=0&&uFamily!=1)||terrain.g<0.01)){
 vec3 center=normalize(core.xyz);vec3 axis=normalize(cross(abs(center.y)>0.95?vec3(1.,0.,0.):vec3(0.,1.,0.),center));vec3 side=cross(center,axis);vec3 gate=vec3(site.x,0.0,site.y);gate-=center*dot(gate,center);if(length(gate)>0.001){axis=normalize(gate);side=cross(center,axis);}
 int count=int(mod(site.z,8.0));
 for(int i=0;i<6;i++){if(i>=count)break;float a=6.2831853*float(i)/float(max(count,1));vec3 pos=i==0?center:normalize(center+0.12*(cos(a)*axis+sin(a)*side));float scale=i==0?clamp(core.w,0.56,2.35):0.56;float radius=w*scale;mask=max(mask,1.0-smoothstep(radius*0.85,radius,length(n-pos)));}
 }
 return PdSharedSurfaceFrame(n,normal,gas,max(dot(normal,l),0.0),max(dot(normal,v),0.0),mask);
}
vec3 pdCosmicTerrain(PdSharedSurfaceFrame f,vec3 color){
 vec4 surface=uCosmicPack[14]; // #73: linear RGB, solid flag
 float w=clamp(surface.w,0.0,1.0);
 if(f.gas<0.5 && w>0.01) color=mix(color,max(surface.rgb,vec3(0.0))*(0.08+0.92*f.light),w*0.25);
 return color;
}
vec3 pdCosmicLiquid(PdSharedSurfaceFrame f,vec3 color,float liquidMask){
 highp vec4 matter=uCosmicPack[17],opticalPack=uCosmicPack[18];
 vec2 rg=pdUnpack2(matter.w),bf=pdUnpack2(opticalPack.x);
 vec4 optics=vec4(rg,bf);
 float w=clamp(liquidMask,0.0,1.0)*float(abs(matter.x-2.0)<0.1)*0.75;
 if(f.gas<0.5 && w>0.01){
  // #77 CPU transmission already contains Beer-Lambert and Fresnel.
  vec3 transmission=clamp(optics.rgb,0.0,1.0);
  float fresnel=clamp(optics.w,0.0,1.0);
  color=mix(color,color*transmission+vec3(0.08,0.13,0.18)*fresnel,w);
 }
 return color;
}
// Opaque coverage must be supplied by a spatially anchored solid mask.
// No global material flag may paint a whole planet as a building.
vec3 pdCosmicOpaque(PdSharedSurfaceFrame f,vec3 color,vec3 solidColor,float anchoredCoverage){
 float w=anchoredCoverage;
 if(f.gas<0.5 && w>0.01)color=mix(color,solidColor,step(0.5,w));
 return color;
}
vec3 pdCosmicGas(PdSharedSurfaceFrame f,vec3 color){
 vec4 cloud=uCosmicPack[8]; // #56 layer 0: phase, drift, density, mode
 float w=clamp(cloud.z,0.0,1.0);
 if(w>0.01 && cloud.w>0.5){
  float band=0.5+0.5*sin(f.direction.y*24.0+cloud.x+cloud.y);
  float density=w*smoothstep(0.25,0.85,band)*0.22;
  color=mix(color,vec3(0.72,0.76,0.8)*(0.08+0.92*f.light),density);
 }
 return color;
}
#endif

void main(){
 vec3 n=normalize(vDirection),l=normalize(uLight),v=normalize(uEye-n);
 float bass=uAudA.x,mid=uAudA.y,level=uAudA.w,kick=uAudB.x,cap=uAudB.w;
 // Lumières de ville : jusqu'à +20 % (basses + kick), la nuit seulement (le masque de nuit est déjà dans la ligne d'émission).
 float cityPulse=min(.12*bass+.08*kick,min(.2,cap));
 vec4 terrain=textureCube(uTerrain,n),climate=textureCube(uClimate,n);
 // Gas bands move at different angular speeds according to latitude.
 if(uFamily==5){
  float drift=.018+.028*sin(n.y*12.);
  climate.b=textureCube(uClimate,rotateAtmosphere(n,uTime*drift)).b;
  if(uShadowQuality>.5)climate.b=mix(climate.b,.93,worldStorm(n,rotateAtmosphere(uStormCenter,uTime*.009),uAudB.z,.32)*.48);
 }
 WorldMaterial m=worldMaterial(uFamily,terrain,climate);
 #ifdef PD_GAS_RING
 if(uFamily==5) m.color=mix(m.color,pdSampleGasGiantBands(n,uStormCenter,uGasTint,uTime,uCosmicEnv,uGasJets),.72);
 #endif
 vec2 microTile=vec2(0.);float microConfidence=1.;
 if(uFamily!=5 && uDetailStrength>0.){
 float mask=(uFamily==0||uFamily==1)?(1.-terrain.g)*(1.-terrain.b):1.;
 // Preserve the procedural climate colors, oceans and emission.
 vec3 detail=vec3(.5);
 if(uFamily==0 && uDetailAtlas>.5){
  // Continuous local weights derived from the existing natural climate maps.
  float polar=1.-smoothstep(.20,.43,climate.r);
  float alpine=smoothstep(.62,.88,terrain.r)*(1.-polar);
  float desert=(1.-smoothstep(.18,.48,climate.g))*smoothstep(.40,.67,climate.r)*(1.-polar)*(1.-alpine);
  vec4 w=vec4(max(0.,1.-polar-alpine-desert),desert,alpine,polar);
  w/=max(dot(w,vec4(1.)),.0001);
  float best=w.x;
  if(w.y>best){best=w.y;microTile=vec2(1.,0.);}
  if(w.z>best){best=w.z;microTile=vec2(0.,1.);}
  if(w.w>best){best=w.w;microTile=vec2(1.,1.);}
  microConfidence=smoothstep(.52,.78,best);
  detail=detailRGB(n,vec2(0.,0.))*w.x+detailRGB(n,vec2(1.,0.))*w.y+detailRGB(n,vec2(0.,1.))*w.z+detailRGB(n,vec2(1.,1.))*w.w;
 }else detail=detailRGB(n,vec2(0.));
 vec3 photo=pow(max(detail,vec3(.001)),vec3(2.2));
 m.color*=mix(vec3(1.),clamp(photo*2.4,vec3(.35),vec3(1.65)),clamp(uDetailStrength*mask,0.,1.));
 }
 // Earth-only channels: climate.a = river, terrain.a = city site.
 if(uFamily==0){
 m.color=mix(m.color,vec3(.018,.075,.095),climate.a*(1.-terrain.g)*.24);
 m.emission+=vec3(1.,.56,.19)*pow(terrain.a,3.)*.22*(1.+cityPulse)*(1.-terrain.g)*(1.-smoothstep(-.15,.15,dot(n,l)));
 }
 vec3 normal=n;
 if(uFamily!=5)normal=worldReliefNormal(uTerrain,n,uRelief*(1.-terrain.g),uTexel);
 if(uFamily!=5&&uMicroStrength>0.){float land=(uFamily==0||uFamily==1)?(1.-terrain.g)*(1.-terrain.b):1.;normal=microRelief(n,normal,microTile,uMicroStrength*land*microConfidence);}
 if(uFamily==0||uFamily==1){
  float openWater=terrain.g*(1.-terrain.b);
  normal=normalize(mix(normal,worldOceanNormal(n,uAudB.y,bass,level),openWater));
  m.roughness=mix(m.roughness,.12+.07*clamp(level,0.,1.),openWater);
 }
 if(uFamily==3){
  // Existing lava mask is stable; slow thermal pulses affect light only.
  float pulse=.86+.14*sin(uTime*.7+dot(n,vec3(12.,19.,7.)));
  // Lave : +18 % sur les basses et une chaleur qui retombe après le kick (au plus +25 %, +20 % en « réduire les animations »).
  m.emission*=pulse*min(1.+.18*bass+.07*kick,1.+cap);
 }
 if(uFamily!=0&&uFamily!=3)m.emission*=1.+min(.08*clamp(level,0.,1.),cap);
 #ifdef PD_AQUATIC_ICY
 if(uFamily==0||uFamily==1){
   float liquid=terrain.g*(1.-terrain.b);
   float river=uFamily==0?climate.a:0.;
   vec3 coast=pdComputeOceanAbsorption(terrain.r,river,pdSphereUV(n));
   m.color=mix(m.color,coast,liquid*.85);
   float fade=uIceParams.w*(1.-smoothstep(.002,.035,length(fwidth(n))));
   normal=normalize(mix(normal,pdPerturbOceanWaveNormal(n,uAudB.y,uCosmicEnv.x,fade),liquid));
 }
 if(uFamily==4){
   float snow=terrain.b;
   m.roughness=mix(uIceParams.y,uIceParams.x,snow);
   m.color=pdComputeIcySurfaceAndSSS(m.color,snow,1.-terrain.r,dot(n,l),max(dot(n,v),0.));
   if(uCosmicTier>=2.)m.emission+=pdComputePolarAurora(n,dot(n,l),uAudB.z,uCosmicEnv.z);
 }
 #endif
 float visibility=1.;
 if(uFamily!=5 && uShadowQuality>0.){
  float land=(uFamily==0||uFamily==1)?1.-terrain.g:1.;
  float shadow=uShadowQuality>.5?worldTerrainShadow(uTerrain,n,l,terrain.r,uRelief,uTexel):worldTerrainShadowLite(uTerrain,n,l,terrain.r,uRelief,uTexel);
  visibility=mix(1.,shadow,land);
 }
 #ifdef PD_ATMOSPHERE
 m.roughness=pdComputeSafeRoughness(normal,mix(m.roughness,uArt.y,.16));
 vec2 clouds=pdSampleCloudsAndShadow(n,l,uAudB.z,uCosmicEnv.y,uCosmicTier,uArt.z);
 if(uFamily==0||uFamily==1||uFamily==3)visibility*=1.-clouds.y*.26;
 if(uFamily==3){
   vec2 uv=pdSphereUV(n);
   vec3 ao=mix(vec3(1.,0.,0.),texture2D(uReliefAO,uv).rgb,uReliefReady);
   vec3 tangent=pdDecodeBlenderNormal(texture2D(uReliefHN,uv).rg,.10*uReliefReady,1.);
   vec3 east=vec3(-n.z,0.,n.x);
   normal=normalize(normal+east*tangent.x+cross(n,east)*tangent.y);
   m.color*=mix(.76,1.,ao.r);
   m.emission=pdComputeVolcanicEmissive(climate.a,ao,uv,uCosmicEnv,uCosmicTier)+pdVolcanicAshUnderglow(clouds.x,climate.a,dot(n,l));
 }
 #endif
 #ifdef PD_ROCKY_SPECTRAL
 if(uFamily==2){
   m.color=pdEvaluateRockySurface(m.color,uMineralTint,terrain.r,uCosmicEnv.x);
   visibility*=pdOrenNayarDiffuse(normal,l,v,.85)/max(.001,max(dot(normal,l),0.));
 }
 if(uFamily==6){
   m.color=mix(m.color,uMineralTint,terrain.a*.5);
   m.emission+=pdEvaluateSpectralMetallicAccent(uMineralTint,max(dot(normal,v),0.),terrain.a,uCosmicEnv.z)*smoothstep(-.1,.3,dot(n,l));
 }
 #endif
#ifdef PD_COSMIC_PACK_V1
 PdSharedSurfaceFrame sf=pdBuildSharedSurfaceFrame(n,normal,l,v,terrain);
 if(sf.solidMask>0.01){normal=normalize(mix(normal,n,sf.solidMask));m.roughness=mix(m.roughness,0.8,sf.solidMask);}
 if(pdForegroundWeight()>0.01)m.emission=pdSoftLimitOledEmissive(m.emission);
 #endif
 vec3 color=shadeWorld(m,normal,l,v,visibility,clamp(uSunColor,vec3(0.),vec3(2.))*uSunIntensity, dot(n,l));
 #ifdef PD_COSMIC_PACK_V1
 vec3 pdBaseColor=color;
 color=pdCosmicTerrain(sf,color);
 color=pdCosmicLiquid(sf,color,(uFamily==0||uFamily==1)?terrain.g*(1.0-terrain.b):0.0);
 // #72 terrain-gated visual foundation; no geometric displacement.
 color=pdCosmicOpaque(sf,color,vec3(0.32,0.29,0.25)*(0.08+0.92*sf.light),sf.solidMask);
 color=pdCosmicGas(sf,color);
 if(any(isnan(color))||any(isinf(color)))color=pdBaseColor;
 color=max(color,pdBaseColor*0.25);

 #endif
 if(uFamily==0||uFamily==1){
 float a=uTime*(.015+.008*cos(n.y*6.));
 vec3 q=rotateAtmosphere(n,a);
 float cloud=smoothstep(.48,.82,textureCube(uClimate,q).b);
 if(uShadowQuality>.5){
  vec3 center=rotateAtmosphere(uStormCenter,uTime*.009);
  vec4 localTerrain=textureCube(uTerrain,center),localClimate=textureCube(uClimate,center);
  float stormActivity=smoothstep(.65,.95,localTerrain.g)*smoothstep(.45,.7,localClimate.r)*(1.-localTerrain.b);
  cloud=max(cloud,worldStorm(n,center,uAudB.z,.24)*stormActivity*.88);
 }
 color*=worldCloudShadow(uClimate,q,l,.7);
 color=mix(color,vec3(.85)*(.08+.92*max(dot(n,l),0.)),cloud*(.55+.06*mid));
 }
 // Atmosphère : limbe +8 % sur les médiums, teinte à peine plus chaude sur les voix.
 color+=worldAtmosphere(n,v,l,uAtmosphereTint,uAtmosphereDensity)*(1.+.08*mid)*vec3(1.+.05*mid,1.,1.-.04*mid);
 #ifdef PD_ATMOSPHERE
 color+=pdComputeAtmosphereScatter(n,v,l,uArtTint,uArt.x,uCosmicEnv.z);
 if(uFamily<=1) color=mix(color,vec3(.76,.77,.79)*(.08+.65*max(dot(l,n),0.)),clouds.x*.14);
 #endif
 color=color/(1.+color);
 gl_FragColor=vec4(pow(max(color,vec3(0.)),vec3(1.0/2.2)),1.0);
}
