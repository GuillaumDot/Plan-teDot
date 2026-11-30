// CPU-only terrain snap. Caller supplies precomputed terrain candidates.
export const TERRAIN_KIND=Object.freeze({MESA:1,PASS:2,VALLEY:3});
export function createTerrainCoherenceSnap(){return {pack:new Float32Array(12),index:-1};}
function finite(x){return Number.isFinite(x);}
function unit(x){return finite(x)?Math.max(0,Math.min(1,x)):0;}
function clear(s){s.pack.fill(0);s.index=-1;return s;}
// candidates: flat numeric buffer, stride 8: x,z,height,slope,kind,gateX,gateZ,roughness.
// Coordinates and distances use the same local terrain units.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true)return s;
 if(input.enabled!==true||input.isGasGiant===true||input.familyKey==='gazeuse')return clear(s);
 const c=input.candidates,r=input.snapRadius,x=input.x,z=input.z;
 if(!c||!finite(r)||r<=0||!finite(x)||!finite(z))return clear(s);
 let best=Infinity,idx=-1;
 const n=Math.min(128,Math.floor(c.length/8));
 for(let i=0;i<n;i++){
  const k=i*8,dx=c[k]-x,dz=c[k+1]-z,d=Math.hypot(dx,dz),kind=c[k+4];
  if(!finite(d)||d>r||!finite(c[k+2])||!finite(c[k+3])||kind<1||kind>3||!Number.isInteger(kind))continue;
  const score=d/r+unit(c[k+3])*0.8+unit(c[k+7])*0.4+(input.preferredKind&&kind!==input.preferredKind?0.35:0);
  if(score<best){best=score;idx=i;}
 }
 if(idx<0)return clear(s);
 const k=idx*8,p=s.pack,gx=c[k+5],gz=c[k+6],g=Math.hypot(gx,gz);
 p[0]=1;p[1]=c[k];p[2]=c[k+1];p[3]=c[k+2];
 p[4]=c[k+4];p[5]=unit(c[k+3]);p[6]=unit(c[k+7]);p[7]=unit(1-best/2.55);
 p[8]=finite(g)&&g>1e-6?gx/g:1;p[9]=finite(g)&&g>1e-6?gz/g:0;
 p[10]=1;p[11]=0;s.index=idx;return s;
}
export function writeTerrainSnapInto(out,s,offset=0){for(let i=0;i<12;i++)out[offset+i]=s.pack[i];return out;}
