// Fixed slots, CSS-pixel positions and counters are allocated before drawing.
const SIZE = 16, WIDTH = 168, HEIGHT = 52, STEM = 8;
const ROCK = ['#5b3731','#5b4435','#4a505b','#55445b','#40555b','#365341','#5b5035','#3c5350'];
const folder = new URL('../../assets/cosmic/social/bulles/', import.meta.url);
const stamps = ['message','reponse','dot'].map(key => 'url("' + new URL(key + '.svg', folder) + '")');
const counts = Array.from({length:SIZE+1}, (_,i) => i + ' messages');
// Cosmic Reactions V3 posters (pack social) used as the card's seal; the emoji text stays the accessible fallback.
const art = new URL('../assets/', folder);
const POSTER = {b1:'mind-1',b2:'fire-1',b3:'bass-1',b4:'diamond-1',b5:'repeat-1',b6:'chills-1',b7:'groove',b8:'headphones-1',b9:'love-1',b10:'space-1',b11:'salsa',b12:'magic-1',
  e1:'hiphop',e2:'salsa',e3:'music-1',e4:'fire-2',e5:'headphones-2',e6:'applause-2',e7:'magic-2',e8:'night-1',e9:'love-2',e10:'space-2',e11:'applause-1',e12:'music-3'};
for (const k in POSTER) POSTER[k] = 'url("' + new URL(POSTER[k] + '.png', art) + '")';
// Silent Signals V6 signatures (operator, social, ghost), stable per author; own messages get the « sent » layout.
const SIGN = ['operator','social','ghost'], KIND = ['message','reply','dot','sent'];
// V10.7 (?world10=1&cosmic=1, retour ?cpack107=0) : « Toi », auteur tronqué à 18 caractères, dernier message + pastille « +N »,
// sortie fondue .45 s et tintement au plus une fois toutes les 4 s. Sans drapeau : comportement V10.6/V9 à l'identique.
// V10.8 (?world10=1&cosmic=1, retour ?cpack108=0) : bulles placées par translate (compositeur) au lieu de left/top, seulement sous html.pd108.
const pd108Root = globalThis.document?.documentElement?.classList;
const V7_KEYS = ['cpack','cpack105','cpack106','cpack107','cpackUi'];
export function zoneV107(search = globalThis.location?.search) {
  try { const q = new URLSearchParams(search || ''); return q.get('world10') === '1' && q.get('cosmic') === '1' && !V7_KEYS.some(k => q.get(k) === '0'); }
  catch (_){ return false; }
}
export const OUT_V106 = .18, OUT_V107 = .45, PING_GAP = 4, AUTHOR_MAX = 18;
export const shortAuthor = a => a.length > AUTHOR_MAX ? a.slice(0, AUTHOR_MAX - 1) + '…' : a;
export const byline = (variant, author, v107) => variant === 2 ? 'Dot · Artiste' : variant === 3 ? (v107 ? 'Toi' : 'Toi · envoyé')
  : (variant === 1 ? '↳ ' : '') + (v107 ? shortAuthor(author) : author);
const plus = Array.from({length:SIZE+1}, (_,i) => '+' + Math.max(0,i-1)), many = Array.from({length:SIZE+1}, (_,i) => i + ' messages dans cette zone');
const LIFE = Array.from({length:61}, (_,i) => (-i/10) + 's'), TTL = 6;
function hash(s) { let h = 2166136261; for (let i=0;i<s.length;i++) h = Math.imul(h ^ s.charCodeAt(i),16777619); return h >>> 0; }
const clock = new Intl.DateTimeFormat('fr-FR',{hour:'2-digit',minute:'2-digit'});

function node(tag, name, parent) {
  const el = document.createElement(tag);
  el.className = name;
  parent.append(el);
  return el;
}

export function mountZoneBubbles(project, replay, ping, {v107 = zoneV107()} = {}) {
  const OUT = v107 ? OUT_V107 : OUT_V106;
  let lastPing = -1e9;
  const css = node('link','',document.head);
  css.rel = 'stylesheet';
  css.href = new URL('bulles.css',folder).href;
  const field = node('div','pdZ-field',document.body);
  const detail = node('dialog','pdZ-detail',document.body);
  detail.setAttribute('aria-label','Messages de la zone');
  node('h2','',detail).textContent = 'Messages de la zone';
  const list = node('ul','',detail);
  node('button','',detail).textContent = 'Fermer';
  detail.lastChild.onclick = () => detail.close();
  let detailView = null, pendingPing = false;
  const slots = [], point = new Float64Array(3);
  let pixels = [], left = 0, top = 0, width = 0, height = 0, seq = 0, active = false;
  function measure() {
    const rect = field.getBoundingClientRect();
    left = rect.left; top = rect.top; width = rect.width; height = rect.height;
    const max = Math.ceil(Math.max(width,height,WIDTH)) + 1;
    while (pixels.length <= max) pixels.push(pixels.length + 'px');
  }
  new ResizeObserver(measure).observe(field);
  addEventListener('resize',measure);
  function open(i) {
    list.replaceChildren();
    for (const s of slots) if (s.group === i) {
      const row = node('li','',list);
      row.textContent = s.message;
      node('small','',row).textContent = s.author + (s.when ? ' · ' + s.when : '');
    }
    if (list.childElementCount) { detailView = slots[i].view; detail.showModal(); }
  }
  for (let i=0;i<SIZE;i++) {
    const card = node('button','pdZ-card',field);
    card.hidden = true;
    card.onclick = () => open(i);
    const seal = node('span','pdZ-seal',card), label = node('strong','',card);
    seal.setAttribute('aria-hidden','true');
    const caption = document.createTextNode(''); label.append(caption);
    const by = node('small','',card), stamp = node('time','',card), life = node('i','pdZ-life',card);
    const badge = v107 ? node('b','pdZ-n',card) : null; if (badge) badge.hidden = true;
    slots.push({card,seal,caption,by,stamp,life,badge,topSeq:0,topMsg:'',shownMsg:'',
      seq:0,start:-1,group:-1,count:0,shown:0,x:0,y:0,pin:-1,biome:-1,out:false});
  }
  measure();
  // Historical timeline selection, collection and label formatting stay outside the frame.
  setInterval(() => {
    if (active && !document.hidden) {
      if (pendingPing) { const now = performance.now() / 1000; if (!v107 || now - lastPing >= PING_GAP) { lastPing = now; ping(); } }
      replay();
    }
    pendingPing = false;
  },100);
  function add(view, pid, zone, message, author, timestamp, variant, due, sound, rx) {
    for (const old of slots) if (timestamp && old.seq && old.view === view && old.pid === pid &&
      old.zone === zone && old.author === author && old.ts === timestamp && old.message === message) return;
    let s = slots[0];
    for (const slot of slots) if (slot.seq < s.seq) s = slot;
    s.seq = ++seq; s.view = view; s.pid = pid; s.zone = zone; s.start = -1; s.due = due;
    s.sound = sound; s.ts = timestamp; s.message = message; s.author = author; s.group = -1; s.shown = -1;
    s.when = timestamp > 0 && timestamp < 8.64e15 ? clock.format(timestamp) : '';
    s.seal.textContent = author.trim().slice(0,1).toLocaleUpperCase('fr');
    s.card.dataset.kind = KIND[variant] || 'message';
    s.card.dataset.sign = variant === 0 ? SIGN[hash(author) % 3] : '';
    s.by.textContent = byline(variant, author, v107); s.stamp.textContent = s.when;
    s.card.style.setProperty('--stamp',stamps[variant === 3 ? 0 : variant]);
    s.card.style.setProperty('--art',POSTER[rx] || 'none'); s.card.dataset.art = POSTER[rx] ? '1' : '';
    if (s.out) { s.out = false; s.card.classList.remove('out'); }
    s.card.hidden = true;
  }
  function frame(view, t, sx, sy, bottom) {
    active = !!view;
    if (detail.open && detailView !== view) detail.close();
    const limit = Math.min(height,bottom-top);
    for (let i=0;i<SIZE;i++) {
      const s = slots[i];
      s.group = -1; s.count = 0;
      if (!s.seq) continue;
      if (s.view !== view || t > (s.start < 0 ? s.due + 10 : s.start + TTL)) { s.seq = 0; continue; }
      if (t < s.due || !project(s.pid,s.zone,point)) continue;
      const ax = Math.round(point[0]*sx-left), ay = Math.round(point[1]*sy-top);
      if (width < WIDTH || ax < 2 || ax > width-2 || ay < HEIGHT+STEM || ay >= limit) continue;
      s.x = Math.min(Math.floor(width-WIDTH),Math.max(0,ax-WIDTH/2));
      s.y = ay-HEIGHT-STEM; s.group = i; s.count = 1; s.topSeq = s.seq; s.topMsg = s.message;
      if (s.start < 0) { s.start = t; if (s.sound) pendingPing = true; }
      for (let j=0;j<i;j++) {
        const a = slots[j];
        if (a.group === j && Math.abs(a.x-s.x)<WIDTH+4 && Math.abs(a.y-s.y)<HEIGHT+STEM+4) {
          s.group = j; a.count++; if (s.seq > a.topSeq) { a.topSeq = s.seq; a.topMsg = s.message; } break;
        }
      }
      if (s.group !== i) continue;
      const biome = point[2], pin = ax-s.x;
      if (s.biome !== biome) { s.biome = biome; s.card.style.setProperty('--rock',ROCK[biome] || ROCK[7]); }
      if (s.pin !== pin) { s.pin = pin; s.card.style.setProperty('--pin',pixels[pin]); }
      if (s.left !== s.x) { s.left = s.x; if (pd108Root && pd108Root.contains('pd108')) s.card.style.setProperty('--pd8x', pixels[s.x]); else s.card.style.left = pixels[s.x]; }
      if (s.top !== s.y) { s.top = s.y; if (pd108Root && pd108Root.contains('pd108')) s.card.style.setProperty('--pd8y', pixels[s.y]); else s.card.style.top = pixels[s.y]; }
    }
    for (let i=0;i<SIZE;i++) {
      const s = slots[i], hide = s.group !== i;
      if (s.card.hidden !== hide) {
        // the duration bar resumes where it was after an occlusion (precomputed delays, no string built here)
        if (!hide) s.life.style.animationDelay = LIFE[Math.min(60,Math.max(0,Math.round((t-s.start)*10)))];
        s.card.hidden = hide;
      }
      const out = !hide && t > s.start + TTL - OUT;
      if (s.out !== out) { s.out = out; s.card.classList.toggle('out',out); }
      if (!hide && v107) {
        if (s.count !== s.shown || s.topMsg !== s.shownMsg) {
          const n = Math.min(SIZE,s.count), many1 = n > 1;
          s.shownMsg = s.topMsg; s.caption.data = s.topMsg;
          if (s.shown !== n) { s.badge.textContent = plus[n]; s.badge.hidden = !many1; if (many1) s.card.setAttribute('aria-label',many[n]); else s.card.removeAttribute('aria-label'); }
          s.shown = n;
        }
      } else if (!hide && s.count !== s.shown) {
        s.shown = s.count;
        s.caption.data = s.count === 1 ? s.message : counts[s.count];
      }
    }
  }
  return {add,frame};
}

// Same rotations as pd9At, with scalar intermediates and caller-owned output.
export function projectSurface(S,d,out) {
  const ca=Math.cos(S.ang), sa=Math.sin(S.ang), ct=Math.cos(S.tilt), st=Math.sin(S.tilt);
  const x=ca*d[0]-sa*d[2], z=sa*d[0]+ca*d[2], u=ct*x+st*d[1], v=ct*d[1]-st*x, m=S.vw;
  if (m[6]*u+m[7]*v+m[8]*z <= .12) return false;
  out[0]=S.x+S.r*(m[0]*u+m[1]*v+m[2]*z);
  out[1]=S.y-S.r*(m[3]*u+m[4]*v+m[5]*z);
  return true;
}

export function occluded(S,point,discs,current) {
  if (current) for (let i=0;i<discs.length;i++) {
    const d=discs[i], dx=point[0]-d.x, dy=point[1]-d.y;
    if (d.w<S.w-.002 && dx*dx+dy*dy<d.r*d.r) return true;
  }
  return false;
}

// Compare the historical title|artist wire key without constructing a string.
export function trackMatches(key,title,artist) {
  title = title || ''; artist = artist || '';
  const n=Math.min(80,title.length), m=Math.min(60,artist.length);
  if (key.length!==n+1+m || key.charCodeAt(n)!==124) return false;
  for (let i=0;i<n;i++) if (key.charCodeAt(i)!==title.charCodeAt(i)) return false;
  for (let i=0;i<m;i++) if (key.charCodeAt(n+1+i)!==artist.charCodeAt(i)) return false;
  return true;
}
