// Host-driven focused-planet integration; no RAF, audio engine or persistence.
import {createWorldAdapter,eligibleWorld} from './app-adapter.mjs?v=10.5.0';
import {createSceneCompositor,sceneFrame} from './scene-bridge.mjs?v=10.10.0';
import {glState} from './gl-state.mjs';   // sans ?v= : une seule instance avec scene-bridge
import {PLANET_LOOKS} from './planet-look.mjs';   // rendu V10 : identité de chaque type d'appli (Dot Visuels)
import {registrySnapshot} from './resource-registry.mjs';   // sans ?v= : aussi importé sans ?v= ailleurs (living-cities, vegetation…) ; une autre adresse = un second registre vide
import {hostPreload} from './preload-pack.mjs?v=10.10.6'; import {leanMode} from './photo-lean.mjs?v=10.10.6';
import {v106Flag, v109Flag, v110Flag} from './v106-flags.mjs?v=10.10.0';   // V10.6 Lot 1 : ombre des anneaux sur la planète et anneaux sur la musique (?cpack106=0 : V10.5.0)
import {cacheWorldsForTier,fpFlags,v10Tier,lodLevel,targetCapForTier,targetPixelsForTier,audioPacket,cityGrowth,cityLightGain,fadeStep,defaultReactivity,shouldWarmHost,CITY_FADE_SEC,visibleWindow} from './full-potential.mjs';   // sans ?v= : partagé avec renderer.mjs (intact) et scene-bridge
const NOLIVE=Object.freeze({live:0}),ONE3=Object.freeze([1,1,1]);
const TYPES=Object.freeze({0:'rock',1:'aquatic',2:'gas',3:'ice',4:'volcanic',6:'spectralMetallic',9:'spectralMetallic',10:'rock',11:'earth'});
export function legacyDescriptor(p){
 if(!p||!Object.hasOwn(TYPES,p.type))return null;
 const d={type:TYPES[p.type],seed:p.seed,generatorVersion:p.generatorVersion};
 return eligibleWorld(d)?d:null;
}
export function createFocusedHost(gl,{enabled=false,makeAdapter=createWorldAdapter,makeCompositor=createSceneCompositor,onFallback=()=>{},search=''}={}){
 if(enabled&&gl&&typeof gl.getParameter==='function'){try{glState(gl);}catch(_){}}   // Perf V10 : miroir d'état GL (plus de getParameter bloquant par image)
 const fx=fpFlags(search);let lod=null,lastTier=-1,grow=0,growKey=null,fade=0;
 // Pack cosmique · LOT 2 : couche chargée seulement sous ?cosmic=1 (import dynamique) ; sans ce drapeau, rien ne change.
 const cosmicOn=new URLSearchParams(search||'').get('cosmic')==='1';let cosmic=null,atmoL=null,ringL=null;   // V10.4 : calques d'atmosphère du pack (atmo-layers.mjs, ?cpack=0 : retour)
 const aud={},audOpts={reducedMotion:false,reactivity:'full'};   // paquet audio et options réutilisés : aucune allocation par image
 let focusI=-1,focusT=9,cityDirs=null,cityKey=null;const focusOut={city:-1,level:0};   // objets réutilisés : aucune allocation par image ni au tap
 // Perf V10 : image, arguments, fenêtre et descripteur réutilisés : aucune allocation par image.
 let photoRing=false;   // V10.9 : anneaux V10 à dessiner après drawBody (voir drawPhotoRings)
 const PH={fr:null,W:0,H:0,k:1,body:{x:0,y:0,r:0,at:null,atmo:0,full:true}},V110=v110Flag(search);let pend=false;   // V10.10 : descente continue
 const V6=v106Flag(search),PHOTO109=v109Flag(search),RING=new Float32Array(6),FR={},FA={},PA={},RA={},WIN={px:[0,0,0,0],local:[0,0,0,0],w:0,h:0,scale:1};let dP=null,dT=-1,dS=NaN,dG=NaN,dD=null,dK=null;
 function descr(planet){if(planet&&planet===dP&&planet.type===dT&&planet.seed===dS&&planet.generatorVersion===dG)return dD;dP=planet;dT=planet?.type;dS=planet?.seed;dG=planet?.generatorVersion;dD=legacyDescriptor(planet);dK=dD?JSON.stringify([dD.type,dD.seed,dD.generatorVersion]):null;return dD;}
 const ease=u=>u<=0?0:u>=1?1:u*u*(3-2*u);
 const fp={aud,part:false,partAudio:true,reduced:false,pop:0,living:false,traffic:false,trafficDraws:0,era:5,growth:1,motion:1,wind:0,gain:1,focusCity:-1,focus:0,draws:0};
 let adapter=null,compositor=null,initializing=null,requested=null,readyKey=null,epoch=0,closed=false,failed=false;
 function stop(){epoch++;requested=readyKey=null;if(adapter)void adapter.select(null).catch(()=>{});}
 function disposeResources(){compositor?.dispose();adapter?.dispose();atmoL?.dispose();ringL?.dispose();compositor=adapter=atmoL=ringL=null;}
 function fail(error){if(failed||closed)return;failed=true;epoch++;requested=readyKey=null;disposeResources();try{onFallback(error);}catch(_){}}
 async function initialize(){
  if(closed||failed||!enabled)return false;
  if(initializing)return initializing;
  initializing=(async()=>{try{
   if(cosmicOn&&!cosmic){try{cosmic=(await import('./cosmic-layer.mjs?v=10.10.6')).createCosmicLayer({search});}catch(e){cosmic=null;console.warn('[PlanèteDot cosmique] couche indisponible, V10 continue sans le pack :',e?.message||e);}}
   if(cosmicOn&&!atmoL&&!await leanMode(search)){try{atmoL=(await import('./atmo-layers.mjs?v=10.5.0')).createAtmoLayers(gl,{search});}catch(e){atmoL=null;console.warn('[PlanèteDot V10.4] calques d\u2019atmosphère indisponibles :',e?.message||e);}}
   // V10.5 Lot A : anneaux 3D (planet-ring.mjs ; ?cpack105=0 ou ?cpackRings=0 : retour), programme compilé ici, jamais au rendu.
   if(cosmicOn&&!ringL){try{ringL=(await import('./planet-ring.mjs?v=10.5.0')).createPlanetRing(gl,{search});}catch(e){ringL=null;console.warn('[PlanèteDot V10.5] anneaux indisponibles :',e?.message||e);}}
   if(closed||failed)return false;
   adapter=makeAdapter(cosmic?{enabled:true,onFallback:fail,createRenderer:g=>cosmic.wrap(g)}:{enabled:true,onFallback:fail});
   const owner=adapter,ok=await owner.init(gl);
   if(closed||failed||adapter!==owner)return false;
   if(!ok){fail(Error('V10 host initialization failed'));return false;}
   compositor=makeCompositor(gl);if(lastTier>=0)owner.setTier?.(lastTier,{smooth:fx.smooth,flow:fx.flow});return true;
  }catch(e){fail(e);return false;}})();
  return initializing;
 }
 // V10.4.1 : préchargement (écran de chargement, preload-pack.mjs). Même initialize() que le premier gros plan ; un échec de
 // chargement ici ne coupe jamais V10 (seul initialize() peut appeler fail(), comme avant) : on entre avec le repli V10.4.0.
 async function preload({wanted=()=>[],appTier,mobile=true,onProgress}={}){
  if(closed||failed||!enabled)return {ok:false,why:'off'};
  if(!await initialize()||closed||failed||!adapter)return {ok:false,why:'init'};
  onProgress?.(.15);
  const tier=fx.lod&&appTier!==undefined?v10Tier(appTier,mobile):-1;
  if(tier>=0&&tier!==lastTier){lastTier=tier;adapter.setTier?.(tier,{smooth:fx.smooth,flow:fx.flow});}
  let list=[];try{list=wanted()||[];}catch(_){}
  if(cosmic?.lean){onProgress?.(1);return {ok:true,lean:true,errors:[]};}   // V10.10.1 : rien d'autre à préparer, le reste vient au premier gros plan
  const descriptors=list.map(legacyDescriptor).filter(Boolean);
  return hostPreload({adapter,cosmic,atmoL,ringL,descriptors,wanted:list,tier:tier>=0?tier:2,limit:tier>=0?cacheWorldsForTier(tier):2},f=>onProgress?.(.15+.85*f));
 }
 function request(d,key){
  requested=key;readyKey=null;const id=++epoch;
  void (async()=>{if(!await initialize()||closed||failed||id!==epoch)return;
   try{const ok=await adapter.select(d);if(id!==epoch||closed||failed)return;if(ok)readyKey=key;else fail(Error('V10 selection unavailable'));}
   catch(e){if(id===epoch)fail(e);}
  })();
 }
 return {
  preload,
  draw({planet,body,basis,light,width,height,audio=0,time=0,delta=0,tier=2,growth=1,appTier,mobile=true,px,gesture=false,era=5,eraPc=1,playing=false,reducedMotion=false,inApp=false,audioIn=null,reactivity,zoom=1}={}){
   if(closed||failed||!enabled)return false;
   photoRing=pend=false;if(V110)body.full=true;
   let targetCap=0;
   if(fx.lod&&appTier!==undefined){
    // Dot Design §0 et §2 : palier V10 0..3, cache par palier, LOD selon la taille à l'écran (V9 sous 64 px).
    tier=v10Tier(appTier,mobile);targetCap=targetCapForTier(tier);
    lod=lodLevel(lod,px,gesture);
    if(tier!==lastTier){lastTier=tier;adapter?.setTier?.(tier,{smooth:fx.smooth,flow:fx.flow});}
    if(lod===0){
     // ?v10flow : préparer cuisson et modèles dès l'approche, tout en laissant V9 à l'écran tant que le LOD est 0.
     const d0=legacyDescriptor(planet),warm=fx.flow&&shouldWarmHost(px)&&d0;
     if(warm){const key=JSON.stringify([d0.type,d0.seed,d0.generatorVersion]);if(requested!==key)request(d0,key);}
     else if(requested!==null)stop();
     cosmic?.away();   // planète réduite (V9 à l'écran) : HUD du Blitz caché
     return false;
    }
   }
   const d=descr(planet);
   if(!d){if(requested!==null)stop();cosmic?.away();return false;}   // planète sans gros plan V10 : HUD et ambiance du pack coupés
   const key=dK;
   if(requested!==key)request(d,key);
   // V10fp villes : ère atteinte, croissance pendant l'écoute du morceau de la planète, lumière la nuit suivant la basse.
   if(growKey!==key){growKey=key;grow=0;fade=0;}
   grow=cityGrowth(grow,{floor:.5+.5*(Number.isFinite(eraPc)?eraPc:1),playing,dt:delta,reducedMotion});
   const wantHouses=(lod===null||lod>=2)&&!cosmic?.hidesMaquettes;   // plongée cosmique : les maquettes de villes s'effacent (fondu existant)
   fade=reducedMotion||!fx.flow?(wantHouses?1:0):fadeStep(fade,wantHouses,delta,CITY_FADE_SEC);
   audOpts.reducedMotion=!!reducedMotion;audOpts.reactivity=reactivity??defaultReactivity(inApp);
   audioPacket(fx.aud?(audioIn??(audio>0?audio:NOLIVE)):NOLIVE,aud,delta,audOpts);
   fp.look=PLANET_LOOKS[planet?.type]||null;
   fp.atmo=atmoL?atmoL.frame(planet?.type,planet?.seed,delta,reducedMotion,fp.aud?.u):null;   // V10.4 : nuages, gaz, voiles, lave, aurores du pack (état réutilisé)
   fp.part=!!fx.part&&tier>=1&&!(cosmic&&cosmic.dive>.02);
   fp.living=!!fx.city&&tier>=1;fp.flow=!!fx.flow;fp.reveal=fx.flow?fade:1;fp.era=Math.max(0,Math.min(5,Math.trunc(era)||0));fp.growth=grow;fp.motion=reducedMotion||tier<1?0:1;fp.wind=reducedMotion||tier<2?0:.6+.4*aud.level;fp.gain=fade*cityLightGain(aud,1);fp.draws=0;fp.reduced=!!reducedMotion;fp.traffic=!!fx.act&&tier>=1;fp.trafficDraws=0;
   // Interactions (?v10act=1) : la ville touchée s'illumine 0,5 s, tient 5 s, s'éteint en 1 s ; en « réduire les animations », lumière seule.
   if(fx.act&&focusI>=0){focusT+=gesture?0:Math.max(0,Math.min(.25,delta||0));const f=tier<1||reducedMotion?(focusT<5.5?1:0):focusT<.6?ease(focusT/.6):focusT<5.5?1:ease(1-(focusT-5.5)/1.2);/* palier 0 ou réduire les animations : rien d'animé (allumé puis éteint net) */fp.focusCity=focusI;fp.focus=f;fp.pop=reducedMotion||tier<1?0:f;if(f<=0&&focusT>5.5)focusI=-1;}
   else{fp.focusCity=-1;fp.focus=fp.pop=0;}
   if(readyKey!==key||!adapter?.ready||!compositor||adapter.detailReady===false)return false;
   try{FA.basis=basis;FA.light=light;FA.audio=audio;FA.time=time;FA.delta=delta;FA.tier=tier;FA.growth=growth;FA.sunIntensity=body.sunI??1;FA.sunColor=body.sun??ONE3;FA.lod=fx.lod&&lod!==null?lod:2;FA.targetCap=targetCap;FA.fp=fp;FA.gesture=gesture;FA.flow=fx.flow;FA.targetPixels=fx.win&&appTier!==undefined?targetPixelsForTier(tier):0;
    const fr=sceneFrame(FA,FR);
    if(cosmic){const w=fr.targetPixels>0?visibleWindow(body,width,height,fr.targetPixels,WIN):null;PA.basis=basis;PA.win=w?w.local:null;PA.zoom=zoom;PA.delta=delta;PA.gesture=gesture;PA.reducedMotion=reducedMotion;PA.tier=tier;PA.lod=fr.lod;PA.type=d.type;PA.body=body;PA.width=width;PA.height=height;PA.music=!!(audioIn?.live||playing);PA.react=audOpts.reactivity;PA.planet=planet;cosmic.prepare(fr,PA);}   // LOT 8 : planète de l'appli (traces, constellation, Code-Planète)
    if(ringL){RA.body=body;RA.basis=basis;RA.viewLight=light;RA.appType=planet?.type;RA.seed=planet?.seed;RA.width=width;RA.height=height;RA.tier=tier;RA.dive=cosmic?cosmic.dive:0;RA.aud=V6?aud.u:null;RA.reduced=!!reducedMotion;}
    fp.ring=V6&&ringL&&ringL.shadow(RA,RING)?RING:null;   // V10.6 : l'anneau ombre la planète (lu par renderer.mjs pendant la composition)
    // V10.9 (Guillaume : « gardes l’aspect photo réaliste des planètes de la v9 », « Mais en mieux ») : en orbite, la planète visitée
    // reste dessinée par le rendu photo V9 (drawBody, via le repli de index.html).
    // V10.9 suite : la plongée aussi reste dessinée par le rendu photo V9 (drawBody) ; cosmic.prepare ci-dessus a déjà mis à jour la plongée.
    // V10.10 : la plongée est rendue par le pack sur la même planète photo (cartes de photo-descent.mjs) ; tant que le fondu n'est pas fini,
    // drawBody dessine la planète photo à l'échelle exacte de la caméra de plongée, et le sol est posé dessus (drawPhotoRings).
    const fade=V110&&cosmic?cosmic.photoFade:-1;fr.photoFade=fade;
    if(PHOTO109&&!(fade>0)){photoRing=!!ringL;return false;}
    if(fade>0&&fade<1){const B=PH.body,k=cosmic.photoMag,pin=cosmic.photoPin;B.x=body.x;B.y=body.y;B.r=body.r;B.at=body.at;B.atmo=body.atmo;PH.fr=fr;PH.W=width;PH.H=height;pend=true;
     const R=body.r/.92,px=body.x+pin[0]*R,py=body.y-pin[1]*R;body.x=px+(body.x-px)*k;body.y=py+(body.y-py)*k;body.r*=k;return false;}
    const ok=compositor.draw(adapter,body,fr,width,height);if(!ok)fail(Error('V10 composition failed'));
    else if(ringL)ringL.draw(RA);   // V10.5 : anneaux par-dessus la planète composée
    return ok;}
   catch(e){fail(e);return false;}
  },
  // V10.9 : la planète visitée passe par drawBody (photo V9) ; index.html appelle ceci juste après drawBody pour reposer les anneaux V10 par-dessus, comme après la composition V10.8.
  drawPhotoRings(){if(pend){pend=false;try{if(!compositor.draw(adapter,PH.body,PH.fr,PH.W,PH.H))fail(Error('V10 composition failed'));}catch(e){fail(e);}return true;}if(!photoRing)return false;photoRing=false;try{return !!ringL&&ringL.draw(RA);}catch(_){return false;}},
  // Picking sans hit-testing GPU : direction du point touché (rayon/sphère côté hôte), puis ville la plus proche dans les données CPU.
  pickCity(dir,maxAngle=.09){
   if(!fx.act||!adapter?.ready||!Array.isArray(dir)||dir.length!==3)return null;const l=Math.hypot(...dir);if(!(l>0))return null;
   let best=-1,bd=Math.cos(maxAngle);adapter.cities.forEach((c,i)=>{const d=(c.dir[0]*dir[0]+c.dir[1]*dir[1]+c.dir[2]*dir[2])/l;if(d>bd){bd=d;best=i;}});
   if(best<0)return null;const c=adapter.cities[best];return {index:best,dir:c.dir.slice(),port:!!c.port,river:!!c.river,tempC:c.tempC};
  },
  focusCity(i){if(!fx.act)return false;focusI=Number.isInteger(i)?i:-1;focusT=0;return focusI>=0;},
  get cities(){if(!adapter?.ready)return [];if(cityKey!==adapter.cities){cityKey=adapter.cities;cityDirs=cityKey.map(c=>c.dir);}return cityDirs;},
  get focus(){focusOut.city=focusI;focusOut.level=fp.focus;return focusOut;},
  leave(){focusI=-1;if(requested!==null)stop();cosmic?.away();},
  contextLost(){fail(Error('V10 context lost'));},
  dispose(){if(closed)return;closed=true;epoch++;requested=readyKey=null;disposeResources();},
  get stats(){return {bake:adapter?.bake??null,target:compositor?.size??null,targetBytes:compositor?.bytes??0,lod,tier:lastTier,flags:fx,growth:grow,draws:fp.draws,trafficDraws:fp.trafficDraws,focus:{city:focusI,level:fp.focus},audio:{bass:aud.sb,mid:aud.sm,high:aud.sh,level:aud.sl,kick:aud.kick,wave:aud.wave,storm:aud.storm,burstAge:aud.burstAge,cap:aud.cap},gpuBytes:(adapter?.gpuBytes??0)+(cosmic?.bytes||0)+(atmoL?.bytes||0)+(ringL?.bytes||0),cacheBytes:adapter?.cacheBytes??0,registry:registrySnapshot(),cosmic:cosmic?cosmic.stats:null,atmo:atmoL?{on:atmoL.on,ready:atmoL.state.ready,mode:atmoL.state.M[0],bytes:atmoL.bytes}:null,rings:ringL?{ready:ringL.ready,draws:ringL.draws}:null};},
  // Pack cosmique : la plongée sous le gros plan n'est permise que si la couche est prête (planète earth, palier ≥ 1).
  get diveable(){return !!cosmic&&cosmic.diveable===true&&!failed&&!closed&&enabled;},
  get covers(){return !!cosmic&&cosmic.covers===true&&!failed&&!closed;},   // V10.10.6 : sol et ciel du village recouvrent tout l'écran
  get diveMinZoom(){return cosmic?cosmic.minZoom:.2;},
  get dive(){return cosmic&&!failed&&!closed?cosmic.dive:0;},
  get state(){return closed?'closed':failed?'fallback':!enabled?'disabled':readyKey?'ready':requested?'loading':'idle';}
 };
}
