// #61 — isolated deterministic sovereign lineage.
export const SOVEREIGN_TEMPERAMENT=Object.freeze({BALANCED:0,PEACEFUL:1,STRATEGIC:2,CREATIVE:3});
function u(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
function hash(x){x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return (x^(x>>>16))>>>0;}
export function createPlanetarySovereignsSystem(seed=1){
 const s={seed:seed>>>0,generation:1,identity:0,heraldry:0,temperament:0,traits:new Float32Array(3),pack:new Float32Array(12),listenSeconds:0,lastChoice:-1,lastSuccession:-1,hidden:false,active:false};
 s.traits.fill(.5);s.identity=hash(s.seed);s.heraldry=hash(s.identity^0x9e3779b9);return s;
}
// choiceSerial and successionSerial are monotonic caller-owned event IDs.
// listening is authoritative playback state; choices: diplomacy, strategy, creativity.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.hidden=true;return s;}
 const p=s.pack;
 if(input.enabled!==true||input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5){s.active=false;p.fill(0);return s;}
 if(s.hidden){s.hidden=false;dt=0;}
 const d=Number.isFinite(dt)?Math.max(0,Math.min(.05,dt)):0;
 if(input.listening===true){
 s.listenSeconds+=d;
 const a=1-Math.exp(-d/120);
 for(let i=0;i<3;i++){const target=i===0?u(input.mid):i===1?u(input.bass):u(input.treble);s.traits[i]+=(target-s.traits[i])*a;}
 }
 const serial=input.choiceSerial,k=input.choiceKind;
 if(Number.isSafeInteger(serial)&&serial>s.lastChoice&&Number.isInteger(k)&&k>=0&&k<3){
 s.lastChoice=serial;s.traits[k]=u(s.traits[k]+.12);
 }
 const succession=input.successionSerial;
 if(Number.isSafeInteger(succession)&&succession>s.lastSuccession){
 s.lastSuccession=succession;
 if(s.listenSeconds>=1800&&input.confirmSuccession===true){
 s.generation++;s.identity=hash(s.seed^Math.imul(s.generation,0x9e3779b9));
 s.heraldry=hash(s.identity^s.heraldry);s.listenSeconds=0;
 for(let i=0;i<3;i++)s.traits[i]=.5+(s.traits[i]-.5)*.6;
 }
 }
 let best=.6,kind=0;
 for(let i=0;i<3;i++)if(s.traits[i]>best){best=s.traits[i];kind=i+1;}
 s.temperament=kind;s.active=true;
 p[0]=1;p[1]=s.generation;p[2]=s.identity&65535;p[3]=s.identity>>>16;
 p[4]=s.heraldry%8;p[5]=(s.heraldry>>>8)%12;p[6]=kind;
 p[7]=s.traits[0];p[8]=s.traits[1];p[9]=s.traits[2];p[10]=u(s.listenSeconds/1800);p[11]=s.listenSeconds>=1800?1:0;
 return s;
}
export function writePlanetarySovereignInto(out,s,offset=0){for(let i=0;i<12;i++)out[offset+i]=s.pack[i];return out;}
