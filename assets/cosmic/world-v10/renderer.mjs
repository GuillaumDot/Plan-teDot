import {isWebGL2,withSharedGL} from './gl-compat.mjs';
import {loadPlanetProgram} from './program.mjs?v=10.4.1';
import {uploadSphere,SPHERE_LODS} from './sphere.mjs';
import {uploadWorldMaps} from './gpu-maps.mjs';
import {ARCHETYPES,planetProfile} from './archetypes.mjs';
import {loadTerrainAlbedo,loadEarthDetailAtlas,loadTerrainHeight} from './terrain-texture.mjs';
import {assertTextureGL} from './texture-guard.mjs';
import {visualAudio} from './visual-audio.mjs';
import {createCityProgram,uploadCities} from './cities.mjs';
import {loadCityModels} from './static-glb.mjs';
import {uploadLandmarks} from './landmarks.mjs';
import {loadVegetationModels,uploadVegetation} from './vegetation.mjs';
import {livingPlacement,livingBatches,loadLivingModels,uploadLiving,uploadLivingAsync,createLivingProgram,prewarmLivingProgram,drawLiving,trafficPlacement,uploadTraffic,createTrafficProgram,drawTraffic} from './living-cities.mjs';
import {stormCenter} from './weather.mjs';
import {createParticleProgram} from './particles.mjs';
import {WAVE_PERIOD,STORM_PERIOD,particleBudget} from './full-potential.mjs';
import {planetLook} from './planet-look.mjs';
import {v106Flag,v107Flag,v108Flag} from './v106-flags.mjs';   // V10.6 Lot 1 : reliefs, ombres des anneaux, stades et musique (PD106) ; ?cpack106=0 : V10.5.0 à l'identique
import {createSurfaceMasks,SURFACE_UNIT} from './surface-masks.mjs';   // V10.7 : atlas de surface (unité 7)
// V10.7 (Dot Visuels) : amplitude du relief en volume par famille (fraction du rayon : earth, aquatic, rock, volcanic, ice, gas, spectral)
// et seuil bas de hauteur (Terre : plaines et villes à plat) ; ×(1 − smoothstep(0, .15, plongée)) : rien ne bouge au sol (P2–P4).
export const DISP_V107=Object.freeze([.068,.068,.085,.085,.068,0,.068]),DISP_LO=Object.freeze([.5,.36,.36,.36,.36,.36,.36]);
export const dispFor=(family,dive)=>{const a=DISP_V107[family]||0,d=Math.max(0,Math.min(1,(Number(dive)||0)/.15));return a*(1-d*d*(3-2*d));};
export const DIVE_CUT=1;   // 1 = sans éclats, 2 = + sans SSS Glacée, 3 = + sans atmosphère dans le shader (halo du compositeur gardé)
const families=Object.keys(ARCHETYPES);
const cullSave=[0,0,0],atmoSave=[null],surfSave=[null],ZERO4=new Float32Array(4),atmoSd=new Float32Array(4);   // V10.4 : en plongée (DIVE_CUT ≥ 1), calques s1 et aurores coupés   // Perf V10 : sauvegarde réutilisée (aucune allocation)
const tints=[[.18,.45,1],[.12,.65,1],[.45,.38,.3],[1,.25,.08],[.4,.7,1],[.9,.65,.4],[.5,.3,1]];
// Dedicated context or caller-managed GL state. No animation loop is created.
// V10.4 : pack=true (mode cosmique, ?cpackAtmo≠0) compile le code du pack (PD_PACK) et un programme par famille (PD_FAMILY,
// compilé à l'upload, jamais au rendu) ; sans pack, programme V10.3 inchangé en coût.
export async function createPlanetRenderer(gl,{pack=false}={}){
 if(gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)<4)throw new Error('Four fragment samplers required');
 const V6=pack&&v106Flag(),V7=V6&&v107Flag(),PK=pack?'#define PD_PACK 1\n'+(V6?'#define PD106 1\n':'')+(V7?'#define PD107 1\n':'')+(v108Flag()?'#define PD108 1\n':''):'',RELIEF=V7?.32:V6?.22:.12,p=await loadPlanetProgram(gl,{defines:PK}),meshes=new Map(),variants=new Map();let disposed=false,neutral=null,cityProgram=null,vao=null,livingProgram=null,livingBroken=false,trafficProgram=null,trafficBroken=false,particles=null,particlesBroken=false;const fallbackAudio=new Float32Array(8);let surf=null;
 try{
 if(isWebGL2(gl)){vao=gl.createVertexArray();if(!vao)throw Error('V10 VAO allocation failed');}
 const previous=gl.getParameter(gl.TEXTURE_BINDING_2D);
 try{neutral=gl.createTexture();if(!neutral)throw Error('Detail fallback allocation failed');gl.bindTexture(gl.TEXTURE_2D,neutral);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,128,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);assertTextureGL(gl,'Detail fallback');}finally{gl.bindTexture(gl.TEXTURE_2D,previous);}
 }catch(e){if(neutral)gl.deleteTexture(neutral);if(vao)gl.deleteVertexArray(vao);p.dispose();throw e;}
 if(V7&&isWebGL2(gl))try{surf=createSurfaceMasks(gl);}catch(e){surf=null;console.warn('[PlanèteDot V10.7] atlas de surface :',e?.message||e);}
 try{cityProgram=createCityProgram(gl);}catch(e){console.warn('City shader fallback:',e.message);}
 try{if(isWebGL2(gl)){livingProgram=createLivingProgram(gl);prewarmLivingProgram(gl,livingProgram);}}catch(e){livingBroken=true;console.warn('[PlanèteDot V10] living cities fallback:',e?.message||e);}
 const R={
 upload(world){if(disposed)throw new Error('Renderer disposed');const profile=planetProfile(world.type),maps=uploadWorldMaps(gl,world);let alive=true,revision=0,landmarkRevision=0,vegetationRevision=0,cityMesh=null;
 if(cityProgram)try{cityMesh=uploadCities(gl,world);}catch(e){console.warn('City mesh fallback:',e.message);}
 const family=families.indexOf(world.type);let prog=null;
 if(pack&&family>=0){prog=variants.get(family)||null;if(!prog&&!variants.has(family)){try{prog=p.variant(PK+'#define PD_FAMILY '+family+'\n');}catch(e){console.warn('[PlanèteDot V10.4] variante famille:',e?.message||e);}variants.set(family,prog);}}
 const planet={maps,profile,type:world.type,family,prog,size:world.size,stormCenter:stormCenter(world.type,world.seed??0),detail:null,heightDetail:null,audioEnergy:0,cityMesh,landmarks:null,vegetation:null,living:null,cities:(world.natural?.cities??[]).slice(0,16),livingTier:-1,livingInstances:null,traffic:null,trafficTier:-1,
 // V10fp interactions (?v10act=1) : trafic lumineux sur les routes, placé en CPU une fois par palier, sans téléchargement.
 ensureTraffic(tier){if(!alive||disposed||world.type!=='earth'||planet.trafficTier===tier)return planet.traffic;planet.trafficTier=tier;planet.traffic?.dispose();planet.traffic=uploadTraffic(gl,trafficPlacement(world,{tier}));return planet.traffic;},
 // V10fp villes procédurales : modèles chargés au premier gros plan seulement (palier ≥ 1), jamais au palier 0.
 async loadLiving(tier,{flow=true}={}){
  if(!alive||disposed||world.type!=='earth'||tier<1||planet.livingTier===tier)return false;
  planet.livingTier=tier;
  const instances=planet.livingInstances&&planet.livingInstances._tier===tier?planet.livingInstances:livingPlacement(world,{tier});
  instances._tier=tier;planet.livingInstances=instances;if(!instances.length)return false;
  const models=await loadLivingModels(livingBatches(instances),{tier});if(!alive||disposed||planet.livingTier!==tier)return false;
  const next=flow?await uploadLivingAsync(gl,instances,models):uploadLiving(gl,instances,models);if(!alive||disposed||planet.livingTier!==tier){next?.dispose();return false;}
  planet.living?.dispose();planet.living=next;return !!next;
 },
 async loadVegetation(options){
 if(!alive||disposed||world.type!=='earth'||!cityProgram||!world.natural?.vegetation?.length)return false;
 const id=++vegetationRevision,models=await loadVegetationModels(options);if(!alive||disposed||id!==vegetationRevision||options?.signal?.aborted)return false;
 const next=uploadVegetation(gl,world,models);planet.vegetation?.dispose();planet.vegetation=next;return !!next;
 },
 async loadLandmarks(options){
 if(!alive||disposed||world.type!=='earth'||!cityProgram)return false;
 const id=++landmarkRevision,model=await loadCityModels(options);if(!alive||disposed||id!==landmarkRevision||options?.signal?.aborted)return false;
 const next=uploadLandmarks(gl,world,model);planet.landmarks?.dispose();planet.landmarks=next;return !!next;
 },
 async loadDetail(biome,options){
 if(!alive||disposed)return false;
 const id=++revision;
 let asset;
 if(world.type==='earth'){
  try{asset=await loadEarthDetailAtlas(gl,options);}catch(e){if(options?.signal?.aborted||gl.isContextLost())throw e;asset=await loadTerrainAlbedo(gl,world.type,biome,options);}
 }else asset=await loadTerrainAlbedo(gl,world.type,biome,options);
 if(!alive||disposed||id!==revision){asset?.dispose();return false;}
 planet.detail?.dispose();planet.heightDetail?.dispose();planet.heightDetail=null;planet.detail=asset;
 if(asset){try{const height=await loadTerrainHeight(gl,world.type,biome,{...options,atlas:!!asset.atlas});if(!alive||disposed||id!==revision){height?.dispose();return false;}planet.heightDetail=height;}catch(e){if(!options?.signal?.aborted)console.warn('Height detail fallback:',e.message);}}
 return alive&&!disposed&&id===revision&&!!asset;
 },
 gpuBytes(){return (maps.bytes||0)+(planet.detail?.bytes||0)+(planet.heightDetail?.bytes||0)+(planet.pbr?.bytes||0)+(cityMesh?.bytes||0)+(planet.living?.bytes||0)+(planet.traffic?.bytes||0);},
 dispose(){if(!alive)return;alive=false;revision++;planet.detail?.dispose();planet.detail=null;planet.heightDetail?.dispose();planet.heightDetail=null;cityMesh?.dispose();planet.cityMesh=null;planet.landmarks?.dispose();planet.landmarks=null;planet.vegetation?.dispose();planet.vegetation=null;planet.living?.dispose();planet.living=null;planet.traffic?.dispose();planet.traffic=null;maps.dispose();}
 };return planet;},
 draw(planet,{mvp,eye=[0,0,3],light=[-.45,.35,.82],tier=2,time=0,audio=0,delta=1/60,detailStrength=.8,microStrength=.8,growth=1,sunIntensity=1,sunColor=[1,1,1],lod=2,fp=null,viewPx=480,cosmic=null}){
 if(disposed||gl.isContextLost())return;
 return withSharedGL(gl,vao,()=>{
 tier=Math.max(0,Math.min(3,Math.trunc(tier)||0));const sl=V7?3:tier;if(!meshes.has(sl))meshes.set(sl,uploadSphere(gl,...SPHERE_LODS[sl]));   // V10.7 : sphère 128×64 pour le relief en volume (~16 k triangles)
 const P=planet.prog||p,mesh=meshes.get(sl),u=P.uniforms;
 gl.useProgram(P.program);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vertex);gl.enableVertexAttribArray(P.position);gl.vertexAttribPointer(P.position,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.index);
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_CUBE_MAP,planet.maps.terrain);gl.uniform1i(u.uTerrain,0);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_CUBE_MAP,planet.maps.climate);gl.uniform1i(u.uClimate,1);
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,planet.detail?.texture??neutral);gl.uniform1i(u.uDetail,2);gl.uniform1f(u.uDetailAtlas,planet.detail?.atlas?1:0);gl.uniform1f(u.uDetailInset,planet.detail?.atlas?0.5/planet.detail.width:0);gl.uniform1f(u.uDetailStrength,planet.detail?Math.max(0,Math.min(1,Number(detailStrength)||0)):0);
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,planet.heightDetail?.texture??neutral);gl.uniform1i(u.uHeight,3);gl.uniform1f(u.uMicroStrength,planet.heightDetail?(tier===0?.25:tier===1?.65:1)*Math.max(0,Math.min(1,Number(microStrength)||0))*Math.max(0,Math.min(1,Number(detailStrength)||0)):0);
 // V10.7 : relief en volume (uDisp, figé en plongée) et atlas de surface sur l'unité 7 (texture de l'unité remise après le dessin).
 const disp=V7?dispFor(planet.family,cosmic&&cosmic.active?cosmic.dive:0):0;if(fp)fp.relief107=disp>0?1:0;
 if(V7){gl.uniform2f(u.uDisp,disp,DISP_LO[planet.family]??.36);gl.uniform1i(u.uSurfMask,SURFACE_UNIT);gl.activeTexture(gl.TEXTURE7);surfSave[0]=gl.getParameter(gl.TEXTURE_BINDING_2D);gl.bindTexture(gl.TEXTURE_2D,surf?.texture??neutral);gl.activeTexture(gl.TEXTURE3);}
 gl.uniformMatrix4fv(u.uMVP,false,mvp);gl.uniform3fv(u.uEye,eye);gl.uniform3fv(u.uLight,light);gl.uniform1f(u.uSunIntensity,Math.max(0,Math.min(3,Number.isFinite(sunIntensity)?sunIntensity:1)));gl.uniform3fv(u.uSunColor,sunColor?.length===3&&Array.from(sunColor).every(Number.isFinite)?sunColor:[1,1,1]);gl.uniform1i(u.uFamily,planet.family);gl.uniform3fv(u.uAtmosphereTint,tints[planet.family]);gl.uniform1f(u.uAtmosphereDensity,planet.profile.base.atmosphere);gl.uniform1f(u.uRelief,planet.profile.base.relief*RELIEF);gl.uniform1f(u.uShadowQuality,tier>=2?1:.35);gl.uniform3fv(u.uStormCenter,planet.stormCenter);gl.uniform1f(u.uTexel,2/planet.size);gl.uniform1f(u.uTime,Number.isFinite(time)?time:0);planet.audioEnergy=visualAudio(planet.audioEnergy,audio,delta);
 // Audio V10 : paquet complet de l'hôte (2 vec4) ; sans paquet (anciens appelants), seul le niveau global existe et les phases suivent le temps.
 const au=fp?.aud?.u??(fallbackAudio[3]=planet.audioEnergy,fallbackAudio[5]=(Number.isFinite(time)?time:0)%WAVE_PERIOD,fallbackAudio[6]=(Number.isFinite(time)?time:0)%STORM_PERIOD,fallbackAudio[7]=1,fallbackAudio);
 gl.uniform4f(u.uAudA,au[0],au[1],au[2],au[3]);gl.uniform4f(u.uAudB,au[4],au[5],au[6],au[7]);
 // Rendu V10 (réalisme) : réglages du type de planète (planet-look.mjs) ; éclats seulement au palier 2.
 const lk=fp?.look||planetLook(-1,planet.family);const dv=cosmic&&cosmic.active&&cosmic.dive>.001?DIVE_CUT:0;   // budget de la plongée : coupes dans l'ordre Dot Visuels (éclats, SSS Glacée, halo)
 gl.uniform4f(u.uLookA,lk.w,lk.rim,lk.halo,tier>=2&&dv<1?lk.flare:0);gl.uniform4f(u.uLookB,dv<2?lk.sss:0,V6?Math.max(0,Math.min(1,(fp?.era??5)/5)):0,lk.sunsetK,dv<3?lk.density:0);
 // V10.6 : ombre des anneaux (fp.ring rempli par focused-host avant la composition, Float32Array(6) réutilisé) ; uLookB.y = stade / 5.
 if(V6){const rg=fp?.ring;if(rg&&rg[3]>.5){gl.uniform4f(u.uRingShadow,rg[0],rg[1],rg[2],1);gl.uniform2f(u.uRingR,rg[4],rg[5]);}else gl.uniform4fv(u.uRingShadow,ZERO4);}gl.uniform3fv(u.uAtmoLin,lk.atmoLin);gl.uniform3fv(u.uSunsetLin,lk.sunsetLin);gl.uniform3fv(u.uNightPre,lk.nightPre);
 // Pack cosmique V10.4 (atmo-layers.mjs, ?cpack=0 : retour) : atlas du pack sur l'unité 4, remise de l'unité après le dessin ; sans pack, mode 0.
 const at=fp?.atmo?.texture?fp.atmo:null;gl.uniform1i(u.uAtmo,4);gl.uniform4fv(u.uAtmoM,at?at.M:ZERO4);
 if(at){gl.uniform4fv(u.uAtmoP,at.P);if(dv>=1){atmoSd[0]=at.S[0];atmoSd[1]=0;atmoSd[2]=at.S[2];atmoSd[3]=0;}gl.uniform4fv(u.uAtmoS,dv>=1?atmoSd:at.S);gl.uniform4fv(u.uAtmoT,at.T);gl.activeTexture(gl.TEXTURE4);atmoSave[0]=gl.getParameter(gl.TEXTURE_BINDING_2D);gl.bindTexture(gl.TEXTURE_2D,at.texture);gl.activeTexture(gl.TEXTURE3);}
 // Perf V10 : faces arrière de la sphère écartées en vue orbitale (projection orthographique de l'hôte) : le shader de surface,
 // le plus coûteux de l'image, n'est plus exécuté pour l'hémisphère caché. Sens déduit du déterminant de la matrice ; en plongée
 // (caméra du pack cosmique) rien ne change. Mode et sens de l'hôte remis ensuite.
 const ortho=mvp[3]===0&&mvp[7]===0&&mvp[11]===0&&mvp[15]===1&&!(cosmic&&cosmic.active);
 if(ortho){const m=mvp,det=m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5]);cullSave[0]=gl.getParameter(gl.CULL_FACE_MODE);cullSave[1]=gl.getParameter(gl.FRONT_FACE);cullSave[2]=gl.isEnabled(gl.CULL_FACE)?1:0;
  gl.frontFace(det<0?gl.CCW:gl.CW);gl.cullFace(gl.BACK);gl.enable(gl.CULL_FACE);}
 gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
 if(V7){gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,surfSave[0]);surfSave[0]=null;gl.activeTexture(gl.TEXTURE3);}
 if(at){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,atmoSave[0]);atmoSave[0]=null;gl.activeTexture(gl.TEXTURE3);}
 if(ortho){gl.cullFace(cullSave[0]);gl.frontFace(cullSave[1]);if(!cullSave[2])gl.disable(gl.CULL_FACE);}
 const geometry=lod>=2;   // V10fp : sous 256 px à l'écran, les villes ne sont que des lumières dans la carte
 const reveal=fp?.reveal==null?1:fp.reveal,shown=geometry&&reveal>0;
 if(shown&&tier>=1&&planet.cityMesh&&cityProgram)cityProgram.draw(planet.cityMesh,mvp,light,growth*reveal);
 if(shown&&tier>=2&&growth>=1&&planet.landmarks&&cityProgram&&reveal>.15)cityProgram.draw(planet.landmarks,mvp,light,1,0,0,eye);
 if(shown&&tier>=2&&planet.vegetation&&cityProgram&&reveal>.15)cityProgram.draw(planet.vegetation,mvp,light,1,time,fp?.reduced?0:.65+.35*planet.audioEnergy,eye);
 if(fp?.living&&tier>=1&&planet.type==='earth'&&!livingBroken){
  if(planet.livingTier!==tier)void planet.loadLiving(tier,{flow:fp.flow!==false}).catch(e=>{console.warn('[PlanèteDot V10] living cities fallback:',e?.message||e);});
  if(shown&&planet.living){try{livingProgram??=createLivingProgram(gl);fp.draws=drawLiving(gl,livingProgram,planet.living,{mvp,eye,light,time,era:fp.era??5,growth:fp.growth??1,motion:fp.motion??1,wind:fp.wind??0,gain:fp.gain??1,focusCity:fp.focusCity??-1,focus:fp.focus??0,pop:fp.pop??0,reveal});}
  catch(e){livingBroken=true;console.warn('[PlanèteDot V10] living cities disabled:',e?.message||e);}}
 }
 if(fp?.traffic&&tier>=1&&planet.type==='earth'&&!trafficBroken){
  // V10fp interactions : préchauffage du programme et du tampon dès la vue lointaine (comme loadLiving), dessin seulement une fois la géométrie visible.
  try{if(!trafficProgram)trafficProgram=createTrafficProgram(gl);const mesh=planet.ensureTraffic(tier);if(shown&&mesh)fp.trafficDraws=drawTraffic(gl,trafficProgram,mesh,{mvp,eye,light,time,motion:fp.motion??1,era:fp.era??5,growth:fp.growth??1,focusCity:fp.focusCity??-1,focus:fp.focus??0,bass:V6?au[0]:0,kick:V6&&!fp.reduced?au[4]:0});}
  catch(e){trafficBroken=true;console.warn('[PlanèteDot V10] traffic disabled:',e?.message||e);}
 }
 // Particules : palier 1 = 128 sans réaction au son ; palier 2+ = réaction aux aigus et gerbe sur grosse caisse forte ; palier 0 = rien. Un seul appel POINTS.
 if(geometry&&tier>=1&&fp?.part&&!fp.reduced&&!particlesBroken){
  try{particles??=createParticleProgram(gl)||false;
   if(particles){const pb=particleBudget(tier),reactive=pb.audio&&fp.partAudio!==false,A=fp.aud;
    fp.draws=(fp.draws||0)+particles.draw({mvp,light,time:Number.isFinite(time)?time:0,count:pb.count,px:Math.max(.8,Math.min(2.2,viewPx/520)),reactive,high:reactive?au[2]:0,burstAge:reactive&&A?A.burstAge:9,burstSeed:A?.burstSeed??0,bass:V6&&reactive?au[0]:0,tint:tints[planet.family],family:planet.family});
    if(vao)gl.bindVertexArray(vao);}}
  catch(e){particlesBroken=true;console.warn('[PlanèteDot V10] particles disabled:',e?.message||e);}}
 });
 },
 // V10.4.1 : préchauffage pendant l'écran de chargement. Compile en parallèle (variantAsync) les programmes de toutes les familles,
 // crée les 4 sphères et les programmes de particules, puis dessine une fois chaque variante dans un framebuffer 4×4 (finalisation
 // du pipeline par le pilote) : aucun upload, compilation ni lien de shader ne reste à faire au premier gros plan. État GL rendu intact.
 async prewarm(){
  if(disposed||gl.isContextLost())return {variants:0,draws:0};
  const ids=[];if(pack)for(let i=0;i<families.length;i++)if(!variants.has(i))ids.push(i);let compiled=0,draws=0;
  const mk=i=>p.variantAsync(PK+'#define PD_FAMILY '+i+'\n').then(v=>{if(disposed||variants.has(i))v.dispose();else{variants.set(i,v);compiled++;}},e=>{console.warn('[PlanèteDot V10.4.1] préchauffage famille '+i+':',e?.message||e);});
  if(gl.getExtension('KHR_parallel_shader_compile'))await Promise.all(ids.map(mk));else for(const i of ids)await mk(i);
  if(!particlesBroken)try{withSharedGL(gl,vao,()=>{particles??=createParticleProgram(gl)||false;});}catch(e){particlesBroken=true;}
  if(disposed||gl.isContextLost()||!isWebGL2(gl))return {variants:compiled,draws};
  const sv={fb:gl.getParameter(gl.FRAMEBUFFER_BINDING),vp:gl.getParameter(gl.VIEWPORT),sc:gl.isEnabled(gl.SCISSOR_TEST),t2:gl.getParameter(gl.TEXTURE_BINDING_2D),tc:gl.getParameter(gl.TEXTURE_BINDING_CUBE_MAP)};
  const fb=gl.createFramebuffer(),tx=gl.createTexture(),cube=gl.createTexture(),one=new Uint8Array([128,128,128,255]),id=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  try{
   gl.bindTexture(gl.TEXTURE_CUBE_MAP,cube);for(let f=0;f<6;f++)gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+f,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,one);gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.bindTexture(gl.TEXTURE_2D,tx);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,4,4,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tx,0);gl.viewport(0,0,4,4);gl.disable(gl.SCISSOR_TEST);
   const fake=i=>({maps:{terrain:cube,climate:cube},profile:planetProfile(families[i]),type:families[i],family:i,prog:variants.get(i)||null,size:64,stormCenter:new Float32Array(3),detail:null,heightDetail:null,audioEnergy:0,cityMesh:null,landmarks:null,vegetation:null,living:null});
   for(let i=0;i<families.length;i++){
    try{if(i===0)for(const tr of [0,1,3])R.draw(fake(0),{mvp:id,tier:tr});R.draw(fake(i),{mvp:id,tier:2});gl.finish();draws++;}catch(e){console.warn('[PlanèteDot V10.4.1] dessin de chauffe:',e?.message||e);}
    await new Promise(r=>setTimeout(r,0));if(disposed||gl.isContextLost())break;
   }
  }finally{
   gl.bindFramebuffer(gl.FRAMEBUFFER,sv.fb);gl.viewport(sv.vp[0],sv.vp[1],sv.vp[2],sv.vp[3]);if(sv.sc)gl.enable(gl.SCISSOR_TEST);
   gl.bindTexture(gl.TEXTURE_2D,sv.t2);gl.bindTexture(gl.TEXTURE_CUBE_MAP,sv.tc);gl.deleteFramebuffer(fb);gl.deleteTexture(tx);gl.deleteTexture(cube);
  }
  return {variants:compiled,draws};
 },
 dispose(){if(!disposed){disposed=true;for(const mesh of meshes.values())mesh.dispose();meshes.clear();gl.deleteTexture(neutral);if(vao)gl.deleteVertexArray(vao);cityProgram?.dispose();livingProgram?.dispose();trafficProgram?.dispose();particles?.dispose();surf?.dispose();for(const v of variants.values())v?.dispose();variants.clear();p.dispose();}}
 };return R;
}
// Uploaded planets are caller-owned and must be disposed separately.
