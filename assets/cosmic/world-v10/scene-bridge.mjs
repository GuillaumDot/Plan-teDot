import {visibleWindow,targetAlloc} from './full-potential.mjs';
// Bridge from legacy projected planet coordinates to a bounded offscreen V10 pass.
// Host owns the frame, audio, selection, and persistent data.
import {isWebGL2} from './gl-compat.mjs';
export const SCENE_TARGET_CAP=1024;
const valid3=v=>v?.length===3&&Number.isFinite(v[0])&&Number.isFinite(v[1])&&Number.isFinite(v[2]);
export function createSceneFrame(){return {mvp:new Float32Array(16),eye:new Float32Array(3),light:new Float32Array(3)};}
export function sceneFrame({basis,light,audio=0,time=0,delta=0,tier=2,growth=1,sunIntensity=1,sunColor=[1,1,1],lod=2,targetCap=0,fp=null,targetPixels=0,gesture=false,flow=true},out=createSceneFrame()){
 if(!Array.isArray(basis)||basis.length!==3||!basis.every(valid3)||!valid3(light))throw Error('Invalid scene basis');
 const [x,y,z]=basis;
 // Columns are legacy viewOf(object-space unit vectors); positive z is near.
 const mvp=out.mvp,eye=out.eye,objectLight=out.light;
 for(let i=0;i<3;i++){const v=basis[i],j=i*4;mvp[j]=.92*v[0];mvp[j+1]=.92*v[1];mvp[j+2]=-.5*v[2];mvp[j+3]=0;eye[i]=v[2]*3;objectLight[i]=v[0]*light[0]+v[1]*light[1]+v[2]*light[2];}
 mvp[12]=mvp[13]=mvp[14]=0;mvp[15]=1;
 out.viewLight=light;out.audio=audio;out.time=time;out.delta=delta;out.tier=tier;out.growth=growth;out.sunIntensity=sunIntensity;out.sunColor=sunColor;out.lod=lod;out.targetCap=targetCap;out.fp=fp;out.targetPixels=targetPixels;out.gesture=gesture;out.flow=flow;return out;
}
export function sceneRect(body,width,height,out=new Float32Array(4)){
 if(!Number.isFinite(body?.x)||!Number.isFinite(body?.y)||!Number.isFinite(body?.r)||!Number.isFinite(width)||!Number.isFinite(height)||body.r<=0||width<=0||height<=0)return null;
 const r=body.r/.92;
 out[0]=2*(body.x-r)/width-1;out[1]=1-2*(body.y+r)/height;out[2]=2*(body.x+r)/width-1;out[3]=1-2*(body.y-r)/height;return out;
}
export function createSceneCompositor(gl){
 if(!isWebGL2(gl))throw Error('Scene compositor requires WebGL2');
 let program=null,vao=null,texture=null,fbo=null,depth=null,closed=false;
 const shaders=[];
 function compile(type,source){const s=gl.createShader(type);if(!s)throw Error('Composite shader allocation');shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
 function dispose(){if(closed)return;closed=true;if(program)gl.deleteProgram(program);if(vao)gl.deleteVertexArray(vao);if(texture)gl.deleteTexture(texture);if(fbo)gl.deleteFramebuffer(fbo);if(depth)gl.deleteRenderbuffer(depth);}
 try{
 const vs=compile(gl.VERTEX_SHADER,'#version 300 es\nuniform vec4 uRect;uniform vec2 uUvScale;out vec2 uv;out vec2 tuv;void main(){vec2 p=vec2(float(gl_VertexID%2),float(gl_VertexID/2));uv=p;tuv=p*uUvScale;gl_Position=vec4(mix(uRect.xy,uRect.zw,p),0.,1.);}');
 const fs=compile(gl.FRAGMENT_SHADER,'#version 300 es\nprecision mediump float;in vec2 uv;in vec2 tuv;uniform sampler2D uImage;uniform vec4 uHalo;uniform vec3 uViewLight;uniform vec4 uLocal;out vec4 color;void main(){color=texture(uImage,tuv);if(color.a<.01){vec2 p=mix(uLocal.xy,uLocal.zw,uv);float radius=length(p);if(radius<.915||radius>1.)discard;float h=max(0.,radius-.92);vec3 n=vec3(p/max(radius,.001),0.);float day=smoothstep(-.2,.5,dot(n,normalize(uViewLight)));float a=exp(-h*46.)*(1.-smoothstep(.965,1.,radius))*uHalo.a*(.035+.65*day);if(a<.005)discard;color=vec4(uHalo.rgb,a);}}');
 program=gl.createProgram();vao=gl.createVertexArray();texture=gl.createTexture();fbo=gl.createFramebuffer();depth=gl.createRenderbuffer();
 if(!program||!vao||!texture||!fbo||!depth)throw Error('Composite allocation failed');
 gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 }catch(e){dispose();throw e;}finally{for(const s of shaders)gl.deleteShader(s);}
 const rectLoc=gl.getUniformLocation(program,'uRect'),imageLoc=gl.getUniformLocation(program,'uImage'),haloLoc=gl.getUniformLocation(program,'uHalo'),viewLightLoc=gl.getUniformLocation(program,'uViewLight'),uvScaleLoc=gl.getUniformLocation(program,'uUvScale'),localLoc=gl.getUniformLocation(program,'uLocal');
 // Hardware limits are immutable for this context; query once, not per frame.
 const targetLimit=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
 let allocated=0,allocW=0,allocH=0;const rectBuffer=new Float32Array(4),uvScale=new Float32Array(2),local=new Float32Array(4),m=new Float32Array(16),winBuffer={px:new Float64Array(4),local:new Float64Array(4)},nextBuffer=new Int32Array(2),allocOpts={},old={},fallbackTint=[.25,.5,1],fallbackLight=[0,0,1];
 const flags=[gl.DEPTH_TEST,gl.BLEND,gl.SCISSOR_TEST,gl.CULL_FACE,gl.STENCIL_TEST,gl.RASTERIZER_DISCARD,gl.POLYGON_OFFSET_FILL],flagState=new Uint8Array(flags.length);
 return {draw(adapter,body,frame,width,height){
 if(closed||gl.isContextLost()||!adapter.ready)return false;
 let rect=sceneRect(body,width,height,rectBuffer);if(!rect)return false;
 const cap=Math.min(frame.targetCap>0?frame.targetCap:frame.tier>=1?SCENE_TARGET_CAP:768,targetLimit);
 if(cap<32)return false;
 let size=Math.min(cap,Math.max(32,Math.ceil(body.r*2/.92/32)*32)),vw=size,vh=size;uvScale[0]=uvScale[1]=1;local[0]=local[1]=-1;local[2]=local[3]=1;
 // V10fp (?v10win) : seule la partie visible de la planète est rendue, à la résolution de l'écran dans la limite du budget de pixels
 // du palier. Au gros plan, l'ancien carré plafonné à 1024 était étiré ×3 : c'était le flou des bâtiments et des côtes.
 const win=frame.targetPixels>0?visibleWindow(body,width,height,frame.targetPixels,winBuffer):null;
 if(win){
  vw=Math.min(win.w,targetLimit);vh=Math.min(win.h,targetLimit);
  allocOpts.gesture=!!frame.gesture;allocOpts.flow=frame.flow!==false;const next=targetAlloc(vw,vh,allocW,allocH,allocOpts,nextBuffer);
  allocW=Math.min(next[0],targetLimit);allocH=Math.min(next[1],targetLimit);
  size=-1;uvScale[0]=vw/allocW;uvScale[1]=vh/allocH;local.set(win.local);
  const [x0,y0,x1,y1]=win.px;rect[0]=2*x0/width-1;rect[1]=1-2*y1/height;rect[2]=2*x1/width-1;rect[3]=1-2*y0/height;
  const cx=(local[0]+local[2])/2,cy=(local[1]+local[3])/2,hx=(local[2]-local[0])/2,hy=(local[3]-local[1])/2;m.set(frame.mvp);
  for(let c=0;c<4;c++){m[c*4]=(m[c*4]-cx*m[c*4+3])/hx;m[c*4+1]=(m[c*4+1]-cy*m[c*4+3])/hy;}
  
 }else{allocW=allocH=size;}
 old.draw=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);old.read=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);old.renderbuffer=gl.getParameter(gl.RENDERBUFFER_BINDING);old.viewport=gl.getParameter(gl.VIEWPORT);old.program=gl.getParameter(gl.CURRENT_PROGRAM);old.vao=gl.getParameter(gl.VERTEX_ARRAY_BINDING);old.unit=gl.getParameter(gl.ACTIVE_TEXTURE);old.color=gl.getParameter(gl.COLOR_WRITEMASK);old.depthMask=gl.getParameter(gl.DEPTH_WRITEMASK);old.clearColor=gl.getParameter(gl.COLOR_CLEAR_VALUE);old.clearDepth=gl.getParameter(gl.DEPTH_CLEAR_VALUE);old.depthFunc=gl.getParameter(gl.DEPTH_FUNC);old.srcRGB=gl.getParameter(gl.BLEND_SRC_RGB);old.dstRGB=gl.getParameter(gl.BLEND_DST_RGB);old.srcA=gl.getParameter(gl.BLEND_SRC_ALPHA);old.dstA=gl.getParameter(gl.BLEND_DST_ALPHA);old.eqRGB=gl.getParameter(gl.BLEND_EQUATION_RGB);old.eqA=gl.getParameter(gl.BLEND_EQUATION_ALPHA);
 for(let i=0;i<flags.length;i++)flagState[i]=gl.isEnabled(flags[i]);
 gl.activeTexture(gl.TEXTURE0);const oldTex=gl.getParameter(gl.TEXTURE_BINDING_2D),oldSampler=gl.getParameter(gl.SAMPLER_BINDING);
 try{
 gl.bindSampler(0,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.bindTexture(gl.TEXTURE_2D,texture);
 const key=allocW*65536+allocH;if(key!==allocated){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,allocW,allocH,0,gl.RGBA,gl.UNSIGNED_BYTE,null);for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,allocW,allocH);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete V10 target');allocated=key;}
 for(let i=0;i<flags.length;i++)gl.disable(flags[i]);
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(true);gl.colorMask(true,true,true,true);gl.viewport(0,0,vw,vh);gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 frame.viewPx=Math.max(1,Math.min(vw,vh));   // pixels de la cible : taille des particules
 const originalMvp=frame.mvp;let drawn;try{if(win)frame.mvp=m;drawn=adapter.draw(frame);}finally{frame.mvp=originalMvp;}if(!drawn)return false;
 gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,old.draw);gl.viewport(...old.viewport);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.colorMask(...old.color);
 gl.useProgram(program);gl.bindVertexArray(vao);gl.activeTexture(gl.TEXTURE0);gl.bindSampler(0,null);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(imageLoc,0);gl.uniform4fv(rectLoc,rect);gl.uniform2fv(uvScaleLoc,uvScale);gl.uniform4fv(localLoc,local);const tint=valid3(body.at)?body.at:fallbackTint;gl.uniform4f(haloLoc,tint[0],tint[1],tint[2],Math.max(0,Math.min(1,Number(body.atmo)||0)));gl.uniform3fv(viewLightLoc,frame.viewLight??fallbackLight);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return !gl.isContextLost();
 }finally{
 gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,old.draw);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,old.read);gl.bindRenderbuffer(gl.RENDERBUFFER,old.renderbuffer);gl.viewport(...old.viewport);gl.useProgram(old.program);gl.bindVertexArray(old.vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,oldTex);gl.bindSampler(0,oldSampler);gl.activeTexture(old.unit);
 gl.colorMask(...old.color);gl.depthMask(old.depthMask);gl.depthFunc(old.depthFunc);gl.clearColor(...old.clearColor);gl.clearDepth(old.clearDepth);gl.blendFuncSeparate(old.srcRGB,old.dstRGB,old.srcA,old.dstA);gl.blendEquationSeparate(old.eqRGB,old.eqA);for(let i=0;i<flags.length;i++)flagState[i]?gl.enable(flags[i]):gl.disable(flags[i]);
 }
 },dispose,get bytes(){return allocW*allocH*6;},get size(){return [allocW,allocH];}};
}
