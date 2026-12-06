import {isWebGL2,shaderSource} from './gl-compat.mjs';
const vertex=`attribute vec3 aPosition;
uniform mat4 uMVP;
varying vec3 vDirection;
void main(){vDirection=aPosition;gl_Position=uMVP*vec4(aPosition,1.);}`;
const NAMES=['uMVP','uTerrain','uClimate','uDetail','uHeight','uMicroStrength','uDetailStrength','uDetailAtlas','uDetailInset','uFamily','uLight','uSunIntensity','uSunColor','uEye','uAtmosphereTint','uAtmosphereDensity','uRelief','uShadowQuality','uTexel','uTime','uAudA','uAudB','uStormCenter','uLookA','uLookB','uAtmoLin','uSunsetLin','uNightPre','uAtmo','uAtmoM','uAtmoP','uAtmoS','uAtmoT'];
// V10.4 : `defines` (ex. '#define PD_PACK 1\n#define PD_FAMILY 5\n') spécialise le shader ; sans define, le code du pack
// est replié à la compilation (uAtmoM/uAtmoS constants nuls) et coûte comme la V10.3. variant() recompile sans refetch.
function build(gl,sources,defines){
 const precision=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision?'highp':'mediump';
 const shaders=[];let program=null;
 function compile(type,source){const s=gl.createShader(type);if(!s)throw new Error('Shader allocation failed');shaders.push(s);gl.shaderSource(s,shaderSource(source,type===gl.VERTEX_SHADER?'vertex':'fragment',isWebGL2(gl)));gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||'Shader compile failed');return s;}
 try{
 const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,'precision '+precision+' float;\n'+defines+sources.join('\n'));
 program=gl.createProgram();if(!program)throw new Error('Program allocation failed');gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||'Program link failed');
 const uniforms=Object.fromEntries(NAMES.map(n=>[n,gl.getUniformLocation(program,n)]));
 return {program,uniforms,position:gl.getAttribLocation(program,'aPosition'),variant:d=>build(gl,sources,d),dispose(){if(program){gl.deleteProgram(program);program=null;}}};
 }catch(e){if(program)gl.deleteProgram(program);throw e;}finally{for(const s of shaders)gl.deleteShader(s);}
}
export async function loadPlanetProgram(gl,{defines=''}={}){
 const sources=await Promise.all(['materials.glsl','relief-atmosphere.glsl','planet-fragment.glsl'].map(async name=>{const r=await fetch(new URL(name+'?v=10.4.0',import.meta.url));if(!r.ok)throw new Error(name+': HTTP '+r.status);return r.text();}));
 return build(gl,sources,defines);
}
