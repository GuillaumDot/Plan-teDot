// #68 — fixed-capacity production, no GPU resources or leaf imports.
export const SETTLEMENT_KIND=Object.freeze({VILLAGE:1,BASTION:2,CASTLE:3});
export const PRODUCTION_KIND=Object.freeze({CARAVAN:1,SHIP:2,REGIMENT:3,ARMORED:4,DRAGON:5,ELITE:6});
export const PRODUCTION_SLOTS=6;
function u(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
export function createSettlementProductionLogistics(){
 return {progress:new Float32Array(6),ids:new Int32Array(6).fill(-1),pending:new Uint8Array(6),quantity:new Uint8Array(6),output:new Float32Array(24),hidden:false};
}
// Caller owns six-zone table: stride 6 = socketId, settlementKind,
// coastal, advanced, productivity, active. activeCounts supplied per slot.
// Pending output remains until consumed; no duplicate dispatch.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.hidden=true;return s;}
 if(input.enabled!==true||input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5){
  s.progress.fill(0);s.pending.fill(0);s.quantity.fill(0);s.output.fill(0);s.ids.fill(-1);return s;
 }
 if(s.hidden){s.hidden=false;dt=0;}
 const d=Number.isFinite(dt)?Math.max(0,Math.min(.05,dt)):0,z=input.zones;
 for(let i=0;i<6;i++){
  const j=i*6,o=i*4,id=z?z[j]:-1,k=z?z[j+1]:0;
  if(!Number.isInteger(id)||id<0||!Number.isInteger(k)||k<1||k>3||!z||z[j+5]!==1){
   s.ids[i]=-1;s.progress[i]=0;s.pending[i]=0;s.quantity[i]=0;
   for(let q=0;q<4;q++)s.output[o+q]=0;continue;
  }
  if(s.ids[i]!==id){s.ids[i]=id;s.progress[i]=0;s.pending[i]=0;s.quantity[i]=0;}
  const cap=k===3?1:2,active=input.activeCounts&&Number.isFinite(input.activeCounts[i])?Math.max(0,Math.floor(input.activeCounts[i])):cap;
  const available=Math.max(0,cap-active);
  if(!s.pending[i]&&available>0){
   const duration=k===1?20:k===2?35:50;
   s.progress[i]=u(s.progress[i]+d*u(z[j+4])/duration);
   if(s.progress[i]>=1){
    s.pending[i]=k===1?(z[j+2]>.5?2:1):k===2?(z[j+3]>.5?4:3):(z[j+3]>.5?6:5);
    s.quantity[i]=available;
   }
  }
  s.output[o]=id;s.output[o+1]=s.progress[i]*100;s.output[o+2]=s.pending[i];s.output[o+3]=s.quantity[i];
 }
 return s;
}
export function consumeCompletedDispatch(out,s,slot,offset=0){
 if(s.hidden||!Number.isInteger(slot)||slot<0||slot>=6||!s.pending[slot]||!out||out.length<offset+4)return false;
 out[offset]=s.ids[slot];out[offset+1]=s.pending[slot];out[offset+2]=s.quantity[slot];out[offset+3]=slot;
 s.pending[slot]=0;s.quantity[slot]=0;s.progress[slot]=0;
 const o=slot*4;s.output[o+1]=0;s.output[o+2]=0;s.output[o+3]=0;return true;
}
export function writeSettlementProductionInto(out,s,offset=0){for(let i=0;i<24;i++)out[offset+i]=s.output[i];return out;}
