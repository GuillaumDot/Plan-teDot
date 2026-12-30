import {visibleWindow,targetAlloc} from './full-potential.mjs';   // sans ?v= : partagé avec focused-host
// Bridge from legacy projected planet coordinates to a bounded offscreen V10 pass.
// Host owns the frame, audio, selection, and persistent data.
import {isWebGL2} from './gl-compat.mjs';
import {glState} from './gl-state.mjs';
export const SCENE_TARGET_CAP=1024;
const HALO_DEFAULT=Object.freeze([.25,.5,1]),LIGHT_DEFAULT=Object.freeze([0,0,1]);
const valid3=v=>v!=null&&v.length===3&&Number.isFinite(v[0])&&Number.isFinite(v[1])&&Number.isFinite(v[2]);   // sans Array.from : aucune allocation
export function sceneFrame({basis,light,audio=0,time=0,delta=0,tier=2,growth=1,sunIntensity=1,sunColor=[1,1,1],lod=2,targetCap=0,fp=null,targetPixels=0,gesture=false,flow=true},out=null){
 if(!Array.isArray(basis)||basis.length!==3||!basis.every(valid3)||!valid3(light))throw Error('Invalid scene basis');
 const x=basis[0],y=basis[1],z=basis[2];
 // Perf V10 : avec out, l'image est écrite dans un objet réutilisé (aucune allocation par image).
 // La couche cosmique peut remplacer frame.mvp / frame.eye (plongée) : on repart toujours de nos propres tampons.
 const f=out||{};if(!f._mvp){f._mvp=new Float32Array(16);f._eye=[0,0,0];f._light=[0,0,0];}f.mvp=f._mvp;f.eye=f._eye;f.light=f._light;
 // Columns are legacy viewOf(object-space unit vectors); positive z is near.
 const m=f.mvp;m[0]=.92*x[0];m[1]=.92*x[1];m[2]=-.5*x[2];m[3]=0;m[4]=.92*y[0];m[5]=.92*y[1];m[6]=-.5*y[2];m[7]=0;m[8]=.92*z[0];m[9]=.92*z[1];m[10]=-.5*z[2];m[11]=0;m[12]=m[13]=m[14]=0;m[15]=1;
 f.eye[0]=x[2]*3;f.eye[1]=y[2]*3;f.eye[2]=z[2]*3;
 for(let i=0;i<3;i++){const v=basis[i];f.light[i]=v[0]*light[0]+v[1]*light[1]+v[2]*light[2];}
 f.viewLight=light;f.audio=audio;f.time=time;f.delta=delta;f.tier=tier;f.growth=growth;f.sunIntensity=sunIntensity;f.sunColor=sunColor;f.lod=lod;f.targetCap=targetCap;f.fp=fp;f.targetPixels=targetPixels;f.gesture=gesture;f.flow=flow;
 return f;
}
export function sceneRect(body,width,height,out=null){
 if(![body?.x,body?.y,body?.r,width,height].every(Number.isFinite)||body.r<=0||width<=0||height<=0)return null;
 const r=body.r/.92,o=out||[0,0,0,0];
 o[0]=2*(body.x-r)/width-1;o[1]=1-2*(body.y+r)/height;o[2]=2*(body.x+r)/width-1;o[3]=1-2*(body.y-r)/height;return o;
}
export function createSceneCompositor(gl){
 if(!isWebGL2(gl))throw Error('Scene compositor requires WebGL2');
 let program=null,vao=null,texture=null,fbo=null,depth=null,closed=false;
 const shaders=[];
 function compile(type,source){const s=gl.createShader(type);if(!s)throw Error('Composite shader allocation');shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
 function dispose(){if(closed)return;closed=true;if(program)gl.deleteProgram(program);if(vao)gl.deleteVertexArray(vao);if(texture)gl.deleteTexture(texture);if(fbo)gl.deleteFramebuffer(fbo);if(depth)gl.deleteRenderbuffer(depth);}
 try{
 const vs=compile(gl.VERTEX_SHADER,'#version 300 es\nuniform vec4 uRect;uniform vec2 uUvScale;out vec2 uv;out vec2 tuv;void main(){vec2 p=vec2(float(gl_VertexID%2),float(gl_VertexID/2));uv=p;tuv=p*uUvScale;gl_Position=vec4(mix(uRect.xy,uRect.zw,p),0.,1.);}');
 // Rendu V10 : bord de la planète lissé analytiquement (couverture = distance au bord / fwidth, ~1 px, sans MSAA ni FXAA) en vue
 // orbitale ; halo de limbe analytique (exp, épaisseur = liseré du type) éclairé côté jour, base sans soleil faible (≤ #5B).
 // uEdge=(bord lissé 0/1, liseré en fraction du rayon, force du halo, relief en volume V10.7 0/1). En plongée : ancien comportement.
 // V10.7 : avec le relief en volume, les sommets qui dépassent du cercle (.92) gardent leur couverture rendue (alpha de la cible).
 const fs=compile(gl.FRAGMENT_SHADER,'#version 300 es\nprecision mediump float;in vec2 uv;in vec2 tuv;uniform sampler2D uImage;uniform vec4 uHalo;uniform vec3 uViewLight;uniform vec4 uLocal;uniform vec4 uEdge;uniform float uFade;out vec4 color;'+
  'void main(){vec4 c=texture(uImage,tuv);vec2 p=mix(uLocal.xy,uLocal.zw,uv);float radius=length(p);'+
  'if(uFade>=0.){color=vec4(c.rgb,c.a*uFade);if(color.a<.003)discard;return;}'+   // V10.10 : descente continue (fondu sur la planète photo)
  'if(uEdge.x<.5){color=c;if(color.a<.01){if(radius<.915||radius>1.)discard;float h=max(0.,radius-.92);vec3 n=vec3(p/max(radius,.001),0.);float day=smoothstep(-.2,.5,dot(n,normalize(uViewLight)));float a=exp(-h*46.)*(1.-smoothstep(.965,1.,radius))*uHalo.a*(.035+.65*day);if(a<.005)discard;color=vec4(uHalo.rgb,a);}return;}'+
  'float e=clamp((.92-radius)/max(fwidth(radius),1e-5)+.5,0.,1.);if(uEdge.w>.5)e=max(e,c.a*smoothstep(.915,.93,radius));vec3 pc=c.rgb/max(c.a,.001);if(c.a<.01)e=0.;'+
  'float h=max(0.,radius-.92);vec3 n=vec3(p/max(radius,.001),0.);float day=smoothstep(-.2,.5,dot(n,normalize(uViewLight)));'+
  'float ha=uEdge.y>0.?exp(-h/(max(uEdge.y,.004)*.92*.8))*(1.-smoothstep(.965,1.,radius))*uHalo.a*(.035+(.4+2.*uEdge.z)*day):0.;ha=min(ha,1.);'+
  'float at=e+ha*(1.-e);if(at<.004)discard;color=vec4((pc*e+uHalo.rgb*ha*(1.-e))/at,at);}');
 program=gl.createProgram();vao=gl.createVertexArray();texture=gl.createTexture();fbo=gl.createFramebuffer();depth=gl.createRenderbuffer();
 if(!program||!vao||!texture||!fbo||!depth)throw Error('Composite allocation failed');
 gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 }catch(e){dispose();throw e;}finally{for(const s of shaders)gl.deleteShader(s);}
 const rectLoc=gl.getUniformLocation(program,'uRect'),imageLoc=gl.getUniformLocation(program,'uImage'),haloLoc=gl.getUniformLocation(program,'uHalo'),viewLightLoc=gl.getUniformLocation(program,'uViewLight'),uvScaleLoc=gl.getUniformLocation(program,'uUvScale'),localLoc=gl.getUniformLocation(program,'uLocal'),edgeLoc=gl.getUniformLocation(program,'uEdge'),fadeLoc=gl.getUniformLocation(program,'uFade');
 // Hardware limits are immutable for this context; query once, not per frame.
 const targetLimit=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
 let allocated=0,allocW=0,allocH=0;
 // Perf V10 : l'état de l'hôte est lu dans le miroir gl-state (plus aucun getParameter / isEnabled, qui attendaient la carte à chaque image)
 // et sauvé dans des tampons réservés une fois ; fenêtre, rectangle et matrice réutilisés : aucune allocation par image.
 const S=glState(gl),FLAGS=[gl.DEPTH_TEST,gl.BLEND,gl.SCISSOR_TEST,gl.CULL_FACE,gl.STENCIL_TEST,gl.RASTERIZER_DISCARD,gl.POLYGON_OFFSET_FILL],flagOn=new Uint8Array(FLAGS.length);
 const old={draw:null,read:null,rb:null,prog:null,vao:null,unit:0,tex:null,smp:null,depthMask:true,depthFunc:0,cd:1,vp:new Int32Array(4),mask:[true,true,true,true],cc:new Float32Array(4),blend:new Uint32Array(6)};
 const rectBuf=[0,0,0,0],uvScale=new Float32Array(2),local=new Float32Array(4),winBuf={px:[0,0,0,0],local:[0,0,0,0],w:0,h:0,scale:1},allocBuf=[0,0],winM=new Float32Array(16),allocOpts={gesture:false,flow:true};
 let winFrame=null;
 return {draw(adapter,body,frame,width,height){
 if(closed||gl.isContextLost()||!adapter.ready)return false;
 let rect=sceneRect(body,width,height,rectBuf);if(!rect)return false;
 const cap=Math.min(frame.targetCap>0?frame.targetCap:frame.tier>=1?SCENE_TARGET_CAP:768,targetLimit);
 if(cap<32)return false;
 let size=Math.min(cap,Math.max(32,Math.ceil(body.r*2/.92/32)*32)),vw=size,vh=size;uvScale[0]=uvScale[1]=1;local[0]=local[1]=-1;local[2]=local[3]=1;
 // V10fp (?v10win) : seule la partie visible de la planète est rendue, à la résolution de l'écran dans la limite du budget de pixels
 // du palier. Au gros plan, l'ancien carré plafonné à 1024 était étiré ×3 : c'était le flou des bâtiments et des côtes.
 const win=frame.targetPixels>0?visibleWindow(body,width,height,frame.targetPixels,winBuf):null;
 if(win){
  vw=Math.min(win.w,targetLimit);vh=Math.min(win.h,targetLimit);
  allocOpts.gesture=!!frame.gesture;allocOpts.flow=frame.flow!==false;
  const next=targetAlloc(vw,vh,allocW,allocH,allocOpts,allocBuf);
  allocW=Math.min(next[0],targetLimit);allocH=Math.min(next[1],targetLimit);
  size=-1;uvScale[0]=vw/allocW;uvScale[1]=vh/allocH;for(let i=0;i<4;i++)local[i]=win.local[i];
  const P=win.px,x0=P[0],y0=P[1],x1=P[2],y1=P[3];rect[0]=2*x0/width-1;rect[1]=1-2*y1/height;rect[2]=2*x1/width-1;rect[3]=1-2*y0/height;
  const cx=(local[0]+local[2])/2,cy=(local[1]+local[3])/2,hx=(local[2]-local[0])/2,hy=(local[3]-local[1])/2,m=winM;m.set(frame.mvp);
  for(let c=0;c<4;c++){m[c*4]=(m[c*4]-cx*m[c*4+3])/hx;m[c*4+1]=(m[c*4+1]-cy*m[c*4+3])/hy;}
  // Copie de l'image réutilisée (même contenu, autre matrice) : l'objet de l'appelant n'est pas modifié.
  if(!winFrame)winFrame={};Object.assign(winFrame,frame);winFrame.mvp=m;frame=winFrame;
 }else{allocW=allocH=size;}
 old.draw=S.draw;old.read=S.read;old.rb=S.rb;old.prog=S.prog;old.vao=S.vao;old.unit=S.unit;old.depthMask=S.depthMask;old.depthFunc=S.depthFunc;old.cd=S.cd;old.vp.set(S.vp);old.cc.set(S.cc);old.blend.set(S.blend);for(let i=0;i<4;i++)old.mask[i]=S.mask[i];
 for(let i=0;i<FLAGS.length;i++)flagOn[i]=S.caps[FLAGS[i]]?1:0;
 gl.activeTexture(gl.TEXTURE0);old.tex=S.tex2[0];old.smp=S.smp[0];
 try{
 gl.bindSampler(0,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.bindTexture(gl.TEXTURE_2D,texture);
 const key=allocW*65536+allocH;if(key!==allocated){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,allocW,allocH,0,gl.RGBA,gl.UNSIGNED_BYTE,null);for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,allocW,allocH);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete V10 target');allocated=key;}
 for(let i=0;i<FLAGS.length;i++)gl.disable(FLAGS[i]);
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(true);gl.colorMask(true,true,true,true);gl.viewport(0,0,vw,vh);gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 frame.viewPx=Math.max(1,Math.min(vw,vh));   // pixels de la cible : taille des particules
 if(!adapter.draw(frame))return false;
 const M=old.mask;
 gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,old.draw);gl.viewport(old.vp[0],old.vp[1],old.vp[2],old.vp[3]);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.colorMask(M[0],M[1],M[2],M[3]);
 gl.useProgram(program);gl.bindVertexArray(vao);gl.activeTexture(gl.TEXTURE0);gl.bindSampler(0,null);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(imageLoc,0);gl.uniform4fv(rectLoc,rect);gl.uniform2fv(uvScaleLoc,uvScale);gl.uniform4fv(localLoc,local);gl.uniform1f(fadeLoc,frame.photoFade>0?frame.photoFade:-1);const lk=frame.fp?frame.fp.look:null,cz=frame.cosmic,orbit=!(cz&&cz.active&&cz.dive>.001);const tint=lk?lk.atmoSRGB:valid3(body.at)?body.at:HALO_DEFAULT;gl.uniform4f(haloLoc,tint[0],tint[1],tint[2],lk?Math.min(1,lk.density):Math.max(0,Math.min(1,Number(body.atmo)||0)));gl.uniform4f(edgeLoc,orbit?1:0,lk?lk.rim:.03,lk?lk.halo:.12,frame.fp&&frame.fp.relief107?1:0);gl.uniform3fv(viewLightLoc,frame.viewLight??LIGHT_DEFAULT);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return !gl.isContextLost();
 }finally{
 const M=old.mask,b=old.blend,v=old.vp,c=old.cc;
 gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,old.draw);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,old.read);gl.bindRenderbuffer(gl.RENDERBUFFER,old.rb);gl.viewport(v[0],v[1],v[2],v[3]);gl.useProgram(old.prog);gl.bindVertexArray(old.vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,old.tex);gl.bindSampler(0,old.smp);gl.activeTexture(gl.TEXTURE0+old.unit);
 gl.colorMask(M[0],M[1],M[2],M[3]);gl.depthMask(old.depthMask);gl.depthFunc(old.depthFunc);gl.clearColor(c[0],c[1],c[2],c[3]);gl.clearDepth(old.cd);gl.blendFuncSeparate(b[0],b[1],b[2],b[3]);gl.blendEquationSeparate(b[4],b[5]);for(let i=0;i<FLAGS.length;i++){if(flagOn[i])gl.enable(FLAGS[i]);else gl.disable(FLAGS[i]);}
 }
 },dispose,get bytes(){return allocW*allocH*6;},get size(){return [allocW,allocH];}};
}
