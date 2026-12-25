// PlanèteDot V10.8 · Lot 2 (Dot, reco de Dot Visuels, 24/12/2026) : planètes 3D vues hors visite (vue système, menu du logo, voisines).
// Rendu V10 allégé : sphère LOD [24,12], direction artistique planet-look.mjs (terminateur, liseré, côté nuit, halo de limbe),
// un seul calque s0 de l'atlas d'atmosphère du pack (chargé une fois par type, hors rendu). Pas de villes 3D, pas de micro-relief, pas d'ombres.
// Diamètre à l'écran > 48 px ; au plus 4 planètes secondaires par image, les plus grandes d'abord ; les autres gardent drawBody (V9).
// Branché en enveloppant drawBody et planetBody (aucune ligne ajoutée dans index.html, aucune boucle nouvelle, aucune allocation par image).
// Seulement sous ?world10=1&cosmic=1 ; retour V10.7.1 à l'identique : ?cpack108=0 (ou ?cpack107=0 … ?cpack=0).
import {uploadSphere} from './sphere.mjs';
import {planetLook, UNLIT_CAP} from './planet-look.mjs';
import {v108Flag, v109Flag} from './v106-flags.mjs?v=10.9.0';   // V10.9 : ?v= neuf pour ne pas relire un v106-flags.mjs en cache sans v109Flag
const A = 'assets/cosmic/world/atmosphere/', F = 'assets/cosmic/world/fx-v07/';
// calque s0 par type d'appli (recettes atmo-layers.mjs) ; 0 et 10 n'ont pas de s0.
export const S0 = Object.freeze({11: A + 'cloud_00', 1: A + 'cloud_03', 3: A + 'cloud_01', 2: A + 'gas_00', 6: A + 'spectral_00', 4: F + 'lava_0'});
export const MAX_SECONDARY = 4, MIN_DIAMETER = 48;
export const PHOTO_SUN = 1.12, PHOTO_ATMO = 1.15;   // V10.9
const VS = `#version 300 es
in vec3 aPosition;uniform vec4 uRect;uniform vec2 uRes;uniform mat3 uRot;out vec3 vN;out vec3 vO;
void main(){vN=aPosition;vO=uRot*aPosition;vec2 px=uRect.xy+aPosition.xy*uRect.zw;gl_Position=vec4(px.x/uRes.x*2.-1.,1.-px.y/uRes.y*2.,0.,1.);}`;
const FS = `#version 300 es
precision highp float;in vec3 vN;in vec3 vO;out vec4 o;
uniform vec3 uL,uC1,uC2,uAtmo,uNight,uAlphaQ;uniform float uType;uniform vec4 uLook;uniform sampler2D uS0;uniform float uHas,uSeed,uTime;
float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.53+vn(p*2.03+7.1)*.27+vn(p*4.11+3.7)*.13+vn(p*8.3+1.3)*.07;}
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
 float rr=dot(vN.xy,vN.xy),z=sqrt(max(0.,1.-rr));vec3 n=vec3(vN.xy,z),v=vec3(0.,0.,1.);
 vec3 Ld=normalize(vec3(uL.xy,max(uL.z,.42)));
 float ndl=dot(n,Ld),dayW=smoothstep(-uLook.x,uLook.x,ndl),day=max(ndl,0.);
 vec3 obj=normalize(vO);
 float nz=fbm(obj*2.6+uSeed)*.62+fbm(obj*6.1-uSeed)*.38;
 float det=fbm(obj*14.+uSeed*1.7);
 vec3 alb;
 if(uType>.5&&uType<1.5){ float land=smoothstep(.53,.58,nz); alb=mix(vec3(.015,.09,.26),mix(vec3(.07,.24,.09),vec3(.30,.24,.12),smoothstep(.62,.78,nz)),land); }
 else if(uType>10.5){ float land=smoothstep(.50,.55,nz); alb=mix(vec3(.02,.08,.24),mix(vec3(.09,.26,.08),vec3(.34,.27,.15),smoothstep(.60,.76,nz)),land);
   alb=mix(alb,vec3(.85,.88,.92),smoothstep(.78,.9,abs(obj.y))); }
 else if(uType>1.5&&uType<2.5){ float band=.5+.5*sin(obj.y*26.+fbm(obj*3.+uSeed)*5.); alb=mix(uC2,uC1,band); alb=mix(alb,uC1*1.3,smoothstep(.7,.9,fbm(obj*vec3(3.,9.,3.)+uSeed))*.5); }
 else if(uType>2.5&&uType<3.5){ alb=mix(vec3(.55,.68,.82),vec3(.86,.92,.98),smoothstep(.3,.7,nz)); alb*=.9+.1*det; }
 else if(uType>3.5&&uType<4.5){ alb=mix(vec3(.05,.03,.03),vec3(.22,.10,.06),smoothstep(.3,.7,nz)); }
 else { alb=mix(uC2,uC1,smoothstep(.32,.68,nz)); alb*=.78+.4*det; }
 alb*=.86+.28*det;
 vec2 uv=vec2(atan(obj.z,obj.x)*.15915494+.5+uTime*.002,acos(clamp(obj.y,-1.,1.))*.31830989);
 float cloudy=(uType>10.5||(uType>.5&&uType<1.5)||(uType>2.5&&uType<3.5))?1.:0.;
 float cw=fbm(obj*vec3(2.2,4.6,2.2)+vec3(uTime*.004,0.,0.)+uSeed*2.3)*.65+fbm(obj*vec3(5.,9.,5.)-uSeed)*.35;
 float cl=smoothstep(.50,.66,cw)*cloudy*(.35+.65*uHas);
 alb=mix(alb,vec3(.92,.94,.97),cl*.8);
 float fres=pow(1.-z,3.);
 float fill=max(n.z,0.);
 vec3 lit=alb*(.10+.90*day)*(.55+.45*fill)+uAtmo*fres*uLook.z*(.35+.65*dayW)*1.2;
 float cities=smoothstep(.60,.76,vn(obj*22.+uSeed*3.))*smoothstep(.50,.6,nz)*(1.-cl);
 vec3 albN=pow(max(alb,vec3(0.)),vec3(1.6));
 float albM=max(max(albN.r,albN.g),max(albN.b,.001));
 vec3 night=albN/albM*.052*(.55+.35*nz+.25*fill)+uNight*.35+vec3(1.,.702,.353)*cities*.03*(1.-dayW);
 night=min(night,vec3(.075));
 vec3 col=mix(night,lit,dayW);
 col+=uAtmo*fres*uLook.z*.35;
 float edge=1.-smoothstep(uAlphaQ.z,1.,sqrt(rr));
 o=vec4(pow(aces(col*uAlphaQ.y),vec3(1./2.2)),edge*uAlphaQ.x);
}`;
// rotation objet : l'inverse est appliquée dans le fragment via uRot (matrice orthogonale → transposée)
function compile(gl, t, s){ const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh)); return sh; }
export function createSecondaryPlanets(gl, G = globalThis, {search = globalThis.location?.search ?? '', canvas = null} = {}){
  if (!v108Flag(search) || !gl || typeof gl.createVertexArray !== 'function' || !G || typeof G.drawBody !== 'function') return null;
  let prog;
  try { prog = gl.createProgram(); const vs = compile(gl, gl.VERTEX_SHADER, VS), fs = compile(gl, gl.FRAGMENT_SHADER, FS); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.bindAttribLocation(prog, 0, 'aPosition'); gl.linkProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog)); }
  catch (e){ console.warn('[PlanèteDot V10.8] planètes secondaires indisponibles :', e && e.message); return null; }
  const cv = canvas || gl.canvas;
  const U = {}; for (const n of ['uRect', 'uRes', 'uRot', 'uL', 'uC1', 'uC2', 'uAtmo', 'uNight', 'uAlphaQ', 'uLook', 'uS0', 'uHas', 'uSeed', 'uTime', 'uType']) U[n] = gl.getUniformLocation(prog, n);
  const sph = uploadSphere(gl, 24, 12), vao = gl.createVertexArray();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, sph.vertex); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sph.index); gl.bindVertexArray(null);
  const tex = new Map(), ROT = new Float32Array(9), LV = new Float32Array(3);
  function texture(type){
    if (tex.has(type)) return tex.get(type);
    const f = S0[type]; if (!f){ tex.set(type, null); return null; }
    tex.set(type, null);
    const im = new Image();
    im.onload = () => { try { const t = gl.createTexture(), u = gl.getParameter(gl.ACTIVE_TEXTURE), b = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.activeTexture(gl.TEXTURE0 + 6); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.bindTexture(gl.TEXTURE_2D, b); gl.activeTexture(u); tex.set(type, t); } catch (_){} };
    im.src = new URL('../../../' + f + '.png', import.meta.url).href;
    return null;
  }
  // candidats de l'image : 4 plus grands diamètres (tableaux réservés)
  const cand = [null, null, null, null], candR = new Float64Array(4); let nCand = 0, phase = 0, drawn = 0;
  const stats = {drawn: 0, frames: 0};
  function eligible(o){
    const p = o.pd9; if (!p || o.kind !== 0 || !(o.r * 2 > MIN_DIAMETER) || !((o.alpha ?? 1) > .5) || o.flash > .01) return false;
    if (![0, 1, 2, 3, 4, 6, 9, 10, 11].includes(p.type) || p.type === 8) return false;
        if (o.x !== o.x || o.y !== o.y || o.rk) return false;   // planètes à anneaux : drawBody dessine aussi les anneaux
    return true;
  }
  function consider(b){
    if (!eligible(b)) return;
    let i = nCand; if (i < MAX_SECONDARY) nCand++; else { i = 0; for (let k = 1; k < MAX_SECONDARY; k++) if (candR[k] < candR[i]) i = k; if (candR[i] >= b.r) return; }
    cand[i] = b; candR[i] = b.r;
  }
  function chosen(o){ for (let k = 0; k < nCand; k++) if (cand[k] === o) return true; return false; }
  function rot(p){
    const a = -(p._ang || 0), t = -(p.tilt || 0), ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(t), st = Math.sin(t);
    // colonnes = axes objet exprimés en vue ; vue ≈ repère écran (x droite, y haut, z vers la caméra)
    for (let ax = 0; ax < 3; ax++){
      let w0 = ax === 0 ? ca : 0, w1 = ax === 1 ? 1 : 0, w2 = ax === 0 ? -sa : ax === 2 ? ca : 0; if (ax === 2) w0 = sa;
      const y0 = ct * w0 - st * w1, y1 = st * w0 + ct * w1; w0 = y0; w1 = y1;
      ROT[ax * 3] = w0; ROT[ax * 3 + 1] = w1; ROT[ax * 3 + 2] = w2;
    }
  }
  function draw(o){
    const p = o.pd9, look = planetLook(p.type);
    const pprog = gl.getParameter(gl.CURRENT_PROGRAM), pvao = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const bl = gl.isEnabled(gl.BLEND), dp = gl.isEnabled(gl.DEPTH_TEST), cu = gl.isEnabled(gl.CULL_FACE), dm = gl.getParameter(gl.DEPTH_WRITEMASK);
    const bs = gl.getParameter(gl.BLEND_SRC_RGB), bd = gl.getParameter(gl.BLEND_DST_RGB), ba = gl.getParameter(gl.BLEND_SRC_ALPHA), bda = gl.getParameter(gl.BLEND_DST_ALPHA);
    const pat = gl.getParameter(gl.ACTIVE_TEXTURE); gl.activeTexture(gl.TEXTURE0 + 6); const pt6 = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.activeTexture(pat);   // unité 6 rendue ensuite
    try {
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog); gl.bindVertexArray(vao);
      const sx = 1, sy = 1;   // W, H = taille du tampon de dessin (resize)
      gl.uniform4f(U.uRect, o.x * sx, o.y * sy, o.r * sx, o.r * sy); gl.uniform2f(U.uRes, cv.width, cv.height);
      rot(p); gl.uniformMatrix3fv(U.uRot, false, ROT);
      const L = o.L || LV; let lx = L[0] || 0, ly = L[1] || 0, lz = L[2] || 0; if (o.vw){ lz = -lz; } const ll = Math.hypot(lx, ly, lz) || 1; if (ll === 1 && !lx && !ly && !lz) lz = 1;
      gl.uniform3f(U.uL, lx / ll, ly / ll, lz / ll);
      gl.uniform3fv(U.uC1, o.c1); gl.uniform3fv(U.uC2, o.c2 || o.c1);
      gl.uniform3fv(U.uAtmo, look.atmoLin); gl.uniform3fv(U.uNight, look.nightPre);
      gl.uniform4f(U.uLook, look.w, look.rim, look.halo, 0);
      gl.uniform3f(U.uAlphaQ, o.alpha ?? 1, .6 * (o.sunI ?? 1), 1 - 1.5 / Math.max(2, o.r * sx));
      const t = texture(p.type); gl.uniform1f(U.uHas, t ? 1 : 0); gl.uniform1f(U.uSeed, (p.seed || 0) % 100); gl.uniform1f(U.uType, p.type); gl.uniform1f(U.uTime, performance.now() * .001);
      if (t){ gl.activeTexture(gl.TEXTURE0 + 6); gl.bindTexture(gl.TEXTURE_2D, t); }
      gl.uniform1i(U.uS0, 6);
      gl.drawElements(gl.TRIANGLES, sph.count, gl.UNSIGNED_SHORT, 0);
      drawn++;
    } finally {
      gl.bindVertexArray(pvao); gl.useProgram(pprog); gl.depthMask(dm);
      if (!bl) gl.disable(gl.BLEND); if (dp) gl.enable(gl.DEPTH_TEST); if (cu) gl.enable(gl.CULL_FACE);
      gl.blendFuncSeparate(bs, bd, ba, bda);
      gl.activeTexture(gl.TEXTURE0 + 6); gl.bindTexture(gl.TEXTURE_2D, pt6); gl.activeTexture(pat);

    }
  }
  const pb = G.planetBody, db = G.drawBody;
  G.planetBody = function(p, pos, pr, r, lvl, extra){ const b = pb(p, pos, pr, r, lvl, extra); if (phase){ phase = 0; stats.drawn = drawn; stats.frames++; drawn = 0; nCand = 0; } consider(b); return b; };
  // V10.9 : la planète hors visite retrouve le rendu photo réaliste V9 (drawBody : atlas V9, relief, nuages texturés), en mieux :
  // soleil un peu plus présent et atmosphère (limbe, diffusion) plus marquée. Aucune allocation : deux nombres remplacés puis rendus.
  const photo = v109Flag(search);
  G.drawBody = function(o){
    phase = 1;
    if (photo){
      if (o && o.pd9 && o.kind === 0 && o.r * 2 > MIN_DIAMETER){
        const s0 = o.sunI, a0 = o.atmo; o.sunI = (s0 ?? 1) * PHOTO_SUN; o.atmo = (a0 ?? 1) * PHOTO_ATMO;
        try { return db(o); } finally { o.sunI = s0; o.atmo = a0; }
      }
      return db(o);
    }
    if (o && o.pd9 && nCand && chosen(o) && eligible(o)){ try { draw(o); return; } catch (e){ console.warn('[PlanèteDot V10.8] planète secondaire :', e && e.message); nCand = 0; } }
    return db(o);
  };
  globalThis.PD108_SEC = stats;
  return {stats, max: MAX_SECONDARY, minDiameter: MIN_DIAMETER, candidates: () => nCand};
}
