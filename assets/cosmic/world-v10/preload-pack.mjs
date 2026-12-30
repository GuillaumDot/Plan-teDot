// V10.4.1 · préchargement du pack et des fichiers lourds pendant l'écran de chargement existant (« Voyage interdimensionnel »),
// seulement sous ?world10=1&cosmic=1 (?preload=0 : retour à V10.4.0). Sans ces drapeaux, ce module n'est jamais importé.
// Ordre d'une session : l'hôte V10 est créé tôt (modules, programmes de base), puis en parallèle : ressources du pack (cosmic.warm),
// programmes de toutes les familles compilés ensemble + dessin de chauffe (renderer.prewarm), PNG du pack lus et atlas des planètes
// de l'utilisateur décodés puis envoyés au GPU (atmo-layers.preload), cuisson des mondes (adapter.warm) et fichiers lourds qu'ils
// utilisent (textures de terrain, modèles de villes, végétation) lus une fois pour le cache HTTP. Rien ne s'exécute dans le rendu.
// Garde : au bout de BUDGET_MS l'écran de chargement continue même si un fichier traîne ; le repli est celui de la V10.4.0 (chargement
// à la sélection, sans plantage). La couverture MediaSession (cover-art) n'est pas touchée.
import {resolveTerrain} from './catalog.mjs';
import {EARTH_DETAIL_TILES} from './terrain-texture.mjs';
import {CITY_MODEL_PATHS,CITY_MODEL_PATHS_V105} from './static-glb.mjs';
import {allRecipeFiles} from './atmo-layers.mjs';
import {v106Flag,v107Flag} from './v106-flags.mjs';
import {VEGETATION_PATHS} from './vegetation.mjs';
import {livingPlacement,livingBatches,modelPath} from './living-cities.mjs';
import {canonicalPath} from './resource-registry.mjs';
export const BUDGET_MS=10000,MAX_PLANETS=6;
export function preloadEnabled(search){
 let q;try{q=new URLSearchParams(search||'');}catch(_){return false;}
 return q.get('world10')==='1'&&q.get('cosmic')==='1'&&q.get('preload')!=='0';
}
export const createPreloadState=()=>({on:false,p:0,done:false,ok:false,late:false,ms:0,t0:0,error:null,result:null});
// Chemins (depuis la racine du site) que la sélection de ce monde ira chercher : mêmes fonctions que les chargeurs.
export function assetsForWorld(world,{tier=2}={}){
 const out=new Set(),add=p=>{if(p)out.add(p);};
 if(!world)return [];
 if(world.type==='earth'){
  for(const b of EARTH_DETAIL_TILES){const a=resolveTerrain('earth',b);add(a?.albedo);add(a?.height);}
  for(const p of Object.values(CITY_MODEL_PATHS))add(p);
  if(world.natural?.vegetation?.length)for(const p of Object.values(VEGETATION_PATHS))add(p);
  try{if(tier>=1)for(const b of livingBatches(livingPlacement(world,{tier})))add(canonicalPath(modelPath(b.family,b.variant)));}catch(_){}
 }else{const a=resolveTerrain(world.type,world.natural?.detailBiome);add(a?.albedo);add(a?.height);}
 return [...out];
}
// Lecture complète (cache HTTP) sans décodage ; une erreur n'en arrête aucune autre.
export async function warmUrls(paths,{fetcher=(u,o)=>fetch(u,o),concurrency=4,onProgress=null,base=import.meta.url}={}){
 const queue=[...paths];let n=0,bytes=0,failed=0;
 await Promise.all(Array.from({length:Math.max(1,Math.min(8,concurrency))},async()=>{
  for(let p;(p=queue.shift());){
   try{const r=await fetcher(new URL('../../../'+p,base));if(r.ok)bytes+=(await r.arrayBuffer()).byteLength;else failed++;}catch(_){failed++;}
   onProgress?.(++n/paths.length);
  }
 }));
 return {files:paths.length,bytes,failed};
}
const ZERO=Object.freeze({files:0,atlases:0});
// cosmic-layer n'a pas de minuteur (règle Phase 5) : le sondage de resState se fait ici.
async function waitPack(c,ms){const s=Date.now();let st=c.warm();while(st==='idle'||st==='loading'){if(Date.now()-s>ms)break;await new Promise(r=>setTimeout(r,40));st=c.resState;}return st;}
// Corps de host.preload (focused-host.mjs) : quatre chantiers en parallèle, chacun gardé, progression pondérée.
export async function hostPreload({adapter,cosmic,atmoL,ringL=null,descriptors=[],wanted=[],tier=2,limit=2,fetcher},onProgress=()=>{}){
 const W=[.2,.3,.2,.3],part=[0,0,0,0],errors=[],out={ok:true,errors,warm:null,prewarm:null,atmo:ZERO,rings:0,worlds:0,assets:null};
 const set=(i,f)=>{part[i]=Math.max(part[i],Math.min(1,f));onProgress(part.reduce((s,v,k)=>s+v*W[k],0));};
 const job=async(i,fn)=>{try{return await fn(f=>set(i,f));}catch(e){errors.push(String(e?.message||e));out.ok=false;return null;}finally{set(i,1);}};
 await Promise.all([
  job(0,async()=>{out.warm=cosmic?await waitPack(cosmic,7000):'off';}),
  job(1,async()=>{out.prewarm=await adapter.prewarm?.();}),
  job(2,async f=>{const rg=ringL?.preload?.();out.atmo=atmoL?await atmoL.preload(wanted.slice(0,MAX_PLANETS),f):ZERO;out.rings=rg?await rg:0;}),   // V10.5 : textures des anneaux avec le pack
  job(3,async f=>{
   const paths=new Set(),todo=descriptors.slice(0,limit);let k=0;
   for(const d of todo){const w=await adapter.warm?.(d);if(w){out.worlds++;for(const p of assetsForWorld(w,{tier}))paths.add(p);}f(.5*++k/todo.length);}
   out.assets=await warmUrls([...paths],{fetcher,onProgress:g=>f(.5+.5*g)});
  })
 ]);
 return out;
}
// Appelé par index.html : état partagé avec l'écran de chargement (PDPRE.p, PDPRE.done) et garde de BUDGET_MS.
export async function runPreload(state,{getHost,wanted=()=>[],appTier,mobile=true,budgetMs=BUDGET_MS,now=()=>Date.now(),setT=setTimeout,clearT=clearTimeout,search=globalThis.location?.search,background={}}){
 state.on=true;state.t0=now();state.p=0;state.done=false;
 const end=ok=>{if(state.done)return;state.done=true;state.ok=ok;state.p=1;state.ms=Math.round(now()-state.t0);};
 const timer=setT(()=>{state.late=true;end(false);},budgetMs);
 try{
  const host=await getHost();
  if(!host||typeof host.preload!=='function'){end(false);return state;}
  state.result=await host.preload({wanted,appTier,mobile,onProgress:f=>{if(!state.done)state.p=Math.max(state.p,Math.min(.99,f));}});
  end(!!state.result&&state.result.ok);
 }catch(e){state.error=String(e?.message||e);end(false);}
 finally{clearT(timer);}
 if(backgroundEnabled(search)&&!state.result?.lean)state.bg=scheduleBackgroundPreload({search,...background});   // V10.6 Lot 2 : suite au repos, hors écran de chargement
 return state;
}
// V10.6 Lot 2 (fluidité) : après runPreload, les 11 repères world-v11 (CITY_MODEL_PATHS_V105), les terrains rares (volcanique, alien,
// polaire, désert, île) et les PNG du pack encore froids sont lus un par un pendant les temps morts (requestIdleCallback, sinon
// setTimeout 1,2 s), jamais pendant un geste (busy()), sans nouvelle boucle d’image (RAF) ; toute erreur est avalée (aucun blocage possible).
export const BG_RARE_TYPES=Object.freeze(['volcanic','spectralMetallic','ice','rock','aquatic']),BG_FALLBACK_MS=1200,BG_MIN_IDLE_MS=8;
export const backgroundEnabled=search=>preloadEnabled(search)&&v106Flag(search);
export function backgroundPreloadList(){
 const out=new Set(Object.values(CITY_MODEL_PATHS_V105)),V7=v107Flag(),warm=new Set(allRecipeFiles({atmo:true,fx:true,v107:V7}));
 for(const t of BG_RARE_TYPES){try{const a=resolveTerrain(t);if(a){out.add(a.albedo);out.add(a.height);}}catch(_){}}
 const A='assets/cosmic/world/atmosphere/';
 for(const k of ['cloud','dust','gas','spectral'])for(let i=0;i<8;i++){const f=A+k+'_0'+i+'.png';if(!warm.has(f))out.add(f);}
 for(const m of ['reef','strata','ringdust'])out.add('assets/cosmic/world/detail-masks-v09/'+m+'.png');
 if(V7)for(const f of ['canopy','moraine'].map(m=>'assets/cosmic/world/detail-masks-v09/'+m+'.png').concat(['eruption_00','meteor_00','rain_00','dust_00'].map(n=>'assets/cosmic/world/fx-v07/'+n+'.png')))out.add(f);   // V10.7 : atlas de surface et sprites
 return [...out].filter(Boolean);
}
export function scheduleBackgroundPreload({search=globalThis.location?.search,paths=null,fetcher=(u,o)=>fetch(u,o),busy=()=>false,ric=globalThis.requestIdleCallback,setT=setTimeout,clearT=clearTimeout,base=import.meta.url}={}){
 const st={queue:[],done:0,failed:0,bytes:0,cancelled:false,finished:false,promise:null,cancel:null};
 if(!backgroundEnabled(search)){st.finished=true;st.promise=Promise.resolve(st);st.cancel=()=>{};return st;}
 try{st.queue=[...(paths||backgroundPreloadList())];}catch(_){st.queue=[];}
 let timer=null,resolve;st.promise=new Promise(r=>{resolve=r;});
 const finish=()=>{if(!st.finished){st.finished=true;resolve(st);}};
 const next=()=>{if(st.cancelled)return finish();if(!st.queue.length)return finish();
  try{if(typeof ric==='function')ric(step,{timeout:BG_FALLBACK_MS*4});else timer=setT(()=>step(null),BG_FALLBACK_MS);}catch(_){finish();}};
 const step=async dl=>{
  if(st.cancelled)return finish();
  let idle=true;try{idle=!busy()&&(!dl||typeof dl.timeRemaining!=='function'||dl.didTimeout||dl.timeRemaining()>=BG_MIN_IDLE_MS);}catch(_){idle=true;}
  if(!idle)return next();
  const p=st.queue.shift();
  try{const r=await fetcher(new URL('../../../'+p,base));if(r&&r.ok)st.bytes+=(await r.arrayBuffer()).byteLength;else st.failed++;}catch(_){st.failed++;}
  st.done++;next();
 };
 st.cancel=()=>{st.cancelled=true;try{if(timer!==null)clearT(timer);}catch(_){}finish();};
 next();
 return st;
}
