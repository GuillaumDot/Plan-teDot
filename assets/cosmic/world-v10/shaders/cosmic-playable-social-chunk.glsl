// #59 V3 — linear analytical orbital capsule and challenge indicator.
float pd59Capsule(vec2 p,float w){if(w<=.01)return 0.;return (1.-smoothstep(.06,.08,length(vec2(p.x,p.y*1.8))))*w;}
float pd59ChallengeArc(vec2 p,float progress,float w){if(w<=.01)return 0.;float a=(atan(p.y,p.x)+3.14159265)/6.2831853;return (1.-smoothstep(.008,.018,abs(length(p)-.2)))*step(a,clamp(progress,0.,1.))*w;}
vec3 pd59CompositeLinear(vec3 base,vec3 tint,float w){if(w>.01)return mix(base,max(tint,vec3(0.)),clamp(w,0.,1.));return base;}
