// Fixed slots, CSS-pixel positions and counters are allocated before drawing.
const SIZE = 16, WIDTH = 168, HEIGHT = 52, STEM = 8;
const ROCK = ['#5b3731','#5b4435','#4a505b','#55445b','#40555b','#365341','#5b5035','#3c5350'];
const folder = new URL('../../assets/cosmic/social/bulles/', import.meta.url);
const stamps = ['message','reponse','dot'].map(key => 'url("' + new URL(key + '.svg', folder) + '")');
const counts = Array.from({length:SIZE+1}, (_,i) => i + ' messages');
const clock = new Intl.DateTimeFormat('fr-FR',{hour:'2-digit',minute:'2-digit'});

function node(tag, name, parent) {
  const el = document.createElement(tag);
  el.className = name;
  parent.append(el);
  return el;
}

export function mountZoneBubbles(project, replay, ping) {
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
    slots.push({card,seal,caption,by:node('small','',card),stamp:node('time','',card),
      seq:0,start:-1,group:-1,count:0,shown:0,x:0,y:0,pin:-1,biome:-1});
  }
  measure();
  // Historical timeline selection, collection and label formatting stay outside the frame.
  setInterval(() => {
    if (active && !document.hidden) { if (pendingPing) ping(); replay(); }
    pendingPing = false;
  },100);
  function add(view, pid, zone, message, author, timestamp, variant, due, sound) {
    for (const old of slots) if (timestamp && old.seq && old.view === view && old.pid === pid &&
      old.zone === zone && old.author === author && old.ts === timestamp && old.message === message) return;
    let s = slots[0];
    for (const slot of slots) if (slot.seq < s.seq) s = slot;
    s.seq = ++seq; s.view = view; s.pid = pid; s.zone = zone; s.start = -1; s.due = due;
    s.sound = sound; s.ts = timestamp; s.message = message; s.author = author; s.group = -1; s.shown = -1;
    s.when = timestamp > 0 && timestamp < 8.64e15 ? clock.format(timestamp) : '';
    s.seal.textContent = author.trim().slice(0,1).toLocaleUpperCase('fr');
    s.card.dataset.kind = variant === 2 ? 'dot' : variant === 1 ? 'reply' : 'message';
    s.by.textContent = variant === 2 ? 'Dot · Artiste' : variant === 1 ? '↳ ' + author : author; s.stamp.textContent = s.when;
    s.card.style.setProperty('--stamp',stamps[variant]); s.card.hidden = true;
  }
  function frame(view, t, sx, sy, bottom) {
    active = !!view;
    if (detail.open && detailView !== view) detail.close();
    const limit = Math.min(height,bottom-top);
    for (let i=0;i<SIZE;i++) {
      const s = slots[i];
      s.group = -1; s.count = 0;
      if (!s.seq) continue;
      if (s.view !== view || t > (s.start < 0 ? s.due + 10 : s.start + 6)) { s.seq = 0; continue; }
      if (t < s.due || !project(s.pid,s.zone,point)) continue;
      const ax = Math.round(point[0]*sx-left), ay = Math.round(point[1]*sy-top);
      if (width < WIDTH || ax < 2 || ax > width-2 || ay < HEIGHT+STEM || ay >= limit) continue;
      s.x = Math.min(Math.floor(width-WIDTH),Math.max(0,ax-WIDTH/2));
      s.y = ay-HEIGHT-STEM; s.group = i; s.count = 1;
      if (s.start < 0) { s.start = t; if (s.sound) pendingPing = true; }
      for (let j=0;j<i;j++) {
        const a = slots[j];
        if (a.group === j && Math.abs(a.x-s.x)<WIDTH+4 && Math.abs(a.y-s.y)<HEIGHT+STEM+4) {
          s.group = j; a.count++; break;
        }
      }
      if (s.group !== i) continue;
      const biome = point[2], pin = ax-s.x;
      if (s.biome !== biome) { s.biome = biome; s.card.style.setProperty('--rock',ROCK[biome] || ROCK[7]); }
      if (s.pin !== pin) { s.pin = pin; s.card.style.setProperty('--pin',pixels[pin]); }
      if (s.left !== s.x) { s.left = s.x; s.card.style.left = pixels[s.x]; }
      if (s.top !== s.y) { s.top = s.y; s.card.style.top = pixels[s.y]; }
    }
    for (let i=0;i<SIZE;i++) {
      const s = slots[i], hide = s.group !== i;
      if (s.card.hidden !== hide) s.card.hidden = hide;
      if (!hide && s.count !== s.shown) {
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
