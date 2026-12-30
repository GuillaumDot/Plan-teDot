// Pack cosmique · LOT 2 (Claude, 02/12/2026) : sol proche et ciel de la plongée.
// Le sol est une calotte de la vraie sphère (rayon 0,45 rad autour du site), maillée en anneaux de plus en plus serrés vers le centre :
// la sphère V10 (48 × 24 au palier 1) est trop facettée au ras du sol et ses nuages sont peints sur le terrain.
// Le shader reprend les fonctions de matière du moteur (materials.glsl, relief-atmosphere.glsl, mêmes cartes, même tonalité),
// puis, en descendant, ajoute le détail photo à l'échelle d'un pas, le ciel, les ombres des objets et la lanterne la nuit.
// Positions dans le « repère du site » (axes de la planète, origine au site, unité u) : précision float32 intacte au ras du sol.
import {isWebGL2, shaderSource} from './gl-compat.mjs';
import {compileGuarded} from './cosmic-guard.mjs';
import {COSMIC_PACK_UBO_GLSL, COSMIC_AUDIO_GLSL, mulberry32} from './cosmic-contracts.mjs';
import {UNIT} from './cosmic-dive.mjs?v=10.10.0'; import {v110Flag} from './v106-flags.mjs?v=10.10.0'; import {createPhotoGround} from './photo-ground.mjs?v=10.10.0';
export const PATCH_RADIUS = .45;       // rad
const RINGS = 56, SEGMENTS = 64, GROWTH = 1.09;
export const MAX_CASTERS = 6;
export const NOISE_SIZE = 128;
// Bruit de valeur périodique (deux canaux indépendants, quatre octaves) : la variation naturelle du sol rapproché,
// sans le motif répété de l'atlas du moteur. Calculé une fois, 32 Kio + mipmaps.
export function groundNoise(size = NOISE_SIZE) {
  const out = new Uint8Array(size * size * 2), rnd = mulberry32(0x5eed1e), acc = new Float32Array(size * size);
  for (let ch = 0; ch < 2; ch++){
    acc.fill(0); let amp = 1;
    for (const cells of [8, 16, 32, 64]){
      const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = rnd();
      for (let y = 0; y < size; y++){
        const fy = y * cells / size, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = (y0 % cells) * cells, r1 = ((y0 + 1) % cells) * cells;
        for (let x = 0; x < size; x++){
          const fx = x * cells / size, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), c0 = x0 % cells, c1 = (x0 + 1) % cells;
          const a = g[r0 + c0], b = g[r0 + c1], c = g[r1 + c0], d = g[r1 + c1];
          acc[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
        }
      }
      amp *= .5;
    }
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < acc.length; i++){ if (acc[i] < lo) lo = acc[i]; if (acc[i] > hi) hi = acc[i]; }
    for (let i = 0; i < acc.length; i++) out[i * 2 + ch] = Math.round((acc[i] - lo) / (hi - lo) * 255);
  }
  return out;
}
// Anneau i (1..RINGS) : rayon géodésique croissant géométriquement (≈ 0,2 u au premier anneau, 0,45 rad au dernier).
export function patchGrid() {
  const verts = new Float32Array((1 + RINGS * SEGMENTS) * 4), idx = new Uint16Array((SEGMENTS + (RINGS - 1) * SEGMENTS * 2) * 3);
  const norm = (Math.pow(GROWTH, RINGS) - 1);
  let v = 4, k = 0;
  verts[0] = 0; verts[1] = 1; verts[2] = 0; verts[3] = 0;
  for (let i = 1; i <= RINGS; i++){
    const r = PATCH_RADIUS * (Math.pow(GROWTH, i) - 1) / norm, a = -2 * Math.sin(r / 2) ** 2 / UNIT, sinc = Math.sin(r) / r;
    for (let j = 0; j < SEGMENTS; j++){
      const t = 2 * Math.PI * j / SEGMENTS;
      verts[v++] = a; verts[v++] = sinc; verts[v++] = Math.cos(t) * r / UNIT; verts[v++] = Math.sin(t) * r / UNIT;
    }
  }
  const ring = (i, j) => 1 + (i - 1) * SEGMENTS + (j % SEGMENTS);
  for (let j = 0; j < SEGMENTS; j++){ idx[k++] = 0; idx[k++] = ring(1, j); idx[k++] = ring(1, j + 1); }
  for (let i = 1; i < RINGS; i++) for (let j = 0; j < SEGMENTS; j++){
    const a = ring(i, j), b = ring(i, j + 1), c = ring(i + 1, j + 1), d = ring(i + 1, j);
    idx[k++] = a; idx[k++] = d; idx[k++] = c; idx[k++] = a; idx[k++] = c; idx[k++] = b;
  }
  return {verts, idx};
}
const GROUND_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aGrid;
uniform mat4 uMVP;
uniform vec3 uSite, uEast, uNorth;
uniform float uUnit;
out vec3 vPos;
out vec3 vDir;
out vec2 vLocal;
void main(){
  vec3 p = uSite * aGrid.x + (uEast * aGrid.z + uNorth * aGrid.w) * aGrid.y;
  vPos = p; vDir = uSite + p * uUnit; vLocal = aGrid.zw;
  gl_Position = uMVP * vec4(p, 1.);
}`;
// Fragment écrit dans le style GLSL ES 1.00 du moteur (fichiers .glsl partagés), converti par shaderSource comme le programme planète.
const GROUND_FS_MAIN = `
varying vec3 vPos;
varying vec3 vDir;
varying vec2 vLocal;
${COSMIC_PACK_UBO_GLSL}
${COSMIC_AUDIO_GLSL}
uniform samplerCube uTerrain;
uniform samplerCube uClimate;
uniform sampler2D uDetail;
uniform sampler2D uHeight;
uniform sampler2D uNoise;
uniform float uDetailAtlas, uDetailInset, uDetailStrength, uMicroStrength;
uniform int uFamily;
uniform vec3 uLight, uSunRad, uEyeObj, uEyeU, uEast, uNorth, uAtmosphereTint;
uniform float uAtmosphereDensity, uRelief, uTexel, uShadowQuality, uTime, uUnit;
uniform vec4 uAudA, uAudB;
uniform vec4 uView;            // proche (P3), ras du sol (P4), opacité de la calotte, rayon de la calotte (rad)
uniform vec3 uSky, uBounce;
uniform float uNight, uClear;  // LOT 6 : écartement des nuages sous le Diorama Nord du Blitz (0 → 1)
uniform vec4 uLamp, uFog;
uniform vec4 uCasters[${MAX_CASTERS}];
uniform int uCasterCount;
uniform vec3 uShadow;          // direction de l'ombre (est, nord) et longueur par unité de hauteur
vec2 gDetailUV(vec2 p){return 1.-abs(mod(p*4.,2.)-1.);}
vec2 gAtlasUV(vec2 p,vec2 tile){vec2 uv=gDetailUV(p);if(uDetailAtlas<.5)return uv;return tile*.5+vec2(uDetailInset)+uv*(.5-2.*uDetailInset);}
vec3 gDetailRGB(vec3 n,vec2 tile){
 vec3 w=pow(abs(n),vec3(4.));w/=max(dot(w,vec3(1.)),.0001);
 return texture2D(uDetail,gAtlasUV(n.yz,tile)).rgb*w.x+texture2D(uDetail,gAtlasUV(n.xz,tile)).rgb*w.y+texture2D(uDetail,gAtlasUV(n.xy,tile)).rgb*w.z;
}
float gMicroHeight(vec3 n,vec2 tile){
 vec3 w=pow(abs(n),vec3(4.));w/=max(dot(w,vec3(1.)),.0001);
 return texture2D(uHeight,gAtlasUV(n.yz,tile)).r*w.x+texture2D(uHeight,gAtlasUV(n.xz,tile)).r*w.y+texture2D(uHeight,gAtlasUV(n.xy,tile)).r*w.z;
}
vec3 gMicroRelief(vec3 n,vec3 base,vec2 tile,float strength){
 vec3 t=normalize(cross(abs(n.y)>.95?vec3(1.,0.,0.):vec3(0.,1.,0.),n)),b=cross(n,t);
 float e=.004,h=gMicroHeight(n,tile);
 float x=gMicroHeight(normalize(n+t*e),tile)-h,y=gMicroHeight(normalize(n+b*e),tile)-h;
 return normalize(base-clamp(strength,0.,1.)*(t*clamp(x*3.,-.22,.22)+b*clamp(y*3.,-.22,.22)));
}
// Détail à l'échelle du pas (u), dans le plan tangent du site (pas de couture) : la teinte reste celle de la vue orbitale
// (même mélange de tuiles), un bruit périodique à trois échelles (prés, plaques, touffes) la module sans répétition visible.
float gNearMod(vec2 q){
 vec2 r=vec2(q.x*.8-q.y*.6,q.x*.6+q.y*.8);
 float v=texture2D(uNoise,q/23.).r*.5+texture2D(uNoise,r/5.9+.31).g*.32+texture2D(uNoise,q*.77+.57).r*.18;
 return .78+.44*v;
}
float gNearHeight(vec2 q){vec2 r=vec2(q.x*.6+q.y*.8,q.y*.6-q.x*.8);return texture2D(uNoise,q/3.1).g*.6+texture2D(uNoise,r/17.+.29).r*.4;}
void main(){
 vec3 n=normalize(vDir),l=normalize(uLight),v=normalize(uEyeObj-vDir);
 float close=uView.x,ground=uView.y;
 float bass=uAudA.x,mid=uAudA.y,level=uAudA.w,kick=uAudB.x,cap=uAudB.w;
 // Près du sol, les cartes cuites (un texel ≈ 4 u) sont lues à travers un léger gauchissement : rivages et lisières organiques.
 vec3 nm=n;
 if(close>.001){vec2 wq=(texture2D(uNoise,vLocal/47.).rg-.5)*7.+(texture2D(uNoise,vLocal/13.+.5).gr-.5)*2.4;nm=normalize(vDir+(uEast*wq.x+uNorth*wq.y)*(uUnit*close));}
 vec4 terrain=textureCube(uTerrain,nm),climate=textureCube(uClimate,nm);
 WorldMaterial m=worldMaterial(uFamily,terrain,climate);
 float land=(uFamily==0||uFamily==1)?(1.-terrain.g)*(1.-terrain.b):1.;
 vec2 tile=vec2(0.);float conf=1.;vec4 w=vec4(1.,0.,0.,0.);
 if(uFamily==0&&uDetailAtlas>.5){
  float polar=1.-smoothstep(.20,.43,climate.r);
  float alpine=smoothstep(.62,.88,terrain.r)*(1.-polar);
  float desert=(1.-smoothstep(.18,.48,climate.g))*smoothstep(.40,.67,climate.r)*(1.-polar)*(1.-alpine);
  w=vec4(max(0.,1.-polar-alpine-desert),desert,alpine,polar);w/=max(dot(w,vec4(1.)),.0001);
  float best=w.x;
  if(w.y>best){best=w.y;tile=vec2(1.,0.);}
  if(w.z>best){best=w.z;tile=vec2(0.,1.);}
  if(w.w>best){best=w.w;tile=vec2(1.,1.);}
  conf=smoothstep(.52,.78,best);
 }
 if(uFamily!=5&&uDetailStrength>0.){
  vec3 detail;
  if(uFamily==0&&uDetailAtlas>.5)detail=gDetailRGB(n,vec2(0.))*w.x+gDetailRGB(n,vec2(1.,0.))*w.y+gDetailRGB(n,vec2(0.,1.))*w.z+gDetailRGB(n,vec2(1.,1.))*w.w;
  else detail=gDetailRGB(n,vec2(0.));
  if(close>.001)detail*=mix(1.,gNearMod(vLocal),close);
  vec3 photo=pow(max(detail,vec3(.001)),vec3(2.2));
  m.color*=mix(vec3(1.),clamp(photo*2.4,vec3(.35),vec3(1.65)),clamp(uDetailStrength*land,0.,1.));
 }
 float night=1.-smoothstep(-.15,.15,dot(n,l));
 if(uFamily==0){
  m.color=mix(m.color,vec3(.018,.075,.095),climate.a*(1.-terrain.g)*.24);
  float cityPulse=min(.12*bass+.08*kick,min(.2,cap));
  m.emission+=vec3(1.,.56,.19)*pow(terrain.a,3.)*.22*(1.+cityPulse)*(1.-terrain.g)*night*(1.-close);
 }
 vec3 normal=n;
 if(uFamily!=5)normal=worldReliefNormal(uTerrain,nm,uRelief*(1.-terrain.g)*(1.-G_RA*close),uTexel);   // G_RA : .7 (V10.5), .6 (V10.6)
 if(uFamily!=5&&uMicroStrength>0.&&close<.999)normal=gMicroRelief(n,normal,tile,uMicroStrength*land*conf*(1.-close));
 if(close>.001&&uMicroStrength>0.){
  float d=.08,h0=gNearHeight(vLocal),hx=gNearHeight(vLocal+vec2(d,0.))-h0,hy=gNearHeight(vLocal+vec2(0.,d))-h0;
  normal=normalize(normal-(uEast*clamp(hx,-.2,.2)+uNorth*clamp(hy,-.2,.2))*2.6*close*land);
 }
 #ifdef PD105   // V10.5 Lot B (Dot Son & Com) : basses comptées une fois, houle continue P1→P4, foyers qui respirent (cap : réduire les animations)
 float bassW=bass*(1.-.5*close),tide=1.+.6*cpAudB,lampW=uLamp.w*(1.+min(.12*cpAudB+.06*cpAudDrop,min(.18,cap)));
 #else
 float bassW=bass,tide=1.+.35*bass+.6*cpAudB,lampW=uLamp.w;
 #endif
 float openWater=(uFamily==0||uFamily==1)?terrain.g*(1.-terrain.b):0.;
 if(openWater>0.){
  normal=normalize(mix(normal,worldOceanNormal(n,uAudB.y,bassW,level),openWater));
  vec2 q=vLocal,g=vec2(0.);float t=uAudB.y;
  g+=vec2(.8,.6)*cos(dot(q,vec2(.8,.6))*1.7+t*2.1)*.07;
  g+=vec2(-.5,.86)*cos(dot(q,vec2(-.5,.86))*2.9-t*2.7)*.045;
  g+=vec2(.97,-.24)*cos(dot(q,vec2(.97,-.24))*5.3+t*3.4)*.028;
  normal=normalize(normal-(uEast*g.x+uNorth*g.y)*tide*openWater*close);   // LOT 7 : marées aux basses
  m.roughness=mix(m.roughness,.12+.07*clamp(level,0.,1.),openWater);
 }
 float visibility=1.;
 if(uFamily!=5&&uShadowQuality>0.){
  float lv=(uFamily==0||uFamily==1)?1.-terrain.g:1.;
  float sh=uShadowQuality>.5?worldTerrainShadow(uTerrain,nm,l,terrain.r,uRelief,uTexel):worldTerrainShadowLite(uTerrain,nm,l,terrain.r,uRelief,uTexel);
  visibility=mix(1.,sh,lv*(1.-G_SA*close));   // G_SA : .8 (V10.5), .7 (V10.6 : collines et ombres lisibles en P3/P4)
 }
 // Ombres des objets (ellipses portées à l'opposé du soleil) et contact au pied des murs.
 float contact=1.;
 if(close>.001){
  vec2 sd=uShadow.xy;
  for(int i=0;i<${MAX_CASTERS};i++){
   if(i>=uCasterCount)break;
   vec4 c=uCasters[i];vec2 d=vLocal-c.xy;
   float len=c.w*uShadow.z,along=dot(d,sd)-.5*len,across=dot(d,vec2(-sd.y,sd.x));
   float a=.5*len+c.z,qq=along*along/(a*a)+across*across/(c.z*c.z);
   visibility*=1.-.72*(1.-smoothstep(.55,1.,qq))*close;
   contact*=1.-.32*(1.-smoothstep(c.z*.8,c.z+.7,length(d)))*close;
  }
 }
 vec3 color=shadeWorld(m,normal,l,v,visibility,uSunRad,dot(n,l));
 // Ciel et rebond (au sol seulement : en orbite, la planète garde l'éclairage du moteur).
 color+=m.color*(uSky*(.62+.38*dot(normal,n))+uBounce*.25)*contact*close;
 vec3 toLamp=uLamp.xyz-vPos;float dl=dot(toLamp,toLamp);
 color+=m.color*vec3(1.,.66,.34)*lampW*max(dot(normal,toLamp*inversesqrt(max(dl,1e-4))),0.)/(dl+.6)*close;
 if(uFamily==0||uFamily==1){
  float a=uTime*(.015+.008*cos(n.y*6.));
  vec3 q=rotateAtmosphere(n,a);
  color*=mix(worldCloudShadow(uClimate,q,l,.7),1.,min(1.,.6*close+.4*uClear));
  // Nuages peints de la vue orbitale : ils se dissipent tôt dans la descente (on passe sous la couche, sans brouillard gris).
  float cloud=smoothstep(.48,.82,textureCube(uClimate,q).b)*(1.-smoothstep(.05,.4,close));
  color=mix(color,vec3(.85)*(.08+.92*max(dot(n,l),0.)),cloud*(.55+.06*mid));
 }
 color+=worldAtmosphere(n,v,l,uAtmosphereTint,uAtmosphereDensity)*(1.+.08*mid+min(.12*cpAudDrop,clamp(uCosmicPack[6].w,0.,.25)))*vec3(1.+.05*mid,1.,1.-.04*mid)*(1.-close);   // drop : plafonné
 float dist=length(uEyeU-vPos);
 color=mix(color,uFog.rgb,(1.-exp(-dist*uFog.w*(1.+.35*cpAudM)))*close);   // brume qui respire aux médiums
 color=worldTone(color);   // même tonalité ACES que la planète (rendu V10, 04/12)
 float r=length(vLocal)*uUnit;
 gl_FragColor=vec4(pow(max(color,vec3(0.)),vec3(1./2.2)),uView.z*(1.-smoothstep(.75*uView.w,uView.w,r)));
}`;
const SKY_VS = `#version 300 es
precision highp float;
out vec2 vNdc;
void main(){ vec2 p = vec2(float((gl_VertexID & 1) << 2) - 1., float((gl_VertexID & 2) << 1) - 1.); vNdc = p; gl_Position = vec4(p, 1., 1.); }`;
const SKY_FS = `#version 300 es
precision highp float;
${COSMIC_PACK_UBO_GLSL}
${COSMIC_AUDIO_GLSL}
in vec2 vNdc;
uniform vec3 uRayR, uRayU, uRayF, uUp, uLight, uZenith, uHorizon, uSunCol;
uniform vec2 uAlpha;    // opacité du ciel de jour, opacité la nuit (les étoiles de l'appli restent visibles derrière)
uniform float uNight;
out vec4 outColor;
void main(){
  vec3 d = normalize(uRayR * vNdc.x + uRayU * vNdc.y + uRayF);
  float h = dot(d, uUp), s = dot(d, normalize(uLight));
  vec3 c = mix(uHorizon, uZenith, pow(clamp(h, 0., 1.), .42));
  c = mix(c, uHorizon * .85, smoothstep(0., -.08, h));
  float sunUp = smoothstep(-.06, .02, dot(uUp, normalize(uLight)));
  c += uSunCol * (pow(max(s, 0.), 6.) * .25 + pow(max(s, 0.), 90.) * .9) * sunUp;
  c += uSunCol * smoothstep(.99985, .99993, s) * 24. * sunUp;
  // Lumière : le ciel ne réagit qu'à peine aux basses (≤ 4 %) ; LOT 7 : un drop le relève brièvement (≤ 6 %, plafond OLED).
  float capO = clamp(uCosmicPack[6].w, 0., 1.), tA = uCosmicPack[4].w, lat = uCosmicPack[1].y;
  c *= 1. + min(.04 * cpAudB, .04) + min(.06 * cpAudDrop, .06 * capO);
  // LOT 7 · aurore : la nuit, au-delà de 43° de latitude, rideaux discrets côté pôle qui ondulent avec les aigus ; teintes sourdes.
  float polar = smoothstep(.75, 1.1, abs(lat)) * uNight;
  vec3 pole = vec3(0., lat > 0. ? 1. : -1., 0.), pn = pole - uUp * dot(pole, uUp);
  if (polar > .01 && h > 0. && dot(pn, pn) > 1e-6){
    pn = normalize(pn); vec3 pe = cross(uUp, pn), dh = d - uUp * h + vec3(1e-5);
    float az = atan(dot(dh, pe), dot(dh, pn)), side = smoothstep(-.2, .6, dot(normalize(dh), pn));
    float band = smoothstep(.06, .2, h) * (1. - smoothstep(.32, .62, h));
    float curtain = pow(.5 + .5 * sin(az * 7. + tA * .21 + 2.2 * sin(az * 3. - tA * .13) + 1.5 * cpAudA), 3.);
    float k = polar * side * band * curtain * (.08 + .22 * cpAudA + .2 * cpAudDrop);
    c += mix(vec3(.08, .42, .3), vec3(.3, .22, .55), smoothstep(.15, .5, h)) * min(k, .3 * capO + .05);
  }
  float a = mix(uAlpha.x, uAlpha.y, uNight);
  a = max(a, mix(a, 1., smoothstep(.25 + .06 * cpAudM, 0., h)));   // brume claire près de l'horizon (médiums)
  c = c / (1. + c);
  outColor = vec4(pow(max(c, vec3(0.)), vec3(1. / 2.2)), max(a, .03));
}`;
let glslSources = null;
// Mêmes fichiers que le programme planète (program.mjs), récupérés une seule fois (cache HTTP du navigateur).
function sharedGLSL() {
  glslSources ??= Promise.all(['materials.glsl', 'relief-atmosphere.glsl'].map(async name => {
    const r = await fetch(new URL(name, import.meta.url)); if (!r.ok) throw Error(name + ' : HTTP ' + r.status); return r.text();
  })).catch(e => { glslSources = null; throw e; });
  return glslSources;
}
export const groundV105 = (search = globalThis.location?.search, k = 'cpack105') => { try { const q = new URLSearchParams(search || ''); return q.get(k) !== '0' && q.get('cpack105') !== '0' && q.get('cpack') !== '0'; } catch (_){ return true; } };   // k = 'cpack106' : V10.6
export async function createGroundRenderer(gl, packGpu) {
  if (!isWebGL2(gl)) return {error: {label: 'cosmic-sol', stage: 'context', line: 0, message: 'WebGL2 requis', excerpt: ''}};
  const [materials, relief] = await sharedGLSL();
  const v106 = groundV105(undefined, 'cpack106'), fs = shaderSource('precision highp float;\nprecision highp int;\n' + (groundV105() ? '#define PD105 1\n' : '') + (v106 ? '#define PD106 1\n#define G_RA .6\n#define G_SA .7\n' : '#define G_RA .7\n#define G_SA .8\n') + materials + '\n' + relief + '\n' + GROUND_FS_MAIN, 'fragment', true);
  const ground = compileGuarded(gl, GROUND_VS, fs, 'cosmic-sol');
  if (ground.error) return {error: ground.error};
  packGpu.attach(ground.program, 'cosmic-sol');   // LOT 7 : marées, brume et atmosphère lisent les 4 signaux du CosmicPack
  const sky = compileGuarded(gl, SKY_VS, SKY_FS, 'cosmic-ciel');
  if (sky.error){ gl.deleteProgram(ground.program); return {error: sky.error}; }
  packGpu.attach(sky.program, 'cosmic-ciel');
  const gp = ground.program, sp = sky.program, gl_ = {}, sl = {};
  for (const n of ['uMVP', 'uSite', 'uEast', 'uNorth', 'uUnit', 'uTerrain', 'uClimate', 'uDetail', 'uHeight', 'uDetailAtlas', 'uDetailInset', 'uDetailStrength',
    'uMicroStrength', 'uNoise', 'uFamily', 'uLight', 'uSunRad', 'uEyeObj', 'uEyeU', 'uAtmosphereTint', 'uAtmosphereDensity', 'uRelief', 'uTexel', 'uShadowQuality', 'uTime',
    'uAudA', 'uAudB', 'uView', 'uSky', 'uBounce', 'uNight', 'uClear', 'uLamp', 'uFog', 'uCasters', 'uCasterCount', 'uShadow']) gl_[n] = gl.getUniformLocation(gp, n);
  for (const n of ['uRayR', 'uRayU', 'uRayF', 'uUp', 'uLight', 'uZenith', 'uHorizon', 'uSunCol', 'uAlpha', 'uNight']) sl[n] = gl.getUniformLocation(sp, n);
  const {verts, idx} = patchGrid();
  const vao = gl.createVertexArray(), vbo = gl.createBuffer(), ibo = gl.createBuffer(), skyVao = gl.createVertexArray(), neutral = gl.createTexture(), noise = gl.createTexture();
  const oldVAO = gl.getParameter(gl.VERTEX_ARRAY_BINDING), oldArray = gl.getParameter(gl.ARRAY_BUFFER_BINDING), oldUnit = gl.getParameter(gl.ACTIVE_TEXTURE);
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.bindVertexArray(oldVAO); gl.bindBuffer(gl.ARRAY_BUFFER, oldArray);
  gl.activeTexture(gl.TEXTURE0); const oldTex = gl.getParameter(gl.TEXTURE_BINDING_2D);
  // Envois d'octets bruts : état de dépaquetage neutre (l'appli peut avoir laissé un retournement ou un tampon de dépaquetage).
  const keys = [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_ALIGNMENT, gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_PIXELS];
  const oldUnpack = keys.map(k => gl.getParameter(k)), oldPBO = gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING);
  try {
    [false, false, 1, 0, 0, 0].forEach((v, i) => gl.pixelStorei(keys[i], v)); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, neutral); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    gl.bindTexture(gl.TEXTURE_2D, noise); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, NOISE_SIZE, NOISE_SIZE, 0, gl.RG, gl.UNSIGNED_BYTE, groundNoise());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  } finally {
    keys.forEach((k, i) => gl.pixelStorei(k, oldUnpack[i])); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, oldPBO);
    gl.bindTexture(gl.TEXTURE_2D, oldTex); gl.activeTexture(oldUnit);
  }
  const bytes = verts.byteLength + idx.byteLength + 4 + Math.ceil(NOISE_SIZE * NOISE_SIZE * 2 * 4 / 3), count = idx.length;
  let closed = false, photo = null; if (v110Flag()){ try { photo = createPhotoGround(gl, packGpu, noise); if (photo.error) throw Error(photo.error.message); } catch (e){ photo = null; console.warn('[PlanèteDot V10.10] sol photo indisponible :', e?.message || e); } }   // V10.10
  return {error: null, photo, bytes: bytes + (photo?.bytes || 0), triangles: count / 3,
    // g : uniformes préparés par la couche ; planet : planète V10 envoyée (cartes, détail, profil).
    drawGround(g, planet) {
      if (closed) return 0;
      gl.useProgram(gp);
      gl.uniformMatrix4fv(gl_.uMVP, false, g.mvp); gl.uniform3fv(gl_.uSite, g.site); gl.uniform3fv(gl_.uEast, g.east); gl.uniform3fv(gl_.uNorth, g.north); gl.uniform1f(gl_.uUnit, UNIT);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, planet.maps.terrain); gl.uniform1i(gl_.uTerrain, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_CUBE_MAP, planet.maps.climate); gl.uniform1i(gl_.uClimate, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, planet.detail?.texture ?? neutral); gl.uniform1i(gl_.uDetail, 2);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, planet.heightDetail?.texture ?? neutral); gl.uniform1i(gl_.uHeight, 3);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, noise); gl.uniform1i(gl_.uNoise, 4);
      gl.uniform1f(gl_.uDetailAtlas, planet.detail?.atlas ? 1 : 0); gl.uniform1f(gl_.uDetailInset, planet.detail?.atlas ? .5 / planet.detail.width : 0);
      gl.uniform1f(gl_.uDetailStrength, planet.detail ? .8 : 0); gl.uniform1f(gl_.uMicroStrength, planet.heightDetail ? g.micro : 0);
      gl.uniform1i(gl_.uFamily, planet.family); gl.uniform3fv(gl_.uLight, g.light); gl.uniform3fv(gl_.uSunRad, g.sunRad);
      gl.uniform3fv(gl_.uEyeObj, g.eyeObj); gl.uniform3fv(gl_.uEyeU, g.eyeU); gl.uniform3fv(gl_.uAtmosphereTint, g.tint);
      gl.uniform1f(gl_.uAtmosphereDensity, planet.profile.base.atmosphere); gl.uniform1f(gl_.uRelief, planet.profile.base.relief * (v106 ? .18 : .12));
      gl.uniform1f(gl_.uTexel, 2 / planet.size); gl.uniform1f(gl_.uShadowQuality, g.shadowQuality); gl.uniform1f(gl_.uTime, g.time);
      gl.uniform4fv(gl_.uAudA, g.audA); gl.uniform4fv(gl_.uAudB, g.audB); gl.uniform4fv(gl_.uView, g.view);
      gl.uniform3fv(gl_.uSky, g.sky); gl.uniform3fv(gl_.uBounce, g.bounce); gl.uniform1f(gl_.uNight, g.night); gl.uniform1f(gl_.uClear, g.clear || 0);
      gl.uniform4fv(gl_.uLamp, g.lamp); gl.uniform4fv(gl_.uFog, g.fog);
      gl.uniform4fv(gl_.uCasters, g.casters); gl.uniform1i(gl_.uCasterCount, g.casterCount); gl.uniform3fv(gl_.uShadow, g.shadow);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
      return 1;
    },
    drawSky(s) {
      if (closed) return 0;
      gl.useProgram(sp);
      gl.uniform3fv(sl.uRayR, s.rayR); gl.uniform3fv(sl.uRayU, s.rayU); gl.uniform3fv(sl.uRayF, s.rayF);
      gl.uniform3fv(sl.uUp, s.up); gl.uniform3fv(sl.uLight, s.light); gl.uniform3fv(sl.uZenith, s.zenith); gl.uniform3fv(sl.uHorizon, s.horizon);
      gl.uniform3fv(sl.uSunCol, s.sunCol); gl.uniform2fv(sl.uAlpha, s.alpha); gl.uniform1f(sl.uNight, s.night);
      gl.bindVertexArray(skyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      return 1;
    },
    dispose() {
      if (closed) return; closed = true;
      photo?.dispose(); gl.deleteProgram(gp); gl.deleteProgram(sp); gl.deleteVertexArray(vao); gl.deleteVertexArray(skyVao);
      gl.deleteBuffer(vbo); gl.deleteBuffer(ibo); gl.deleteTexture(neutral); gl.deleteTexture(noise);
    }};
}
