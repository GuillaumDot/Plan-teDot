import {resource} from './resource-registry.mjs';
import {decodeStaticGLB} from './static-glb.mjs';
import {cubeDirection} from './bake.mjs';
export const ROCKY_SPECTRAL_TIER_POLICY=Object.freeze([0,0,2,4]);
export const MINERAL_PRESETS=Object.freeze({lunar_regolith:[.43,.42,.40],martian_oxide:[.57,.28,.16],basalt_canyon:[.23,.22,.21]});
export const CONDUCTOR_PRESETS=Object.freeze({titanium_bismuth:[.52,.54,.61],obsidian_cobalt:[.20,.23,.33],brass_telluride:[.60,.47,.25]});
const dry=Object.values(MINERAL_PRESETS),metal=Object.values(CONDUCTOR_PRESETS);
export const mineralTint=(type,seed)=>(type==='spectralMetallic'?metal:dry)[(Math.abs(Math.floor(Number(seed)))||0)%3];
export const LANDMARK_GEOLOGY_RULES=Object.freeze({
  rock:{file:'rock_arch-01.glb',channel:'height'},ice:{file:'ice_spire-01.glb',channel:'ice'},
  volcanic:{file:'volcanic_vent-01.glb',channel:'emission'},spectralMetallic:{file:'ice_spire-02.glb',channel:'metal'}
});
export async function loadGeology(world,tier,signal){
  const rule=LANDMARK_GEOLOGY_RULES[world.type],limit=ROCKY_SPECTRAL_TIER_POLICY[tier];
  if(!rule||!limit)return null;
  const path=resource('v10.living.natureFree').dir+rule.file;
  const r=await fetch(new URL('../../../'+path,import.meta.url),{signal});if(!r.ok)throw Error('Geology HTTP '+r.status);
  const model=decodeStaticGLB(await r.arrayBuffer()),sites=[],s=world.size;
  for(let f=0;f<6;f++){
    let best=-1,cell=0;
    for(let y=4;y<s-4;y+=5)for(let x=4;x<s-4;x+=5){
      const i=(y*s+x)*4,a=world.terrain[f],v=rule.channel==='emission'?world.climate[f][i+3]:a[i+(rule.channel==='metal'?3:rule.channel==='ice'?2:0)];
      if(v>best && a[i+1]<64){best=v;cell=y*s+x;}
    }
    if(best>80){const p=cubeDirection(f,2*((cell%s)+.5)/s-1,2*(Math.floor(cell/s)+.5)/s-1),l=Math.hypot(...p);
      sites.push({dir:p.map(n=>n/l),score:best});}
  }
  return {model,sites:sites.sort((a,b)=>b.score-a.score).slice(0,limit)};
}
