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
#ifdef PD_FAMILY
#define uFamily PD_FAMILY
#else
uniform int uFamily;
#endif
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
// Audio V10 (2 vec4, aucune texture) : uAudA=(basses, médiums, aigus, niveau) lissés 0..1 ; uAudB=(kick, phase des vagues, phase des cyclones, plafond de lumière). // Les phases sont accumulées côté CPU (jamais temps × vitesse). L'audio ne change JAMAIS le terrain : il ne module que lumière, normales d'eau, phases et nuages.
uniform vec4 uAudA;
uniform vec4 uAudB;
uniform vec3 uStormCenter;
// Rendu V10 (planet-look.mjs, Dot Visuels) : uLookA=(terminateur w, liseré en fraction du rayon, halo, éclats) ; // uLookB=(sous-surface Glacée, -, coucher de soleil, densité d'air) ; couleurs linéaires ; plancher de nuit déjà avant ACES.
uniform vec4 uLookA;
uniform vec4 uLookB;
uniform vec3 uAtmoLin;
uniform vec3 uSunsetLin;
uniform vec3 uNightPre;
// Pack cosmique V10.4 (atmo-layers.mjs) : atlas 2×2 du pack (unité 4). uAtmoM=(mode 0 éteint|1 nuages|2 gaz|3 spectral|4 volcan, couverture,
// voile, aurores) ; uAtmoP=(dérive s0, dérive s1, rotation du cyclone, -) ; uAtmoS=taille de chaque case (0 = vide) ; uAtmoT=répétitions (u,v) de s0 puis s1.
// Sans PD_PACK (V10 sans ?cosmic=1, ?cpackAtmo=0) : uAtmoM/uAtmoS constants nuls, code du pack replié à la compilation (coût V10.3).
// PD_FAMILY (mode pack) : uFamily constant, le code des autres familles disparaît à la compilation.
uniform sampler2D uAtmo;
uniform vec4 uAtmoP;
#ifdef PD_PACK
uniform vec4 uAtmoM;
uniform vec4 uAtmoS;
#else
#define uAtmoM vec4(0.)
#define uAtmoS vec4(0.)
#endif
uniform vec4 uAtmoT;
#ifdef PD106
// V10.6 Lot 1 (Dot Visuels, Dot Son & Com ; ?cpack106=0 : retour V10.5.0) : ombre portée des anneaux (planet-ring.mjs) sur la planète.
// uRingShadow=(normale du plan de l'anneau en repère objet, actif 0|1) ; uRingR=(rayon intérieur, extérieur) en rayons de planète.
uniform vec4 uRingShadow;
uniform vec2 uRingR;
// Même profil que l'anneau dessiné : bords adoucis et division de Cassini qui s'ouvre à mix(rIn, rOut, .58).
float bandMask(float r){float t=(r-uRingR.x)/max(uRingR.y-uRingR.x,.001);
 return smoothstep(0.,.06,t)*(1.-smoothstep(.9,1.,t))*(1.-.85*(smoothstep(.58,.61,t)*(1.-smoothstep(.64,.67,t))));}
// Rayon surface → soleil intersecté avec le plan de l'anneau (~10 ALU, aucune texture).
float ringShadow(vec3 n,vec3 l){if(uRingShadow.w<.5)return 1.;float dl=dot(l,uRingShadow.xyz);if(abs(dl)<.001)return 1.;
 float t=-dot(n,uRingShadow.xyz)/dl;if(t<=0.)return 1.;return 1.-.68*bandMask(length(n+l*t));}
// Musique plus expressive (lecture seule) : limbe sur les voix et le kick, veines de lave sur basses + kick ; voile selon le stade (uLookB.y).
#define RIM_AUD min(.14*mid+.08*kick,cap)
#define LAVA_AUD (.28*bass+.12*kick)
#define HAZE_K (evo<.25?1.12:evo>=.7?.85:1.)
#else
#define RIM_AUD .08*mid
#define LAVA_AUD .25*bass
#define HAZE_K 1.
#endif
#ifdef PD107
// V10.7 (Dot Visuels ; ?cpack107=0 : retour V10.6.0) : atlas de surface 128² sur l'unité 7 (surface-masks.mjs) :
// R strates, G canopée, B moraines, A récifs ; lu en triplanaire et seulement en variations douces (±10 %), jamais en motif.
uniform sampler2D uSurfMask;
#endif
vec2 atmoUV(vec3 q){return vec2(atan(q.z,q.x)*.15915494+.5,acos(clamp(q.y,-1.,1.))*.31830989);}
vec3 atmoAt(vec2 uv,float k,float sz){
 vec2 o=vec2(mod(k,2.),floor(k*.5))*.5;
 return texture2D(uAtmo,o+.5*sz*(vec2(1./256.)+fract(uv)*(1.-2./256.))).rgb;
}
// Couche s0 (et s1) en équirectangulaire répété ; fondu vers le rendu procédural aux pôles (pincement de la projection).
vec3 atmoS0(vec2 uv){return atmoAt(uv*uAtmoT.xy+vec2(uAtmoP.x,0.),0.,uAtmoS.x);}
vec3 atmoS1(vec2 uv){return atmoAt(uv*uAtmoT.zw+vec2(uAtmoP.y,0.),1.,uAtmoS.y);}
// Cyclone du pack (fx-v07 storm_*) : masque local projeté dans le plan tangent du centre, tourné par la phase CPU.
float atmoStorm(vec3 n,vec3 c,float radius){
 float f=dot(n,c);if(f<cos(radius)||uAtmoS.z<=0.)return 0.;
 vec3 t=normalize(cross(vec3(0.,1.,0.),c)),b=cross(c,t);vec2 p=vec2(dot(n,t),dot(n,b))/sin(radius);
 float cs=cos(uAtmoP.z),sn=sin(uAtmoP.z);p=vec2(cs*p.x-sn*p.y,sn*p.x+cs*p.y);
 return atmoAt(clamp(p*.5+.5,0.,1.),2.,uAtmoS.z).r*(1.-smoothstep(.75,1.,length(p)));
}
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
void main(){
 vec3 n=normalize(vDirection),l=normalize(uLight),v=normalize(uEye-n);
 float bass=uAudA.x,mid=uAudA.y,level=uAudA.w,kick=uAudB.x,cap=uAudB.w;
 // Lumières de ville : jusqu'à +20 % (basses + kick), la nuit seulement (le masque de nuit est déjà dans la ligne d'émission).
 float cityPulse=min(.12*bass+.08*kick,min(.2,cap));
#ifdef PD106
 float evo=clamp(uLookB.y,0.,1.);   // V10.6 : stade de la planète 0..5 → 0..1 (focused-host, fp.era / 5)
#endif
 vec4 terrain=textureCube(uTerrain,n),climate=textureCube(uClimate,n);
#ifdef PD107
 // Parallaxe tangentielle en 2 pas sur les reliefs (0,018 × (h − 0,5) × relief) : les crêtes gardent du volume jusqu'au centre du disque.
 if(uFamily!=5){vec3 vt=v-n*dot(n,v);float pk=.018*uRelief;vec3 p1=normalize(n+vt*pk*(terrain.r-.5));
  terrain=textureCube(uTerrain,normalize(n+vt*pk*(textureCube(uTerrain,p1).r-.5)));}
#endif
 // Gas bands move at different angular speeds according to latitude.
 if(uFamily==5){
  float drift=.018+.028*sin(n.y*12.);
  // V10.4 (Dot Son & Com) : avec le pack, les bandes glissent un peu plus vite quand la musique monte ; phase uAtmoP.w accumulée
  // côté CPU depuis le niveau (jamais remise à zéro : pas de saut), 0 sans pack.
  vec3 gq=rotateAtmosphere(n,uTime*drift+drift*uAtmoP.w);
  climate.b=textureCube(uClimate,gq).b;
  // V10.4 : bandes (s0) et motif (s1 : ovale, vortex, tempêtes) du pack ; la turbulence suit les médiums (lecture seule de l'audio).
  if(uAtmoM.x==2.&&uAtmoM.y>0.){vec2 uv=atmoUV(gq);vec3 bd=atmoS0(uv),mo=vec3(.5);if(uAtmoS.y>0.)mo=atmoS1(uv);
   float pw=1.-smoothstep(.93,.995,abs(gq.y));
   climate.b=clamp(climate.b+((bd.r-.5)*.3+(bd.g-.5)*.12+(mo.r-.5)*(.36+.1*mid)*uAtmoM.z)*pw,0.,1.);}
  if(uShadowQuality>.5)climate.b=mix(climate.b,.93,worldStorm(n,rotateAtmosphere(uStormCenter,uTime*.009),uAudB.z,.32)*.48);
 }
 WorldMaterial m=worldMaterial(uFamily,terrain,climate);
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
  // Perf V10 : seules les tuiles qui pèsent sont lues (3 lectures par tuile) ; poids < 1 % ignorés puis renormalisés : jusqu'à 9 lectures de moins par pixel.
 vec4 wk=w*step(vec4(.01),w);wk/=max(dot(wk,vec4(1.)),.0001);detail=vec3(0.);
 if(wk.x>0.)detail+=detailRGB(n,vec2(0.,0.))*wk.x;
 if(wk.y>0.)detail+=detailRGB(n,vec2(1.,0.))*wk.y;
 if(wk.z>0.)detail+=detailRGB(n,vec2(0.,1.))*wk.z;
 if(wk.w>0.)detail+=detailRGB(n,vec2(1.,1.))*wk.w;
 }else detail=detailRGB(n,vec2(0.));
 vec3 photo=pow(max(detail,vec3(.001)),vec3(2.2));
 m.color*=mix(vec3(1.),clamp(photo*2.4,vec3(.35),vec3(1.65)),clamp(uDetailStrength*mask,0.,1.));
 }
 // Earth-only channels: climate.a = river, terrain.a = city site.
 if(uFamily==0){
 m.color=mix(m.color,vec3(.018,.075,.095),climate.a*(1.-terrain.g)*.24);
 #ifdef PD106
 // Évolutions (Dot Visuels) : stades 0–1 sans lumière ; 2–3 premiers foyers sodium #ffb35a ; 4–5 réseau complet sodium + LED #dfe8ff. // Tout passe par m.emission, donc dans ce qui luit sans soleil (plafond #5B avant ACES, plus bas).
 float cityN=(1.-terrain.g)*(1.-smoothstep(-.15,.15,dot(n,l)))*(1.+cityPulse);
#ifdef PD108
 if(evo>=.7)m.emission+=mix(vec3(1.,.702,.353),vec3(.875,.910,1.),.35*smoothstep(.55,.9,terrain.a))*smoothstep(.35,.6,terrain.a)*terrain.a*terrain.a*.26*cityN;   // V10.8 : sodium #ffb35a / LED #dfe8ff
 else if(evo>=.25)m.emission+=vec3(1.,.702,.353)*smoothstep(.65,.8,terrain.a)*.20*cityN;
 if(evo>=.25){vec3 t1=normalize(cross(abs(n.x)>abs(n.y)&&abs(n.x)>abs(n.z)?vec3(0.,1.,0.):vec3(1.,0.,0.),n)),t2=cross(n,t1);float e=2.5*uTexel,halo=max(0.,(textureCube(uTerrain,normalize(n+t1*e)).a+textureCube(uTerrain,normalize(n-t1*e)).a+textureCube(uTerrain,normalize(n+t2*e)).a+textureCube(uTerrain,normalize(n-t2*e)).a)*.25-.3)*cityN,grain=dot(texture2D(uDetail,vec2(atan(n.z,n.x)*.15915494+.5,acos(clamp(n.y,-1.,1.))*.31830989)*3.).rgb,vec3(.3333));m.emission=m.emission*(.90+.20*grain)+vec3(1.,.702,.353)*halo*.06*cityN;}   // halo doux (4 voisins) + grain de toits
#else
 if(evo>=.7)m.emission+=mix(vec3(1.,.45,.10),vec3(.74,.81,1.),.35*smoothstep(.55,.9,terrain.a))*smoothstep(.35,.6,terrain.a)*terrain.a*terrain.a*.26*cityN;
 else if(evo>=.25)m.emission+=vec3(1.,.45,.10)*smoothstep(.65,.8,terrain.a)*.20*cityN;
#endif
 if(evo>=.25)m.color*=mix(vec3(1.),vec3(.97,1.10,.96),(1.-terrain.g)*(1.-terrain.b)*smoothstep(.3,.7,climate.g));   // végétation +10 %
 #else
 m.emission+=vec3(1.,.56,.19)*pow(terrain.a,3.)*.22*(1.+cityPulse)*(1.-terrain.g)*(1.-smoothstep(-.15,.15,dot(n,l)));
 #endif
 }
 #ifdef PD107
 // Neiges éternelles sur les hauts sommets (Terre, Océanique, Glacée), éclairées par le soleil ; Volcanique : crêtes de caldeira
 // plus claires et cratères plus sombres (couleur éclairée seulement, rien ne luit : plafond #5B inchangé).
 if(uFamily==0||uFamily==1||uFamily==4){float snow=smoothstep(.74,.92,terrain.r)*(1.-terrain.g);
  m.color=mix(m.color,vec3(.80,.85,.90),snow*.9);m.roughness=mix(m.roughness,.55,snow);}
 if(uFamily==3){float rim=smoothstep(.76,.84,terrain.r)*(1.-smoothstep(.88,.96,terrain.r));
  m.color=mix(m.color,m.color*1.9+vec3(.035,.026,.02),rim*.7)*(1.-.45*smoothstep(.9,.98,terrain.r));}
 #endif
 vec3 normal=n;
#ifdef PD106
 // V10.6 (Dot Visuels) : sommets piqués ×1,85 sur montagnes et volcans sans bruiter les plaines ; caldeiras creusées sur Volcanique.
 float rk=uRelief*(1.+.85*smoothstep(.55,.92,terrain.r));if(uFamily==3)rk*=1.-.35*smoothstep(.72,.95,terrain.r);
 if(uFamily!=5)normal=worldReliefNormal(uTerrain,n,rk*(1.-terrain.g),uTexel);
#else
 if(uFamily!=5)normal=worldReliefNormal(uTerrain,n,uRelief*(1.-terrain.g),uTexel);
#endif
 // Perf V10 : micro-relief (9 lectures) seulement là où il se voit : pas sur l'eau ni la glace, et fondu quand son motif devient plus petit
 // qu'un pixel (empreinte du pixel sur la sphère, fwidth), où il ne donnait que du scintillement.
 if(uFamily!=5&&uMicroStrength>0.){float land=(uFamily==0||uFamily==1)?(1.-terrain.g)*(1.-terrain.b):1.;
#if __VERSION__ >= 300 || defined(PD_STANDARD_DERIVATIVES)
  float foot=length(fwidth(vDirection));
#else
  float foot=0.; // WebGL 1 sans dérivées : conserver le relief à sa force d'origine.
#endif
  float ms=uMicroStrength*land*microConfidence*(1.-smoothstep(.0025,.007,foot));
  if(ms>.004)normal=microRelief(n,normal,microTile,ms);}
#ifdef PD107
 // Atlas de surface (palier 2) : strates sur les pentes raides, grain de canopée sur les forêts, moraines au pied des montagnes.
 vec4 sm=vec4(.5);
 if(uFamily!=5&&uShadowQuality>.5){vec3 w3=pow(abs(n),vec3(4.));w3/=max(dot(w3,vec3(1.)),.0001);
  sm=texture2D(uSurfMask,n.yz*3.1+.13)*w3.x+texture2D(uSurfMask,n.xz*3.1+.37)*w3.y+texture2D(uSurfMask,n.xy*3.1+.71)*w3.z;
  float sl=(uFamily==0||uFamily==1)?(1.-terrain.g)*(1.-terrain.b):1.,slope=smoothstep(.015,.12,1.-dot(normal,n));
  float forest=uFamily==0?smoothstep(.45,.75,climate.g)*(1.-smoothstep(.62,.8,terrain.r)):0.,foot=smoothstep(.56,.66,terrain.r)*(1.-smoothstep(.70,.82,terrain.r));
  m.color*=1.+sl*(.20*(sm.r-.5)*slope+.16*(sm.g-.5)*forest+.20*(sm.b-.5)*foot);}
#endif
 if(uFamily==0||uFamily==1){
  float openWater=terrain.g*(1.-terrain.b);
  normal=normalize(mix(normal,worldOceanNormal(n,uAudB.y,bass,level),openWater));
  m.roughness=mix(m.roughness,.12+.07*clamp(level,0.,1.),openWater);
  // V10.5 (Dot Visuels) : récifs côtiers procéduraux (palier 2, pack seulement) : turquoise léger, éclairé par le soleil, sur la bande peu profonde.
  if(uAtmoM.x==1.&&uShadowQuality>.5){float reef=openWater*smoothstep(.35,.52,terrain.r)*(.65+.35*sin(dot(n,vec3(91.,57.,73.))+3.*sin(dot(n,vec3(23.,41.,17.)))));
#ifdef PD106
  if(evo>=.25)reef*=1.1;
#endif
#ifdef PD107
  reef*=.8+.4*sm.a;   // récifs modulés par le masque reef du pack
#endif
  m.color+=vec3(.04,.22,.28)*.35*max(reef,0.);}
 }
 if(uFamily==3){
  // Existing lava mask is stable; slow thermal pulses affect light only.
  float pulse=.86+.14*sin(uTime*.7+dot(n,vec3(12.,19.,7.)));
  // Lave : +18 % sur les basses et une chaleur qui retombe après le kick (au plus +25 %, +20 % en « réduire les animations »).
  m.emission*=pulse*min(1.+.18*bass+.07*kick,1.+cap);
  // V10.4 : veines de lave du pack (fx-v07 lava_*) : les coulées cuites prennent une structure de fissures, et des fissures
  // faibles luisent sur la roche sombre (tout reste sous le plafond #5B de ce qui luit sans soleil).
  if(uAtmoM.x==4.&&uAtmoM.y>0.){vec3 lv=atmoS0(atmoUV(n));float vein=max(lv.r,lv.b);
   m.emission=m.emission*(.45+1.1*vein)+vec3(1.,.2,.02)*vein*vein*.16*(1.-terrain.r)*min(1.+LAVA_AUD,1.+cap);
   m.color*=1.-.35*vein*(1.-terrain.r);
   // Cendres (dust_01) : panaches gris qui dérivent, éteignent un peu la lave dessous.
   if(uAtmoS.y>0.){float ash=smoothstep(.55,.95,atmoS1(atmoUV(n)).r)*.4*uAtmoM.z;m.color=mix(m.color,vec3(.09,.085,.08),ash);m.emission*=1.-.5*ash;}
#ifdef PD107
   // V10.7 : panaches d'éruption (fx-v07 eruption_*, case s2) sur les cônes les plus hauts ; émission, donc sous le plafond #5B.
   if(uAtmoS.z>0.){float cone=smoothstep(.76,.95,terrain.r);if(cone>0.){vec3 er=atmoAt(fract(atmoUV(n)*vec2(18.,9.)),2.,uAtmoS.z);
    m.emission+=vec3(1.,.38,.08)*max(er.r,er.b)*cone*.22*min(1.+LAVA_AUD,1.+cap);}}
#endif
   }
 }
 // V10.4 (Dot Son & Com) : avec le pack, chaque monde écoute sa part : Spectrale les aigus, Tellurique et géante rien de plus (la géante
 // accélère ses bandes) ; sans pack, gain commun de la V10.3.
 if(uFamily!=0&&uFamily!=3){float lg=clamp(level,0.,1.);if(uAtmoM.x>0.)lg=uFamily==6?clamp(uAudA.z,0.,1.):(uFamily==2||uFamily==5)?0.:lg;m.emission*=1.+min(.08*lg,cap);}
 // V10.4 : voiles spectraux du pack (spectral_* : B = masque d'émission) côté nuit, brume (s1) très légère côté jour.
 if(uAtmoM.x==3.&&uAtmoM.y>0.){vec2 uv=atmoUV(n);vec3 sp=atmoS0(uv),hz=vec3(0.);if(uAtmoS.y>0.)hz=atmoS1(uv);
  m.emission+=uAtmoLin*(sp.b*1.6+sp.r*.18+hz.r*.12*uAtmoM.z)*(1.+min(.25*mid+.1*uAudA.z,cap));
  m.color=mix(m.color,uAtmoLin,clamp(hz.r*.18*uAtmoM.z,0.,.25));}
 float visibility=1.;
 if(uFamily!=5 && uShadowQuality>0.){
  float land=(uFamily==0||uFamily==1)?1.-terrain.g:1.;
  float shadow=uShadowQuality>.5?worldTerrainShadow(uTerrain,n,l,terrain.r,uRelief,uTexel):worldTerrainShadowLite(uTerrain,n,l,terrain.r,uRelief,uTexel);
  visibility=mix(1.,shadow,land);
 }
 float nlg=dot(n,l),dayW=smoothstep(-uLookA.x-.06,uLookA.x+.06,nlg);
#ifdef PD107
 // Occlusion des vallées : fonds plus sombres, sommets légèrement plus lumineux (relief lisible même sous le soleil de midi).
 if(uFamily!=5){float al=(uFamily==0||uFamily==1)?1.-terrain.g:1.;visibility*=mix(1.,mix(.76,1.08,smoothstep(.25,.85,terrain.r)),al);}
#endif
#ifdef PD106
 visibility*=ringShadow(n,l);   // anneaux → planète (V10.5 ne projetait que la planète sur l'anneau)
#endif
 vec3 color=shadeWorldPBR(m,normal,l,v,visibility,clamp(uSunColor,vec3(0.),vec3(2.))*uSunIntensity,nlg,uLookA.x,uLookA.w);
#ifdef PD106
 // Rebond de l'air dans les ombres (côté jour seulement : ombres bleutées, pas grises) ; crépuscule le long du terminateur
 // (nuages plus bas, reflet solaire orangé sur l'eau) ; stades 0–1 : voile poussiéreux +12 %. Tout est éclairé par le soleil.
 color+=uAtmoLin*.04*(1.-visibility)*dayW*uLookB.w*uSunIntensity;
 float tw=smoothstep(-.06,.18,nlg)*(1.-smoothstep(.18,.42,nlg));
 if((uFamily==0||uFamily==1)&&tw>0.){float ow=terrain.g*(1.-terrain.b);color+=uSunsetLin*pow(max(dot(reflect(-l,normal),v),0.),48.)*ow*tw*uLookB.z*.35*visibility*uSunIntensity;}
 if(evo<.25)color=mix(color,vec3(dot(color,vec3(.3,.5,.2)))*vec3(1.06,1.,.86),.12*dayW);
#endif
 // Glacée : la lumière traverse la glace juste après le terminateur (bande bleue, #3a6f9a × 0,3).
 if(uLookB.x>0.)color+=uLookB.x*vec3(.042,.155,.32)*smoothstep(-.18,0.,nlg)*(1.-smoothstep(0.,.2,nlg))*uSunIntensity*(1.+(uAtmoM.x>0.?min(.15*uAudA.z,cap):0.));   // V10.4 (Dot Son & Com) : scintille sur les aigus
 // Ce qui luit sans soleil (ambiance, côté nuit, base du halo, lave, villes, lueur spectrale) : plafonné à #5B après ACES (voir plus bas).
 // Décision de Guillaume (04/12) : la lave et les villes émettent sans soleil, elles suivent le même plafond.
 vec3 unlit=m.color*(.025+.035*m.metal)+m.color*.05*(1.-dayW)+m.emission;
 // V10.4 : nuages du pack (cloud_*) : s0 sculpte la couverture procédurale (Terre, Océanique) ou forme seule une couche fine
 // (Glacée, Tellurique) ; s1 = cirrus, brouillard ou sable, qui glisse plus vite ; cyclone = spirale fx-v07 (palier 2).
 bool packCl=uAtmoM.x==1.&&(uAtmoM.y>0.||uAtmoM.z>0.),wet=uFamily==0||uFamily==1;
 if(wet||packCl){
 float a=uTime*(.015+.008*cos(n.y*6.));
 vec3 q=rotateAtmosphere(n,a);
 float base=0.;if(wet)base=textureCube(uClimate,q).b;
 float cloud=smoothstep(.48,.82,base),cir=0.;
 if(packCl){vec2 uv=atmoUV(q);float pw=1.-smoothstep(.9,.985,abs(q.y));
  vec3 c0=vec3(.5),c1=vec3(0.);if(uAtmoS.x>0.)c0=atmoS0(uv);if(uAtmoS.y>0.)c1=atmoS1(uv);
  cloud=wet?mix(cloud,smoothstep(.48,.82,base+((c0.r-.5)*.16+(c0.g-.5)*.08)*uAtmoM.y),pw):smoothstep(.72,.98,c0.r)*(.7+.3*c0.g)*.4*uAtmoM.y*pw;
  cir=smoothstep(.62,.97,c1.r)*(.08+.06*c1.g)*uAtmoM.z*pw;
  // V10.5 (Dot Visuels) : ombre des nuages du pack au sol (palier 2) : 2e lecture de s0 décalée de 0,012 vers le soleil (même atlas, unité 4), -16 % côté jour.
  if(uShadowQuality>.5&&uAtmoS.x>0.){vec3 c2=atmoS0(atmoUV(rotateAtmosphere(normalize(n+l*.012),a)));color*=1.-.16*smoothstep(.55,.9,c2.r)*uAtmoM.y*pw*dayW;}}
 if(wet&&uShadowQuality>.5){
  vec3 center=rotateAtmosphere(uStormCenter,uTime*.009);
  vec4 localTerrain=textureCube(uTerrain,center),localClimate=textureCube(uClimate,center);
  float stormActivity=smoothstep(.65,.95,localTerrain.g)*smoothstep(.45,.7,localClimate.r)*(1.-localTerrain.b);
  // Pas de ?: avec des appels (certains pilotes évaluent les deux côtés) : branche explicite.
  float sw=worldStorm(n,center,uAudB.z,.24);if(uAtmoS.z>0.)sw=max(atmoStorm(n,center,.24),sw*.5);
  cloud=max(cloud,sw*stormActivity*.88);
 }
 if(wet)color*=worldCloudShadow(uClimate,q,l,.7);
 cloud+=cir*(1.-cloud);
 float cl=cloud*(.55+.06*mid);
 vec3 cc=wet?vec3(.85):mix(vec3(.85),uAtmoLin,.5);   // V10.4 : voile teinté par l'air sur les mondes secs (sable de Tellurique)
#ifdef PD106
 cc=mix(cc,uSunsetLin,.45*uLookB.z*tw);
#endif
 color=mix(color,cc*.92*max(nlg,0.)*dayW*uSunIntensity,cl);unlit=mix(unlit,vec3(.068),cl);
 }
 // V10.4 : aurores (detail-masks-v09/aurora.png) en rideaux autour des pôles, côté nuit seulement, un peu plus vives sur les aigus
 // (V10.5, Dot Son & Com : uAudA.z, comme les aurores du ciel au sol) ; comptées dans ce qui luit sans soleil, donc sous le plafond #5B.
 if(uAtmoM.w>0.&&uAtmoS.w>0.){float lat=abs(n.y),band=smoothstep(.8,.87,lat)*(1.-smoothstep(.92,.975,lat));
  if(band>0.){float lon=atan(n.z,n.x)*.15915494;float cur=atmoAt(vec2(lon*6.+uAtmoP.y*4.,(lat-.8)*4.),3.,uAtmoS.w).r;
   unlit+=mix(vec3(.05,.9,.4),vec3(.55,.25,1.),smoothstep(.86,.95,lat))*.09*band*cur*cur*uAtmoM.w*(1.-dayW)*(1.+min(.28*uAudA.z,cap));}}
 // Atmosphère par diffusion (approximation analytique, sans passe) : liseré d'épaisseur réglée par type, éclairé par le soleil
 // au-delà du terminateur, diffusion vers l'avant quand on regarde le terminateur de côté, coucher de soleil orangé (Terre),
 // voile bleuté sur le disque côté jour. Limbe +8 % sur les médiums, teinte à peine plus chaude sur les voix.
 if(uLookB.w>0.){
 float t=clamp(1.-dot(n,v),0.,1.),rimF=pow(t,mix(5.,2.2,clamp(uLookA.y/.08,0.,1.)))*uLookB.w;
 float sunAt=smoothstep(-.25,.45,nlg),fwd=1.+.6*pow(1.-abs(dot(v,l)),3.);
 vec3 atmoC=mix(uAtmoLin,uSunsetLin,uLookB.z*(1.-smoothstep(0.,.35,abs(nlg)))*sunAt);
 color=mix(color,atmoC*sunAt*.9*uSunIntensity,clamp(uLookB.w*uLookA.y*4.*(.3+.7*rimF)*HAZE_K,0.,.35));
 color+=atmoC*rimF*sunAt*fwd*1.6*uSunIntensity*(1.+RIM_AUD)*vec3(1.+.05*mid,1.,1.-.04*mid);
 unlit+=atmoC*rimF*.045;
 }
 // Tonalité ACES ; la part sans soleil (plancher de nuit compris) est bornée à .075 avant ACES, soit ≤ #5B à l'écran.
 color=worldAces(color*.6+min(unlit*.6+uNightPre*(1.-dayW),vec3(.075)));
 // Tramage anti-bandes ±0,5/255 (Dot Visuels, V10.3) : bruit en gradient entrelacé, après ACES et gamma, invisible à l'œil
 gl_FragColor=vec4(pow(color,vec3(1./2.2))+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.,1.);
}
