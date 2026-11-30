// #66 — GLSL ES 3.00 analytical masks, linear color, no uniforms/samplers.
float pd66Box(vec2 p,vec2 h){return 1.0-smoothstep(0.0,.035,max(abs(p.x)-h.x,abs(p.y)-h.y));}
vec2 pd66Local(vec2 p,vec2 dir){vec2 d=dir/max(length(dir),.0001);return vec2(dot(p,d),dot(p,vec2(-d.y,d.x)));}
float pd66Body(vec2 p,int kind,float phase,bool gas){
 if(gas&&kind!=3)return 0.0;
 if(kind==1){vec2 q=vec2(fract(p.x*4.0+phase)-.5,fract(p.y*3.0)-.5);return pd66Box(q,vec2(.19,.16))*pd66Box(p,vec2(.65,.4));}
 if(kind==2){float wing=abs(p.y)*(.7+.3*sin(phase*6.2831853));return max(pd66Box(p,vec2(.55,.09)),pd66Box(vec2(p.x+.5*wing,wing),vec2(.18,.55)));}
 if(kind==3){float v=abs(p.y);return max(pd66Box(p,vec2(.55,.08)),pd66Box(vec2(p.x+.7*v,v),vec2(.12,.4)));}
 if(kind==4)return pd66Box(p,vec2(.45,.24));
 if(kind==5)return 1.0-smoothstep(.9,1.0,abs(p.x)*.9+abs(p.y)*2.8);
 return 0.0;
}
float pd66Banner(vec2 p,float phase,bool gas){
 if(gas)return 0.0;
 return max(pd66Box(p-vec2(.15,.28),vec2(.025,.22)),pd66Box(p-vec2(.3,.43+.04*sin(phase*6.2831853)),vec2(.16,.08)));
}
float pd66Lights(vec2 p,int kind,float phase,bool gas){
 if(gas&&kind!=3)return 0.0;
 if(kind==2||kind<1||kind>5)return 0.0;
 return exp(-dot(p-vec2(.48,0),p-vec2(.48,0))*100.0)*(.8+.2*sin(phase*6.2831853));
}
float pd66Shadow(vec2 p,int kind,float phase,vec2 lightOffset,bool gas){
 return gas?0.0:pd66Body(p-lightOffset,kind,phase,false)*.55;
}
float pd66Wake(vec2 p,float weight,bool gas){
 if(gas||weight<.01||p.x>=0.0)return 0.0;
 float d=abs(abs(p.y)+p.x*.45);
 return weight*(1.0-smoothstep(.025,.08,d))*exp(p.x*1.8);
}
float pd66Smoke(vec2 p,float phase,float weight,bool gas){
 if(gas||weight<.01)return 0.0;
 vec2 q=p+vec2(.35+phase*.6,.08*sin(phase*6.2831853));
 return weight*exp(-q.x*q.x*5.0-q.y*q.y*18.0);
}
vec3 pd66CompositeLinear(vec3 base,vec3 solidColor,float bodyMask,float shadowMask){
 return mix(max(base,vec3(0))*(1.0-clamp(shadowMask,0.0,.65)),max(solidColor,vec3(0)),clamp(bodyMask,0.0,1.0));
}
