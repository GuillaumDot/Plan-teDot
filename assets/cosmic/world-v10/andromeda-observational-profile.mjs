import {withTerrainUnpack} from './terrain-texture.mjs';
export const NAVIGATION_GUARD=Object.freeze({background:'galaxy/gdust/gyoung',keep:['galEntries','picks','pdOrbitDraw']});
export const GALAXY_TIER_POLICY=Object.freeze([256,512,512,1024]);
export const M31_CREDIT='M31 · NASA/JPL-Caltech/K. Gordon (University of Arizona) & GALEX Science Team';
export function uploadAndromedaRG8Texture(gl,imageSource,side=imageSource.width){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=side;
  const ctx=canvas.getContext('2d');ctx.drawImage(imageSource,0,0,side,side);
  const rgba=ctx.getImageData(0,0,side,side).data,rg=new Uint8Array(side*side*2);
  for(let i=0,j=0;i<rgba.length;i+=4){rg[j++]=rgba[i];rg[j++]=rgba[i+1];}
  const old=gl.getParameter(gl.TEXTURE_BINDING_2D),tex=gl.createTexture();if(!tex)throw Error('M31 allocation');
  try{gl.bindTexture(gl.TEXTURE_2D,tex);withTerrainUnpack(gl,()=>gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,side,side,0,gl.RG,gl.UNSIGNED_BYTE,rg));
    gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    if(gl.getError()!==gl.NO_ERROR)throw Error('M31 RG8 upload');return tex;
  }catch(e){gl.deleteTexture(tex);throw e;}finally{gl.bindTexture(gl.TEXTURE_2D,old);}
}
export async function prepareM31(gl,session,compile){
  const img=new Image();img.src=new URL('../andromeda/spitzer-galex.png',import.meta.url).href;await img.decode();
  if(gl.isContextLost())return null;
  let side=GALAXY_TIER_POLICY[session.tier],bytes;
  while(side>=256){bytes=(side*side*4-1)/3*2;if(session.reserve(bytes))break;side/=2;}
  if(side<256)return null;
  let tex,program;
  try{
    tex=uploadAndromedaRG8Texture(gl,img,side);
    const vs=`#version 300 es
    in vec2 a;uniform mat4 uVP;out vec2 disc;void main(){disc=a;gl_Position=uVP*vec4(a.x*120.,-1.8,a.y*105.,1.);}`;
    const fs='#version 300 es\nprecision highp float;\nin vec2 disc;out vec4 color;uniform sampler2D uM31;\n'+session.sources.galaxy+'\nvoid main(){vec2 rg=texture(uM31,disc*.5+.5).rg;color=vec4(pdRenderAndromedaRG8(disc,rg),0.);}';
    program=compile(vs,fs);
  }catch(e){if(tex)gl.deleteTexture(tex);session.release(bytes);throw e;}
  return {draw(quad,vp){
    const unit=gl.getParameter(gl.ACTIVE_TEXTURE);gl.activeTexture(gl.TEXTURE1);
    const old=gl.getParameter(gl.TEXTURE_BINDING_2D),sampler=gl.getParameter(gl.SAMPLER_BINDING);
    gl.bindSampler(1,null);gl.bindTexture(gl.TEXTURE_2D,tex);gl.useProgram(program.p);gl.bindVertexArray(quad);
    gl.uniformMatrix4fv(program.u.uVP,false,vp);gl.uniform1i(program.u.uM31,1);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    gl.bindTexture(gl.TEXTURE_2D,old);gl.bindSampler(1,sampler);gl.activeTexture(unit);
  },dispose(){if(tex){gl.deleteTexture(tex);gl.deleteProgram(program.p);session.release(bytes);tex=null;}}};
}
