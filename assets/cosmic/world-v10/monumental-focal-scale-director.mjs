// CPU-only focal scale director. No GPU resources or imports.
export const FOCAL_KIND=Object.freeze({HOUSE:1,TOWN_HALL:2,MAGE_CASTLE:3,CENTRAL_MOUNTAIN:4,OTHER:5});
const SCALE=Object.freeze([0,.56,1.75,2.1,1.8,1]);
function unit(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
export function createMonumentalFocalScaleDirector(){return {pack:new Float32Array(8),scale:0,kind:0,hidden:false};}
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.hidden=true;return s;}
 const p=s.pack,k=input.kind;
 if(input.enabled!==true||input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5||!Number.isInteger(k)||k<1||k>5){p.fill(0);s.scale=0;s.kind=0;return s;}
 if(s.hidden){s.hidden=false;dt=0;}
 const stage=Number.isInteger(input.stage)?Math.max(1,Math.min(5,input.stage)):1;
 const focal=k>=2&&k<=4;
 const target=Math.min(2.35,SCALE[k]*(focal?1+.08*(stage-1):1));
 if(s.kind!==k||s.scale===0)s.scale=target;
 else if(Number.isFinite(dt)&&dt>0)s.scale+=(target-s.scale)*(1-Math.exp(-Math.min(dt,.05)*4));
 s.kind=k;p[0]=k;p[1]=s.scale;p[2]=focal?1:0;p[3]=stage;
 p[4]=focal?1.15:0.85;p[5]=1;p[6]=unit(input.visibility);p[7]=1;
 return s;
}
export function writeMonumentalFocalInto(out,s,offset=0){for(let i=0;i<8;i++)out[offset+i]=s.pack[i];return out;}
