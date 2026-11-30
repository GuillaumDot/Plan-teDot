// #71 — terrain flattening, retaining wall, road avoidance.
vec3 pdComputePhysicalSlopeBiomeWeights(float altitude,float slope,bool gas){
 if(gas)return vec3(0);
 float steep=smoothstep(.2,.75,slope),high=smoothstep(.35,.85,altitude);
 vec3 w=vec3((1.0-high)*(1.0-steep),high*(1.0-steep),steep);
 return w/max(dot(w,vec3(1)),.0001);
}
float pd71Terrace(float h,float anchor,float mask,bool gas){return gas?h:mix(h,anchor,clamp(mask,0.0,1.0));}
float pd71Wall(vec2 p,vec2 halfSize,float width,bool gas){
 if(gas)return 0.0;
 vec2 q=abs(p)-halfSize;
 return 1.0-smoothstep(0.0,max(width,.001),abs(max(q.x,q.y)));
}
vec2 pd71RoadAvoid(vec2 p,vec2 peak,float radius,bool gas){
 vec2 d=p-peak;float l=length(d);
 return gas?p:peak+(l>.0001?d/l:vec2(1,0))*max(l,radius);
}
float pd71Bridge(vec2 p,vec2 halfSize,bool gas){return gas?0.0:1.0-step(0.0,max(abs(p.x)-halfSize.x,abs(p.y)-halfSize.y));}
