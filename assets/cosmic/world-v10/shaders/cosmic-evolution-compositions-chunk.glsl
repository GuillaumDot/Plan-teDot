// #76 — seven spatial layouts; stage 1..5.
float pd76Composition(vec2 p,int layout,float stage,bool gas){
 float r=length(p),a=atan(p.y,p.x+1e-7),s=clamp(stage,1.0,5.0);
 if(gas)return layout==6?1.0-smoothstep(.025,.06,abs(r-.2-.08*s)):0.0;
 if(layout==6)return 0.0;
 float v=0.0;
 if(layout==0)v=abs(sin(3.0*a))*r;
 else if(layout==1)v=abs(sin(r*12.0));
 else if(layout==2)v=abs(p.y-.15*sin(p.x*8.0));
 else if(layout==3)v=abs(r-.55)+max(0.0,-p.x);
 else if(layout==4)v=abs(sin(3.0*a))*r+abs(r-.5);
 else if(layout==5)v=abs(sin(8.0*p.x)*sin(8.0*p.y));
 else return 0.0;
 return (1.0-smoothstep(.035,.075,v))*(1.0-smoothstep(.12*s,.12*s+.1,r));
}
