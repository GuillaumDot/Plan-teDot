// #59 V3 — CPU descriptors; #62 owns all challenge timing.
export const SOCIAL_KIND=Object.freeze({CAPSULE:1,CONCLAVE:2,TERRITORY:3,LIVE_ORBIT:4});
export function createPlayableSocialComms(){return {pack:new Float32Array(16),serial:0,pending:0,target:0,kind:0,clipSerial:0};}
export function updateInPlace(s,dt,i){
 if(!i||i.isPageHidden===true)return s;
 const p=s.pack;p.fill(0);
 if(i.enabled!==true){s.pending=0;return s;}
 const gas=i.isGasGiant===true||i.familyKey==='gazeuse'||i.familyIndex===5;
 if(Number.isSafeInteger(i.eventSerial)&&i.eventSerial>s.serial){
 s.serial=i.eventSerial;s.kind=Number.isInteger(i.kind)&&i.kind>=1&&i.kind<=4?i.kind:0;
 s.target=Number.isInteger(i.targetId)&&i.targetId>0&&i.targetId<=16777215?i.targetId:0;
 s.pending=s.target&&s.kind===3&&!gas?1:0;
 }
 if(gas)s.pending=0;
 const b=i.battlePack,match=!gas&&i.battleSerial===s.serial&&s.kind===3&&b;
 if(match&&(b[0]>0||b[3]>0))s.pending=0;
 if(match&&b[3]>0)s.clipSerial=s.serial;
 p[0]=s.kind;p[1]=s.target;p[2]=s.pending;p[3]=match?Math.min(60,Math.max(0,b[1]||0)):0;
 p[4]=match?b[3]||0:0;p[5]=match&&s.clipSerial===s.serial?1:0;p[6]=9;p[7]=16;
 p[8]=s.kind===2&&Number.isFinite(i.conclaveExpiresAt)&&Number.isFinite(i.nowSeconds)?Math.max(0,Math.min(86400,i.conclaveExpiresAt-i.nowSeconds)):0;
 p[9]=s.kind===4&&i.liveAuthorized===true?1:0;p[10]=gas?1:0;p[11]=s.serial&65535;p[12]=(s.serial>>>16)&65535;p[13]=s.kind===1?1:0;
 return s;
}
export function writePlayableSocialInto(out,s,offset=0){for(let j=0;j<16;j++)out[offset+j]=s.pack[j];return out;}
