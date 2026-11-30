// Linear surface palette and shoreline policy. CPU only.
export const SURFACE_VERSION=1;
export const GEO_ARCHETYPE=Object.freeze({MASSIF:1,MESA:2,CANYON:3,CALDERA:4,BASALT:5,KARST:6,DUNE:7,MORAINE:8,GLACIER:9,REEF:10,DELTA:11,CRATER:12});
const PALETTE=Object.freeze([.12,.18,.075,.045,.12,.19,.25,.19,.13,.13,.045,.025,.48,.62,.72,.38,.29,.14,.21,.24,.27]);
function u(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
function smooth(x){x=u(x);return x*x*(3-2*x);}
export function createCoherentNaturalSurface(){return {pack:new Float32Array(12)};}
export function sampleGeologicalHeight(kind,x,y,seed=0){
 if(!Number.isFinite(x)||!Number.isFinite(y))return 0;
 const r=Math.hypot(x,y),a=Math.atan2(y,x)+(seed>>>0)*.000001,b=Math.max(0,1-r);
 switch(kind){
 case 1:return b*(.7+.3*Math.cos(5*a)**2);
 case 2:return Math.floor(b*5)/5;
 case 3:return -b*Math.exp(-12*x*x);
 case 4:return b*(Math.exp(-40*(r-.55)**2)-.5*Math.exp(-15*r*r));
 case 5:return Math.floor(b*(.8+.2*Math.cos(6*a))*8)/8;
 case 6:return b*(.5+.5*Math.cos(7*a+12*r)**2);
 case 7:return b*Math.exp(-4*(x-.25)**2);
 case 8:return b*(.6+.4*Math.sin(17*x+9*y)**2);
 case 9:return b*Math.exp(-3*x*x);
 case 10:return b*(.5+.5*Math.cos(9*a+8*r)**2);
 case 11:return b*Math.max(0,Math.cos(5*a))*(1-Math.abs(x)*.5);
 case 12:return b*(.35*Math.exp(-50*(r-.7)**2)-.65*Math.exp(-8*r*r));
 default:return 0;
 }
}
// familyIndex: terrestrial, aquatic, rocky, volcanic, icy, gaseous, spectral.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true)return s;
 const p=s.pack;
 if(input.enabled!==true){p.fill(0);return s;}
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5;
 const f=gas?5:Number.isInteger(input.familyIndex)?Math.max(0,Math.min(6,input.familyIndex)):0;
 const k=f*3,wet=gas?0:u(input.wetness),shore=gas?0:1-smooth(Math.abs(Number.isFinite(input.shoreDistance)?input.shoreDistance:1e6)/Math.max(.0001,Number.isFinite(input.shoreWidth)?input.shoreWidth:.05));
 const moisture=Math.max(wet,shore),dark=1-.28*moisture;
 const blend=gas?0:u(input.ecotone),neighbor=Number.isInteger(input.neighborFamilyIndex)&&input.neighborFamilyIndex>=0&&input.neighborFamilyIndex<7&&input.neighborFamilyIndex!==5?input.neighborFamilyIndex*3:k;
 for(let i=0;i<3;i++)p[i]=(PALETTE[k+i]*(1-blend)+PALETTE[neighbor+i]*blend)*dark;
 p[3]=gas?0:1;p[4]=moisture;p[5]=.8-.55*moisture;p[6]=shore;p[7]=gas?0:blend;
 p[8]=gas?0:Number.isInteger(input.archetype)?Math.max(0,Math.min(12,input.archetype)):0;
 p[9]=gas?0:u(input.relief);p[10]=gas?1:0;p[11]=1;
 return s;
}
export function writeNaturalSurfaceInto(out,s,offset=0){for(let i=0;i<12;i++)out[offset+i]=s.pack[i];return out;}
