// CPU-only analytical relief descriptors; no GPU resources or leaf imports.
export const RELIEF_VERSION=1;
export const RELIEF_KIND=Object.freeze({NONE:0,MASSIF:1,PLATEAU:2,CALDERA:3,ROCK:4,TREE_CROWN:5,DUNE:6,ICE:7,GAS_TOWER:8});
const TAU=6.283185307179586;
function unit(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
function smooth(x){x=unit(x);return x*x*(3-2*x);}
function hash(seed){let x=seed|0;x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)/4294967296;}
export function createProceduralReliefModels(seed=1){
 return {seed:seed|0,pack:new Float32Array(8),kind:0,phase:hash(seed)*TAU,wasHidden:false};
}
function clear(s){s.kind=0;s.pack.fill(0);return s;}
// Coordinates for sampleReliefHeight are local, normalized by feature radius.
export function sampleReliefHeight(kind,x,y,seed=1){
 if(!Number.isFinite(x)||!Number.isFinite(y))return 0;
 const a=Math.atan2(y,x),r=Math.hypot(x,y),h=hash(seed),angle=a+h*TAU;
 const facet=0.82+0.18*Math.cos(5*angle);
 const q=r/facet;
 switch(kind){
 case 1:return Math.max(0,1-q)*(0.75+0.25*Math.cos(3*angle)**2);
 case 2:return Math.floor(5*unit(1-q))/5;
 case 3:return 0.8*Math.exp(-((r-0.55)**2)*35)*(1-smooth((r-0.75)/0.25));
 case 4:return Math.max(0,1-q)**0.7;
 case 5:return Math.sqrt(Math.max(0,1-r*r))*(0.85+0.15*Math.cos(7*angle));
 case 6:return Math.max(0,1-r*r)*Math.exp(-4*(x-0.2)**2);
 case 7:return Math.max(0,1-Math.max(Math.abs(x),Math.abs(y))*1.4)**1.5;
 default:return 0; // gas towers never contribute solid terrain height
 }
}
// Input: enabled, isPageHidden, familyKey, isGasGiant, kind,
// effectiveTierIndex, radius, amplitude, wind, terrainHeight.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.wasHidden=true;return s;}
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse';
 const kind=input.kind;
 if(input.enabled!==true||!Number.isInteger(kind)||kind<1||kind>8||(gas?kind!==8:kind===8))return clear(s);
 if(!Number.isFinite(input.radius)||input.radius<=0||(!gas&&!Number.isFinite(input.terrainHeight)))return clear(s);
 if(s.wasHidden){s.wasHidden=false;dt=0;}
 const tier=Number.isInteger(input.effectiveTierIndex)?Math.max(0,Math.min(3,input.effectiveTierIndex)):0;
 const p=s.pack;
 if(gas&&Number.isFinite(dt)&&dt>0){
  const wind=Number.isFinite(input.wind)?Math.max(-1,Math.min(1,input.wind)):0;
  s.phase=(s.phase+Math.min(dt,0.05)*wind*0.12+TAU)%TAU;
 }
 s.kind=kind;p[0]=kind;p[1]=input.radius;p[2]=unit(input.amplitude);p[3]=(tier+1)*0.25;
 p[4]=gas?0:input.terrainHeight;p[5]=gas?0:1;p[6]=s.phase;p[7]=hash(s.seed);
 return s;
}
// vec4 0: kind, radius, normalized amplitude, detail budget.
// vec4 1: terrain anchor, solid lock, phase, deterministic variation.
export function writeProceduralReliefInto(out,s,offset=0){
 for(let i=0;i<8;i++)out[offset+i]=s.pack[i];
 return out;
}
