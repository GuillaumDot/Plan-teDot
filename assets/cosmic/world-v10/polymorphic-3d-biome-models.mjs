// Ten analytical biome micro-generators. No mesh or leaf imports.
export const BIOME_VERSION=1;
export const BIOME_KIND=Object.freeze({FOREST:1,GRASSLAND:2,DESERT:3,TUNDRA:4,GLACIAL:5,VOLCANIC:6,ROCKY:7,WETLAND:8,REEF:9,GAS_BANDS:10});
function u(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
function hash(x){x|=0;x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)/4294967296;}
export function createPolymorphicBiomeModels(seed=1){return {seed:seed|0,pack:new Float32Array(12),phase:0,hidden:false};}
export function sampleBiomeMicroHeight(kind,x,y,seed=1){
 if(!Number.isFinite(x)||!Number.isFinite(y))return 0;
 const r=Math.hypot(x,y),b=Math.max(0,1-r),a=Math.atan2(y,x)+hash(seed)*6.2831853;
 switch(kind){
 case 1:return Math.sqrt(Math.max(0,1-r*r))*(.8+.2*Math.cos(7*a));
 case 2:return b*b*(.5+.5*Math.cos(9*a)**2);
 case 3:return b*Math.exp(-5*(x-.2)**2);
 case 4:return b*.3*(.5+.5*Math.sin(12*x+8*y)**2);
 case 5:return b*(.5+.5*Math.abs(Math.cos(4*a)));
 case 6:return b*Math.exp(-25*(r-.5)**2);
 case 7:return b*(.6+.4*Math.cos(5*a)**2);
 case 8:return b*.25*(.5+.5*Math.cos(13*a)**2);
 case 9:return b*(.4+.6*Math.cos(6*a+8*r)**2);
 default:return 0; // atmospheric bands have no solid height
 }
}
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.hidden=true;return s;}
 const p=s.pack,gas=input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5;
 const kind=gas?10:input.kind;
 if(input.enabled!==true||!Number.isInteger(kind)||kind<1||kind>10||(!gas&&kind===10)){p.fill(0);return s;}
 if(s.hidden){s.hidden=false;dt=0;}
 const tier=Number.isInteger(input.effectiveTierIndex)?Math.max(0,Math.min(3,input.effectiveTierIndex)):0;
 const density=u(input.density)*(tier+1)*.25,wind=Number.isFinite(input.wind)?Math.max(-1,Math.min(1,input.wind)):0;
 if(Number.isFinite(dt)&&dt>0)s.phase=(s.phase+Math.min(dt,.05)*wind*.15+6.2831853)%6.2831853;
 p[0]=kind;p[1]=density;p[2]=gas?0:u(input.height);p[3]=hash(s.seed);
 p[4]=s.phase;p[5]=u(input.humidity);p[6]=u(input.temperature);p[7]=gas?0:u(input.ecotone);
 p[8]=gas?0:1;p[9]=gas?1:0;p[10]=gas?0:1;p[11]=gas?0:1;
 return s;
}
export function writePolymorphicBiomeInto(out,s,offset=0){for(let i=0;i<12;i++)out[offset+i]=s.pack[i];return out;}
