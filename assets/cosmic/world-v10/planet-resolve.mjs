// PlanèteDot V10.11 (Claude, 31/12/2026) · netteté reconstruite des grandes planètes. Le rendu photo reste calculé dans une petite image
// (photo-budget.mjs), mais décalée d'une fraction de pixel à chaque fois ; ces images sont accumulées à la taille de l'écran. Une planète est une
// sphère : la place d'avant de chaque point se calcule exactement (rotation, zoom, déplacement), sans carte de vitesses. Coût : quelques lectures
// de texture par pixel, sans relief ni bruit. Tout changement réel (nuages, musique, villes) reste borné par les couleurs voisines : pas de traînée.
// Aucune boucle, aucune allocation par image. Retour V10.10 : ?cpack111=0.
const VS = `#version 300 es
void main(){vec2 a=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=vec4(a*2.-1.,0.,1.);}`;
// uRect : coin et taille de l'image à l'écran ; uC, uP : centre et rayon, maintenant et avant ; uCur : taille et échelle de la petite image.
const FS = `#version 300 es
precision highp float;out vec4 o;uniform sampler2D uS,uH;uniform vec4 uRect,uCur,uPr;uniform vec3 uC,uP;uniform vec2 uJ,uHs,uA;uniform mat3 uM;
vec4 hist(vec2 q){vec2 c=floor(q-.5)+.5,f=q-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,m=c+w2/w,l=c-1.,h=c+2.;
 vec4 s=texture(uH,vec2(m.x,l.y)*uHs)*(w.x*w0.y)+texture(uH,vec2(l.x,m.y)*uHs)*(w0.x*w.y)+texture(uH,m*uHs)*(w.x*w.y)+texture(uH,vec2(h.x,m.y)*uHs)*(w3.x*w.y)+texture(uH,vec2(m.x,h.y)*uHs)*(w.x*w3.y);
 return s/(w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y);}
void main(){vec2 g=gl_FragCoord.xy,P=vec2(uRect.x+g.x,uRect.y+uRect.w-g.y),l=(P-uRect.xy)*uCur.zw+uJ;l.y=uCur.y-l.y;
 ivec2 c=ivec2(floor(l)),mx=ivec2(uCur.xy)-1;float sh=1.6/(uCur.z*uCur.w),W=0.;vec4 m=vec4(0.),v=vec4(0.),s=vec4(0.);
 for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ivec2 t=c+ivec2(i,j);vec4 x=texelFetch(uS,clamp(t,ivec2(0),mx),0);vec2 d=vec2(t)+.5-l;float w=exp(-dot(d,d)*sh)+1e-5;s+=x*w;W+=w;m+=x;v+=x*x;}
 s/=W;m/=9.;v=sqrt(max(v/9.-m*m,0.));
 vec2 p=vec2(P.x-uC.x,uC.y-P.y)/uC.z;float r2=dot(p,p),ok=uA.y;vec2 q=p;
 if(r2<1.){vec3 n=uM*vec3(p,sqrt(1.-r2));q=n.xy;ok*=smoothstep(.0,.12,n.z);}
 vec2 b=vec2(uP.x+q.x*uP.z,uP.y-q.y*uP.z)-uPr.xy;b.y=uPr.w-b.y;
 if(b.x<1.||b.y<1.||b.x>uPr.z-1.||b.y>uPr.w-1.)ok=0.;
 if(ok<=0.){o=s;return;}
 vec4 h=clamp(hist(b),m-v*1.5-.004,m+v*1.5+.004);
 o=mix(s,h,ok*(1.-uA.x*clamp(W*1.4,.18,1.)));}`;
const HX = new Float64Array(16);
for (let i = 0; i < 8; i++){ let f = 1, a = 0, b = 0, n = i + 1; for (; n > 0; n >>= 1){ f /= 2; a += f * (n & 1); } f = 1; n = i + 1; for (; n > 0; n = Math.floor(n / 3)){ f /= 3; b += f * (n % 3); } HX[i * 2] = a - .5; HX[i * 2 + 1] = b - .5; }
// Vue → planète, comme dans le shader photo : rotY(ang) · rotZ(tilt) · vue (colonnes).
export function planetMatrix(ang, tilt, vw, out){
  const c = Math.cos(ang), s = Math.sin(ang), d = Math.cos(tilt), e = Math.sin(tilt);
  for (let k = 0; k < 9; k += 3){ const x = vw[k], y = vw[k + 1], z = vw[k + 2], x1 = d * x - e * y, y1 = e * x + d * y; out[k] = c * x1 + s * z; out[k + 1] = y1; out[k + 2] = -s * x1 + c * z; } return out; }
// Transposée(avant) · maintenant : direction vue maintenant → direction vue avant.
export function relative(prev, cur, out){ for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out[c * 3 + r] = prev[r * 3] * cur[c * 3] + prev[r * 3 + 1] * cur[c * 3 + 1] + prev[r * 3 + 2] * cur[c * 3 + 2]; return out; }
export function createPlanetResolve(gl, S){
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;   // 8 bits : l'accumulation ferait des paliers
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  const P = gl.createProgram(), a = sh(gl.VERTEX_SHADER, VS), b = sh(gl.FRAGMENT_SHADER, FS), U = {}; gl.attachShader(P, a); gl.attachShader(P, b); gl.linkProgram(P); gl.deleteShader(a); gl.deleteShader(b);
  if (!gl.getProgramParameter(P, gl.LINK_STATUS)){ console.warn('[PlanèteDot V10.11] netteté reconstruite indisponible', gl.getProgramInfoLog(P)); gl.deleteProgram(P); return null; }
  for (const n of ['uS', 'uH', 'uRect', 'uCur', 'uPr', 'uC', 'uP', 'uJ', 'uHs', 'uA', 'uM']) U[n] = gl.getUniformLocation(P, n);
  const J = new Float64Array(2), cur = new Float32Array(9), rel = new Float32Array(9); let step = 0, bad = false;
  function make(h, w, hh){ h.tw = Math.ceil(w / 64) * 64; h.th = Math.ceil(hh / 64) * 64; h.valid = false;
    for (let i = 0; i < 2; i++){ gl.bindTexture(gl.TEXTURE_2D, h.t[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, h.tw, h.th, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, h.f[i]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, h.t[i], 0); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) bad = true; } return !bad; }
  return {
    jitter: J, next(){ step = (step + 1) & 7; J[0] = HX[step * 2]; J[1] = HX[step * 2 + 1]; return J; }, get ok(){ return !bad; },
    // s : petite image fraîche (photo-budget) ; o : astre ; keep : la dernière image de cet astre date de l'image précédente ; mix : part de neuf.
    run(s, o, vw, x0, y0, w, h, kx, ky, keep, mix){
      let H = s.hist; if (!H) H = s.hist = {t: [gl.createTexture(), gl.createTexture()], f: [gl.createFramebuffer(), gl.createFramebuffer()], tw: 0, th: 0, i: 0, valid: false, x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, r: 1, m: new Float32Array(9)};
      const u2 = S.tex2[2], at = S.unit; gl.activeTexture(gl.TEXTURE0 + 2);
      if ((w > H.tw || h > H.th || w * h * 5 < H.tw * H.th) && !make(H, w, h)){ gl.bindTexture(gl.TEXTURE_2D, u2); gl.activeTexture(gl.TEXTURE0 + at); return null; }
      const n = 1 - H.i; planetMatrix(o.ang || 0, o.tilt || 0, vw, cur); relative(H.m, cur, rel);
      gl.useProgram(P); gl.bindTexture(gl.TEXTURE_2D, H.t[H.i]); gl.activeTexture(gl.TEXTURE0 + 3); gl.bindTexture(gl.TEXTURE_2D, s.tex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, H.f[n]); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND);
      gl.uniform1i(U.uS, 3); gl.uniform1i(U.uH, 2); gl.uniform4f(U.uRect, x0, y0, w, h); gl.uniform4f(U.uCur, s.w, s.h, kx, ky); gl.uniform4f(U.uPr, H.x, H.y, H.w, H.h); gl.uniform3f(U.uC, o.x, o.y, o.r); gl.uniform3f(U.uP, H.cx, H.cy, H.r);
      gl.uniform2f(U.uJ, J[0], J[1]); gl.uniform2f(U.uHs, 1 / H.tw, 1 / H.th); gl.uniform2f(U.uA, mix, H.valid && keep ? 1 : 0); gl.uniformMatrix3fv(U.uM, false, rel);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      H.i = n; H.valid = true; H.x = x0; H.y = y0; H.w = w; H.h = h; H.cx = o.x; H.cy = o.y; H.r = o.r; H.m.set(cur);
      gl.activeTexture(gl.TEXTURE0 + 2); gl.bindTexture(gl.TEXTURE_2D, u2); gl.activeTexture(gl.TEXTURE0 + at); return H;
    },
    bytes: s => s.hist ? s.hist.tw * s.hist.th * 16 : 0,
    free(s){ const H = s.hist; if (!H) return; for (let i = 0; i < 2; i++){ gl.deleteTexture(H.t[i]); gl.deleteFramebuffer(H.f[i]); } s.hist = null; },
    dispose(){ gl.deleteProgram(P); }};
}
