// #66 — fixed-capacity CPU miniature descriptors; no GPU resources.
export const MINIATURE_KIND=Object.freeze({ARMY:1,DRAGON:2,SQUADRON:3,CARAVAN:4,SHIP:5});
export const MINIATURE_CAPACITY=24;
export const MINIATURE_STRIDE=12;
const LIMIT=Object.freeze([4,8,16,24]);
function u(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
export function createLivingPlanetMiniatures(){
 return {pack:new Float32Array(MINIATURE_CAPACITY*MINIATURE_STRIDE),count:0,phase:0,hidden:false};
}
// Caller-owned routes, stride 10: kind,startX,startY,endX,endY,progress,
// speed,scale,activity,waterMask. Progress is authoritative from logistics.
// Output stride 12: kind,x,y,dirX,dirY,scale,phase,activity,shadow,light,wake,smoke.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.hidden=true;return s;}
 const p=s.pack;p.fill(0);s.count=0;
 if(input.enabled!==true)return s;
 if(s.hidden){s.hidden=false;dt=0;}
 const d=Number.isFinite(dt)?Math.max(0,Math.min(.05,dt)):0;
 s.phase=(s.phase+d*.8)%1;
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5;
 const tier=Number.isInteger(input.effectiveTierIndex)?Math.max(0,Math.min(3,input.effectiveTierIndex)):0;
 const r=input.productionRoutes??input.routes;if(!r)return s;
 const n=Math.min(128,Math.floor(r.length/10));
 for(let i=0;i<n&&s.count<LIMIT[tier];i++){
  const j=i*10,k=r[j];
  if(!Number.isInteger(k)||k<1||k>5||(gas&&k!==3)||(k===5&&u(r[j+9])<.5))continue;
  const x=r[j+1],y=r[j+2],dx=r[j+3]-x,dy=r[j+4]-y,l=Math.hypot(dx,dy);
  if(!Number.isFinite(l)||l<1e-6)continue;
  const t=u(r[j+5]),activity=u(r[j+8]),scale=u(r[j+7]);
  if(activity<.01||scale<=0)continue;
  const o=s.count++*12;
  p[o]=k;p[o+1]=x+dx*t;p[o+2]=y+dy*t;p[o+3]=dx/l;p[o+4]=dy/l;
  p[o+5]=scale;p[o+6]=(s.phase+i*.61803398875)%1;p[o+7]=activity;
  p[o+8]=gas?0:(k===2||k===3?.65:.4);
  p[o+9]=k===1||k===3||k===4||k===5?activity:0;
  p[o+10]=k===5?activity*u(r[j+6]):0;
  p[o+11]=k===4||k===5?activity*.35:0;
 }
 return s;
}
export function writeLivingMiniaturesInto(out,s,offset=0){
 const n=s.count*12;for(let i=0;i<n;i++)out[offset+i]=s.pack[i];return s.count;
}

// Local terrain units per second; logistics owns route progress.
export function productionRouteSpeed(kind,distance){
 if(!Number.isFinite(distance)||distance<=1e-6)return 0;
 const speed=kind===1?.035:kind===2?.055:kind===3?.055:kind===4?.045:kind===5?.12:kind===6?.065:0;
 return Math.min(1,speed/distance);
}
