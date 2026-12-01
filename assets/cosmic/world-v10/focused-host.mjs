// Host-driven focused-planet integration; no RAF, audio engine or persistence.
import {createWorldAdapter,eligibleWorld} from './app-adapter.mjs';
import {createSceneCompositor,sceneFrame,createSceneFrame} from './scene-bridge.mjs';
import {registrySnapshot} from './resource-registry.mjs';
import {fpFlags,v10Tier,lodLevel,targetCapForTier,targetPixelsForTier,audioPacket,cityGrowth,cityLightGain,fadeStep,defaultReactivity,shouldWarmHost,CITY_FADE_SEC,createCosmicRuntime,initializeCosmicPlanet,updateInPlace as updateCosmicRuntime,cosmicContextLost,cosmicContextRestored,COSMIC_MODULE_FLAGS} from './full-potential.mjs';
const NOLIVE=Object.freeze({live:0});
const TYPES=Object.freeze({0:'rock',1:'aquatic',2:'gas',3:'ice',4:'volcanic',6:'spectralMetallic',9:'spectralMetallic',10:'rock',11:'earth'});
export function legacyDescriptor(p){
 if(!p||!Object.hasOwn(TYPES,p.type))return null;
 const d={type:TYPES[p.type],seed:p.seed,generatorVersion:p.generatorVersion};
 return eligibleWorld(d)?d:null;
}
export function createFocusedHost(gl,{enabled=false,makeAdapter=createWorldAdapter,makeCompositor=createSceneCompositor,onFallback=()=>{},search='',cosmic=null}={}){
 if(cosmic) cosmic.otherBytes=()=>Math.max(cosmic.baseReserve??0,(adapter?.gpuBytes??0)+(compositor?.bytes??0));
 const sceneOut=createSceneFrame(),sceneIn={},defaultSun=Object.freeze([1,1,1]);let cachedType,cachedSeed,cachedVersion,cachedKey=null;
 function keyFor(d){if(cachedType!==d.type||cachedSeed!==d.seed||cachedVersion!==d.generatorVersion){cachedType=d.type;cachedSeed=d.seed;cachedVersion=d.generatorVersion;cachedKey=JSON.stringify([d.type,d.seed,d.generatorVersion]);}return cachedKey;}
 const fx=fpFlags(search);const experimental=COSMIC_MODULE_FLAGS.some(m=>fx[m[2]]);let runtime=null,runtimeKey=null,runtimeInitialized=false,runtimeGeo=null,lost=false;const frameInput={pixelX:0,pixelY:0,width:1,height:1,timeSec:0};const runtimeInput={isPageHidden:false,isGasGiant:false,frame:frameInput,audio:null};let lod=null,lastTier=-1,grow=0,growKey=null,fade=0;
 const aud={},audOpts={reducedMotion:false,reactivity:'full'};   // paquet audio et options réutilisés : aucune allocation par image
 let focusI=-1,focusT=9,cityDirs=null,cityKey=null;const focusOut={city:-1,level:0};   // objets réutilisés : aucune allocation par image ni au tap
 const ease=u=>u<=0?0:u>=1?1:u*u*(3-2*u);
 const fp={aud,part:false,partAudio:true,reduced:false,pop:0,living:false,traffic:false,trafficDraws:0,era:5,growth:1,motion:1,wind:0,gain:1,focusCity:-1,focus:0,draws:0};
 let initToken=0,safeLatched=false,resumeVisual=false;let adapter=null,compositor=null,initializing=null,requested=null,readyKey=null,epoch=0,closed=false,failed=false;
 function stop(){epoch++;requested=readyKey=null;if(adapter)void adapter.select(null).catch(()=>{});}
 function disposeResources(){initToken++;initializing=null;compositor?.dispose();adapter?.dispose();compositor=adapter=null;}
 function fail(error){if(failed||closed)return;failed=true;epoch++;requested=readyKey=null;disposeResources();try{onFallback(error);}catch(_){}}
 async function initialize(){
  if(closed||failed||lost||!enabled)return false;
  if(initializing)return initializing;
  const token=++initToken;
  initializing=(async()=>{try{
   adapter=makeAdapter({enabled:true,onFallback:e=>{if(token===initToken&&!lost&&!closed)fail(e);},cosmic,packRequested:!safeLatched&&fx.cosmicDirectorsCutV1===true});
   const owner=adapter,ok=await owner.init(gl);
   if(closed||failed||lost||token!==initToken||adapter!==owner){owner.dispose();return false;}
   if(!ok){fail(Error('V10 host initialization failed'));return false;}
   compositor=makeCompositor(gl);if(lastTier>=0)owner.setTier?.(lastTier,{smooth:fx.smooth,flow:fx.flow});return true;
  }catch(e){if(token===initToken&&!lost&&!closed)fail(e);return false;}})();
  return initializing;
 }
 function request(d,key){
  requested=key;readyKey=null;const id=++epoch;
  void (async()=>{if(!await initialize()||closed||failed||id!==epoch)return;
   try{const ok=await adapter.select(d);if(id!==epoch||closed||failed)return;if(ok)readyKey=key;else fail(Error('V10 selection unavailable'));}
   catch(e){if(id===epoch)fail(e);}
  })();
 }
 function onLost(e){if(closed)return;e?.preventDefault?.();if(lost)return;lost=true;epoch++;requested=readyKey=null;if(runtime)cosmicContextLost(runtime);disposeResources();initializing=null;}
 function onRestored(){if(closed||!lost)return;lost=false;failed=false;initializing=null;if(runtime)cosmicContextRestored(runtime);}
 if(experimental){gl.canvas.addEventListener('webglcontextlost',onLost);gl.canvas.addEventListener('webglcontextrestored',onRestored);}
 let removeDiag=null;
 const host={
  draw({planet,body,basis,light,width,height,audio=0,time=0,delta=0,tier=2,growth=1,appTier,mobile=true,px,gesture=false,era=5,eraPc=1,playing=false,reducedMotion=false,inApp=false,audioIn=null,reactivity}={}){
   if(closed||failed||lost||!enabled)return false;
   if(typeof document!=='undefined'&&document.hidden){resumeVisual=true;return false;}
   if(resumeVisual){delta=0;resumeVisual=false;}
   fp.globalFrameTime=time;
   let targetCap=0;
   if(fx.lod&&appTier!==undefined){
    // Dot Design §0 et §2 : palier V10 0..3, cache par palier, LOD selon la taille à l'écran (V9 sous 64 px).
    tier=v10Tier(appTier,mobile);targetCap=targetCapForTier(tier);
    lod=lodLevel(lod,px,gesture);
    if(tier!==lastTier){lastTier=tier;adapter?.setTier?.(tier,{smooth:fx.smooth,flow:fx.flow});}
    if(lod===0){
     // ?v10flow : préparer cuisson et modèles dès l'approche, tout en laissant V9 à l'écran tant que le LOD est 0.
     const d0=legacyDescriptor(planet),warm=fx.flow&&shouldWarmHost(px)&&d0;
     if(warm){const key=keyFor(d0);if(requested!==key)request(d0,key);}
     else if(requested!==null)stop();
     return false;
    }
   }
   const d=legacyDescriptor(planet);
   if(!d){if(requested!==null)stop();return false;}
   const key=keyFor(d);
   if(requested!==key)request(d,key);
   // V10fp villes : ère atteinte, croissance pendant l'écoute du morceau de la planète, lumière la nuit suivant la basse.
   if(growKey!==key){growKey=key;grow=0;fade=0;}
   grow=cityGrowth(grow,{floor:.5+.5*(Number.isFinite(eraPc)?eraPc:1),playing,dt:delta,reducedMotion});
   const wantHouses=lod===null||lod>=2;
   fade=reducedMotion||!fx.flow?(wantHouses?1:0):fadeStep(fade,wantHouses,delta,CITY_FADE_SEC);
   audOpts.reducedMotion=!!reducedMotion;audOpts.reactivity=reactivity??defaultReactivity(inApp);
   audioPacket(fx.aud?(audioIn??(audio>0?audio:NOLIVE)):NOLIVE,aud,delta,audOpts);
   if(cosmic) cosmic.updateAudioEnvelopeInPlace(cosmic.envelope,aud.u[0],aud.u[1],aud.u[2],delta);
   fp.part=!!fx.part&&tier>=1;
   fp.living=!!fx.city&&tier>=1;fp.flow=!!fx.flow;fp.reveal=fx.flow?fade:1;fp.era=Math.max(0,Math.min(5,Math.trunc(era)||0));fp.growth=grow;fp.motion=reducedMotion||tier<1?0:1;fp.wind=reducedMotion||tier<2?0:.6+.4*aud.level;fp.gain=fade*cityLightGain(aud,1);fp.draws=0;fp.reduced=!!reducedMotion;fp.traffic=!!fx.act&&tier>=1;fp.trafficDraws=0;
   // Interactions (?v10act=1) : la ville touchée s'illumine 0,5 s, tient 5 s, s'éteint en 1 s ; en « réduire les animations », lumière seule.
   if(fx.act&&focusI>=0){focusT+=gesture?0:Math.max(0,Math.min(.25,delta||0));const f=tier<1||reducedMotion?(focusT<5.5?1:0):focusT<.6?ease(focusT/.6):focusT<5.5?1:ease(1-(focusT-5.5)/1.2);/* palier 0 ou réduire les animations : rien d'animé (allumé puis éteint net) */fp.focusCity=focusI;fp.focus=f;fp.pop=reducedMotion||tier<1?0:f;if(f<=0&&focusT>5.5)focusI=-1;}
   else{fp.focusCity=-1;fp.focus=fp.pop=0;}
   if(experimental&&!safeLatched){
    if(runtimeKey!==key){let seed=0;const str=String(d.seed);for(let j=0;j<str.length;j++)seed=Math.imul(seed,31)+str.charCodeAt(j)|0;runtime=createCosmicRuntime(fx,seed,tier);runtimeKey=key;runtimeInitialized=false;runtimeGeo=null;}
    runtimeInput.isPageHidden=typeof document!=='undefined'&&document.hidden;runtimeInput.isGasGiant=d.type==='gas';runtimeInput.audio=aud.u;
    frameInput.width=width;frameInput.height=height;frameInput.timeSec=time;frameInput.pixelX=body.x;frameInput.pixelY=body.y;
    if(!runtimeInitialized&&!runtimeInput.isPageHidden&&readyKey===key&&adapter?.ready){runtimeGeo=buildFallbackGeography(runtime.states[70].seed,d.type,adapter);initializeCosmicPlanet(runtime,runtimeGeo);runtimeInitialized=true;}
    updateCosmicRuntime(runtime,delta,runtimeInput);fp.cosmicRuntime=runtime;
    if(runtime.safeMode){safeLatched=true;fp.cosmicRuntime=null;epoch++;requested=readyKey=null;disposeResources();return false;}
   }
   if(readyKey!==key||!adapter?.ready||!compositor||adapter.detailReady===false)return false;
   try{sceneIn.basis=basis;sceneIn.light=light;sceneIn.audio=audio;sceneIn.time=time;sceneIn.delta=delta;sceneIn.tier=tier;sceneIn.growth=growth;sceneIn.sunIntensity=body.sunI??1;sceneIn.sunColor=body.sun??defaultSun;sceneIn.lod=fx.lod&&lod!==null?lod:2;sceneIn.targetCap=targetCap;sceneIn.fp=fp;sceneIn.gesture=gesture;sceneIn.flow=fx.flow;sceneIn.targetPixels=fx.win&&appTier!==undefined?targetPixelsForTier(tier):0;const ok=compositor.draw(adapter,body,sceneFrame(sceneIn,sceneOut),width,height);if(!ok)fail(Error('V10 composition failed'));return ok;}
   catch(e){fail(e);return false;}
  },
  // Picking sans hit-testing GPU : direction du point touché (rayon/sphère côté hôte), puis ville la plus proche dans les données CPU.
  pickCity(dir,maxAngle=.09){
   if(!fx.act||!adapter?.ready||!Array.isArray(dir)||dir.length!==3)return null;const l=Math.hypot(...dir);if(!(l>0))return null;
   let best=-1,bd=Math.cos(maxAngle);adapter.cities.forEach((c,i)=>{const d=(c.dir[0]*dir[0]+c.dir[1]*dir[1]+c.dir[2]*dir[2])/l;if(d>bd){bd=d;best=i;}});
   if(best<0)return null;const c=adapter.cities[best];return {index:best,dir:c.dir.slice(),port:!!c.port,river:!!c.river,tempC:c.tempC};
  },
  focusCity(i){if(!fx.act)return false;focusI=Number.isInteger(i)?i:-1;focusT=0;return focusI>=0;},
  get cities(){if(!adapter?.ready)return [];if(cityKey!==adapter.cities){cityKey=adapter.cities;cityDirs=cityKey.map(c=>c.dir);}return cityDirs;},
  get focus(){focusOut.city=focusI;focusOut.level=fp.focus;return focusOut;},
  leave(){focusI=-1;if(requested!==null)stop();},
  contextLost(){if(experimental)onLost();else fail(Error('V10 context lost'));},contextRestored(){if(experimental)onRestored();},
  dispose(){if(closed)return;closed=true;removeDiag?.();if(experimental){gl.canvas.removeEventListener('webglcontextlost',onLost);gl.canvas.removeEventListener('webglcontextrestored',onRestored);}epoch++;requested=readyKey=null;disposeResources();},
  get stats(){return {bake:adapter?.bake??null,target:compositor?.size??null,targetBytes:compositor?.bytes??0,lod,tier:lastTier,flags:fx,growth:grow,draws:fp.draws,trafficDraws:fp.trafficDraws,focus:{city:focusI,level:fp.focus},audio:{bass:aud.sb,mid:aud.sm,high:aud.sh,level:aud.sl,kick:aud.kick,wave:aud.wave,storm:aud.storm,burstAge:aud.burstAge,cap:aud.cap},gpuBytes:adapter?.gpuBytes??0,cacheBytes:adapter?.cacheBytes??0,registry:registrySnapshot()};},
  get state(){return closed?'closed':failed?'fallback':!enabled?'disabled':readyKey?'ready':requested?'loading':'idle';}
 };
 if(typeof document!=='undefined'&&(new URLSearchParams(search).get('diagnostics')==='1'||new URLSearchParams(window.location.search).get('diagnostics')==='1')) removeDiag=mountFocusedDiagnostics(host);
 return host;
}

 // Experimental local geography only; not a sample of the baked legacy terrain.
 function buildFallbackGeography(seed,type,adapter){
 const familyIndex=type==='earth'?0:type==='aquatic'?1:type==='rock'?2:type==='volcanic'?3:type==='ice'?4:type==='gas'?5:6;
 const gas=familyIndex===5;
 const p={seed,familyIndex,isGasGiant:gas,stage:1,reliefKind:gas?8:1,reliefRadius:.1,reliefAmplitude:.02,terrainHeight:0,biomeKind:gas?10:familyIndex===4?5:familyIndex===3?6:familyIndex===2?7:1,biomeDensity:.5,biomeHeight:.02,humidity:.5,temperature:.5,focalKind:2,socketSites:[],zones:new Float32Array(36),productionRouteTargets:new Float32Array(18)};
 if(gas)return p;
 let state=seed>>>0||1;function rand(){state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;}
 const angle=rand()*Math.PI*2,sample=new Float32Array(2);
 for(let i=0;i<6;i++){
 let x=0,z=0,gx=0,gz=0,h=0,ok=false;const k=i%3+1,samples=new Float32Array(4);
 for(let attempt=0;attempt<128&&!ok;attempt++){const a=angle+i*Math.PI/3+rand()*.8,r=.15+rand()*.65;x=Math.cos(a)*r;z=Math.sin(a)*r;gx=Math.cos(a);gz=Math.sin(a);if(!adapter.sampleTerrain(x,Math.sqrt(1-x*x-z*z),z,sample)||sample[1]>.005||sample[0]<=.02)continue;h=sample[0];ok=true;for(let j=0;j<4;j++){const xx=x+(j%2?1:-1)*.02,zz=z+(j<2?1:-1)*.02;if(!adapter.sampleTerrain(xx,Math.sqrt(1-xx*xx-zz*zz),zz,sample)||sample[1]>.005||Math.abs(sample[0]-h)>.01){ok=false;break;}samples[j]=sample[0];}}
 if(!ok){p.socketSites.push(null);continue;}
 p.socketSites.push({x,z,snapRadius:.08,preferredKind:k,width:.04,length:.04,candidates:new Float32Array([x,z,h,0,k,gx,gz,0]),footprintSamples:samples});
 const j=i*6;p.zones[j]=i+1;p.zones[j+1]=k;p.zones[j+4]=.7;p.zones[j+5]=1;
 p.productionRouteTargets[i*3]=x+gx*.18;p.productionRouteTargets[i*3+1]=z+gz*.18;
 }
 return p;
 }

// Opt-in diagnostics: DOM only, no RAF, GPU query, audio or persistence.
function mountFocusedDiagnostics(host){
 const button=document.createElement('button'), panel=document.createElement('section'), output=document.createElement('pre');
 button.id='diag-toggle';panel.id='diag-overlay';
 button.type='button';button.textContent='📊 Diagnostics';button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls',panel.id);
 button.style.cssText='position:fixed;right:max(12px,env(safe-area-inset-right));top:calc(env(safe-area-inset-top) + 72px);z-index:2147483646;padding:8px 12px;color:#9df;background:rgba(0,0,0,.78);border:1px solid rgba(255,255,255,.2);border-radius:6px;font:12px/1.2 sans-serif;touch-action:manipulation';
 panel.style.cssText='position:fixed;right:max(12px,env(safe-area-inset-right));top:calc(env(safe-area-inset-top) + 120px);max-width:calc(100vw - 32px);max-height:60vh;overflow:auto;z-index:2147483645;padding:12px;background:rgba(0,0,0,.78);color:white;border-radius:8px;box-sizing:border-box;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .3s ease,visibility .3s';
 panel.setAttribute('aria-label','Diagnostics moteur');panel.setAttribute('aria-hidden','true');output.style.cssText='white-space:pre-wrap;margin:0;font:12px monospace';panel.appendChild(output);
 let timer=null,open=false,disposed=false;
 function refresh(){const s=host.stats;output.textContent='DIAGNOSTICS — moteur focalisé\nÉtat : '+host.state+'\nTier : '+(s.tier>=0?s.tier:'non mesuré')+'\nDraws (compteur hôte) : '+s.draws+'\nGPU suivi : '+((s.gpuBytes+s.targetBytes)/1048576).toFixed(2)+' Mio (partiel)\nFPS / ms / VRAM totale / privé : non mesurés';}
 function toggle(){if(disposed)return;open=!open;panel.classList.toggle('show',open);panel.style.opacity=open?'1':'0';panel.style.visibility=open?'visible':'hidden';panel.style.pointerEvents=open?'auto':'none';button.setAttribute('aria-expanded',String(open));panel.setAttribute('aria-hidden',String(!open));if(!open){clearInterval(timer);timer=null;}else{refresh();timer=setInterval(refresh,1000);}}
 function mount(){if(disposed||document.getElementById(button.id)||document.getElementById(panel.id))return;document.body.append(button,panel);}
 host.toggleDiag=toggle;
 button.addEventListener('click',toggle);if(document.body)mount();else document.addEventListener('DOMContentLoaded',mount,{once:true});
 return ()=>{disposed=true;clearInterval(timer);document.removeEventListener('DOMContentLoaded',mount);button.removeEventListener('click',toggle);button.remove();panel.remove();delete host.toggleDiag;};
}
