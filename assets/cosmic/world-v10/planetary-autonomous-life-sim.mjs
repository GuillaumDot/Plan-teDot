// #67 — 8 latitude bands x 8 longitude sectors, 16 cells per update.
export const LIFE_CELL_COUNT=64;
export const LIFE_BATCH=16;
export const LIFE_STRIDE=8;
function u(x){return Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;}
export function createPlanetaryAutonomousLifeSim(seed=1){
 const cells=new Float32Array(512),next=new Float32Array(512);
 let r=seed>>>0||1;
 for(let i=0;i<64;i++){r^=r<<13;r^=r>>>17;r^=r<<5;cells[i*8]=.3+.5*(r>>>0)/4294967296;cells[i*8+1]=.2;}
 return {cells,next,cursor:0,phase:0,elapsed:0,step:0,hidden:false,gas:false,summary:new Float32Array(8)};
}
// cell channels: vegetation, fauna, fire, ash, daylight, lighthouse, migration, moisture.
// Caller supplies optional 64-element land, coastal, humidity and ignition masks.
export function updateInPlace(s,dt,input){
 if(!input||input.isPageHidden===true){s.hidden=true;return s;}
 if(input.enabled!==true)return s;
 const gas=input.isGasGiant===true||input.familyKey==='gazeuse'||input.familyIndex===5;
 if(gas){s.cells.fill(0);s.next.fill(0);s.summary.fill(0);s.cursor=0;s.elapsed=0;s.gas=true;return s;}
 if(s.gas){s.gas=false;s.cursor=0;}
 if(s.hidden){s.hidden=false;dt=0;}
 const d=Number.isFinite(dt)?Math.max(0,Math.min(.05,dt)):0;
 s.phase=(s.phase+d/Math.max(1,Number.isFinite(input.daySeconds)?input.daySeconds:120))%1;
 s.elapsed+=d;
 if(s.cursor===0){s.step=Math.min(.2,s.elapsed);s.elapsed=0;}
 const c=s.cells,n=s.next,t=s.step;
 const wx=Number.isFinite(input.windX)?Math.max(-1,Math.min(1,input.windX)):0;
 const wy=Number.isFinite(input.windY)?Math.max(-1,Math.min(1,input.windY)):0;
 for(let i=s.cursor;i<s.cursor+16;i++){
  const row=i>>3,col=i&7,o=i*8;
  const land=input.land?u(input.land[i]):1,coast=input.coastal?u(input.coastal[i]):0;
  const moisture=input.humidity?u(input.humidity[i]):.5;
  const west=(row*8+((col+7)&7))*8,east=(row*8+((col+1)&7))*8;
  const south=(Math.max(0,row-1)*8+col)*8,north=(Math.min(7,row+1)*8+col)*8;
  const upstream=c[wx>=0?west+2:east+2]*Math.abs(wx)+c[wy>=0?south+2:north+2]*Math.abs(wy);
  const vegetation=c[o],fire=c[o+2],ash=c[o+3];
  const ignition=input.ignition?u(input.ignition[i]):0;
  const burn=land*u(fire+t*(upstream*.4+ignition*.5)*(1-moisture)*vegetation-t*(.12+moisture*.5)*fire);
  const fertile=land*u(ash+t*(fire*.15-ash*.025));
  const light=u(.5+.5*Math.cos((s.phase+col/8)*6.283185307));
  const incoming=(c[west+1]+c[east+1]+c[south+1]+c[north+1])*.25;
  const migration=(incoming-c[o+1])*.08;
  n[o]=land*u(vegetation+t*(.02*(1-vegetation)*(moisture+fertile)-fire*.25));
  n[o+1]=land*u(c[o+1]+t*(migration-fire*.1));
  n[o+2]=burn;n[o+3]=fertile;n[o+4]=light;n[o+5]=coast*(1-u(light*3));
  n[o+6]=land*u(Math.abs(migration)*10);n[o+7]=moisture;
 }
 s.cursor+=16;
 if(s.cursor===64){
  s.cursor=0;s.cells=n;s.next=c;
  const q=s.summary;q.fill(0);
  for(let i=0;i<512;i++)q[i&7]+=n[i]/64;
 }
 return s;
}
export function writeLifeCellInto(out,s,index,offset=0){
 if(!Number.isInteger(index)||index<0||index>=64)return false;
 for(let i=0;i<8;i++)out[offset+i]=s.cells[index*8+i];return true;
}
export function writeLifeSummaryInto(out,s,offset=0){for(let i=0;i<8;i++)out[offset+i]=s.summary[i];return out;}
