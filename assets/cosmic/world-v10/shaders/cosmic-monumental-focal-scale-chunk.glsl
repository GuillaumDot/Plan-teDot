// #75 — focal scale; no solid monuments on gas.
float pd75Scale(int kind,float stage,bool gas){
 if(gas)return 0.0;
 float s=clamp((stage-1.0)/4.0,0.0,1.0);
 if(kind==1)return .56;
 if(kind>=2&&kind<=4)return mix(1.75,2.35,s);
 return 1.0;
}
float centralMountainBoost01(float stage,bool gas){return gas?0.0:clamp((stage-1.0)/4.0,0.0,1.0);}
float pd75Parvis(vec2 p,bool gas){return gas?0.0:1.0-smoothstep(.35,.4,max(abs(p.x),abs(p.y)));}
float pd75Avenues(vec2 p,bool gas){return gas?0.0:1.0-smoothstep(.04,.06,min(abs(p.x),abs(p.y)));}
