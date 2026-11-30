// Analytical local surface masks, no imports or GPU resources.
// Inputs use a common local terrain frame; socket center and footprint must be authoritative.
function u(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
function smooth(a,b,x){const t=u((x-a)/Math.max(1e-6,b-a));return t*t*(3-2*t);}
export function createSurfaceSpatialMasks(){return {pack:new Float32Array(16)};}
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true)return s;
 const p=s.pack;p.fill(0);if(input.enabled!==true)return s;
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5;
 if(gas){p[10]=1;p[11]=u(input.cloudDensity);p[12]=u(input.gasDensity);p[15]=1;return s;}
 const water=u(input.waterMask),ice=u(input.iceMask),liquid=water*(1-ice);
 const land=1-liquid,alt=u(input.altitude),slope=u(input.slope),wet=u(input.humidity);
 p[0]=land;p[1]=liquid;p[2]=ice;p[3]=land*smooth(.55,.85,alt);
 p[4]=land*wet*(1-slope);p[5]=land*(1-wet)*(1-slope);p[6]=land*slope;
 const x=input.localX,z=input.localZ,w=input.halfWidth,l=input.halfLength;
 const valid=input.socketValid===true&&Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(w)&&Number.isFinite(l)&&w>0&&l>0&&liquid<.01;
 if(valid){
 const edge=Math.max(Math.abs(x)-w,Math.abs(z)-l);
 p[7]=edge<=0?1:0;p[8]=p[7];p[9]=(1-smooth(0,Math.max(.001,Math.min(w,l)*.2),Math.abs(edge)))*.35;
 }
 p[11]=u(input.cloudDensity);p[13]=u(input.smokeDensity);p[14]=land*u(input.terrainShadow);p[15]=1;return s;
}
export function writeSurfaceSpatialMasksInto(out,s,offset=0){for(let i=0;i<16;i++)out[offset+i]=s.pack[i];return out;}
