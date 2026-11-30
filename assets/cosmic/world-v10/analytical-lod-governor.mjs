// #55 — CPU-only analytical LOD. No leaf imports or GPU resources.
export const ANALYTICAL_LOD_VERSION=1;
export const LOD_CHANNEL=Object.freeze({DETAIL:0,RELIEF:1,BIOME:2,SETTLEMENT:3,CLOUD:4,ATMOSPHERE:5});
const CAPS=Object.freeze([0.25,0.5,0.75,1]);
function unit(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
function smooth(x){x=unit(x);return x*x*(3-2*x);}
export function createAnalyticalLodGovernor(){
 return {values:new Float32Array(6),target:new Float32Array(6),distanceRadii:0,tier:0,wasHidden:false,initialized:false};
}
// cameraDistance: center-to-camera distance; planetRadius: same units.
// dt: root-clamped seconds. Input and state are caller-owned.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.wasHidden=true;return s;}
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse';
 const v=s.values,t=s.target;
 if(gas){v[1]=v[2]=v[3]=0;t[1]=t[2]=t[3]=0;}
 if(input.enabled!==true){v.fill(0);t.fill(0);s.initialized=false;return s;}
 if(s.wasHidden){s.wasHidden=false;return s;}
 if(!Number.isFinite(dt)||dt<=0)return s;
 if(!Number.isFinite(input.cameraDistance)||input.cameraDistance<0||!Number.isFinite(input.planetRadius)||input.planetRadius<=0){v.fill(0);t.fill(0);s.initialized=false;return s;}
 const tier=Number.isInteger(input.effectiveTierIndex)?Math.max(0,Math.min(3,input.effectiveTierIndex)):0;
 const d=Math.max(0,input.cameraDistance/input.planetRadius-1);
 const cap=CAPS[tier];
 s.distanceRadii=d;s.tier=tier;
 t[0]=cap*(1-smooth((d-0.1)/12));
 t[1]=gas?0:cap*(1-smooth((d-0.05)/2));
 t[2]=gas?0:cap*(1-smooth((d-0.1)/5));
 t[3]=gas?0:cap*(1-smooth((d-0.02)/0.8));
 t[4]=cap*(1-smooth((d-0.2)/18));
 t[5]=cap*(1-smooth((d-2)/40));
 const alpha=1-Math.exp(-Math.min(dt,0.05)*6);
 for(let i=0;i<6;i++){
  // Immediate budget reduction; gradual quality recovery.
  v[i]=Math.min(cap,s.initialized?v[i]+(t[i]-v[i])*alpha:t[i]);
 }
 s.initialized=true;return s;
}
// Caller supplies preallocated destination; no uniform upload here.
export function writeAnalyticalLodInto(out,s){
 for(let i=0;i<6;i++)out[i]=s.values[i];
 return out;
}
