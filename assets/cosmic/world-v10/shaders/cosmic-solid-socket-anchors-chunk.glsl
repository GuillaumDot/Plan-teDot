// #72 — rigid foundation, contact AO and gate aperture.
float foundationFlattenMask01(vec2 p,vec2 halfSize,float edge,bool gas){
 if(gas)return 0.0;
 return 1.0-smoothstep(0.0,max(edge,.001),max(abs(p.x)-halfSize.x,abs(p.y)-halfSize.y));
}
float pd72ContactAO(vec2 p,vec2 halfSize,float radius,bool gas){
 if(gas)return 1.0;
 float d=abs(max(abs(p.x)-halfSize.x,abs(p.y)-halfSize.y));
 return mix(.65,1.0,smoothstep(0.0,max(radius,.001),d));
}
vec2 resolveSocketGatePoint(vec2 center,vec2 gateDir,float radius){
 return center+gateDir/max(length(gateDir),.0001)*radius;
}
float pd72Gate(vec2 p,vec2 gateDir,float width,bool gas){
 if(gas)return 0.0;
 vec2 d=gateDir/max(length(gateDir),.0001);
 return step(0.0,dot(p,d))*(1.0-smoothstep(width*.45,width*.55,abs(dot(p,vec2(-d.y,d.x)))));
}
float pd72GasRing(vec2 p,float radius,float width,bool gas){return gas?1.0-smoothstep(0.0,max(width,.001),abs(length(p)-radius)):0.0;}
