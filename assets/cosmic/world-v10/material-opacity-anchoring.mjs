// #77 — CPU-only material policy; linear optical coefficients.
export const MATERIAL_OPACITY_VERSION=1;
export const MATERIAL_KIND=Object.freeze({NONE:0,SOLID:1,LIQUID:2,GAS:3});
function unit(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
function positive(x,max){return Number.isFinite(x)?Math.max(0,Math.min(max,x)):0;}
export function createMaterialOpacityAnchoring(){
 return {pack:new Float32Array(12),wasHidden:false,kind:0};
}
function clear(s){s.pack.fill(0);s.kind=0;return s;}
// Caller-owned input: materialKind, familyKey, isGasGiant, enabled,
// isPageHidden, terrainHeight, anchorOffset, absorptionR/G/B,
// pathLength, cosView, ior, density, scattering, anisotropy.
// No mesh, texture, framebuffer, import or allocation in this update.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.wasHidden=true;return s;}
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse';
 const kind=input.materialKind;
 if(input.enabled!==true||(gas&&kind!==MATERIAL_KIND.GAS))return clear(s);
 if(kind!==1&&kind!==2&&kind!==3)return clear(s);
 s.wasHidden=false;
 const p=s.pack;
 p.fill(0);s.kind=kind;p[0]=kind;
 if(kind===1){
  if(!Number.isFinite(input.terrainHeight))return clear(s);
  p[1]=1; // absolute opacity
  p[2]=1; // mandatory terrain anchor
  p[3]=input.terrainHeight-positive(input.anchorOffset,1000000);
  return s;
 }
 const length=positive(input.pathLength,1000000);
 if(kind===2){
  const ior=Number.isFinite(input.ior)?Math.max(1,Math.min(2.5,input.ior)):1.333;
  const r=(ior-1)/(ior+1),f0=r*r;
  const c=1-unit(input.cosView),f=f0+(1-f0)*c*c*c*c*c;
  p[4]=Math.exp(-positive(input.absorptionR,10000)*length)*(1-f);
  p[5]=Math.exp(-positive(input.absorptionG,10000)*length)*(1-f);
  p[6]=Math.exp(-positive(input.absorptionB,10000)*length)*(1-f);
  p[7]=f;
  p[1]=unit(1-(p[4]+p[5]+p[6])/3);
 }else{
  const density=unit(input.density),scatter=unit(input.scattering);
  p[8]=density;p[9]=scatter;
  p[10]=Number.isFinite(input.anisotropy)?Math.max(-0.85,Math.min(0.85,input.anisotropy)):0;
  p[11]=1-Math.exp(-density*length);
  p[1]=p[11];
 }
 return s;
}
// vec4 0: kind, opacity, anchor lock, anchor height.
// vec4 1: RGB transmission, Fresnel reflectance.
// vec4 2: gas density, scattering, anisotropy, optical opacity.
// Renderer must enforce opaque depth-writing solids and apply the anchor.
export function writeMaterialOpacityInto(out,s,offset=0){
 for(let i=0;i<12;i++)out[offset+i]=s.pack[i];
 return out;
}
