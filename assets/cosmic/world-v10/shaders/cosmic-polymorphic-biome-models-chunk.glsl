// #74 — twelve analytical archetype masks; no solid height on gas.
float pd74Archetype(vec2 p,int k,bool gas){
 float r=length(p),b=max(0.0,1.0-r),a=atan(p.y,p.x+1e-7);
 if(gas)return 0.0;
 if(k==1)return b*abs(cos(5.0*a));
 if(k==2)return floor(b*5.0)/5.0;
 if(k==3)return b*(.5+.5*cos(18.0*r));
 if(k==4)return floor(b*8.0)/8.0;
 if(k==5)return b*exp(-30.0*(r-.6)*(r-.6));
 if(k==6)return b*abs(sin(7.0*p.x));
 if(k==7)return b*abs(sin(2.0*a));
 if(k==8)return pow(b,.5);
 if(k==9)return b*floor(r*6.0)/6.0;
 if(k==10)return b*step(.5,cos(12.0*p.x)*cos(12.0*p.y));
 return 0.0;
}
float pd74Atmospheric(vec2 p,int k,bool gas){
 if(!gas)return 0.0;
 return k==11?exp(-dot(p,p)*3.0)*(.5+.5*sin(12.0*length(p)+atan(p.y,p.x+1e-7))):k==12?exp(-abs(p.x)*3.0-p.y*p.y*8.0):0.0;
}
float pd74Micro(vec2 p,int k,bool gas){
 if(gas||k<1||k>9)return 0.0;
 float b=max(0.0,1.0-length(p)),a=atan(p.y,p.x+1e-7);
 return pow(b,1.0+float(k)*.15)*(.7+.3*cos(float(k+2)*a));
}
float pd74BiomeBlend(float latitude,float climate,float slope){return clamp((1.0-abs(latitude))*.4+climate*.4+(1.0-slope)*.2,0.0,1.0);}
