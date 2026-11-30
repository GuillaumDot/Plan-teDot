// #73 — all palette inputs and outputs are linear.
vec3 pd73Palette(vec3 low,vec3 mid,vec3 high,float h,float slope){
 return mix(mix(low,mid,smoothstep(.1,.55,h)),high,max(smoothstep(.55,.95,h),clamp(slope,0.0,1.0)*.5));
}
float pd73Triplanar(vec3 p,vec3 n){
 vec3 w=abs(n);w/=max(w.x+w.y+w.z,.0001);
 vec3 v=sin(p*7.0+sin(p.zxy*3.0)*.5);
 return dot(w,vec3(v.y*v.z,v.x*v.z,v.x*v.y));
}
vec4 pd73Surface(vec3 linearColor,float roughness,float shore,float strata,float detailMipFade01,bool gas){
 float wet=gas?0.0:clamp(shore,0.0,1.0);
 float detail=clamp(detailMipFade01,0.0,1.0);
 return vec4(max(vec3(0),linearColor*(1.0-.28*wet)*(1.0+.08*strata*detail)),mix(clamp(roughness,.04,1.0),.2,wet));
}
