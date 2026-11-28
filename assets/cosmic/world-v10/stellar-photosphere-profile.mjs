export const SPECTRAL_CLASSES=Object.freeze({G:[1,.91,.74],K:[1,.76,.53],M:[1,.56,.34],A:[.88,.92,1],B:[.66,.79,1]});
export const STELLAR_TIER_POLICY=Object.freeze([.35,.60,.85,1]);
export function stellarTint(color){
  const r=color[0],g=color[1],b=color[2];
  if(b>r*1.15)return SPECTRAL_CLASSES.B;
  if(b>r*.95)return SPECTRAL_CLASSES.A;
  if(g<r*.63)return SPECTRAL_CLASSES.M;
  return g<r*.83?SPECTRAL_CLASSES.K:SPECTRAL_CLASSES.G;
}
