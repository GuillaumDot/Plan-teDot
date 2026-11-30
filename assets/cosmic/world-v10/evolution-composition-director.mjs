// Seven family compositions across stages 1..5. CPU-only descriptors.
// channels: natural relief, water/ice, vegetation, settlement, monument, atmosphere.
export const EVOLUTION_FAMILY=Object.freeze({TERRESTRIAL:0,AQUATIC:1,ROCKY:2,VOLCANIC:3,ICY:4,GASEOUS:5,SPECTRAL:6});
const BASE=Object.freeze([
 .85,.45,.8,.8,.8,.5,
 .45,1,.35,.4,.55,.65,
 1,.05,.08,.65,.85,.25,
 .95,.1,.04,.35,.7,.8,
 .8,.95,.05,.3,.65,.6,
 0,0,0,0,0,1,
 .9,.08,.05,.55,.9,.45
]);
const GROWTH=Object.freeze([.12,.3,.52,.76,1]);
function unit(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
export function createEvolutionCompositionDirector(){return {pack:new Float32Array(12),values:new Float32Array(6),family:-1,hidden:false};}
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.hidden=true;return s;}
 const p=s.pack,v=s.values;
 if(input.enabled!==true){p.fill(0);v.fill(0);s.family=-1;return s;}
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5;
 const f=gas?5:Number.isInteger(input.familyIndex)?Math.max(0,Math.min(6,input.familyIndex)):0;
 const stage=Number.isInteger(input.stage)?Math.max(1,Math.min(5,input.stage)):1;
 if(s.hidden){s.hidden=false;dt=0;}
 const alpha=Number.isFinite(dt)&&dt>0?1-Math.exp(-Math.min(dt,.05)*3):0;
 const growth=GROWTH[stage-1],tier=Number.isInteger(input.effectiveTierIndex)?Math.max(0,Math.min(3,input.effectiveTierIndex)):0;
 for(let i=0;i<6;i++){
  const factor=i===3||i===4?growth:i===2?.65+.35*growth:i===5?.7+.3*growth:1;
  const target=unit(BASE[f*6+i]*factor);
  v[i]=gas&&i<5?0:s.family!==f?target:v[i]+(target-v[i])*alpha;
  p[i]=v[i];
 }
 s.family=f;p[6]=stage;p[7]=f;p[8]=gas?0:1;p[9]=gas?1:0;p[10]=(tier+1)*.25;p[11]=growth;
 return s;
}
export function writeEvolutionCompositionInto(out,s,offset=0){for(let i=0;i<12;i++)out[offset+i]=s.pack[i];return out;}
