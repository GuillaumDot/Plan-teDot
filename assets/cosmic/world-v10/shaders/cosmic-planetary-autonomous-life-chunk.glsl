// #67 — GLSL ES 3.00 analytical life masks; linear RGB only.
int pd67CellIndex(vec3 unitDir){
 float lat=asin(clamp(unitDir.y,-1.0,1.0));
 float lon=atan(unitDir.z,unitDir.x+1e-7);
 int row=int(clamp(floor((lat/3.14159265+.5)*8.0),0.0,7.0));
 int col=int(mod(floor((lon/6.2831853+.5)*8.0),8.0));
 return row*8+col;
}
vec3 pd67CircadianLinear(vec3 albedo,float daylight){
 float d=clamp(daylight,0.0,1.0);
 vec3 tint=mix(vec3(.16,.23,.38),vec3(1.0,.97,.91),smoothstep(.05,.75,d));
 return max(albedo,vec3(0))*tint;
}
float pd67Lighthouse(vec2 p,float phase,float strength,bool gas){
 if(gas||strength<.01)return 0.0;
 float a=atan(p.y,p.x+1e-7)-phase*6.2831853;
 return strength*pow(max(0.0,cos(a)),24.0)*exp(-length(p)*2.0);
}
float pd67Fauna(vec2 p,float phase,float migration,bool gas){
 if(gas||migration<.01)return 0.0;
 vec2 q=fract(p*8.0-vec2(phase,0.0))-.5;
 return migration*(1.0-smoothstep(.05,.17,length(q)));
}
vec2 pd67FireAsh(vec2 p,float phase,float fire,float ash,bool gas){
 if(gas)return vec2(0);
 float flicker=.7+.3*sin(p.x*31.0+p.y*19.0+phase*6.2831853);
 return vec2(clamp(fire,0.0,1.0)*flicker,clamp(ash,0.0,1.0));
}
vec3 pd67AshLinear(vec3 albedo,float ash,bool gas){
 return gas?albedo:mix(albedo,vec3(.16,.14,.10),clamp(ash,0.0,1.0)*.55);
}
