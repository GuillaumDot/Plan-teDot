// #56 — CPU-only analytical cloud parameters. No GPU resources or imports.
export const ANALYTICAL_CLOUD_VERSION=1;
export const CLOUD_LAYER_COUNT=3;
export const CLOUD_STRIDE=4;
const SPEED=Object.freeze([0.018,0.009,0.004]);
const TAU=6.283185307179586;
function unit(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
function signed(x){return Number.isFinite(x)?Math.max(-1,Math.min(1,x)):0;}
function wrap(x){return x-TAU*Math.floor(x/TAU);}
export function createAnalyticalCloudLayers(seed=1){
 const phases=new Float32Array(3);
 let x=(seed>>>0)||1;
 for(let i=0;i<3;i++){x^=x<<13;x^=x>>>17;x^=x<<5;phases[i]=(x>>>0)/4294967296*TAU;}
 return {phases,pack:new Float32Array(12),audioDrift:0,audioDensity:0,wasHidden:false,gas:false};
}
// input is caller-owned: enabled, isPageHidden, familyKey, isGasGiant,
// windX, windY, humidity, bass, mid, treble, effectiveTierIndex.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.wasHidden=true;return s;}
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse';
 if(gas!==s.gas){s.pack.fill(0);s.gas=gas;}
 if(input.enabled!==true){s.pack.fill(0);s.audioDrift=0;s.audioDensity=0;return s;}
 if(s.wasHidden){s.wasHidden=false;return s;}
 if(!Number.isFinite(dt)||dt<=0)return s;
 dt=Math.min(dt,0.05);
 const tier=Number.isInteger(input.effectiveTierIndex)?Math.max(0,Math.min(3,input.effectiveTierIndex)):0;
 const count=tier===0?1:tier===1?2:3;
 const humidity=unit(input.humidity);
 const wx=signed(input.windX),wy=signed(input.windY);
 const a=1-Math.exp(-dt*2);
 s.audioDrift+=(0.35*unit(input.bass)-s.audioDrift)*a;
 s.audioDensity+=(0.12*unit(input.mid)+0.06*unit(input.treble)-s.audioDensity)*a;
 for(let i=0;i<3;i++){
  const k=i*4;
  if(i>=count){s.pack[k]=0;s.pack[k+1]=0;s.pack[k+2]=0;s.pack[k+3]=0;continue;}
  // Gas giants use zonal bands, never ground weather or solid relief.
  const wind=gas?(i%2===0?1:-1)*(0.4+0.6*Math.abs(wx)):wx;
  s.phases[i]=wrap(s.phases[i]+dt*SPEED[i]*wind*(1+s.audioDrift));
  s.pack[k]=s.phases[i];
  s.pack[k+1]=gas?0:wy*SPEED[i];
  s.pack[k+2]=unit((gas?0.65:humidity)*(1-i*0.2)+s.audioDensity);
  s.pack[k+3]=gas?2:1;
 }
 return s;
}
// Each vec4: phase, meridional drift, density, mode (0 off, 1 cloud, 2 gas band).
export function writeAnalyticalCloudsInto(out,s,offset=0){
 for(let i=0;i<12;i++)out[offset+i]=s.pack[i];
 return out;
}
