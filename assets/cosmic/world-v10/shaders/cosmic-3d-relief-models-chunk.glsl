// #70 — analytical relief, tangent normal, directional shadow and AO.
float pd70Height(vec2 p,int kind,bool gas,float legacyLum){
 if(gas)return 0.0;
 float r=length(p),a=atan(p.y,p.x+1e-7),b=max(0.0,1.0-r);
 float h=b*(0.8+0.2*cos(5.0*a));
 if(kind==2)h=floor(b*5.0)/5.0;
 if(kind==3)h=b*exp(-35.0*(r-.55)*(r-.55));
 if(kind==4)h=pow(max(0.0,h),.7);
 if(kind==5)h=sqrt(max(0.0,1.0-r*r))*(.85+.15*cos(7.0*a));
 if(kind==6)h=b*exp(-4.0*(p.x-.2)*(p.x-.2));
 if(kind==7)h=max(0.0,1.0-1.4*max(abs(p.x),abs(p.y)));
 return h*mix(.85,1.15,clamp(legacyLum,0.0,1.0));
}
vec3 pd70Normal(vec2 p,int k,bool gas,float lum,float eps){
 float e=max(eps,.001),h=pd70Height(p,k,gas,lum);
 return normalize(vec3(h-pd70Height(p+vec2(e,0),k,gas,lum),h-pd70Height(p+vec2(0,e),k,gas,lum),e));
}
float pd70AO(float h,float neighbor){return clamp(1.0-max(0.0,neighbor-h)*.6,.4,1.0);}
float pd70Shadow(float h,float upstream,float rise){return smoothstep(-.02,.02,h+rise-upstream);}
float pd70GasTower(vec2 p,bool gas){return gas?exp(-dot(p,p)*4.0):0.0;}
