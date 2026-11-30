// #54 — Rare cosmic events. CPU-only, deterministic, isolated leaf.
export const RARE_EVENT=Object.freeze({NONE:0,METEOR:1,AURORA:2,SOLAR_FLARE:3,COMET:4,SURFACE_IMPACT:5});
export const RARE_EVENT_CONFIG=Object.freeze({minCooldown:90,maxCooldown:180,peakHigh:0.82,peakLow:0.55,peakWindow:15});
export function createRareCosmicEvents(seed=1){
 return {rng:(seed>>>0)||1,clock:0,nextAt:90,kind:0,elapsed:0,duration:0,weight:0,strength:0,peakArmed:true,wasHidden:false,serial:0,params:new Float32Array(4)};
}
function random(s){
 let x=s.rng;x^=x<<13;x^=x>>>17;x^=x<<5;s.rng=x>>>0;return s.rng/4294967296;
}
function clear(s){s.kind=0;s.elapsed=0;s.duration=0;s.weight=0;s.strength=0;s.params.fill(0);}
function unit(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
function smooth(x){x=unit(x);return x*x*(3-2*x);}
function start(s,gas,peak){
 const n=gas?4:5;
 s.kind=1+Math.floor(random(s)*n);
 s.duration=s.kind===RARE_EVENT.COMET?12:s.kind===RARE_EVENT.AURORA?10:5;
 s.elapsed=0;s.strength=0.45+0.35*peak;s.serial++;
 s.params[0]=random(s);s.params[1]=random(s);s.params[2]=random(s);s.params[3]=s.strength;
 s.nextAt=s.clock+s.duration+90+90*random(s);
}
// input: existing audio envelopes bass/mid/treble/kick, root dt in seconds.
// Caller owns input and state; no allocations or graphics calls here.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.wasHidden=true;return s;}
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse';
 if(gas&&s.kind===RARE_EVENT.SURFACE_IMPACT)clear(s);
 if(input.enabled!==true){clear(s);return s;}
 const peak=Math.max(unit(input.bass),unit(input.mid),unit(input.treble),unit(input.kick));
 if(s.wasHidden){s.wasHidden=false;s.peakArmed=peak<0.55;return s;}
 if(!Number.isFinite(dt)||dt<=0)return s;
 dt=Math.min(dt,0.05);s.clock+=dt;
 const rising=s.peakArmed&&peak>=0.82;
 if(peak<0.55)s.peakArmed=true;else if(rising)s.peakArmed=false;
 if(s.kind!==0){
  s.elapsed+=dt;
  if(s.elapsed>=s.duration){clear(s);return s;}
  s.weight=s.strength*smooth(s.elapsed/0.8)*smooth((s.duration-s.elapsed)/1.5);
  return s;
 }
 if(s.clock>=s.nextAt||(rising&&s.clock>=s.nextAt-15))start(s,gas,peak);
 return s;
}
// CPU output only; caller submits weight to #64 and owns uniform upload.
export function writeRareEventInto(out,s){
 out[0]=s.kind;out[1]=s.weight;out[2]=s.elapsed;out[3]=s.duration;
 out[4]=s.params[0];out[5]=s.params[1];out[6]=s.params[2];out[7]=s.params[3];return out;
}
