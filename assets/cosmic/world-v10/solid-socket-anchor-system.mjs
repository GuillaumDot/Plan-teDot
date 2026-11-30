// CPU-only rigid foundation and contact AO descriptors.
export function createSolidSocketAnchor(){return {pack:new Float32Array(16),valid:false,origin:new Float64Array(2),originValid:false};}
function finite(x){return Number.isFinite(x);}
function unit(x){return finite(x)?Math.max(0,Math.min(1,x)):0;}
function clear(s){s.pack.fill(0);s.valid=false;s.originValid=false;s.origin.fill(0);return s;}
// terrainSamples: caller-owned footprint heights, including perimeter.
// gateDirX/Z: local horizontal access direction from terrain snap.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true)return s;
 if(input.enabled!==true||input.isGasGiant===true||input.familyKey==='gazeuse')return clear(s);
 const h=input.terrainSamples,w=input.width,l=input.length;
 if(!h||h.length<4||h.length>128||!finite(w)||!finite(l)||w<=0||l<=0)return clear(s);
 let lo=Infinity,hi=-Infinity;
 for(let i=0;i<h.length;i++){const v=h[i];if(!finite(v))return clear(s);lo=Math.min(lo,v);hi=Math.max(hi,v);}
 const rise=hi-lo,limit=finite(input.maxWallHeight)?Math.max(0,input.maxWallHeight):Math.min(w,l)*0.5;
 if(rise>limit)return clear(s);
 const gx=input.gateDirX,gz=input.gateDirZ,g=Math.hypot(gx,gz);
 const p=s.pack;
 p[0]=1;p[1]=hi;p[2]=w;p[3]=l;
 p[4]=1; // solid opacity
 p[5]=0; // internal relief disabled
 p[6]=rise;p[7]=lo; // retaining wall envelope
 p[8]=finite(g)&&g>1e-6?gx/g:1;p[9]=finite(g)&&g>1e-6?gz/g:0;
 p[10]=Math.min(w,l)*0.2; // access width
 p[11]=1; // gate enabled
 p[12]=unit(0.18+rise/Math.min(w,l)*0.5); // contact AO strength
 p[13]=Math.min(w,l)*0.08; // contact AO radius
 p[14]=1; // depth-write required
 p[15]=1; // rigid terrain anchoring required
 s.originValid=finite(input.originX)&&finite(input.originZ);s.origin[0]=s.originValid?input.originX:0;s.origin[1]=s.originValid?input.originZ:0;s.valid=true;return s;
}
export function writeSolidSocketInto(out,s,offset=0){for(let i=0;i<16;i++)out[offset+i]=s.pack[i];return out;}
