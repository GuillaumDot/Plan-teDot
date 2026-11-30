// #62 — single 60-second abstract tactical simulation, CPU only.
export const BATTLE_SECONDS=60;
export const BATTLE_ORDER=Object.freeze({HOLD:0,CHARGE:1,DEFEND:2,RALLY:3,MAGIC:4});
function u(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
export function createTacticalBattle60sEngine(){
 return {pack:new Float32Array(16),elapsed:0,healthA:1,healthB:1,moralA:1,moralB:1,magic:0,impact:0,order:0,orderTime:0,lastOrder:-1,lastBattle:-1,active:false,hidden:false,result:0};
}
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.hidden=true;return s;}
 const p=s.pack;
 if(input.enabled!==true||input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5){
 s.active=false;s.result=0;p.fill(0);return s;
 }
 if(s.hidden){s.hidden=false;dt=0;}
 const d=Number.isFinite(dt)?Math.max(0,Math.min(.05,dt)):0;
 const id=input.battleSerial;
 if(!s.active&&input.start===true&&Number.isSafeInteger(id)&&id>s.lastBattle){
 s.lastBattle=id;s.elapsed=0;s.healthA=1;s.healthB=1;s.moralA=1;s.moralB=1;s.magic=0;s.impact=0;s.order=0;s.orderTime=0;s.lastOrder=-1;s.result=0;s.active=true;
 }
 if(s.active){
 const serial=input.orderSerial,k=input.order;
 if(Number.isSafeInteger(serial)&&serial>s.lastOrder&&Number.isInteger(k)&&k>=0&&k<=4){
 s.lastOrder=serial;s.order=k;s.orderTime=3;
 }
 const t=Math.min(d,BATTLE_SECONDS-s.elapsed);
 const bass=u(input.bass),treble=u(input.treble);
 s.impact+=(bass-s.impact)*(1-Math.exp(-t*8));
 s.magic=u(s.magic+t*(treble*.16-.045));
 const order=s.orderTime>0?s.order:0;
 const attack=(.006+.012*s.impact)*( .4+.6*s.moralA)*(order===1?1.35:1)*(order===4?1+s.magic*.5:1);
 const counter=(.006+.008*bass)*(.4+.6*s.moralB)*(order===2?.55:1);
 s.healthB=u(s.healthB-t*attack*(.8+.2*treble));
 s.healthA=u(s.healthA-t*counter);
 s.moralA=u(s.moralA+t*((order===3?.09:.006)-counter*1.4));
 s.moralB=u(s.moralB+t*(.004-attack*1.5));
 if(order===4)s.magic=u(s.magic-t*.08);
 s.orderTime=Math.max(0,s.orderTime-t);s.elapsed+=t;
 if(s.elapsed>=BATTLE_SECONDS){
 s.active=false;const diff=(s.healthA+s.moralA*.3)-(s.healthB+s.moralB*.3);
 s.result=Math.abs(diff)<.03?3:diff>0?1:2;
 }
 }
 p[0]=s.active?1:0;p[1]=s.elapsed;p[2]=u(s.elapsed/60);p[3]=s.result;
 p[4]=s.healthA;p[5]=s.healthB;p[6]=s.moralA;p[7]=s.moralB;
 p[8]=s.impact;p[9]=s.magic;p[10]=s.orderTime>0?s.order:0;p[11]=s.orderTime;
 p[12]=u(input.bass);p[13]=u(input.treble);p[14]=1;p[15]=0;
 return s;
}
export function writeTacticalBattleInto(out,s,offset=0){for(let i=0;i<16;i++)out[offset+i]=s.pack[i];return out;}
