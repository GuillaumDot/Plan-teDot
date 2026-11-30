// #60 — orbit-only analytic moon silhouettes, no solid surface on gas giants.
vec2 pd60OrbitPoint(float phase,float radius,float tilt){return radius*vec2(cos(phase),sin(phase)*clamp(tilt,.15,1.));}
float pd60MoonMask(vec2 p,vec2 center,float radius,float w){if(w<=.01||radius<=0.)return 0.;return (1.-smoothstep(radius*.9,radius,length(p-center)))*w;}
vec3 pd60MoonLinear(vec3 base,vec3 tint,float mask,float light){if(mask>.01)return mix(base,max(tint,vec3(0.))*(.08+.92*clamp(light,0.,1.)),clamp(mask,0.,1.));return base;}
