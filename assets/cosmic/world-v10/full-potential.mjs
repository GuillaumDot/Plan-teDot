// V10 « plein potentiel » : helpers purs, sans DOM, sans RAF, sans moteur audio.
// Chaque levier a son drapeau (?v10pal=0, ?v10pbr=0, ?v10aud=0, ?v10part=0, ?v10city=0, ?v10lod=0) ; tous actifs seulement sous ?world10=1.
export const FP_VERSION=1;
export const FP_FLAGS=Object.freeze(['pal','pbr','aud','city','lod','smooth','win','flow','part']);
// Leviers encore en ébauche : éteints même sous ?world10=1, à allumer un par un (?v10act=1).
export const FP_OPT_IN=Object.freeze(['act']);
export function fpFlags(search=''){
 const q=new URLSearchParams(search||'');
 return Object.freeze(Object.fromEntries([...FP_FLAGS.map(k=>[k,q.get('v10'+k)!=='0']),...FP_OPT_IN.map(k=>[k,q.get('v10'+k)==='1']),...Object.entries(cosmicProfileFlags(search))]));
}
// Paliers : l'appli en a 3 (0..2), V10 en a 4 (0..3). Mobile 2 -> 2 (16 Mio), ordinateur 2 -> 3 (24 Mio). (Dot Design §0)
export function v10Tier(appTier,mobile){const t=Math.max(0,Math.min(2,Math.trunc(Number(appTier))||0));return t===2&&!mobile?3:t;}
import {TIER_BUDGET_MIB} from './gemini-cosmic-manifest.mjs';
export {TIER_BUDGET_MIB};
export const TIER_CACHE_WORLDS=Object.freeze([0,2,2,4]);
export const TIER_PBR_SIZE=Object.freeze([0,256,512,512]);
export const TIER_TARGET_FPS=Object.freeze([30,60,60,60]);
// Cible hors écran (RGBA8 + profondeur 16 bits = 6 octets/px) : 512 / 640 / 1024 / 1024.
export const TIER_TARGET_CAP=Object.freeze([512,640,1024,1024]);
export function targetCapForTier(t){return TIER_TARGET_CAP[tierOf(t)];}
// Netteté (V10fp) : cuisson 256 px/face lissée dès le palier 2 (?v10smooth=0 : retour à 128 au plus proche) ;
// cible hors écran limitée à la partie visible de la planète, avec un budget de pixels égal à l'ancien carré (?v10win=0 : ancien carré).
export const TIER_BAKE=Object.freeze([128,128,256,256]);
export function bakeForTier(t){return TIER_BAKE[tierOf(t)];}
export function targetPixelsForTier(t){const c=TIER_TARGET_CAP[tierOf(t)];return c*c;}
// Fenêtre visible : intersection du carré de la planète (px écran) et de l'écran, puis échelle pour tenir dans le budget de pixels.
export function visibleWindow(body,width,height,maxPixels,out={px:[0,0,0,0],local:[0,0,0,0]}){
 if(!Number.isFinite(body?.x)||!Number.isFinite(body?.y)||!Number.isFinite(body?.r)||!Number.isFinite(width)||!Number.isFinite(height)||!Number.isFinite(maxPixels)||body.r<=0||width<=0||height<=0||maxPixels<1024)return null;
 const R=body.r/.92,x0=Math.max(0,body.x-R),x1=Math.min(width,body.x+R),y0=Math.max(0,body.y-R),y1=Math.min(height,body.y+R);
 if(x1-x0<2||y1-y0<2)return null;
 const k=Math.min(1,Math.sqrt(maxPixels/((x1-x0)*(y1-y0))));
 // Fenêtre en coordonnées locales de la planète (-1..1 sur le carré), y vers le haut.
 const local=out.local,px=out.px;local[0]=(x0-body.x)/R;local[1]=(body.y-y1)/R;local[2]=(x1-body.x)/R;local[3]=(body.y-y0)/R;px[0]=x0;px[1]=y0;px[2]=x1;px[3]=y1;out.w=Math.max(16,Math.ceil((x1-x0)*k));out.h=Math.max(16,Math.ceil((y1-y0)*k));out.scale=k;return out;
}
const tierOf=t=>Math.max(0,Math.min(3,Math.trunc(Number(t))||0));
export function cacheWorldsForTier(t){return TIER_CACHE_WORLDS[tierOf(t)];}
export function pbrSizeForTier(t){return TIER_PBR_SIZE[tierOf(t)];}
export function budgetBytes(t){return TIER_BUDGET_MIB[tierOf(t)]*1048576;}
export function targetFpsForTier(t,lowPower=false){return lowPower?30:TIER_TARGET_FPS[tierOf(t)];}
// Estimation mémoire GPU (RGBA8, mipmaps +1/3), en octets ; le compteur JS remplace tout getParameter/getError par image.
export function estimateWorldBytes({bake=128,detail=512,height=512,pbr=0,cities=0}={}){
 const mip=n=>Math.ceil(n*4/3);
 return mip(2*6*bake*bake*4)+(detail?mip(detail*detail*4):0)+(height?mip(height*height*4):0)+(pbr?mip(2*pbr*(pbr/2)*4):0)+cities;
}
export function budgetTable(){
 return [0,1,2,3].map(t=>{const pbr=pbrSizeForTier(t),detail=t===0?256:512,cap=targetCapForTier(t);
  const world=estimateWorldBytes({bake:bakeForTier(t),detail,height:t===0?0:detail,pbr,cities:t>=1?262144:0}),target=cap*cap*6,gpu=world+target,cpu=cacheWorldsForTier(t)*2*6*bakeForTier(t)**2*4;
  const m=x=>+(x/1048576).toFixed(2);
  return {tier:t,budgetMiB:TIER_BUDGET_MIB[t],worldMiB:m(world),targetMiB:m(target),gpuMiB:m(gpu),cpuCacheMiB:m(cpu),fits:gpu<=budgetBytes(t)};});
}
// LOD selon la taille à l'écran (px CSS du diamètre) : 0 = V9, 1 = lumières de villes seules, 2 = bâtiments.
// Hystérésis de 15 % à chaque seuil ; jamais de changement pendant un geste. (Dot Design §2)
export const LOD_THRESHOLDS=Object.freeze([64,256]);
// Préchargement avant le seuil bâtiments (256 px) ; le hôte V10 se prépare dès ~45 px (avant le passage à LOD 1).
export const LOD_PREPARE=180,LOD_WARM=45,CITY_FADE_SEC=.3;
export function shouldWarmHost(diameter){return Number.isFinite(diameter)&&diameter>=LOD_WARM;}
export function shouldPrepareLiving(lod,diameter,flow=true){if(!flow)return lod===2;return lod>=1||(Number.isFinite(diameter)&&diameter>=LOD_PREPARE);}
// Taille du tampon hors écran : pas de réallocation pendant un geste (sauf croissance avec marge), marge hors geste pour éviter un realloc à chaque cran de zoom.
const targetPad=n=>Math.max(16,Math.ceil(Math.max(0,n)/64)*64);
function targetPair(out,x,y){out[0]=x;out[1]=y;return out;}
export function targetAlloc(needW,needH,allocW,allocH,{gesture=false,flow=true}={},out=[0,0]){
 const pad=targetPad,fit=needW<=allocW&&needH<=allocH;
 if(!flow){if(fit&&needW*needH*2>=allocW*allocH)return targetPair(out,allocW,allocH);return targetPair(out,pad(needW),pad(needH));}
 if(gesture&&allocW&&allocH){if(fit)return targetPair(out,allocW,allocH);return targetPair(out,pad(Math.max(allocW,needW*1.25)),pad(Math.max(allocH,needH*1.25)));}
 if(fit&&needW*needH*2>=allocW*allocH)return targetPair(out,allocW,allocH);
 return targetPair(out,pad(needW+32),pad(needH+32));
}
export function lodLevel(prev,diameter,gesture=false){
 const p=prev===0||prev===1||prev===2?prev:null;
 if(!Number.isFinite(diameter))return p??0;
 if(gesture&&p!==null)return p;
 const [a,b]=LOD_THRESHOLDS;
 if(p===null)return diameter<a?0:diameter<b?1:2;
 let l=p;
 if(l===0&&diameter>a*1.15)l=1;
 if(l===1&&diameter>b*1.15)l=2;
 if(l===2&&diameter<b*.85)l=1;
 if(l===1&&diameter<a*.85)l=0;
 return l;
}
// Paquet audio : tiré des niveaux déjà calculés par l'hôte (spectre hors ligne, carte des grosses caisses, 4 bandes).
// Aucun createMediaElementSource, aucun AnalyserNode. (Dot Son & Com §3, §5)
export const AUDIO_MAX_FLASH_HZ=3;
// Réactivité à 3 crans (Dot Son & Com, mise à jour) : off / doux / plein. Défaut plein dans Safari, doux dans les navigateurs intégrés.
// Le curseur ira dans les réglages à côté de « réduire les animations » (Dot Design) : pas encore d'interface, valeur interne en attendant.
export const REACTIVITY=Object.freeze({off:0,soft:.5,full:1});
export function defaultReactivity(inApp=false){return inApp?'soft':'full';}
const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
export const AUDIO_LIGHT_CAP=.2;   // « réduire les animations » : aucune pulsation de kick, lumière plafonnée à +20 %
// Périodes d'accumulation : multiples exacts des pulsations du shader, donc le repli à zéro ne produit aucun saut.
export const WAVE_PERIOD=20*Math.PI;          // vagues : cos(k·phase) avec k = 0,9 / 1,3 / 1,7
export const STORM_PERIOD=2*Math.PI/.55;      // cyclones : cos(… − phase·0,55)
const AUDIO_OPTS=Object.freeze({reducedMotion:false,reactivity:'full'});
// Le paquet est MIS À JOUR SUR PLACE (aucune allocation par image) et renvoyé. Il contient aussi les 8 flottants des 2 uniformes vec4 :
//   u[0..3] = (bass, mid, high, level) lissés (attaque 40 ms, retombée 220 ms) ; u[4..7] = (kick, phase des vagues, phase des cyclones, plafond de lumière).
// kick = enveloppe exp(−6·timeSinceKick) déjà limitée à 3 flashs/s ; les phases sont accumulées (jamais temps × vitesse).
export function audioPacket(input,state={},dt=0,opts=AUDIO_OPTS){
 const reducedMotion=!!opts?.reducedMotion,reactivity=opts?.reactivity??'full';
 const s=state;
 if(!(s.clock>=0)){s.bass=s.mid=s.high=s.level=s.kick=0;s.kickAge=9;s.lastFlash=-9;s.clock=0;s.cap=1;s.sb=s.sm=s.sh=s.sl=0;s.wave=s.storm=0;s.burstAge=9;s.burstSeed=0;s.u=new Float32Array(8);}
 const d=Math.max(0,Math.min(.25,Number.isFinite(dt)?dt:0));s.clock+=d;
 const num=typeof input==='number';
 const src=num?null:(input||EMPTY);
 const live=num?(input>0?1:0):(src.live===undefined?1:(src.live?1:0));
 const k=(typeof reactivity==='number'?unit(reactivity):(REACTIVITY[reactivity]??1))*live;
 s.cap=reducedMotion?AUDIO_LIGHT_CAP:1;
 const rest=Math.exp(-d/.12);   // au repos (pause, silence) : retour à zéro en moins de 0,5 s
 s.bass=live?unit(num?0:src.bass)*k:s.bass*rest;s.mid=live?unit(num?0:src.mid)*k:s.mid*rest;s.high=live?unit(num?0:src.high)*k:s.high*rest;s.level=live?unit(num?input:src.level)*k:s.level*rest;
 // Grosse caisse : au plus 3 flashs par seconde (WCAG 2.3.1) ; aucune en « réduire les animations ».
 const age=!num&&Number.isFinite(src.kickAge)?Math.max(0,src.kickAge):9;
 const fresh=live&&k>0&&!reducedMotion&&age<.05&&!num&&unit(src.kick)>0&&s.clock-s.lastFlash>=1/AUDIO_MAX_FLASH_HZ;
 if(fresh){s.lastFlash=s.clock;s.kickAge=0;s.kick=unit(src.kick)*k;if(s.kick>.6){s.burstAge=0;s.burstSeed=(s.burstSeed+1)%1024;}}
 else{s.kickAge=Math.min(9,s.kickAge+d);s.kick=reducedMotion?0:live?s.kick*Math.exp(-d*6):s.kick*rest;}
 if(!fresh)s.burstAge=Math.min(9,s.burstAge+d);
 if(reducedMotion)s.burstAge=9;
 // Lissage visuel (naturel, pas de clignotement) puis phases accumulées : plus ou moins vite, jamais d'à-coup.
 const att=1-Math.exp(-d/.04),rel=1-Math.exp(-d/.22);
 s.sb+=(s.bass-s.sb)*(s.bass>s.sb?att:rel);s.sm+=(s.mid-s.sm)*(s.mid>s.sm?att:rel);s.sh+=(s.high-s.sh)*(s.high>s.sh?att:rel);s.sl+=(s.level-s.sl)*(s.level>s.sl?att:rel);
 s.wave=(s.wave+d*(1+(reducedMotion?0:.6*s.sb)))%WAVE_PERIOD;
 s.storm=(s.storm+d*(1+(reducedMotion?0:.25*s.sb+.25*s.kick)))%STORM_PERIOD;
 const u=s.u;u[0]=s.sb;u[1]=s.sm;u[2]=s.sh;u[3]=s.sl;u[4]=s.kick;u[5]=s.wave;u[6]=s.storm;u[7]=s.cap;
 return s;
}
const EMPTY=Object.freeze({});
// Gain de lumière des villes : la nuit seulement, basses + kick, +20 % au plus.
export function cityLightGain(s,night=1){return 1+Math.min(s?.cap??1,AUDIO_LIGHT_CAP,.12*unit(s?.sb??s?.bass)+.08*unit(s?.kick))*unit(night);}
// Particules (décision Dot Design) : aucune au palier 0, 128 sans réaction au son au palier 1, réactives dès le palier 2.
export function particleBudget(tier){const t=tierOf(tier);return {count:[0,128,256,512][t],audio:t>=2};}
// Croissance des villes : monte seulement pendant que le titre de la planète joue, pendant la session ; jamais de baisse, aucun compteur.
export function cityGrowth(prev,{floor=0,playing=false,dt=0,reducedMotion=false,rate=1/120}={}){
 const base=unit(floor),p=Math.max(unit(prev),base);
 if(reducedMotion)return playing?1:p;
 return playing?Math.min(1,p+Math.max(0,Math.min(.25,dt||0))*rate):p;
}
// Fondu d'apparition des bâtiments (400 ms) au franchissement du seuil.
export function fadeStep(prev,on,dt,seconds=CITY_FADE_SEC){const v=unit(prev)+(on?1:-1)*Math.max(0,dt||0)/seconds;return unit(v);}
// Couleurs de l'album (c1, c2 en HSL 0..1, format des sauvegardes) -> RGB linéaire.
export function hslToLinear(c){
 if(!Array.isArray(c)||c.length<3||!c.every(Number.isFinite))return null;
 const h=((c[0]%1)+1)%1,s=unit(c[1]),l=unit(c[2]);
 const f=n=>{const k=(n+h*12)%12,a=s*Math.min(l,1-l);return l-a*Math.max(-1,Math.min(k-3,9-k,1));};
 return [f(0),f(8),f(4)].map(v=>Math.pow(unit(v),2.2));
}
export function planetPalette(planet){const a=hslToLinear(planet?.c1),b=hslToLinear(planet?.c2);return a&&b?[a,b]:null;}
// PBR 512×256 (Blender, UV sphère) par type de sauvegarde (Dot Visuels §1) : albédo + normale, rugosité en uniforme (aplats).
// Tellurique 0 = désert, Rocheuse 10 = basalte (types fusionnés en V10 : on choisit par type d'origine).
export const PBR_PRESETS=Object.freeze({0:'desert',1:'ocean',2:'gas',3:'ice',4:'basalt',6:null,9:null,10:'basalt',11:'ocean'});
export const PBR_ROUGHNESS=Object.freeze({basalt:.82,desert:.86,gas:.68,ice:.48,ocean:.32});
export function pbrPreset(legacyType){return Object.hasOwn(PBR_PRESETS,legacyType)?PBR_PRESETS[legacyType]:null;}

// LOT 5 preparation — configuration only, no leaf imports or render hooks.
// Resolve once at startup or on explicit profile change, never in RAF.
import {COSMIC_MODULE_FLAGS} from './ios-fluidity-governor.mjs';
export {COSMIC_MODULE_FLAGS};
const COSMIC_ALIASES=Object.freeze({67:'cosmicAutonomousLifeV1',68:'cosmicProductionV1',77:'cosmicOpaqueMaterialLockV1',69:'cosmicBiomeEcotoneV1',70:'cosmicRelief3dV1',71:'cosmicTerrainSnapV1',72:'cosmicSocketAnchorV1',73:'cosmicNaturalSurfaceV1',74:'cosmicBiomeModelsV1',75:'cosmicMonumentalScaleV1',76:'cosmicEvolutionCompositionsV1'});
export function cosmicProfileFlags(search=''){
 const q=new URLSearchParams(search||'');
 const profile=q.get('cosmicProfile');
 const lot=Number(q.get('cosmicLot'));
 const allowed=q.get('cosmicDev')==='1'&&(profile==='isolated'||profile==='cumulative')&&Number.isInteger(lot)&&lot>=1&&lot<=5;
 const flags=Object.create(null);
 for(const [id,group,key] of COSMIC_MODULE_FLAGS){
  const selected=allowed&&(profile==='isolated'?group===lot:group<=lot);
  const on=selected&&q.get(key)!=='0'&&q.get('cosmic'+id)!=='0';
  flags[key]=on;
  if(COSMIC_ALIASES[id])flags[COSMIC_ALIASES[id]]=on;
 }
 return Object.freeze(flags);
}
export const COSMIC_DEFAULT_FLAGS=cosmicProfileFlags();
// Allocation-free runtime gate. Hidden pages freeze at the caller; gas blocks solid-only systems.
export function cosmicModuleEnabled(flags,id,isPageHidden=false,isGasGiant=false){
 if(isPageHidden||!Number.isInteger(id)||id<54||id>77)return false;
 if(isGasGiant&&(id===61||id===62||id===63||id===67||id===68||id===71||id===72||id===75))return false;
 return flags[COSMIC_MODULE_FLAGS[id-54][2]]===true;
}

import {createRareCosmicEvents as c54,updateInPlace as u54,writeRareEventInto as w54} from './rare-cosmic-events.mjs';
import {createAnalyticalLodGovernor as c55,updateInPlace as u55,writeAnalyticalLodInto as w55} from './analytical-lod-governor.mjs';
import {createAnalyticalCloudLayers as c56,updateInPlace as u56,writeAnalyticalCloudsInto as w56} from './analytical-cloud-layers.mjs';
import {createPlanetarySovereignsSystem as c61,updateInPlace as u61,writePlanetarySovereignInto as w61} from './planetary-sovereigns-system.mjs';
import {createTacticalBattle60sEngine as c62,updateInPlace as u62,writeTacticalBattleInto as w62} from './tactical-battle-60s-engine.mjs';
import {createFiefsNemesisSystem as c63,updateInPlace as u63,writeFiefsNemesisInto as w63} from './fiefs-nemesis-system.mjs';
import {createCinematicCameraDirector as c65,updateInPlace as u65,writeCinematicCameraInto as w65} from './cinematic-camera-director.mjs';
import {createLivingPlanetMiniatures as c66,updateInPlace as u66,writeLivingMiniaturesInto as w66,productionRouteSpeed} from './living-planet-miniatures.mjs';
import {createPlanetaryAutonomousLifeSim as c67,updateInPlace as u67,writeLifeSummaryInto as w67} from './planetary-autonomous-life-sim.mjs';
import {createSettlementProductionLogistics as c68,updateInPlace as u68,writeSettlementProductionInto as w68,consumeCompletedDispatch} from './settlement-production-logistics.mjs';
import {createBiomeEcotoneInteractions as c69,updateInPlace as u69,writeBiomeEcotoneInto as w69} from './biome-ecotone-interactions.mjs';
import {createProceduralReliefModels as c70,updateInPlace as u70,writeProceduralReliefInto as w70} from './procedural-3d-relief-models.mjs';
import {createTerrainCoherenceSnap as c71,updateInPlace as u71,writeTerrainSnapInto as w71} from './terrain-coherence-snap-engine.mjs';
import {createSolidSocketAnchor as c72,updateInPlace as u72,writeSolidSocketInto as w72} from './solid-socket-anchor-system.mjs';
import {createCoherentNaturalSurface as c73,updateInPlace as u73,writeNaturalSurfaceInto as w73} from './coherent-natural-surface-generator.mjs';
import {createPolymorphicBiomeModels as c74,updateInPlace as u74,writePolymorphicBiomeInto as w74} from './polymorphic-3d-biome-models.mjs';
import {createMonumentalFocalScaleDirector as c75,updateInPlace as u75,writeMonumentalFocalInto as w75} from './monumental-focal-scale-director.mjs';
import {createEvolutionCompositionDirector as c76,updateInPlace as u76,writeEvolutionCompositionInto as w76} from './evolution-composition-director.mjs';
import {createMaterialOpacityAnchoring as c77,updateInPlace as u77,writeMaterialOpacityInto as w77} from './material-opacity-anchoring.mjs';
import {createFluidityGovernor,updateFluidityGovernor,notifyContextLost,notifyContextRestored} from './ios-fluidity-governor.mjs';
import {createDirectorsCutArbiter,beginDirectorsCutFrame,submitDirectorsCutCandidate,writeDirectorsCutPack} from './cosmic-directors-cut-arbiter.mjs';
import {createLegacyTextureBridge as c58,updateInPlace as u58,writeLegacyTextureInto as w58} from './legacy-planet-texture-bridge.mjs';
import {createPlayableSocialComms as c59,updateInPlace as u59,writePlayableSocialInto as w59} from './playable-social-comms.mjs';
import {createGalacticSocialCulture as c60,updateInPlace as u60,writeGalacticCultureInto as w60} from './galactic-social-culture.mjs';
const COSMIC_RUNTIME=Object.freeze([Object.freeze([58,c58,u58,w58,8]),Object.freeze([67,c67,u67,w67,8]),Object.freeze([69,c69,u69,w69,12]),Object.freeze([70,c70,u70,w70,8]),Object.freeze([74,c74,u74,w74,12]),Object.freeze([71,c71,u71,w71,12]),Object.freeze([72,c72,u72,w72,16]),Object.freeze([73,c73,u73,w73,12]),Object.freeze([77,c77,u77,w77,12]),Object.freeze([68,c68,u68,w68,24]),Object.freeze([66,c66,u66,w66,288]),Object.freeze([75,c75,u75,w75,8]),Object.freeze([76,c76,u76,w76,12]),Object.freeze([61,c61,u61,w61,12]),Object.freeze([62,c62,u62,w62,16]),Object.freeze([63,c63,u63,w63,48]),Object.freeze([54,c54,u54,w54,8]),Object.freeze([55,c55,u55,w55,6]),Object.freeze([56,c56,u56,w56,12]),Object.freeze([59,c59,u59,w59,16]),Object.freeze([60,c60,u60,w60,40]),Object.freeze([65,c65,u65,w65,4])]);
// Provisional compact layout: header 0..15 owned by #64; selected summaries only.
// Full CPU descriptors remain available separately. No GPU upload here.
const COSMIC_PACK_LAYOUT=Object.freeze([[54,16,8],[55,24,6],[56,32,12],[69,44,12],[73,56,12],].map(Object.freeze));
export function createCosmicRuntime(flags=COSMIC_DEFAULT_FLAGS,seed=1,tier=2){
 const states=[],outputs=[],inputs=[];
 for(const m of COSMIC_RUNTIME){states[m[0]]=m[0]===58?m[1]({seed}):m[1](seed);outputs[m[0]]=new Float32Array(m[4]);inputs[m[0]]={enabled:false,isPageHidden:false,isGasGiant:false,effectiveTierIndex:tier};}
 const arbiter=createDirectorsCutArbiter();
 return {flags,states,outputs,inputs,arbiter,uCosmicPack:arbiter.pack,governor:createFluidityGovernor(tier),safeMode:false,hidden:false,productionRoutes:new Float32Array(240),routeOwners:new Int8Array(24).fill(-1),activeCounts:new Uint8Array(6),dispatch:new Float32Array(4),sockets:Array.from({length:6},()=>c72()),snaps:Array.from({length:6},()=>c71()),zoneTable:new Float32Array(36),socketCount:0};
}
// Caller populates stable per-module input objects before update; no per-frame copies.
export function updateInPlace(s,rawDt,input){
 const hidden=input.isPageHidden===true,gas=input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5;
 let enabled=false;for(let i=0;i<COSMIC_MODULE_FLAGS.length;i++)if(s.flags[COSMIC_MODULE_FLAGS[i][2]]){enabled=true;break;}
 if(!enabled){s.uCosmicPack.fill(0);return s;}
 updateFluidityGovernor(s.governor,rawDt,hidden);
 s.safeMode=s.governor.safeMode;
 const blocked=hidden||s.governor.contextLost||s.safeMode;
 const dt=blocked||s.hidden?0:Number.isFinite(rawDt)?Math.max(0,Math.min(.05,rawDt)):0;
 s.hidden=blocked;
 for(let i=0;i<COSMIC_RUNTIME.length;i++){
  const m=COSMIC_RUNTIME[i],id=m[0],v=s.inputs[id],out=s.outputs[id];
  v.enabled=cosmicModuleEnabled(s.flags,id,false,gas);if(id===71)v.enabled=v.enabled&&s.outputs[70][5]===1&&s.outputs[74][8]===1;if(id===72)v.enabled=v.enabled&&s.outputs[71][0]===1;if(id===75||id===68||(id===66&&!gas))v.enabled=v.enabled&&s.socketCount>0;v.isPageHidden=blocked;v.isGasGiant=gas;v.effectiveTierIndex=s.governor.effectiveTierIndex;
  if(id===68&&!blocked&&!gas&&v.enabled&&s.inputs[66].enabled)advanceProductionRoutes(s,dt);
  if(id===59)v.battlePack=s.outputs[62];
  if(v.enabled)m[2](s.states[id],dt,v);
  if(id===68&&!blocked&&!gas&&v.enabled)dispatchProductionRoutes(s);
  out.fill(0);if(v.enabled&&!blocked)m[3](out,s.states[id]);
 }
 if(blocked){s.uCosmicPack.fill(0);return s;}
 const a=s.arbiter;beginDirectorsCutFrame(a,input.frame);
 if(cosmicModuleEnabled(s.flags,64)){
  if(s.outputs[62][0]>0)submitDirectorsCutCandidate(a,5,1);
  if(s.outputs[54][0]>0)submitDirectorsCutCandidate(a,3,Math.max(0,Math.min(1,input.rareWeight||0)));
  submitDirectorsCutCandidate(a,2,input.fiefWeight);
 }
 const p=writeDirectorsCutPack(a,input.audio,s.governor.effectiveTierIndex);
 for(let i=0;i<COSMIC_PACK_LAYOUT.length;i++){const m=COSMIC_PACK_LAYOUT[i],out=s.outputs[m[0]];for(let j=0;j<m[2];j++)p[m[1]+j]=out[j];}
 writeCompactGpu(s,p,gas);
 return s;
}
export function cosmicContextLost(s){notifyContextLost(s.governor);s.uCosmicPack.fill(0);}
export function cosmicContextRestored(s){notifyContextRestored(s.governor);s.hidden=true;}

// Deterministic initialization: caller supplies authoritative terrain candidates,
// footprint samples and six-zone table. No synthetic terrain fallback.
export function initializeCosmicPlanet(s,planet){
 if(!planet||planet.isPageHidden===true||s.safeMode||s.governor.contextLost)return false;
 const gas=planet.isGasGiant===true||planet.familyKey==='gazeuse'||planet.familyIndex===5;
 const seed=Number.isInteger(planet.seed)?planet.seed|0:1;
 const tier=s.governor.effectiveTierIndex;
 const ids=COSMIC_INIT_ORDER;
 for(let i=0;i<ids.length;i++){
  const id=ids[i],v=s.inputs[id];v.isGasGiant=gas;v.isPageHidden=false;v.effectiveTierIndex=tier;
  v.enabled=cosmicModuleEnabled(s.flags,id,false,gas);s.outputs[id].fill(0);
 }
 const a=s.inputs[70],b=s.inputs[74],c=s.inputs[71],d=s.inputs[72],e=s.inputs[76],f=s.inputs[75],g=s.inputs[68],h=s.inputs[66];
 s.states[70].seed=seed;s.states[74].seed=seed;
 a.kind=gas?8:planet.reliefKind;a.radius=planet.reliefRadius;a.amplitude=planet.reliefAmplitude;a.terrainHeight=planet.terrainHeight;
 b.kind=gas?10:planet.biomeKind;b.density=planet.biomeDensity;b.height=planet.biomeHeight;b.humidity=planet.humidity;b.temperature=planet.temperature;
 u70(s.states[70],0,a);w70(s.outputs[70],s.states[70]);
 u74(s.states[74],0,b);w74(s.outputs[74],s.states[74]);
 c.candidates=planet.terrainCandidates;c.x=planet.x;c.z=planet.z;c.snapRadius=planet.snapRadius;c.preferredKind=planet.preferredKind;
 c.enabled=c.enabled&&!gas&&s.outputs[70][5]===1&&s.outputs[74][8]===1;
 u71(s.states[71],0,c);w71(s.outputs[71],s.states[71]);
 const snap=s.outputs[71];
 d.enabled=d.enabled&&!gas&&snap[0]===1;
 d.originX=snap[1];d.originZ=snap[2];d.terrainSamples=planet.footprintSamples;d.width=planet.width;d.length=planet.length;d.gateDirX=snap[8];d.gateDirZ=snap[9];
 u72(s.states[72],0,d);w72(s.outputs[72],s.states[72]);
 e.familyIndex=gas?5:planet.familyIndex;e.stage=planet.stage;
 u76(s.states[76],0,e);w76(s.outputs[76],s.states[76]);
 const anchored=initializeSixSockets(s,planet,gas,c,d);
 f.enabled=f.enabled&&anchored&&e.enabled;f.kind=planet.focalKind;f.stage=planet.stage;f.visibility=1;
 u75(s.states[75],0,f);w75(s.outputs[75],s.states[75]);
 g.enabled=g.enabled&&anchored;g.zones=anchored?s.zoneTable:null;g.activeCounts=s.activeCounts;g.routeTargets=planet.productionRouteTargets;
 u68(s.states[68],0,g);w68(s.outputs[68],s.states[68]);
 h.enabled=h.enabled&&(gas||anchored);h.routes=h.enabled?planet.routes:null;h.productionRoutes=null;
 u66(s.states[66],0,h);w66(s.outputs[66],s.states[66]);
 return anchored||gas;
}
const COSMIC_INIT_ORDER=Object.freeze([70,74,71,72,76,75,68,66]);

 // Targets are caller-owned, six slots of [endX,endZ,waterMask].
 function advanceProductionRoutes(s,dt){
 const r=s.productionRoutes;
 for(let i=0;i<24;i++){const j=i*10,o=s.routeOwners[i];if(o<0)continue;
 r[j+5]=Math.min(1,r[j+5]+dt*r[j+6]);
 if(r[j+5]>=1){r[j]=0;s.routeOwners[i]=-1;if(s.activeCounts[o])s.activeCounts[o]--;}
 }
 }
 function dispatchProductionRoutes(s){
 const v=s.inputs[68],h=s.inputs[66],t=v.routeTargets,r=s.productionRoutes;
 if(!h.enabled||!t)return;
 for(let i=0;i<6;i++){const a=s.sockets[i],k=i*3,kind=s.states[68].pending[i],qty=s.states[68].quantity[i];
 if(!kind||!qty||!Number.isFinite(t[k])||!Number.isFinite(t[k+1])||!a.valid||!a.originValid)continue;
 const x=a.origin[0]+a.pack[8]*a.pack[2]*.5,z=a.origin[1]+a.pack[9]*a.pack[3]*.5;
 if(Math.hypot(t[k]-x,t[k+1]-z)<1e-6||(kind===2&&!(t[k+2]>=.5)))continue;
 let free=0;for(let q=0;q<24;q++)if(s.routeOwners[q]<0)free++;
 if(free<qty||!consumeCompletedDispatch(s.dispatch,s.states[68],i))continue;
 for(let q=0,left=qty;q<24&&left;q++){if(s.routeOwners[q]>=0)continue;const j=q*10;
 r[j]=kind===1?4:kind===2?5:kind===5?2:1;r[j+1]=x;r[j+2]=z;r[j+3]=t[k];r[j+4]=t[k+1];r[j+5]=0;r[j+6]=productionRouteSpeed(kind,Math.hypot(t[k]-x,t[k+1]-z));r[j+7]=.5;r[j+8]=1;r[j+9]=t[k+2]||0;s.routeOwners[q]=i;s.activeCounts[i]++;left--;}
 h.productionRoutes=r;
 }
 }

function initializeSixSockets(s,p,gas,c,d){
 s.socketCount=0;s.zoneTable.fill(0);s.productionRoutes.fill(0);s.routeOwners.fill(-1);s.activeCounts.fill(0);
 const sites=p.socketSites,z=p.zones;
 for(let i=0;i<6;i++){
 const a=s.sockets[i],b=s.snaps[i],site=sites?.[i];
 c.enabled=!gas&&!!site&&cosmicModuleEnabled(s.flags,71)&&s.outputs[70][5]===1&&s.outputs[74][8]===1;
 c.candidates=site?.candidates;c.x=site?.x;c.z=site?.z;c.snapRadius=site?.snapRadius;c.preferredKind=site?.preferredKind;
 u71(b,0,c);
 const q=b.pack;
 d.enabled=c.enabled&&cosmicModuleEnabled(s.flags,72)&&q[0]===1;
 d.originX=q[1];d.originZ=q[2];d.gateDirX=q[8];d.gateDirZ=q[9];d.width=site?.width;d.length=site?.length;d.terrainSamples=site?.footprintSamples;
 u72(a,0,d);
 if(!a.valid||!a.originValid)continue;
 s.socketCount++;const j=i*6;
 if(z)for(let k=0;k<6;k++)s.zoneTable[j+k]=z[j+k];
 }
 return s.socketCount>0;
}

function pack2(a,b){return Math.floor(Math.max(0,Math.min(1,a))*255)+Math.max(0,Math.min(1,b))*.996;}
function writeCompactGpu(s,p,gas){
 const m=s.outputs[77],b=s.outputs[62];
 p[68]=m[0];p[69]=pack2(m[1],m[2]);p[70]=m[3];p[71]=pack2(m[4],m[5]);p[72]=pack2(m[6],m[7]);p[73]=pack2(m[8],m[9]);p[74]=m[10];p[75]=m[11];
 p[76]=b[0];p[77]=b[1];p[78]=b[3];p[79]=pack2(b[4],b[5]);p[80]=pack2(b[6],b[7]);p[81]=pack2(b[8],b[9]);p[82]=b[10];p[83]=b[11];p[84]=pack2(b[12],b[13]);p[85]=b[14];p[86]=b[2];p[87]=b[15];
 if(gas||!s.socketCount)return;
 for(let i=0;i<6;i++){const a=s.sockets[i];if(!a.valid||!a.originValid)continue;
 const x=a.origin[0],z=a.origin[1],y2=1-x*x-z*z;if(y2<=0)continue;
 p[88]=x;p[89]=Math.sqrt(y2);p[90]=z;p[91]=s.outputs[75][1]||1;
 p[92]=a.pack[8];p[93]=a.pack[9];p[94]=Math.floor(s.outputs[76][7])*8+s.socketCount;p[95]=Math.min(a.pack[2],a.pack[3])*.5;break;
 }
}
