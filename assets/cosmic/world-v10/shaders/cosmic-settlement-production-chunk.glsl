// #68 — GLSL ES 3.00, linear RGB, no samplers or uniforms.
float pd68ProductionRing(vec2 p,float progressPercent,bool gas){
 if(gas)return 0.0;
 float r=length(p),a=fract(atan(p.y,p.x+1e-7)/6.2831853+.25);
 float ring=1.0-smoothstep(.025,.055,abs(r-.55));
 return ring*step(a,clamp(progressPercent*.01,0.0,1.0));
}
float pd68Workshop(vec2 p,int kind,bool gas){
 if(gas||kind<1||kind>3)return 0.0;
 vec2 h=kind==1?vec2(.32,.23):kind==2?vec2(.43,.35):vec2(.48,.44);
 return 1.0-smoothstep(0.0,.025,max(abs(p.x)-h.x,abs(p.y)-h.y));
}
float pd68DispatchSignal(vec2 p,float phase,float ready,bool gas){
 if(gas||ready<.5)return 0.0;
 return exp(-dot(p,p)*20.0)*(.65+.35*sin(phase*6.2831853));
}
vec3 pd68CompositeLinear(vec3 base,vec3 indicator,float mask,bool gas){
 return gas?base:mix(max(base,vec3(0)),max(indicator,vec3(0)),clamp(mask,0.0,1.0));
}
