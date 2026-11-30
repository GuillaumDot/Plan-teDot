// #63 — isolated fief and rival state. Caller owns the six-zone table.
export const FIEF_OUTCOME=Object.freeze({NONE:0,ECLAT:1,EMPRISE:2});
export const FIEF_COUNT=6;
function u(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
function hash(x){x=Math.imul(x^(x>>>16),0x45d9f3b);return (x^(x>>>16))>>>0;}
export function createFiefsNemesisSystem(seed=1){
 return {seed:seed>>>0,ids:new Int32Array(6).fill(-1),owner:new Int32Array(6),officer:new Uint32Array(6),loyalty:new Float32Array(6),rivalry:new Float32Array(6),encounters:new Uint32Array(6),outcome:new Uint8Array(6),pack:new Float32Array(48),lastEvent:-1,hidden:false,active:false};
}
// zones stride 6: socketId, settlementKind, coastal, advanced, productivity, active.
// event fields: eventSerial, fiefSlot, battleResult (1 victory,2 defeat,3 draw),
// outcome (1 Eclat,2 Emprise), actorId. No battle simulation here.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.hidden=true;return s;}
 if(input.enabled!==true||input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5){s.active=false;s.pack.fill(0);return s;}
 if(s.hidden){s.hidden=false;dt=0;}
 const d=Number.isFinite(dt)?Math.max(0,Math.min(.05,dt)):0,z=input.zones;
 const actor=Number.isInteger(input.actorId)&&input.actorId>0&&input.actorId<=16777215?input.actorId:0;
 const serial=input.eventSerial,slot=input.fiefSlot;
 const fresh=Number.isSafeInteger(serial)&&serial>s.lastEvent;
 for(let i=0;i<6;i++){
 const j=i*6,o=i*8,id=z?z[j]:-1;
 if(!Number.isInteger(id)||id<0||id>16777215||z[j+5]!==1){
 s.ids[i]=-1;for(let q=0;q<8;q++)s.pack[o+q]=0;continue;
 }
 if(s.ids[i]!==id){
 s.ids[i]=id;s.owner[i]=0;s.officer[i]=hash(s.seed^id);s.loyalty[i]=.5;s.rivalry[i]=0;s.encounters[i]=0;s.outcome[i]=0;
 }
 const support=input.support?u(input.support[i]):.5;
 s.loyalty[i]=u(s.loyalty[i]+d*(support-s.loyalty[i])*.015);
 if(fresh&&slot===i&&actor>0){
 const result=input.battleResult,mode=input.outcome;
 if(result===1&&(mode===1||mode===2)){
 s.outcome[i]=mode;s.encounters[i]++;
 if(mode===1){s.loyalty[i]=u(s.loyalty[i]+.18);s.rivalry[i]=u(s.rivalry[i]-.12);}
 else{s.owner[i]=actor;s.loyalty[i]=u(s.loyalty[i]-.15);s.rivalry[i]=u(s.rivalry[i]+.25);}
 }else if(result===2){s.encounters[i]++;s.rivalry[i]=u(s.rivalry[i]+.2);s.loyalty[i]=u(s.loyalty[i]-.08);}
 else if(result===3){s.encounters[i]++;s.rivalry[i]=u(s.rivalry[i]+.05);}
 }
 s.pack[o]=id;s.pack[o+1]=s.owner[i];s.pack[o+2]=s.loyalty[i];s.pack[o+3]=s.rivalry[i];
 s.pack[o+4]=s.officer[i]&65535;s.pack[o+5]=s.officer[i]>>>16;
 s.pack[o+6]=s.rivalry[i]>=.65?2:s.rivalry[i]>=.3?1:0;s.pack[o+7]=s.outcome[i];
 }
 if(fresh)s.lastEvent=serial;s.active=true;return s;
}
export function writeFiefsNemesisInto(out,s,offset=0){for(let i=0;i<48;i++)out[offset+i]=s.pack[i];return out;}
