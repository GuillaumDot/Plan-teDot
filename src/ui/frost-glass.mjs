// PlanèteDot V10.11 (Claude, 31/12/2026) · vrai verre dépoli. Les flous CSS posés sur la 3D obligeaient l'iPhone à relire tout l'écran pour chaque
// panneau, à chaque image. Ici, la carte graphique floute une seule fois une copie minuscule de la scène (1/8 de l'écran), puis peint sous
// chaque panneau visible un verre à bords arrondis : fond flouté, légère loupe au bord, filet de lumière. Le texte HTML reste posé dessus.
// Appelé une fois par image à la fin de POST.end ; rien n'est calculé quand aucun panneau n'est visible. Aucune boucle ni minuteur.
// Les panneaux ne deviennent transparents (classe pd111) que si ce verre est vraiment dessiné. Retour V10.10 : ?cpack111=0.
import {v111Flag} from '../../assets/cosmic/world-v10/v106-flags.mjs?v=10.11.0';
export const FROST_CLASS = 'pd111', FROST_STYLE_ID = 'pdV111', MAX_PANES = 10;
export const PANES = '#sheet,#gp,#card,#mpanel,#dock,#toast,#tuto,#evo,#radio,#scDock,.mc,.pdZ-card,.pdSoSheet,#filters .chip,.pdOcBtn,.pdSoPill,.pdSoStar,.pdSoCode,.pdBzGo';
const H = 'html.pd111.pd108:not(#_)', sc = l => l.split(',').map(c => H + ' ' + c.trim()).join(','), OPEN = 'linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.012) 40%,rgba(4,8,18,.10))';
export const FROST_CSS = `${sc(PANES)}{background:${OPEN}}
${sc('#sheet,#gp,#card,#mpanel,#dock,#toast,#tuto,#evo,.mc:not(.sel),.pdSoSheet')}{border-color:rgba(255,255,255,.12);box-shadow:none}
${sc('#sheet,#gp,#card,#mpanel,#tuto,#dock,.mc,.pdSoSheet')}{--mute:rgba(232,238,255,.86);--faint:rgba(232,238,255,.70);text-shadow:0 1px 2px rgba(0,0,0,.35)}
${sc('#sheet .btn,#gp .btn,#card .btn,.mc .btn')}{text-shadow:none}
${H} #top .circ.glass{background:transparent}`;
const VS = `#version 300 es
uniform vec4 uBox;out vec2 vT;void main(){vec2 a=vec2(gl_VertexID&1,gl_VertexID>>1);vT=mix(uBox.xy,uBox.zw,a);gl_Position=vec4(vT*2.-1.,0.,1.);}`;
const BLUR = `#version 300 es
precision mediump float;in highp vec2 vT;out vec4 o;uniform sampler2D uS;uniform highp vec2 uD;uniform float uM;
void main(){if(uM>.5){o=.25*(texture(uS,vT+uD)+texture(uS,vT-uD)+texture(uS,vT+vec2(uD.x,-uD.y))+texture(uS,vT-vec2(uD.x,-uD.y)));return;}
 o=texture(uS,vT)*.227027+(texture(uS,vT+uD*1.3846)+texture(uS,vT-uD*1.3846))*.316216+(texture(uS,vT+uD*3.2308)+texture(uS,vT-uD*3.2308))*.07027;}`;
// Verre : clarté ramenée sous .36 (texte blanc toujours lisible), teinte bleu nuit, loupe douce sur 16 px, filet éclairé d'en haut à gauche.
const GLASS = `#version 300 es
precision highp float;in vec2 vT;out vec4 o;uniform sampler2D uS;uniform vec4 uRc;uniform vec2 uSz,uR;uniform float uA,uPx,uT;
void main(){vec2 p=vec2(vT.x,1.-vT.y)*uSz,h=uRc.zw*.5,q=p-uRc.xy-h;float rr=min(q.y<0.?uR.x:uR.y,min(h.x,h.y));vec2 e=abs(q)-h+rr;
 float d=length(max(e,0.))+min(max(e.x,e.y),0.)-rr,m=clamp(.5-d/uPx,0.,1.);if(m<=0.)discard;
 vec2 n=max(e.x,e.y)>0.?normalize(max(e,vec2(1e-4)))*sign(q):e.x>e.y?vec2(sign(q.x),0.):vec2(0.,sign(q.y));
 float k=1.-smoothstep(0.,16.,-d);vec2 g=vT-n*vec2(1.,-1.)*k*k*20./uSz;
 vec3 c=texture(uS,clamp(g,.002,.998)).rgb;float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.25);c=max(c,0.)*.84/(1.+l*1.2)+vec3(.018,.024,.045);
 c+=vec3(.035,.045,.07)*(1.-smoothstep(0.,1.,(p.y-uRc.y)/min(uRc.w,160.)));
 float s=exp(-pow((dot(p-uRc.xy,vec2(.8,.6))/420.-fract(uT*.021)*3.+.8)*5.,2.));c+=vec3(.5,.7,1.)*s*.018;
 float b=(1.-smoothstep(0.,1.4,abs(d+.8)));c+=vec3(.8,.9,1.)*b*(.10+.24*max(dot(n,vec2(-.45,-.89)),0.)+.07*max(dot(n,vec2(.45,.89)),0.));
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;o=vec4(c,1.)*m*uA;}`;
export function createFrostGlass(gl, {doc = globalThis.document, search = globalThis.location?.search ?? '', skip = () => false, reduced = null} = {}){
  if (!gl || !doc || !v111Flag(search)) return null; const win = doc.defaultView || globalThis, mq = q => win.matchMedia ? win.matchMedia(q) : {matches: false};
  const plain = reduced || [mq('(prefers-reduced-transparency:reduce)'), mq('(prefers-contrast:more)')], still = mq('(prefers-reduced-motion:reduce)');
  const mk = fs => { const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, VS), b = sh(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); gl.deleteShader(a); gl.deleteShader(b); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++){ const x = gl.getActiveUniform(p, i).name; u[x] = gl.getUniformLocation(p, x); } return {p, u}; };
  let B, G; try { B = mk(BLUR); G = mk(GLASS); } catch (e){ console.warn('[PlanèteDot V10.11] verre indisponible', e && e.message); return null; }
  let st = doc.getElementById(FROST_STYLE_ID); if (!st){ st = doc.createElement('style'); st.id = FROST_STYLE_ID; st.textContent = FROST_CSS; (doc.head || doc.documentElement).appendChild(st); }
  let T = [], tw = 0, th = 0, on = false, scan = 0, shown = 0; const live = [], info = new WeakMap(), root = doc.documentElement;
  const tex = (w, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return {t, f, w, h}; };
  function size(W, H){ if (W === tw && H === th) return; for (const x of T){ gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } tw = W; th = H; const a = Math.max(4, W >> 2), b = Math.max(4, H >> 2), c = Math.max(4, W >> 3), d = Math.max(4, H >> 3); T = [tex(a, b), tex(c, d), tex(c, d)]; }
  function pass(src, sw, sh, dst, dx, dy, m){ gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform2f(B.u.uD, dx / sw, dy / sh); gl.uniform1f(B.u.uM, m); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  function set(v){ if (v !== on){ on = v; root.classList.toggle(FROST_CLASS, v); } }
  function meta(el){ let k = info.get(el); if (!k){ k = {cs: win.getComputedStyle(el), up: el.parentElement && el.parentElement !== doc.body ? win.getComputedStyle(el.parentElement) : null, r0: 0, r1: 0, w: -1}; info.set(el, k); } return k; }
  // sc : scène de l'image {t, w, h} ; appelée canevas lié, après la passe finale.
  function draw(sc, W, H, time){
    if (skip() || plain[0].matches || plain[1].matches){ set(false); return 0; }
    if (scan-- <= 0){ scan = 12; live.length = 0; const q = doc.querySelectorAll(PANES); for (let i = 0; i < q.length; i++) live.push(q[i]); }
    const vw = win.innerWidth, vh = win.innerHeight; let n = 0;
    for (let i = 0; i < live.length && n < MAX_PANES; i++){ const el = live[i], k = meta(el), a = k.cs.display === 'none' || k.cs.visibility === 'hidden' ? 0 : (+k.cs.opacity || 0) * (k.up ? +k.up.opacity : 1); if (!(a > .01)) continue;
      const r = el.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) continue;
      if (k.w !== r.width){ k.w = r.width; k.r0 = parseFloat(k.cs.borderTopLeftRadius) || 0; k.r1 = parseFloat(k.cs.borderBottomLeftRadius) || 0; }
      if (!n){ size(W, H); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0); gl.useProgram(B.p); gl.uniform1i(B.u.uS, 0); gl.uniform4f(B.u.uBox, 0, 0, 1, 1); const [q4, x, y] = T;
        pass(sc.t, sc.w, sc.h, q4, 1, 1, 1); pass(q4.t, q4.w, q4.h, x, .5, .5, 1); pass(x.t, x.w, x.h, y, 1, 0, 0); pass(y.t, x.w, x.h, x, 0, 1, 0); pass(x.t, x.w, x.h, y, 1.7, 0, 0); pass(y.t, x.w, x.h, x, 0, 1.7, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(G.p); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.uniform1i(G.u.uS, 0); gl.uniform2f(G.u.uSz, vw, vh); gl.uniform1f(G.u.uPx, vw / W); gl.uniform1f(G.u.uT, still.matches ? 0 : time); }
      n++; gl.uniform4f(G.u.uRc, r.left, r.top, r.width, r.height); gl.uniform2f(G.u.uR, k.r0, k.r1); gl.uniform1f(G.u.uA, Math.min(1, a)); gl.uniform4f(G.u.uBox, Math.max(0, r.left - 1) / vw, 1 - Math.min(vh, r.bottom + 1) / vh, Math.min(vw, r.right + 1) / vw, 1 - Math.max(0, r.top - 1) / vh); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    shown = n; set(true); return n; }
  return {draw, off(){ set(false); }, get panes(){ return shown; }, dispose(){ set(false); for (const x of T){ gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } T = []; gl.deleteProgram(B.p); gl.deleteProgram(G.p); st.remove(); }};
}
