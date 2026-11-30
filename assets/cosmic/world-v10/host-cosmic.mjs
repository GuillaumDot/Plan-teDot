import {loadMasks} from './cosmic-textures.mjs';
import {gasPalette,GAS_RING_TIER_POLICY} from './gas-giant-ring-profile.mjs';
import {stellarTint,STELLAR_TIER_POLICY} from './stellar-photosphere-profile.mjs';
import {prepareM31,M31_CREDIT} from './andromeda-observational-profile.mjs';
export function prepareCosmicHost(session){
  session.stellarTint=stellarTint;session.stellarDetail=STELLAR_TIER_POLICY;
  session.prepareM31=prepareM31;session.m31Credit=M31_CREDIT;
  session.gasPalette=gasPalette;
  session.gasJets=tier=>GAS_RING_TIER_POLICY[tier].jets;
  session.loadRingMask=(gl)=>{
    if(!session.flags.cosmicGasAndRingsV1 || gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)<12)return;
    const size=64,bytes=size*size*4;
    if(!session.reserve(bytes))return;
    const abort=new AbortController();let closed=false;
    function close(){if(closed)return;closed=true;abort.abort();session.ringMask?.dispose();session.ringMask=null;session.release(bytes);}
    gl.canvas.addEventListener('webglcontextlost',close,{once:true});
    addEventListener('pagehide',e=>{if(!e.persisted)close();},{once:true});
    loadMasks(gl,{entries:[['ring','pack.detailMasks','ringdust.png']],tile:size,side:size,bytes},abort.signal)
      .then(asset=>{if(closed)asset?.dispose();else session.ringMask=asset;}).catch(e=>{close();console.warn('Ring dust:',e.message);});
  };
}
