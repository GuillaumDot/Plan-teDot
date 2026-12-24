import {isWebGL2,shaderSource} from './gl-compat.mjs';
const vertex=`attribute vec3 aPosition;
uniform mat4 uMVP;
varying vec3 vDirection;
#ifdef PD107
// V10.7 (Dot Visuels) : relief en volume. Les sommets montent le long du rayon selon la hauteur (lecture LOD 1 de la carte du terrain,
// même unité 0 que le fragment) : montagnes et volcans dépassent du limbe dès l'orbite. Mers à plat ; uDisp=(amplitude, seuil bas).
// vDirection reste la direction non déplacée : textures, climat et villes gardent leurs coordonnées.
uniform samplerCube uTerrain;
uniform vec2 uDisp;
void main(){vDirection=aPosition;vec2 th=textureLod(uTerrain,aPosition,1.).rg;
 float peak=pow(smoothstep(uDisp.y,.98,th.r),1.55)*(1.-smoothstep(.25,.6,th.g));
 gl_Position=uMVP*vec4(aPosition*(1.+uDisp.x*peak),1.);}
#else
void main(){vDirection=aPosition;gl_Position=uMVP*vec4(aPosition,1.);}
#endif`;
const NAMES=['uMVP','uTerrain','uClimate','uDetail','uHeight','uMicroStrength','uDetailStrength','uDetailAtlas','uDetailInset','uFamily','uLight','uSunIntensity','uSunColor','uEye','uAtmosphereTint','uAtmosphereDensity','uRelief','uShadowQuality','uTexel','uTime','uAudA','uAudB','uStormCenter','uLookA','uLookB','uAtmoLin','uSunsetLin','uNightPre','uAtmo','uAtmoM','uAtmoP','uAtmoS','uAtmoT','uRingShadow','uRingR','uDisp','uSurfMask'];   // V10.7 : relief en volume (uDisp) et atlas de surface (unité 7), PD107 seulement   // V10.6 : ombre des anneaux (PD106 seulement, sinon emplacements nuls)
// V10.4 : `defines` (ex. '#define PD_PACK 1\n#define PD_FAMILY 5\n') spécialise le shader ; sans define, le code du pack
// est replié à la compilation (uAtmoM/uAtmoS constants nuls) et coûte comme la V10.3. variant() recompile sans refetch.
// V10.4.1 : variantAsync() lance compilation et édition de liens sans lire le statut, puis attend KHR_parallel_shader_compile
// (ou sonde une fois par image s'il manque) : toutes les variantes de famille se compilent ensemble pendant l'écran de chargement.
function begin(gl,sources,defines){
 const precision=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision?'highp':'mediump';
 const derivatives=!isWebGL2(gl)&&gl.getExtension('OES_standard_derivatives')
   ? '#extension GL_OES_standard_derivatives : enable\n#define PD_STANDARD_DERIVATIVES 1\n' : '';
 const shaders=[];let program=null;
 function compile(type,source){const s=gl.createShader(type);if(!s)throw new Error('Shader allocation failed');shaders.push(s);gl.shaderSource(s,shaderSource(source,type===gl.VERTEX_SHADER?'vertex':'fragment',isWebGL2(gl)));gl.compileShader(s);return s;}
 try{
 const vdef=isWebGL2(gl)&&/#define PD107\b/.test(defines)?'#define PD107 1\n':'',vs=compile(gl.VERTEX_SHADER,vdef+vertex),fs=compile(gl.FRAGMENT_SHADER,derivatives+'precision '+precision+' float;\n'+defines+sources.join('\n'));
 program=gl.createProgram();if(!program)throw new Error('Program allocation failed');gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
 return {program,shaders,vs,fs};
 }catch(e){if(program)gl.deleteProgram(program);for(const s of shaders)gl.deleteShader(s);throw e;}
}
function finish(gl,sources,c){
 const {program,shaders,vs,fs}=c;
 try{
 for(const s of [vs,fs])if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||'Shader compile failed');
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||'Program link failed');
 const uniforms=Object.fromEntries(NAMES.map(n=>[n,gl.getUniformLocation(program,n)]));
 let live=program;
 return {program,uniforms,position:gl.getAttribLocation(program,'aPosition'),variant:d=>build(gl,sources,d),variantAsync:d=>buildAsync(gl,sources,d),dispose(){if(live){gl.deleteProgram(live);live=null;}}};
 }catch(e){gl.deleteProgram(program);throw e;}finally{for(const s of shaders)gl.deleteShader(s);}
}
function build(gl,sources,defines){return finish(gl,sources,begin(gl,sources,defines));}
async function buildAsync(gl,sources,defines){
 const c=begin(gl,sources,defines),ext=gl.getExtension('KHR_parallel_shader_compile');
 try{while(!gl.isContextLost()&&!(ext?gl.getProgramParameter(c.program,ext.COMPLETION_STATUS_KHR):true))await new Promise(r=>setTimeout(r,16));}
 catch(e){gl.deleteProgram(c.program);for(const s of c.shaders)gl.deleteShader(s);throw e;}
 return finish(gl,sources,c);
}
export async function loadPlanetProgram(gl,{defines=''}={}){
 const sources=await Promise.all(['materials.glsl','relief-atmosphere.glsl','planet-fragment.glsl'].map(async name=>{const r=await fetch(new URL(name+(name==='planet-fragment.glsl'?'?v=10.8.0':'?v=10.7.0'),import.meta.url));if(!r.ok)throw new Error(name+': HTTP '+r.status);return r.text();}));
 return build(gl,sources,defines);
}
