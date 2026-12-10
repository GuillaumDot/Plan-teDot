// V10 audio : particules (poussières, braises) sur la planète focalisée. Un seul appel gl.POINTS, aucun buffer par image,
// aucune texture. Palier 0 : rien ; palier 1 : 128 sans réaction au son ; palier 2+ : 256 / 512, aigus + gerbe sur grosse caisse forte.
// Positions et mouvements calculés dans le vertex shader à partir de 4 nombres fixes par particule ; l'audio ne déplace rien de façon permanente.
import {shaderSource,isWebGL2} from './gl-compat.mjs';
import {v106Flag} from './v106-flags.mjs';   // V10.6 Lot 1 (Dot Son & Com) : PD106 = braises sur les basses (uFam.w), cristaux sur les aigus, gerbes teintées
export const PARTICLE_MAX=512;
// V10.5 Lot B : profils par famille (ordre ARCHETYPES : earth, aquatic, rock, volcanic, ice, gas, spectralMetallic).
// 1 météores (rocheuse, métallique), 2 cristaux de glace, 3 braises (volcanique), 4 poussière d'atmosphère (Terre, océanique, géante).
// Seulement sous ?world10=1&cosmic=1 ; retours ?cpack105=0, ?cpackFxPlus=0, ?cpack=0 : shader V10.4.1 à l'identique (PD_FX absent).
export const PARTICLE_FAMILY_KIND=Object.freeze([4,4,1,3,2,4,1]);
export const PARTICLE_PROFILES=Object.freeze({1:'météores',2:'cristaux de glace',3:'braises',4:'poussière'});
const PROF=new Float32Array([0,0,1,1,1, .22,.5,1,.92,.8, .02,.7,.82,.92,1, .05,.85,1,.45,.12, .15,.35,.9,.8,.62]);   // vitesse, mélange, couleur
export const UNLIT_CAP=0x5B/255;
export const particleFxFlag=(search=globalThis.location?.search)=>{try{const q=new URLSearchParams(search||'');return q.get('world10')==='1'&&q.get('cosmic')==='1'&&!['cpack','cpack105','cpackFxPlus'].some(k=>q.get(k)==='0');}catch(_){return false;}};
const VS=`attribute vec4 aSeed;
uniform mat4 uMVP;uniform vec3 uLight;uniform float uTime;uniform float uPx;uniform float uCount;
uniform vec4 uPart;uniform vec3 uTint;uniform vec4 uFam;uniform vec3 uFamC;
varying float vA;varying vec3 vC;
float h1(float x){return fract(sin(x*127.1+311.7)*43758.5453);}
void main(){
 float a=aSeed.x*6.2831853,z=aSeed.y*2.-1.,r=sqrt(max(0.,1.-z*z));
 vec3 d=vec3(r*cos(a),z,r*sin(a));
 float h=1.012+.05*aSeed.z;
 float burstable=step(aSeed.w,.06);
 float size=1.2+1.6*aSeed.z;
 float alpha=.2+.3*aSeed.w;
 // dérive lente (rotation autour de l'axe), très lente : jamais pilotée par l'audio
 float ang=uTime*(.01+.03*aSeed.w)*(aSeed.z>.5?1.:-1.);float c=cos(ang),s=sin(ang);d=vec3(c*d.x+s*d.z,d.y,-s*d.x+c*d.z);
 float vis=1.-burstable;
 if(burstable>.5){
  // gerbe de 8 à 24 particules : visible seulement après une grosse caisse forte, part d'un point de la planète et retombe en ~2 s
  float age=uPart.z,bs=uPart.w;
  float ba=h1(bs*7.31)*6.2831853,bz=h1(bs*3.17)*2.-1.,br=sqrt(max(0.,1.-bz*bz));
  vec3 o=vec3(br*cos(ba),bz,br*sin(ba));
  vec3 t=normalize(cross(abs(o.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.),o)),b=cross(o,t);
  float spread=aSeed.x*6.2831853,sp=.04+.10*aSeed.y;
  d=normalize(o+(t*cos(spread)+b*sin(spread))*sp*(1.-exp(-age*2.2)));
  h=1.006+.07*(1.-exp(-age*2.6))*(.5+aSeed.z);
  vis=step(age,2.4)*exp(-age*1.5);
  size*=1.8;alpha=.85;
 }
#ifdef PD_FX
 if(burstable<.5&&uFam.x>.5){float k=uFam.x;
  if(k<1.5){float ph=fract(uTime*uFam.y+aSeed.x*7.13),on=step(.86,aSeed.w);vec3 tg=normalize(cross(abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.),d));
   d=normalize(d+tg*ph*.9*on);h+=.06*on;size*=1.+on*(1.+2.*(1.-ph));vis*=mix(1.,smoothstep(0.,.08,ph)*(1.-ph),on);}
  else if(k<2.5){h=1.012+.06*fract(aSeed.z-uTime*uFam.y);size*=.7;}
  else if(k<3.5){float u=fract(aSeed.z+uTime*uFam.y);h=1.006+.07*u;vis*=1.-u;size*=.8+.4*(1.-u);
#ifdef PD106
   size*=1.+.45*uFam.w;   // les braises s'embrasent sur les basses
#endif
  }
  else{d=normalize(d+vec3(.03*sin(uTime*uFam.y+aSeed.x*9.),0.,.03*cos(uTime*uFam.y+aSeed.y*9.)));alpha*=.7;size*=1.3;}}
#endif
 float lit=.3+.7*smoothstep(-.15,.45,dot(d,normalize(uLight)));
 float react=1.+1.5*uPart.x*uPart.y;   // aigus : jusqu'à ×2,5, seulement au palier 2+
 vA=alpha*lit*vis*react;
 vC=mix(vec3(1.),uTint,.6);
#ifdef PD_FX
 vC=mix(vC,uFamC,uFam.z);
#ifdef PD106
 if(uFam.x>1.5&&uFam.x<2.5&&burstable<.5)vA*=.8+.5*sin(uTime*9.+aSeed.x*40.)*uPart.y;   // cristaux de glace : scintillent sur les aigus
 if(burstable>.5&&uFam.x>.5)vC=mix(vec3(1.),uFamC,.85);   // gerbe du kick teintée par la famille (chaleur, glace, poussière)
#endif
 vA=min(vA,mix(1.,UNLIT_CAP,1.-smoothstep(-.15,.45,dot(d,normalize(uLight)))));   // côté nuit : ≤ #5B
#endif
 gl_PointSize=max(1.,size*uPx*(1.+.35*uPart.x*uPart.y));
 gl_Position=uMVP*vec4(d*h,1.);
}`;
const FS=`precision mediump float;varying float vA;varying vec3 vC;
void main(){float f=smoothstep(.5,.05,length(gl_PointCoord-.5));float a=clamp(vA,0.,1.)*f;gl_FragColor=vec4(vC*a,a);}`;
// Générateur déterministe (mulberry32) : mêmes particules à chaque lancement, sans hasard du navigateur.
function seeds(n){const out=new Float32Array(n*4);let t=0x9e3779b9;for(let i=0;i<out.length;i++){t=(t+0x6d2b79f5)|0;let x=Math.imul(t^(t>>>15),1|t);x=(x+Math.imul(x^(x>>>7),61|x))^x;out[i]=((x^(x>>>14))>>>0)/4294967296;}return out;}
export function createParticleProgram(gl,{search}={}){
 if(!isWebGL2(gl))return null;   // gl_PointSize + attributs seuls : WebGL2 uniquement, comme le compositeur V10
 const web2=true,shaders=[],fx=particleFxFlag(search),PRE=fx?'#define PD_FX 1\n#define UNLIT_CAP '+UNLIT_CAP.toFixed(4)+'\n'+(v106Flag(search)?'#define PD106 1\n':''):'';let program=null,buffer=null,vao=null;
 function compile(type,src){const s=gl.createShader(type);if(!s)throw Error('Particle shader allocation');shaders.push(s);gl.shaderSource(s,shaderSource(src,type===gl.VERTEX_SHADER?'vertex':'fragment',web2));gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'Particle shader');return s;}
 try{
  program=gl.createProgram();gl.attachShader(program,compile(gl.VERTEX_SHADER,PRE+VS));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,FS));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Particle link');
  buffer=gl.createBuffer();vao=gl.createVertexArray();if(!buffer||!vao)throw Error('Particle buffer allocation');
  const loc=gl.getAttribLocation(program,'aSeed');
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,seeds(PARTICLE_MAX),gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,4,gl.FLOAT,false,0,0);gl.bindVertexArray(null);
 }catch(e){if(program)gl.deleteProgram(program);if(buffer)gl.deleteBuffer(buffer);if(vao)gl.deleteVertexArray(vao);throw e;}finally{for(const s of shaders)gl.deleteShader(s);}
 const U=Object.fromEntries(['uMVP','uLight','uTime','uPx','uCount','uPart','uTint','uFam','uFamC'].map(n=>[n,gl.getUniformLocation(program,n)]));
 return {bytes:PARTICLE_MAX*16,fx,
  // Appelé à l'intérieur de la passe V10 (cible hors écran, test de profondeur actif). Rétablit blend et masque de profondeur.
  draw({mvp,light,time,count,px,reactive,high,burstAge,burstSeed,tint,family=-1,bass=0}){
   if(!(count>0))return 0;const wasBlend=gl.isEnabled(gl.BLEND);
   gl.useProgram(program);gl.bindVertexArray(vao);
   gl.uniformMatrix4fv(U.uMVP,false,mvp);gl.uniform3fv(U.uLight,light);gl.uniform3fv(U.uTint,tint);gl.uniform1f(U.uTime,time);gl.uniform1f(U.uPx,px);gl.uniform1f(U.uCount,count);
   gl.uniform4f(U.uPart,reactive?1:0,high,burstAge,burstSeed);
   if(fx){const k=PARTICLE_FAMILY_KIND[family]|0,o=k*5;gl.uniform4f(U.uFam,k,PROF[o],PROF[o+1],Math.max(0,Math.min(1,+bass||0)));gl.uniform3f(U.uFamC,PROF[o+2],PROF[o+3],PROF[o+4]);}
   gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.drawArrays(gl.POINTS,0,Math.min(PARTICLE_MAX,count|0));
   gl.depthMask(true);if(!wasBlend)gl.disable(gl.BLEND);return 1;
  },
  dispose(){if(program){gl.deleteProgram(program);gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);program=null;}}};
}
