// Pack cosmique · LOT 8 (Claude, 03/12/2026) : HUD social du diorama (Voyageurs de Piste, Code-Planète, constellation), même allure que le
// HUD du Blitz : fond fumé sans flou d'arrière-plan, texte clair, aucune couleur néon (verrou OLED #5B). DOM créé au premier diorama, dans le
// document du canevas ; textes posés par textContent (jamais de HTML venu du réseau).
// - Pastille « Traces · n » en bas à gauche, à côté du bouton Ambiance : ouvre la feuille.
// - Carte d'arrivée (6 s) quand une capsule se pose : voyageur · système, « commentaire », ♫ titre — artiste.
// - Feuille : traces posées sur la planète ; écrire une trace (140 caractères, liée au morceau en cours : sans morceau, rien ne part) ;
//   Code-Planète (copier ; coller → aperçu → « Ajouter à mon système ») ; ligne de la constellation.
// Aucun minuteur : la carte se cache à l'image où son heure est passée (frame). Mises à jour seulement quand l'état change.
const CSS = `.pdSo{position:fixed;inset:0;z-index:5;pointer-events:none;color:rgba(234,238,244,.92);font:600 13px/1.35 -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.pdSo .g,.pdSoSheet{background:rgba(14,18,24,.84);border:1px solid rgba(255,255,255,.14);box-shadow:none}
.pdSo button,.pdSoSheet button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.pdSoPill{position:fixed;left:66px;bottom:calc(92px + env(safe-area-inset-bottom,0px));height:44px;padding:0 15px;border-radius:22px;pointer-events:auto;display:none;align-items:center;gap:6px}
.pdSoPill.on{display:flex}.pdSoPill b{font-weight:600;color:rgba(214,196,160,.95)}
.pdSoStar,.pdSoCode{position:fixed;height:44px;border-radius:22px;padding:0;pointer-events:auto;display:none;align-items:center;justify-content:center;gap:5px}
.pdSoStar{width:72px}.pdSoCode{width:44px}.pdSoStar b{font-weight:600;font-variant-numeric:tabular-nums}
.pdSoCode svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
html.pdThumb .pdSoStar.on,html.pdThumb .pdSoCode.on{display:flex}
.pdSoCard{position:fixed;left:50%;top:calc(58px + env(safe-area-inset-top,0px));transform:translateX(-50%);width:max-content;max-width:min(320px,86vw);padding:10px 14px;border-radius:16px;display:none;text-align:center}
.pdSoCard.on{display:block}.pdSoCard b{display:block;font-size:12px;opacity:.75}.pdSoCard q{display:block;margin:4px 0;font-weight:500;font-size:14px}
.pdSoCard i,.pdSoL i{display:block;font-style:normal;font-size:12px;color:rgba(214,196,160,.95)}
.pdSoSheet{position:fixed;left:50%;transform:translateX(-50%);bottom:0;width:min(480px,100%);box-sizing:border-box;max-height:72vh;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;z-index:8;
padding:14px 16px calc(16px + env(safe-area-inset-bottom,0px));border-radius:20px 20px 0 0;display:none;color:rgba(234,238,244,.92);font:600 13px/1.35 -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif}
.pdSoSheet.on{display:block}.pdSoSheet h3{margin:4px 0 6px;font-size:16px}.pdSoX{position:absolute;right:10px;top:8px;width:36px;height:36px;border-radius:18px;background:none;border:0}
.pdSoL{list-style:none;margin:0 0 10px;padding:0}.pdSoL li{padding:8px 0;border-top:1px solid rgba(255,255,255,.08);font-weight:500}.pdSoL li b{display:block;font-weight:600;font-size:12px;opacity:.75}
.pdSoSheet textarea{display:block;width:100%;box-sizing:border-box;min-height:62px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:inherit;font-family:inherit;font-size:16px;font-weight:500;padding:8px 10px;resize:none;-webkit-user-select:text;user-select:text}
.pdSoRow{display:flex;gap:8px;margin:8px 0 4px}.pdSoRow button{flex:1;min-height:44px;border-radius:20px;padding:0 12px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16)}
.pdSoRow button:disabled{opacity:.4}.pdSoN{font-weight:500;font-size:12px;opacity:.75;margin:4px 0 10px;min-height:1em}.pdSoHide{display:none!important}`;
export const APP_TYPE_NAMES = Object.freeze(['Tellurique', 'Océanique', 'Géante gazeuse', 'Glacée', 'Volcanique', 'Cristalline', 'Spectrale', 'Mystique', 'Étoile', 'Métallique', 'Rocheuse', 'Terre']);
export const STAGE_NAMES = Object.freeze(['', 'campement', 'hameau', 'bourg', 'citadelle']);
export const CARD_SEC = 6;
const COMPOSE_TEXT = Object.freeze({empty: 'Écris quelques mots.', hour: 'Douze traces cette heure : la prochaine attendra un peu.',
  track: 'Lance un morceau : une trace accompagne toujours la piste en cours.'});
const COPY_LABEL = 'Copier le code', COPIED_LABEL = 'Copié ✓', COPIED_SEC = 1.5, CODE_BYTES_MAX = 4096;
const DECODE_TEXT = Object.freeze({format: 'Aucun Code-Planète lisible dans ce texte.', checksum: 'Code abîmé : il a perdu des caractères au copier-coller.',
  long: 'Texte trop long pour un Code-Planète.', version: 'Code d\'une version inconnue.'});
// Lignes d'une trace (événement : jamais par image).
export function traceLines(t, clean = s => s) {
  const who = t.own ? 'Ta trace' : (t.name || 'Un voyageur') + (t.sys ? ' · ' + t.sys : '');
  return [who, clean(t.msg), t.track ? '♫ ' + t.track[0] + (t.track[1] ? ' — ' + t.track[1] : '') : ''];
}
// on : {compose(text), traces(), clean(s), code(), decode(text), adopt(result), info(), canSend()} (fournis par le raccord).
export function createSocialHud(doc, on) {
  if (!doc.getElementById('pdSoCss')){ const s = doc.createElement('style'); s.id = 'pdSoCss'; s.textContent = CSS; doc.head.appendChild(s); }
  const el = (tag, cls, parent, txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; parent.appendChild(e); return e; };
  const root = el('div', 'pdSo', doc.body), pill = el('button', 'pdSoPill g', root), pillN = el('b', '', pill, '0');
  pill.insertBefore(doc.createTextNode('✦ Traces'), pillN);
  pill.setAttribute('aria-label', 'Voyageurs de piste : traces de cette planète');
  // Phase 5 · HUD à une main (src/ui/thumb-hud.mjs, visibles seulement sous html.pdThumb) : Constellation et Code-Planète au pouce.
  const starB = el('button', 'pdSoStar g', root), starNum = el('b', '', starB, '0/6'), codeB = el('button', 'pdSoCode g', root);
  starB.insertBefore(doc.createTextNode('✧'), starNum); starB.setAttribute('aria-label', 'Constellation : 0 planète sur 6');
  const NS = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(NS, 'svg'), path = doc.createElementNS(NS, 'path');   // icône </> (sans innerHTML)
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', 'M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5M13.2 5.5l-2.4 13');
  svg.appendChild(path); codeB.appendChild(svg);
  codeB.setAttribute('aria-label', 'Code-Planète : copier ou coller');
  const card = el('div', 'pdSoCard g', root), cardB = el('b', '', card), cardQ = el('q', '', card), cardI = el('i', '', card);
  card.setAttribute('role', 'status');
  const sheet = el('div', 'pdSoSheet', doc.body), close = el('button', 'pdSoX', sheet, '✕');
  close.setAttribute('aria-label', 'Fermer');
  el('h3', '', sheet, 'Voyageurs de piste');
  el('p', 'pdSoN', sheet, 'Chaque trace voyage en capsule et se pose sur cette planète avec le morceau en cours ; son voyageur descend saluer.');
  const ul = el('ul', 'pdSoL', sheet), msg = el('textarea', '', sheet), row1 = el('div', 'pdSoRow', sheet), send = el('button', '', row1, 'Envoyer une capsule');
  const sendN = el('p', 'pdSoN', sheet);
  msg.maxLength = 140; msg.rows = 2; msg.placeholder = 'Laisse une trace sur cette planète…'; msg.setAttribute('aria-label', 'Ta trace (140 caractères)');
  const codeH = el('h3', '', sheet, 'Code-Planète');
  el('p', 'pdSoN', sheet, 'La graine, le monde et la vie de cette planète en un code (moins de 4 Ko) à copier-coller, sans serveur.');
  const row2 = el('div', 'pdSoRow', sheet), copy = el('button', '', row2, COPY_LABEL), share = el('button', '', row2, 'Partager'), paste = el('button', '', row2, 'Coller un code');
  const box = el('textarea', 'pdSoHide', sheet), row3 = el('div', 'pdSoRow pdSoHide', sheet), read = el('button', '', row3, 'Lire le code'), add = el('button', 'pdSoHide', row3, 'Ajouter à mon système');
  box.setAttribute('aria-label', 'Code-Planète'); box.spellcheck = false;
  const codeN = el('p', 'pdSoN', sheet), starN = el('p', 'pdSoN', sheet);
  let shown = false, open = false, cardUntil = -1, copiedUntil = -1, lastN = -1, lastStar = -1, decoded = null, now = 0;
  // Code prêt à sortir : planète publique et moins de 4 096 octets en UTF-8 (vérifié avant copie ou partage).
  const readyCode = () => {
    const code = on.code();
    if (!code){ say(codeN, 'Code indisponible : planète privée.'); return null; }
    if (new TextEncoder().encode(code).length >= CODE_BYTES_MAX){ say(codeN, DECODE_TEXT.long); return null; }
    return code;
  };
  const copied = code => { box.classList.add('pdSoHide'); copy.textContent = COPIED_LABEL; copiedUntil = now + COPIED_SEC; say(codeN, 'Code copié (' + code.length + ' caractères) : colle-le où tu veux.'); };
  const say = (p, t) => { p.textContent = t || ''; };
  function render() {
    const list = on.traces(), clean = on.clean;
    ul.textContent = '';
    if (!list.length) el('li', '', ul, 'Aucune trace pour l\'instant : la première capsule sera peut-être la tienne.');
    for (const t of list){ const [a, b, c] = traceLines(t, clean), li = el('li', '', ul); el('b', '', li, a); li.appendChild(doc.createTextNode(b)); if (c) el('i', '', li, c); }
    send.disabled = !on.canSend();
    if (send.disabled && !sendN.textContent) say(sendN, COMPOSE_TEXT.track);
    say(starN, on.info());
  }
  function setOpen(v) { open = !!v; sheet.classList.toggle('on', open); if (open){ decoded = null; add.classList.add('pdSoHide'); render(); } }
  pill.addEventListener('click', () => setOpen(!open));
  // Ouvre la feuille directement sur une section (geste seulement) : Code-Planète, ou ligne de la constellation.
  const openAt = target => { setOpen(true); try { target.scrollIntoView({block: 'nearest'}); } catch (_){ /* rien */ } };
  starB.addEventListener('click', () => openAt(starN));
  codeB.addEventListener('click', () => openAt(codeH));
  close.addEventListener('click', () => setOpen(false));
  send.addEventListener('click', () => {
    const r = on.compose(msg.value);
    if (r.ok){ msg.value = ''; say(sendN, r.local ? 'Trace posée : sa capsule arrive (gardée sur cet appareil).' : 'Capsule envoyée : elle se posera aussi chez le propriétaire de cette planète.'); render(); }
    else say(sendN, r.reason === 'wait' ? 'Patiente ' + r.wait + ' s avant la prochaine trace.' : COMPOSE_TEXT[r.reason] || 'Trace impossible pour le moment.');
  });
  copy.addEventListener('click', () => {
    const code = readyCode();
    if (!code) return;
    const manual = () => { box.readOnly = true; box.value = code; box.classList.remove('pdSoHide'); row3.classList.add('pdSoHide'); try { box.focus(); box.select(); } catch (_){ /* rien */ }
      say(codeN, 'Sélectionne le code puis copie-le (' + code.length + ' caractères).'); };
    const cb = doc.defaultView?.navigator?.clipboard;
    if (!cb || typeof cb.writeText !== 'function'){ manual(); return; }
    cb.writeText(code).then(() => copied(code), manual);
  });
  // Partager : feuille de partage du système si elle existe (iOS), sinon même chemin que Copier.
  share.addEventListener('click', () => {
    const code = readyCode(), nav = doc.defaultView?.navigator;
    if (!code) return;
    if (!nav || typeof nav.share !== 'function'){ copy.click(); return; }
    nav.share({title: 'Code-Planète', text: code}).then(() => say(codeN, 'Code partagé.'), () => { /* partage annulé : rien */ });
  });
  paste.addEventListener('click', () => {
    box.readOnly = false; box.value = ''; box.placeholder = 'Colle ici un Code-Planète (PD1.…)'; box.classList.remove('pdSoHide'); row3.classList.remove('pdSoHide');
    add.classList.add('pdSoHide'); decoded = null; say(codeN, ''); try { box.focus(); } catch (_){ /* rien */ }
  });
  read.addEventListener('click', () => {
    const r = on.decode(box.value);
    decoded = r.ok ? r : null; add.classList.toggle('pdSoHide', !r.ok);
    if (!r.ok){ say(codeN, DECODE_TEXT[r.reason] || DECODE_TEXT.format); return; }
    const s = r.state, k = r.others.length;
    say(codeN, r.planet.name + ' · ' + (APP_TYPE_NAMES[r.planet.type] || 'Planète') + (s && s.stage ? ' · ' + STAGE_NAMES[s.stage] + ' de ' + s.population + ' habitants' : '') +
      (k ? ' · constellation de ' + (k + 1) + ' planètes' : '') + '. Même graine, même monde.');
  });
  add.addEventListener('click', () => {
    if (!decoded) return;
    const r = on.adopt(decoded) || {ok: false};
    say(codeN, r.msg || (r.ok ? 'Planète ajoutée à ton système.' : 'Ajout impossible pour le moment.'));
    if (r.ok){ decoded = null; add.classList.add('pdSoHide'); box.value = ''; say(starN, on.info()); }
  });
  return {
    // Diorama présent (hors Blitz) : pastille visible ; sinon tout se cache (feuille comprise).
    show(v) { v = !!v; if (v === shown) return; shown = v; pill.classList.toggle('on', v); starB.classList.toggle('on', v); codeB.classList.toggle('on', v); if (!v){ setOpen(false); card.classList.remove('on'); cardUntil = -1; } },
    badge(n) { if (n === lastN) return; lastN = n; pillN.textContent = String(n); if (open) render(); },
    // Planètes de la constellation (0 à 6) : texte refait seulement quand le nombre change.
    star(n) { if (n === lastStar) return; lastStar = n; starNum.textContent = n + '/6'; starB.setAttribute('aria-label', 'Constellation : ' + n + (n > 1 ? ' planètes' : ' planète') + ' sur 6'); },
    // Capsule posée : carte de 6 s (heure de la couche sociale).
    arrive(t, time) {
      if (!t || !shown) return;
      const [a, b, c] = traceLines(t, on.clean); say(cardB, a); say(cardQ, b); say(cardI, c); cardI.classList.toggle('pdSoHide', !c);
      card.classList.add('on'); cardUntil = time + CARD_SEC;
    },
    frame(time) {
      now = time; if (cardUntil >= 0 && now >= cardUntil){ cardUntil = -1; card.classList.remove('on'); }
      if (copiedUntil >= 0 && now >= copiedUntil){ copiedUntil = -1; copy.textContent = COPY_LABEL; }   // « Copié ✓ » pendant 1,5 s, dans le bouton
    },
    refresh() { if (open) render(); },
    get open() { return open; }, get shown() { return shown; }, get card() { return cardUntil >= 0; },
    dispose() { root.remove(); sheet.remove(); }
  };
}
