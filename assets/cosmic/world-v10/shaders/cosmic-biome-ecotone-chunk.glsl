// #69 GLSL ES 3.00 chunk. No sampler, uniforms, FBO or color encoding.
// Local coordinates normalized to frontier radius; weights supplied by caller.
float pd69River(vec2 p,float phase,float weight,bool gas){
 if(gas||weight<.01)return 0.0;
 float center=.16*sin(p.y*6.0)+.06*sin(p.y*13.0);
 float width=.025+.04*smoothstep(.0,1.0,p.y);
 return weight*(1.0-smoothstep(width,width+.015,abs(p.x-center)));
}
float pd69Oasis(vec2 p,float weight,bool gas){
 return gas||weight<.01?0.0:weight*(1.0-smoothstep(.12,.35,length(p)));
}
vec2 pd69Thermal(vec2 p,float phase,float weight,bool gas){
 if(gas||weight<.01)return vec2(0);
 float r=length(p),pulse=.5+.5*sin(phase*6.2831853-r*12.0);
 return weight*vec2(exp(-r*r*20.0)*pulse,exp(-abs(r-.45)*14.0));
}
float pd69Spores(vec2 p,vec2 wind,float phase,float weight,bool gas){
 if(gas||weight<.01)return 0.0;
 vec2 q=p-wind*sin(phase*6.2831853)*.2;
 vec2 cell=fract(q*12.0)-.5;
 return weight*(1.0-smoothstep(.05,.22,length(cell)))*exp(-dot(p,p));
}
vec2 pd69Purification(vec2 p,float phase,float weight,bool gas){
 if(gas||weight<.01)return vec2(0);
 float plume=exp(-p.x*p.x*12.0)*smoothstep(-.5,.1,p.y);
 float wave=1.0-smoothstep(.02,.12,abs(length(p)-(.2+.15*sin(phase*6.2831853))));
 return weight*vec2(plume*(1.0-wave),wave);
}
float pd69Rain(float humidity,float windwardSlope,float weight,bool gas){
 return gas||weight<.01?0.0:weight*clamp(humidity,0.0,1.0)*smoothstep(.0,.7,windwardSlope);
}
float pd69GasShear(vec2 p,float phase,float weight,bool gas){
 if(!gas||weight<.01)return 0.0;
 float edge=p.y-.12*sin(p.x*9.0+phase*6.2831853);
 return weight*exp(-edge*edge*60.0)*(.5+.5*sin(p.x*12.0-phase*6.2831853));
}
// Linear albedo only; final tonemapping remains in existing renderer.
vec3 pd69CompositeLinear(vec3 base,vec3 tint,float mask){
 return mix(max(base,vec3(0)),max(tint,vec3(0)),clamp(mask,0.0,1.0));
}
