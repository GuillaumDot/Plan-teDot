// #69 — isolated CPU ecotone descriptors, linear color contract.
export const ECOTONE_KIND=Object.freeze({MELTWATER:1,THERMAL_REEF:2,RUNIC_SPORES:3,INDUSTRIAL_PURIFICATION:4,OROGRAPHIC_RAIN:5,GAS_SHEAR:6});
function u(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
export function createBiomeEcotoneInteractions(seed=1){
 return {pack:new Float32Array(12),weights:new Float32Array(6),phase:(seed>>>0)/4294967296,hidden:false,gas:false};
}
// Inputs are normalized frontier strengths and climate values.
// Output: six weights, phase, windX, windY, gas flag, wetness, pollution.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.hidden=true;return s;}
 const p=s.pack,w=s.weights;
 if(input.enabled!==true){p.fill(0);w.fill(0);return s;}
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5;
 if(s.hidden){s.hidden=false;dt=0;}
 const d=Number.isFinite(dt)?Math.max(0,Math.min(.05,dt)):0;
 const alpha=1-Math.exp(-d/1.8);
 const windX=Number.isFinite(input.windX)?Math.max(-1,Math.min(1,input.windX)):0;
 const windY=Number.isFinite(input.windY)?Math.max(-1,Math.min(1,input.windY)):0;
 const humidity=u(input.humidity),pollution=u(input.pollution);
 const tier=Number.isInteger(input.effectiveTierIndex)?Math.max(0,Math.min(3,input.effectiveTierIndex)):0;
 const cap=(tier+1)*.25;
 for(let i=0;i<6;i++){
  let t=0;
  if(gas){if(i===5)t=u(input.zonalShear);}
  else if(i===0)t=u(input.glacierDesert)*u(input.meltRate);
  else if(i===1)t=u(input.volcanoOcean)*u(input.geothermal);
  else if(i===2)t=u(input.forestArcane)*humidity;
  else if(i===3)t=u(input.industryForest)*pollution;
  else if(i===4)t=u(input.oceanMountain)*humidity*u(input.windwardSlope);
  t*=cap;
  w[i]=(gas&&i<5)||(!gas&&i===5)?0:Math.min(cap,w[i]+(t-w[i])*alpha);
  p[i]=w[i];
 }
 s.gas=gas;s.phase=(s.phase+d*(.04+.12*Math.hypot(windX,windY)))%1;
 p[6]=s.phase;p[7]=windX;p[8]=windY;p[9]=gas?1:0;
 p[10]=gas?0:u(w[0]+w[4]);p[11]=gas?0:pollution;
 return s;
}
export function writeBiomeEcotoneInto(out,s,offset=0){for(let i=0;i<12;i++)out[offset+i]=s.pack[i];return out;}
