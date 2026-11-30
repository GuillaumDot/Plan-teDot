// #60 — seeded orbital descriptors, no network or leaf imports.
const TAU=6.283185307179586;
function hash(x){x|=0;x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)/4294967296;}
export function createGalacticSocialCulture(seed=1){return {seed:seed|0,pack:new Float32Array(40),visited:new Uint32Array(7),count:0,serial:0,phase:0,hidden:false};}
export function updateInPlace(s,dt,i){
 if(!i||i.isPageHidden===true){s.hidden=true;return s;}
 const p=s.pack;p.fill(0);if(i.enabled!==true)return s;
 const gas=i.isGasGiant===true||i.familyKey==='gazeuse'||i.familyIndex===5;
 const d=s.hidden?0:Number.isFinite(dt)?Math.max(0,Math.min(.05,dt)):0;s.hidden=false;s.phase=(s.phase+d*.08)%TAU;
 if(Number.isSafeInteger(i.visitSerial)&&i.visitSerial>s.serial){
 s.serial=i.visitSerial;const id=i.visitedPlanetId;
 if(Number.isInteger(id)&&id>0&&id<=4294967295&&s.count<7){let found=false;for(let j=0;j<s.count;j++)if(s.visited[j]===id)found=true;if(!found)s.visited[s.count++]=id;}
 }
 p[0]=s.count;p[1]=s.count===7?1:0;p[2]=i.scannerAuthorized===true?1:0;p[3]=i.friendlyRaidAuthorized===true?1:0;p[4]=i.weekendFrontActive===true?1:0;p[5]=gas?1:0;
 const friends=i.friendIds;let n=0;
 if(friends)for(let j=0;j<friends.length&&j<8;j++){
 const id=friends[j];if(!Number.isInteger(id)||id<=0||id>16777215)continue;
 let duplicate=false;for(let k=0;k<n;k++)if(p[8+k*4]===id)duplicate=true;if(duplicate)continue;
 const h=hash(s.seed^id),o=8+n*4;p[o]=id;p[o+1]=(h*TAU+s.phase*(.5+h))%TAU;p[o+2]=1.4+h*.6;p[o+3]=.03+hash(id^s.seed^123)*.04;n++;
 }
 p[6]=n;return s;
}
export function writeGalacticCultureInto(out,s,offset=0){for(let j=0;j<40;j++)out[offset+j]=s.pack[j];return out;}
