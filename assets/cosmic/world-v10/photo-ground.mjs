// PlanèteDot V10.10 (Claude, 30/12/2026) · sol et ciel de la descente continue. La calotte couvre tout l'hémisphère sous la caméra et se colore
// avec les cartes de photo-descent.mjs : tant qu'on est haut, c'est l'image photo de l'orbite telle quelle ; en approchant, la matière reçoit
// la lumière du site, le relief des collines, l'herbe, la terre battue près des maisons, l'écume des rivages et les ombres du village.
// Aucune carte V10 n'est lue ici : la planète du dessous est exactement celle qu'on voyait d'en haut.
import {COSMIC_PACK_UBO_GLSL, COSMIC_AUDIO_GLSL} from './cosmic-contracts.mjs';
import {compileGuarded} from './cosmic-guard.mjs';
import {UNIT} from './cosmic-dive.mjs?v=10.10.0';
import {TONE} from './voxel-look.mjs?v=10.10.0';
export const REACH = 1.5, HILL = 7;   // rad ; u : hauteur des collines hors du village
const RINGS = 104, SEG = 96, GROWTH = 1.075, CASTERS = 6;
// Même disposition que patchGrid (cosmic-ground.mjs), plus serrée au centre et étendue à l'hémisphère.
export function photoGrid(rings = RINGS, seg = SEG){
  const v = new Float32Array((1 + rings * seg) * 4), idx = new Uint16Array((seg + (rings - 1) * seg * 2) * 3), k0 = Math.pow(GROWTH, rings) - 1; v[1] = 1; let p = 4, k = 0;
  for (let i = 1; i <= rings; i++){ const r = REACH * (Math.pow(GROWTH, i) - 1) / k0, a = -2 * Math.sin(r / 2) ** 2 / UNIT, s = Math.sin(r) / r;
    for (let j = 0; j < seg; j++){ const t = 2 * Math.PI * j / seg; v[p++] = a; v[p++] = s; v[p++] = Math.cos(t) * r / UNIT; v[p++] = Math.sin(t) * r / UNIT; } }
  const at = (i, j) => 1 + (i - 1) * seg + j % seg;
  for (let j = 0; j < seg; j++){ idx[k++] = 0; idx[k++] = at(1, j); idx[k++] = at(1, j + 1); }
  for (let i = 1; i < rings; i++) for (let j = 0; j < seg; j++){ const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j); idx[k++] = a; idx[k++] = d; idx[k++] = c; idx[k++] = a; idx[k++] = c; idx[k++] = b; }
  return {v, idx};
}
const SAMPLE = `
uniform highp sampler2DArray uMap;uniform sampler2D uNoise;
uniform vec3 uMX[4],uMY[4],uMZ[4],uMO[4];uniform vec4 uPh;   // x : cartes sans nuages, y : heure du site, z : collines, w : lave ou gaz (0 terre, 1 gaz)
vec3 pUV(int i,vec3 n){vec2 q=(vec2(dot(n,uMX[i]),dot(n,uMY[i]))-uMO[i].xy)/uMO[i].z;vec2 e=abs(q);return vec3(q*.5+.5,(1.-smoothstep(.72,.97,max(e.x,e.y)))*step(0.,dot(n,uMZ[i])));}
float hillAt(vec2 q,float land){float r=length(q);return (texture(uNoise,q/210.).r*.75+texture(uNoise,q.yx/71.+.37).g*.25-.36)*smoothstep(24.,80.,r)*(1.-smoothstep(330.,560.,r))*land;}`;
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aGrid;uniform mat4 uMVP;uniform vec3 uSite,uEast,uNorth;uniform float uUnit;${SAMPLE}
out vec3 vPos;out vec3 vDir;out vec2 vLocal;out float vH;
void main(){vec3 p=uSite*aGrid.x+(uEast*aGrid.z+uNorth*aGrid.w)*aGrid.y;vDir=uSite+p*uUnit;vLocal=aGrid.zw;vH=0.;
 if(uPh.z>.001){vec3 n=normalize(vDir),a=pUV(3,n),b=pUV(2,n);float l=mix(textureLod(uMap,vec3(b.xy,2.),2.).a,textureLod(uMap,vec3(a.xy,3.),2.).a,a.z);
  vH=max(hillAt(vLocal,smoothstep(.55,1.,l)*b.z),0.)*uPh.z;p+=n*vH*${HILL.toFixed(1)};}
 vPos=p;gl_Position=uMVP*vec4(p,1.);}`;
const FS = `#version 300 es
precision highp float;precision highp int;
in vec3 vPos;in vec3 vDir;in vec2 vLocal;in float vH;out vec4 outColor;
${COSMIC_PACK_UBO_GLSL}
${COSMIC_AUDIO_GLSL}
${SAMPLE}
${TONE}
uniform vec3 uLight,uSunRad,uEyeU,uEast,uNorth,uSky,uBounce,uFar;uniform float uTime,uNight;uniform vec4 uView,uLamp,uFog;
uniform vec4 uCasters[${CASTERS}];uniform int uCasterCount;uniform float uCastR;uniform vec3 uShadow;
float grain(vec2 q){vec2 r=vec2(q.x*.8-q.y*.6,q.x*.6+q.y*.8);return texture(uNoise,q/23.).r*.45+texture(uNoise,r/5.9+.31).g*.33+texture(uNoise,q*.77+.57).r*.22;}
float turf(vec2 q){vec2 r=vec2(q.x*.6+q.y*.8,q.y*.6-q.x*.8);return texture(uNoise,q/3.1).g*.6+texture(uNoise,r/17.+.29).r*.4;}
void main(){
 vec3 n=normalize(vDir),l=normalize(uLight);float close=uView.x,r=length(vLocal);
 vec3 a0=pUV(0,n),a1=pUV(1,n),a2=pUV(2,n),a3=pUV(3,n);
 // V10.10.6 : même image, calculs sautés là où leur poids est nul (cartes d'orbite sous le village, collines à plat, herbe au loin, ombres hors du village).
 vec4 t2=texture(uMap,vec3(a2.xy,2.)),t3=texture(uMap,vec3(a3.xy,3.)),c=vec4(uFar,1.);
 if(a2.z*uPh.x<.999){vec4 t0=texture(uMap,vec3(a0.xy,0.)),t1=texture(uMap,vec3(a1.xy,1.));c=mix(c,t0,a0.z>0.||dot(n,uMZ[0])>.12?1.:0.);c=mix(c,t1,a1.z);}
 vec4 s=mix(t2,t3,a3.z);s.rgb*=uPh.y;c=mix(c,s,a2.z*uPh.x);
 vec3 far=c.rgb;
 if(close<.002){outColor=vec4(far,uView.z);return;}
 float dist=length(uEyeU-vPos),land=smoothstep(.42,.58,c.a),gas=uPh.w,nearK=exp(-dist/95.);
 vec3 v=normalize(uEyeU-vPos);
 // Matière : la photo donne la teinte (ramenée à une clarté de jour), le bruit donne prés, plaques et touffes.
 vec3 alb=pow(max(s.rgb/max(uPh.y,.1),vec3(.004)),vec3(2.2));float lum=dot(alb,vec3(.3,.59,.11));
 vec3 soft=pow(max(textureLod(uMap,vec3(a2.xy,2.),5.).rgb,vec3(.004)),vec3(2.2));float sl=max(dot(soft,vec3(.3,.59,.11)),.004);   // creux noirs de la photo : teinte voisine, jamais de tache
 alb=mix(soft*(.8+.2*clamp(lum/sl,0.,1.)),alb,smoothstep(.35,.9,lum/sl));lum=max(dot(alb,vec3(.3,.59,.11)),.004);alb*=clamp(lum,.085,.5)/lum;alb=mix(vec3(dot(alb,vec3(.3,.59,.11))),alb,.8);
 // Bosquets : couronnes d'arbres vues d'en haut, sur les zones vertes.
 float wood=smoothstep(.5,.6,texture(uNoise,vLocal/97.+.7).r)*smoothstep(.0,.03,alb.g-max(alb.r,alb.b))*smoothstep(18.,34.,r)*exp(-dist/420.)*land*(1.-gas);
 alb*=mix(vec3(1.),vec3(.8,.92,.8)*(.35+1.1*smoothstep(.3,.72,texture(uNoise,vLocal/11.).r)),wood*.85);
 float g=grain(vLocal),dry=texture(uNoise,vLocal/61.+.13).g;alb*=mix(vec3(1.),(.62+.76*g)*mix(vec3(1.08,1.,.86),vec3(.94,1.03,.96),smoothstep(.35,.65,dry)),(1.-gas)*(.35+.65*nearK));
 // Terre battue : autour des maisons et sur la place, bords mangés par l'herbe.
 float soil=(1.-smoothstep(3.5,9.5,r+6.*(g-.5)))*.75,contact=1.,vis=1.;vec2 sd=uShadow.xy;
 for(int i=0;i<${CASTERS};i++){if(i>=uCasterCount||r>uCastR)break;vec4 k=uCasters[i];vec2 d=vLocal-k.xy;float q=length(d),len=k.w*uShadow.z,al=dot(d,sd)-.5*len,ac=dot(d,vec2(-sd.y,sd.x)),a=.5*len+k.z,qq=al*al/(a*a)+ac*ac/(k.z*k.z);
  vis*=1.-.74*(1.-smoothstep(.5,1.05,qq));contact*=1.-.4*(1.-smoothstep(k.z*.7,k.z+1.1,q));soil=max(soil,(1.-smoothstep(k.z+.2,k.z+2.6,q+2.*(g-.5)))*.85);}
 float stones=smoothstep(.4,.8,texture(uNoise,vLocal*.93).g)*.6;
 alb=mix(alb,mix(vec3(.23,.165,.105),vec3(.27,.215,.155),stones)*(.7+.6*g),soil*land*(1.-gas)*(1.-smoothstep(.5,.9,lum)));
 vec3 N=n;
 if(uPh.z>.001&&land>.01&&vH>=.0005){float e=mix(1.5,8.,1.-nearK);vec2 h=vec2(hillAt(vLocal+vec2(e,0.),land)-hillAt(vLocal-vec2(e,0.),land),hillAt(vLocal+vec2(0.,e),land)-hillAt(vLocal-vec2(0.,e),land))*(${HILL.toFixed(1)}*uPh.z/(2.*e));N=normalize(N-uEast*h.x-uNorth*h.y);alb*=mix(1.,.82+.3*texture(uNoise,vLocal/9.).r,smoothstep(.05,.3,vH));}
 if(nearK>.012&&land>.01&&gas<.99){float d=.07,h0=turf(vLocal);vec2 h=vec2(turf(vLocal+vec2(d,0.))-h0,turf(vLocal+vec2(0.,d))-h0);N=normalize(N-(uEast*clamp(h.x,-.2,.2)+uNorth*clamp(h.y,-.2,.2))*2.2*nearK*land*(1.-gas));}
 float nl=max(dot(N,l),0.);
 vec3 lit=alb*(uSunRad*smoothstep(-.06,.12,dot(n,l))*nl*vis*2.1+uSky*(2.1*(.6+.4*dot(N,n)))*contact+uBounce*.4*contact);
 // Eau : houle, reflet du ciel et du soleil, frange d'écume le long de la côte photo.
 if(land<.99&&gas<.5){float t=uTime;vec2 q=vLocal;vec2 w=vec2(.8,.6)*cos(dot(q,vec2(.8,.6))*1.1+t*1.6)*.06+vec2(-.5,.86)*cos(dot(q,vec2(-.5,.86))*2.3-t*2.1)*.045+vec2(.97,-.24)*cos(dot(q,vec2(.97,-.24))*4.7+t*2.7)*.03;
  vec3 W=normalize(n-(uEast*w.x+uNorth*w.y)*(.35+.65*nearK)*(1.+.5*cpAudB));float fr=.02+.98*pow(1.-max(dot(W,v),0.),5.);vec3 hv=normalize(l+v);
  vec3 sb=mix(alb,vec3(.018,.095,.12),.6),sea=sb*(uSunRad*max(dot(n,l),0.)*1.5+uSky*1.6);sea=mix(sea,uFog.rgb*1.15,fr*.8)+uSunRad*pow(max(dot(W,hv),0.),240.)*2.2;
  float foam=smoothstep(.30,.42,c.a+.05*sin(t*.9+g*7.))*(1.-smoothstep(.46,.58,c.a));sea=mix(sea,vec3(.8,.86,.88)*(uSunRad*max(dot(n,l),0.)+uSky*2.),foam*(.35+.5*g)*(.3+.7*nearK));lit=mix(sea,lit,land);}
 vec3 tl=uLamp.xyz-vPos;float dl=dot(tl,tl);lit+=alb*vec3(1.,.66,.34)*uLamp.w*1.6*max(dot(N,tl*inversesqrt(max(dl,1e-4))),0.)/(dl+.6);
 vec3 nearC=pdTone(lit),air=pdTone(uFog.rgb);
 vec3 col=mix(far,nearC,close*mix(.35+.65*exp(-dist/260.),0.,gas*.65));
 col=mix(col,air,(1.-exp(-dist*uFog.w*(1.+.25*cpAudM)))*close);
 outColor=vec4(col,uView.z);
}`;
// Ciel : au-dessus de l'atmosphère, un liseré lumineux autour du limbe (même teinte que la planète photo) ; en descendant il s'épaissit et
// devient le ciel du site (dégradé, soleil, nuages légers) sans coupure.
const SVS = `#version 300 es
precision highp float;out vec2 vNdc;void main(){vec2 p=vec2(float((gl_VertexID&1)<<2)-1.,float((gl_VertexID&2)<<1)-1.);vNdc=p;gl_Position=vec4(p,1.,1.);}`;
const SFS = `#version 300 es
precision highp float;precision highp int;in vec2 vNdc;out vec4 outColor;uniform sampler2D uNoise;
uniform vec3 uRayR,uRayU,uRayF,uUp,uLight,uZenith,uHorizon,uSunCol,uEye,uTint;uniform vec4 uK;uniform float uNight,uTime;${TONE}   // uK : ciel 0..1, force du liseré, couverture nuageuse, nuit
void main(){vec3 d=normalize(uRayR*vNdc.x+uRayU*vNdc.y+uRayF),l=normalize(uLight);float b=dot(uEye,d);vec3 q=uEye-d*b;float h=max(length(q)-1.,0.);
 vec3 qn=normalize(q+vec3(1e-6));float day=smoothstep(-.35,.45,dot(qn,l));vec3 halo=uTint*(.25+.75*day);float ha=(exp(-h*24.)*.42+exp(-h*90.)*.35)*uK.y*(.15+.85*day)*step(b,0.);
 float up=dot(d,uUp),s=dot(d,l);vec3 c=mix(uHorizon,uZenith,pow(clamp(up,0.,1.),.45));c=mix(c,uHorizon*.9,smoothstep(0.,-.08,up));float sun=smoothstep(-.06,.02,dot(uUp,l));
 c+=uSunCol*(pow(max(s,0.),6.)*.22+pow(max(s,0.),90.)*.8)*sun+uSunCol*smoothstep(.99985,.99993,s)*24.*sun;
 if(up>.015&&uK.z>.01){vec3 e=normalize(cross(uUp,vec3(.31,.92,.23)));vec2 w=vec2(dot(d,e),dot(d,cross(uUp,e)))/(up+.09);w+=uTime*vec2(.0045,.002);float f=texture(uNoise,w*.11).r*.6+texture(uNoise,w.yx*.29+.4).g*.28+texture(uNoise,w*.83).r*.12;
  float cl=smoothstep(.5,.74,f)*uK.z*smoothstep(.015,.16,up);c=mix(c,(uSunCol*.62*sun+uHorizon*.55)*(.78+.4*smoothstep(.5,.9,f))+vec3(.012)*uNight,cl*.82);}
 c=pdTone(c);float sa=mix(1.,.35,uNight);sa=max(sa,mix(sa,1.,smoothstep(.25,0.,up)));
 float a=mix(clamp(ha,0.,1.),sa,uK.x);if(a<.004)discard;outColor=vec4(mix(halo,c,uK.x),a);
}`;
export function createPhotoGround(gl, packGpu, noise){
  const g = compileGuarded(gl, VS, FS, 'photo-sol'); if (g.error) return {error: g.error}; const k = compileGuarded(gl, SVS, SFS, 'photo-ciel'); if (k.error){ gl.deleteProgram(g.program); return {error: k.error}; }
  packGpu.attach(g.program, 'photo-sol'); const G = {}, S = {};
  for (const n of ['uMap', 'uNoise', 'uMX', 'uMY', 'uMZ', 'uMO', 'uPh', 'uMVP', 'uSite', 'uEast', 'uNorth', 'uUnit', 'uLight', 'uSunRad', 'uEyeU', 'uSky', 'uBounce', 'uFar', 'uTime', 'uNight', 'uView', 'uLamp', 'uFog', 'uCasters', 'uCasterCount', 'uCastR', 'uShadow']) G[n] = gl.getUniformLocation(g.program, n);
  for (const n of ['uNoise', 'uRayR', 'uRayU', 'uRayF', 'uUp', 'uLight', 'uZenith', 'uHorizon', 'uSunCol', 'uEye', 'uTint', 'uK', 'uNight', 'uTime']) S[n] = gl.getUniformLocation(k.program, n);
  const {v, idx} = photoGrid(), vao = gl.createVertexArray(), sv = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), ov = gl.getParameter(gl.VERTEX_ARRAY_BINDING), oa = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.bindVertexArray(ov); gl.bindBuffer(gl.ARRAY_BUFFER, oa);
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return {error: null, bytes: v.byteLength + idx.byteLength,
    drawGround(q, D, dive, gas){
      gl.useProgram(g.program); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, noise); gl.uniform1i(G.uNoise, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, D.texture); gl.uniform1i(G.uMap, 0);
      gl.uniform3fv(G.uMX, D.X); gl.uniform3fv(G.uMY, D.Y); gl.uniform3fv(G.uMZ, D.Z); gl.uniform3fv(G.uMO, D.O); gl.uniform4f(G.uPh, sm(.1, .32, dive), D.dayK, gas || !D.land ? 0 : sm(.3, .56, dive), gas ? 1 : 0);
      gl.uniformMatrix4fv(G.uMVP, false, q.mvp); gl.uniform3fv(G.uSite, q.site); gl.uniform3fv(G.uEast, q.east); gl.uniform3fv(G.uNorth, q.north); gl.uniform1f(G.uUnit, UNIT); gl.uniform3fv(G.uLight, q.light); gl.uniform3fv(G.uSunRad, q.sunRad); gl.uniform3fv(G.uEyeU, q.eyeU);
      gl.uniform3fv(G.uSky, q.sky); gl.uniform3fv(G.uBounce, q.bounce); const t = D.tint; gl.uniform3f(G.uFar, t[0] * .4, t[1] * .4, t[2] * .4); gl.uniform1f(G.uTime, q.time); gl.uniform1f(G.uNight, q.night); gl.uniform4f(G.uView, q.view[0], q.view[1], 1, q.view[3]); gl.uniform4fv(G.uLamp, q.lamp); gl.uniform4fv(G.uFog, q.fog);
      gl.uniform4fv(G.uCasters, q.casters); gl.uniform1i(G.uCasterCount, q.casterCount); let cr = 0; for (let i = 0; i < q.casterCount; i++){ const c = q.casters, j = i * 4, x = c[j], y = c[j + 1], e = Math.sqrt(x * x + y * y) + c[j + 2] * 2.2 + c[j + 3] * q.shadow[2] + 5; if (e > cr) cr = e; } gl.uniform1f(G.uCastR, cr); gl.uniform3fv(G.uShadow, q.shadow);
      gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0); gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); return 1; },
    drawSky(s, D, dive, eye, time, gas){
      gl.useProgram(k.program); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, noise); gl.uniform1i(S.uNoise, 1); gl.activeTexture(gl.TEXTURE0);
      for (const n of RAY) gl.uniform3fv(S[n], s[SK[n]]); gl.uniform3fv(S.uEye, eye); gl.uniform3fv(S.uTint, D.tint); gl.uniform4f(S.uK, sm(.3, .56, dive), Math.min(1.4, D.atmo * 1.6), gas ? 0 : 1, s.night); gl.uniform1f(S.uNight, s.night); gl.uniform1f(S.uTime, time);
      gl.bindVertexArray(sv); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); return 1; },
    dispose(){ gl.deleteProgram(g.program); gl.deleteProgram(k.program); gl.deleteVertexArray(vao); gl.deleteVertexArray(sv); gl.deleteBuffer(vb); gl.deleteBuffer(ib); }};
}
const SK = {uRayR: 'rayR', uRayU: 'rayU', uRayF: 'rayF', uUp: 'up', uLight: 'light', uZenith: 'zenith', uHorizon: 'horizon', uSunCol: 'sunCol'}, RAY = Object.keys(SK);
