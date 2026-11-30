// #65 — isolated camera director, radians and positive orbit radius.
const PI=Math.PI,TAU=2*PI;
function finite(x,f){return Number.isFinite(x)?x:f;}
function clamp(x,a,b){return Math.max(a,Math.min(b,x));}
function angle(x){return ((x+PI)%TAU+TAU)%TAU-PI;}
export function createCinematicCameraDirector(){
 return {pose:new Float32Array(4),velocity:new Float32Array(3),target:new Float32Array(3),initialized:false,hidden:false,active:false};
}
// pose: yaw, pitch, radius, roll. Caller owns camera and touch handling.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.hidden=true;return s;}
 const p=s.pose,v=s.velocity,t=s.target;
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5;
 const planetRadius=Math.max(.001,finite(input.planetRadius,1));
 const minRadius=Math.max(planetRadius*(gas?1.15:1.02),finite(input.minRadius,0));
 const maxRadius=Math.max(minRadius,finite(input.maxRadius,planetRadius*100));
 const yaw=angle(finite(input.yaw,p[0])),pitch=clamp(finite(input.pitch,p[1]),-1.35,1.35);
 const radius=clamp(finite(input.radius,p[2]||minRadius),minRadius,maxRadius);
 const manual=input.isTouchActive===true||input.manualOverride===true||input.enabled!==true;
 if(!s.initialized||manual||s.hidden){
  p[0]=yaw;p[1]=pitch;p[2]=radius;p[3]=0;v.fill(0);
  s.initialized=true;s.hidden=false;s.active=false;return s;
 }
 if(input.cinematicActive!==true){
  p[0]=yaw;p[1]=pitch;p[2]=radius;p[3]=0;v.fill(0);s.active=false;return s;
 }
 t[0]=p[0]+angle(finite(input.targetYaw,yaw)-p[0]);
 t[1]=clamp(finite(input.targetPitch,pitch),-1.35,1.35);
 t[2]=clamp(finite(input.targetRadius,radius),minRadius,maxRadius);
 const d=clamp(finite(dt,0),0,.05),omega=4.5,e=Math.exp(-omega*d);
 for(let i=0;i<3;i++){
  const x=p[i]-t[i],j=v[i]+omega*x;
  const next=t[i]+(x+j*d)*e;
  v[i]=(v[i]-omega*j*d)*e;
  const limit=i===2?planetRadius*.8:.55;
  p[i]+=clamp(next-p[i],-limit*d,limit*d);
  v[i]=clamp(v[i],-limit,limit);
 }
 p[0]=angle(p[0]);p[1]=clamp(p[1],-1.35,1.35);p[2]=clamp(p[2],minRadius,maxRadius);p[3]=0;s.active=true;
 return s;
}
export function writeCinematicCameraInto(out,s,offset=0){for(let i=0;i<4;i++)out[offset+i]=s.pose[i];return s.active;}
