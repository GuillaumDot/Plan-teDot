// #64 — Director's Cut, isolated module.
export const PD_FOREGROUND = Object.freeze({NONE:0, CONTEMPLATION:1, FIEF_DRAMA:2, RARE_COSMIC:3, SOCIAL_EVENT:4, TACTICAL_CLASH:5});
export const PD_PACK_VEC4=24;
export const PD_PACK_FLOATS=96;
export const PD_SKIP_WEIGHT=0.01;
export const PD_OLED_KNEE=0.72;
const EMPTY=Object.freeze({});
export function createSharedSurfaceFrame(){
 return {pixelX:0,pixelY:0,width:0,height:0,dpr:1,scale:1,timeSec:0,generation:0};
}
export function buildSharedSurfaceFrame(out,input){
 const f=input||EMPTY;
 out.pixelX=Number.isFinite(f.pixelX)?f.pixelX:0;
 out.pixelY=Number.isFinite(f.pixelY)?f.pixelY:0;
 out.width=Number.isFinite(f.width)&&f.width>0?f.width:1;
 out.height=Number.isFinite(f.height)&&f.height>0?f.height:1;
 out.dpr=Number.isFinite(f.dpr)&&f.dpr>0?f.dpr:1;
 out.scale=Number.isFinite(f.scale)&&f.scale>0?f.scale:1;
 out.timeSec=Number.isFinite(f.timeSec)?f.timeSec:0;
 out.generation=Number.isInteger(f.generation)?f.generation:0;
 return out;
}
export function createDirectorsCutArbiter(){
 return {pack:new Float32Array(PD_PACK_FLOATS),frame:createSharedSurfaceFrame(),weights:new Float32Array(6),foreground:0,weight:0,frameIndex:0};
}
function clamp01(v){return Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;}
export function beginDirectorsCutFrame(a,frameInput){
 a.foreground=0;a.weight=0;a.weights.fill(0);
 buildSharedSurfaceFrame(a.frame,frameInput);a.frameIndex+=1;return a.frame;
}
export function submitDirectorsCutCandidate(a,kind,weight){
 if(!Number.isInteger(kind)||kind<=0||kind>5)return false;
 const w=clamp01(weight);
 if(w<PD_SKIP_WEIGHT)return false;
 a.weights[kind]=Math.max(a.weights[kind],w);
 if(kind>a.foreground||(kind===a.foreground&&w>a.weight)){a.foreground=kind;a.weight=w;}
 return true;
}
export function writeDirectorsCutPack(a,audio,tierIndex){
 const p=a.pack,f=a.frame;p.fill(0);
 p[0]=f.pixelX;p[1]=f.pixelY;p[2]=f.width;p[3]=f.height;
 p[4]=audio&&Number.isFinite(audio[0])?audio[0]:0;
 p[5]=audio&&Number.isFinite(audio[1])?audio[1]:0;
 p[6]=audio&&Number.isFinite(audio[2])?audio[2]:0;
 p[7]=audio&&Number.isFinite(audio[4])?audio[4]:0;
 if(a.foreground>=2&&a.foreground<=5)p[13-a.foreground]=a.weight;
 p[12]=a.weight;p[13]=a.foreground;p[14]=f.timeSec;
 p[15]=Number.isInteger(tierIndex)?Math.max(0,Math.min(3,tierIndex)):0;
 return p;
}
export function pdSoftLimitOledEmissive(value){
 const v=Number.isFinite(value)&&value>0?value:0;
 if(v<=PD_OLED_KNEE)return v;
 const excess=v-PD_OLED_KNEE;
 return PD_OLED_KNEE+excess/(1+excess*3);
}
