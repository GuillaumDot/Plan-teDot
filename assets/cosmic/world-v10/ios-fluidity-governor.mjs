// #57 — Pure iOS fluidity governor.
export const PD_GOVERNOR_VERSION=1;
export const PD_MAX_DT=0.05;
export const COSMIC_MODULE_FLAGS=Object.freeze([[54,2,"cosmicRareEventsV1"],[55,2,"cosmicAnalyticLodV1"],[56,2,"cosmicAnalyticCloudsV1"],[57,1,"cosmicIosGovernorV1"],[58,1,"cosmicLegacyTextureBridgeV1"],[59,5,"cosmicPlayableSocialV1"],[60,5,"cosmicGalacticCultureV1"],[61,4,"cosmicSovereignsV1"],[62,4,"cosmicTotalWarV1"],[63,4,"cosmicNemesisFiefV1"],[64,1,"cosmicDirectorsCutV1"],[65,5,"cosmicCinematicCameraV1"],[66,4,"cosmicLivingMiniaturesV1"],[67,4,"cosmicAutonomousLifeSimV1"],[68,4,"cosmicSettlementProductionV1"],[69,3,"cosmicBiomeEcotonesV1"],[70,3,"cosmic3dReliefModelsV1"],[71,3,"cosmicTerrainCoherenceSnapV1"],[72,3,"cosmicSolidSocketAnchorsV1"],[73,3,"cosmicCoherentNaturalGenV1"],[74,3,"cosmicPolymorphicBiomeModelsV1"],[75,4,"cosmicMonumentalScaleV1"],[76,4,"cosmicEvolutionCompositionsV1"],[77,2,"cosmicMaterialOpacityAnchorV1"]].map(Object.freeze));
export const PD_FLAG_DEFAULTS=Object.freeze(Object.fromEntries(COSMIC_MODULE_FLAGS.map(m=>[m[2],false])));
export function readPdFlags(search){
 const q=new URLSearchParams(search||''),flags={};
 const profile=q.get('cosmicProfile'),lot=Number(q.get('cosmicLot'));
 const allowed=q.get('cosmicDev')==='1'&&(profile==='isolated'||profile==='cumulative')&&Number.isInteger(lot)&&lot>=1&&lot<=5;
 for(const [id,group,k] of COSMIC_MODULE_FLAGS)flags[k]=allowed&&(profile==='isolated'?group===lot:group<=lot)&&q.get(k)!=='0'&&q.get('cosmic'+id)!=='0';
 return Object.freeze(flags);
}
export function clampDelta(rawDt){return Number.isFinite(rawDt)&&rawDt>0?Math.min(rawDt,PD_MAX_DT):0;}
export const GOVERNOR=Object.freeze({windowSize:16,degradeFps:42,restoreFps:52,degradeSeconds:1.6,restoreSeconds:9,wakeShieldSeconds:1.2,safeModeFps:24,safeModeSeconds:4,lowPowerFps:34,tierCount:4});
export function createFluidityGovernor(startTier){
 const tier=Number.isInteger(startTier)?Math.max(0,Math.min(3,startTier)):2;
 return {window:new Float32Array(16),cursor:0,filled:0,fps:0,targetFps:60,lowPower:false,tier,effectiveTierIndex:tier,degradeFor:0,restoreFor:0,safeModeFor:0,safeModeRecoverFor:0,safeMode:false,shield:0,hidden:false,contextLost:false,clock:0,generation:0};
}
export function createGovernorOutput(){return {tier:0,fps:0,targetFps:60,lowPower:false,safeMode:false,hidden:false,generation:0};}
export function readGovernorInto(out,s){
 out.tier=s.effectiveTierIndex;out.fps=s.fps;out.targetFps=s.targetFps;out.lowPower=s.lowPower;out.safeMode=s.safeMode;out.hidden=s.hidden;out.generation=s.generation;return out;
}
function resetSamples(s){
 s.cursor=0;s.filled=0;s.fps=0;s.degradeFor=0;s.restoreFor=0;s.safeModeFor=0;s.safeModeRecoverFor=0;
}
export function updateFluidityGovernor(s,rawDt,hidden){
 if(hidden===true){if(!s.hidden){s.hidden=true;resetSamples(s);s.shield=1.2;}return s;}
 if(s.hidden){s.hidden=false;resetSamples(s);s.shield=1.2;return s;}
 if(s.contextLost)return s;
 const dt=clampDelta(rawDt);
 if(dt<=0)return s;
 s.clock+=dt;
 if(s.shield>0){s.shield=Math.max(0,s.shield-dt);return s;}
 // Real frame intervals, not simulation delta.
 s.window[s.cursor]=Math.min(rawDt,1);
 s.cursor=(s.cursor+1)%16;s.filled=Math.min(16,s.filled+1);
 let sum=0;for(let i=0;i<s.filled;i++)sum+=s.window[i];
 s.fps=sum>0?s.filled/sum:0;
 if(s.filled<16)return s;
 const elapsed=Math.min(rawDt,1);
 // Economy detection limited to the vicinity of 30 Hz.
 if(!s.lowPower&&s.fps>=27&&s.fps<34){s.lowPower=true;s.targetFps=30;s.degradeFor=0;s.restoreFor=0;}
 else if(s.lowPower&&s.fps>45){s.lowPower=false;s.targetFps=60;s.degradeFor=0;s.restoreFor=0;}
 const down=s.lowPower?24:42,up=s.lowPower?28:52;
 if(s.tier===0&&s.fps<24)s.safeModeFor+=elapsed;else s.safeModeFor=0;
 if(!s.safeMode&&s.safeModeFor>=4){s.safeMode=true;s.generation++;s.safeModeRecoverFor=0;}
 if(s.safeMode){
  if(s.fps>up)s.safeModeRecoverFor+=elapsed;else s.safeModeRecoverFor=0;
  if(s.safeModeRecoverFor>=9){s.safeMode=false;s.safeModeRecoverFor=0;s.generation++;}
 }else if(s.fps<down){
  s.degradeFor+=elapsed;s.restoreFor=0;
  if(s.degradeFor>=1.6&&s.tier>0){s.tier--;s.degradeFor=0;s.generation++;}
 }else if(s.fps>up){
  s.restoreFor+=elapsed;s.degradeFor=0;
  if(s.restoreFor>=9&&s.tier<3){s.tier++;s.restoreFor=0;s.generation++;}
 }else{s.degradeFor=0;s.restoreFor=0;}
 s.effectiveTierIndex=s.tier;return s;
}
export function notifyContextLost(s){s.contextLost=true;resetSamples(s);return s;}
export function notifyContextRestored(s){s.contextLost=false;resetSamples(s);s.shield=1.2;s.generation++;return s;}
