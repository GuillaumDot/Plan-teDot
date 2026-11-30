import {isWebGL2,shaderSource} from './gl-compat.mjs';
const vertex=`attribute vec3 aPosition;
uniform mat4 uMVP;
varying vec3 vDirection;
void main(){vDirection=aPosition;gl_Position=uMVP*vec4(aPosition,1.);}`;
export async function loadPlanetProgram(gl,cosmic=null,packRequested=false,historical=false){
 const sources=await Promise.all(['materials.glsl','relief-atmosphere.glsl','planet-fragment.glsl'].map(async name=>{const r=await fetch(new URL(historical?name.replace('.glsl','-v1007.glsl'):name,import.meta.url));if(!r.ok)throw new Error(name+': HTTP '+r.status);return r.text();}));
 if(cosmic&&!historical)sources.splice(2,0,cosmic.header);
 const packEnabled=!historical&&packRequested&&isWebGL2(gl);
 if(packEnabled){const r=await fetch(new URL('shaders/cosmic-shared-frame-budget-chunk.glsl',import.meta.url));if(!r.ok)throw Error('Cosmic pack chunk unavailable');sources.unshift('#define PD_COSMIC_PACK_V1\n'+await r.text());}
 const precision=packEnabled?'highp':(gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision?'highp':'mediump');
 const shaders=[];let program=null;
 function compile(type,source){const s=gl.createShader(type);if(!s)throw new Error('Shader allocation failed');shaders.push(s);gl.shaderSource(s,shaderSource(source,type===gl.VERTEX_SHADER?'vertex':'fragment',isWebGL2(gl)));gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const log=gl.getShaderInfoLog(s)||'Shader compile failed';console.error('[PlanèteDot] shader compile',type,log);throw new Error(log);}return s;}
 try{
 const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,'precision '+precision+' float;\n'+(packEnabled?'precision highp int;\n':'')+sources.join('\n'));
 program=gl.createProgram();if(!program)throw new Error('Program allocation failed');gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS)){const log=gl.getProgramInfoLog(program)||'Program link failed';console.error('[PlanèteDot] program link',log);throw new Error(log);}
 const uniforms=Object.fromEntries(['uMVP','uTerrain','uClimate','uDetail','uHeight','uMicroStrength','uDetailStrength','uDetailAtlas','uDetailInset','uFamily','uLight','uSunIntensity','uSunColor','uEye','uAtmosphereTint','uAtmosphereDensity','uRelief','uShadowQuality','uTexel','uTime','uAudA','uAudB','uStormCenter',...(cosmic?['uMineralTint','uAbsorption','uReef','uSediment','uIceParams','uGasTint','uGasJets','uCosmicEnv','uArtTint','uArt','uCosmicTier','uCosmicMasksReady','uCosmicMasks','uReliefReady','uReliefHN','uReliefAO']:[])].map(n=>[n,gl.getUniformLocation(program,n)]));
 const packLocation=packEnabled?gl.getUniformLocation(program,'uCosmicPack[0]'):null;
 if(packEnabled&&packLocation===null)throw Error('Cosmic pack uniform missing');
 const zeroPack=new Float32Array(96);
 return {program,uniforms,packEnabled,uploadCosmicPack(pack,hidden=false){if(packLocation===null||hidden||gl.isContextLost())return false;gl.uniform4fv(packLocation,pack instanceof Float32Array&&pack.length===96?pack:zeroPack);return true;},position:gl.getAttribLocation(program,'aPosition'),dispose(){if(program){gl.deleteProgram(program);program=null;}}};
 }catch(e){if(program)gl.deleteProgram(program);throw e;}finally{for(const s of shaders)gl.deleteShader(s);}
}

function reportShader(mode,reason=''){if(typeof location==='undefined'||new URLSearchParams(location.search).get('cosmicDev')!=='1')return;globalThis.__pdShaderDiagnostic={mode,reason:String(reason).trim().slice(0,120)};}
export async function loadPlanetProgramGuarded(gl,cosmic,requested=false){
  const message=e=>String(e?.message||e);
  async function historical(reason){
    reportShader('COMPILATION FALLBACK',reason);
    try{
      const p=await loadPlanetProgram(gl,null,false,true);
      if(gl.isContextLost()){p.dispose();throw Error('Contexte WebGL perdu');}
      reportShader('FALLBACK V10.0.7',reason);
      return p;
    }catch(e){
      reportShader(gl.isContextLost()?'CONTEXTE PERDU':'ÉCHEC FALLBACK',message(e)+' | Origine : '+reason);
      throw e;
    }
  }
  const experimental=requested&&isWebGL2(gl);
  reportShader('COMPILATION',experimental?'Pack cosmique':'Shader standard');
  try{
    const p=await loadPlanetProgram(gl,cosmic,experimental);
    if(gl.isContextLost()){p.dispose();throw Error('Contexte WebGL perdu');}
    reportShader(experimental?'EXPÉRIMENTAL':'STANDARD V10',experimental?'':requested?'WebGL2 indisponible':'Pack non demandé ou mode sécurité');
    return p;
  }catch(e){
    if(gl.isContextLost()){reportShader('CONTEXTE PERDU',message(e));throw e;}
    console.warn('[PlanèteDot] shader fallback',e);
    return historical(message(e));
  }
}
