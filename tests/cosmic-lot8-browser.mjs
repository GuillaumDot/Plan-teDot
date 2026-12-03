// Pack cosmique · LOT 8 · contrôle navigateur des Voyageurs de Piste, de la ceinture d'astéroïdes, des impacts et du Code-Planète
// (Chromium + WebGL2 logiciel ; ce n'est PAS un test iPhone). Prérequis : Playwright, et le dépôt servi en local :
//   python3 -m http.server 8080   puis   node tests/cosmic-lot8-browser.mjs [dossier-captures]
// Aucun réseau : invité, traces reçues simulées dans INBOX (forme des lignes de galaxy_transmissions), envoi local (pas de destinataire).
//   1) Terre (graine 5, sans anneaux) : ceinture en orbite (passe d'orbite, aucune erreur WebGL) ; plongée au diorama : pastille « Traces »,
//      trace reçue → capsule en vol → atterrissage, carte d'arrivée, visiteur ; trace écrite dans la feuille (morceau simulé) ; Code-Planète
//      refusé pour une planète privée, copié quand elle est publique (repli de sélection manuelle), relu, ajout refusé en invité ;
//      impact de météore ; planète quittée ;
//   2) Géante gazeuse : 3 traces en rafale (1,6 s), capsules aux quais de la Citadelle d'Anneau, visiteurs sur la coursive ;
//   3) aucune erreur de page, aucune erreur WebGL, aucun avertissement du pack, aucun flou d'arrière-plan dans le HUD social.
import {createRequire} from 'node:module';
import {readFileSync, mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = process.env.PD_BASE || 'http://127.0.0.1:8080';
const shots = process.argv[2] || null;
const only = process.env.PD_ONLY || '', part = name => !only || only === name;   // PD_ONLY=terre|gazeuse
if (shots) mkdirSync(shots, {recursive: true});
const raw = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const patch = (s, a, b) => { assert.ok(s.includes(a) && s.indexOf(a) === s.lastIndexOf(a), 'crochet de test absent ou ambigu : ' + a); return s.replace(a, b); };
const fixture = `window.__pdLot8={
  setup(type,seed){
    pdStopFrame();
    try{if(INTRO.on){INTRO.on=false;INTRO.gl=false;}const el=document.getElementById('pdIntro');if(el)el.remove();document.body.classList.remove('pdT');
      $('#hint').classList.add('hide');hudEl.style.opacity=0;const g=document.getElementById('authGate');if(g){g.hidden=true;g.classList.add('pdi');}pdBootStatus.style.opacity=0;}catch(_){}
    guestMode=true;remoteReady=false;authUser=null;ME=null;
    SYS=fixSys(defaultSystem());SYS.name='Fixture';SYS.user='Fixture';
    const p=makePlanet('Fixture',type,{seed,auto:false,ring:0,moons:0});
    SYS.planets=[p];SYS=fixSys(SYS);VIEW=SYS;readonly=true;
    enterSystem(SYS,true);land(p);
    running=true;last=performance.now();lastDraw=0;pdQueueFrame();
    return {type:p.type,seed:p.seed,id:p.id};
  },
  zoom(z){pz=z;return pz;},
  leave(){backToSystem();return mode;},
  inbox(list){INBOX=list.map((x,k)=>({id:'row'+k,type:'signal',from:'00000000-0000-4000-8000-00000000000'+k,to:'',...x}));return INBOX.length;},
  share(){VIEW.planets[0].isPublic=true;return true;},
  track(){const s=window.PDSocial;s.now=()=>({t:'PlanèteDot',a:'GuillaumDot',src:'sc',type:VIEW.planets[0].type});return !!s.now().t;},
  info(){const s=PD10Host?PD10Host.stats:null,q=x=>document.querySelector(x),card=q('.pdSoCard'),sheet=q('.pdSoSheet'),pill=q('.pdSoPill');
    const blur=[...document.querySelectorAll('.pdSo,.pdSo *,.pdSoSheet,.pdSoSheet *')].filter(e=>{const c=getComputedStyle(e);return (c.backdropFilter&&c.backdropFilter!=='none')||(c.webkitBackdropFilter&&c.webkitBackdropFilter!=='none');}).length;
    return {state:pd10Status(),mode,pz,zoomMin:pdZoomMin(),diveable:!!(PD10Host&&PD10Host.diveable),glError:gl.getError(),social:s&&s.cosmic?s.cosmic.social:null,
      dive:PD10Host?PD10Host.dive:0,pill:pill?pill.className+'|'+pill.textContent:null,card:card?card.className:null,cardText:card?card.textContent:null,sheet:sheet?sheet.className:null,
      notes:sheet?[...sheet.querySelectorAll('.pdSoN')].map(e=>e.textContent):[],box:q('.pdSoSheet textarea.pdSoHide')?null:(q('.pdSoSheet textarea:not([maxlength])')||{}).value||null,blur,
      stored:(()=>{try{return localStorage.getItem('pd.traces.v1');}catch(_){return null;}})()};}
};\n`;
const html = patch(raw, '/* ---------- ?perf=1 : a small live meter', fixture + '/* ---------- ?perf=1 : a small live meter');
const browser = await chromium.launch({headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']});
const ok = (name, detail = '') => console.log('✓ ' + name + (detail ? ' — ' + detail : ''));
async function open(query, tier = 1) {
  const context = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 1, serviceWorkers: 'block', hasTouch: true});
  await context.addInitScript(t => { try { localStorage.setItem('planetedot.quality', String(t)); } catch (_){ /* rien */ } }, tier);
  await context.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== base) return route.abort();
    if (u.pathname === '/index.html') return route.fulfill({contentType: 'text/html; charset=utf-8', body: html});
    return route.continue();
  });
  const page = await context.newPage(), errors = [], warnings = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') warnings.push(m.text()); });
  await page.goto(base + '/index.html?' + query, {waitUntil: 'domcontentloaded', timeout: 90000});
  await page.waitForFunction(() => !!window.__pdLot8, null, {timeout: 90000});
  return {context, page, errors, warnings};
}
const info = page => page.evaluate(() => window.__pdLot8.info());
const until = async (page, fn, what, sec = 90) => {
  let r; const t0 = Date.now();
  while (Date.now() - t0 < sec * 1000){ r = await info(page); if (fn(r)) return r; await page.waitForTimeout(150); }
  const s = r && r.social; assert.fail('délai dépassé : ' + what + ' ' + JSON.stringify({state: r.state, mode: r.mode, dive: r.dive, social: s && {pads: s.pads, flying: s.flying, visitors: s.visitors, landings: s.landings, impacts: s.impacts, falling: s.falling, belt: s.belt, traces: s.traces, hud: s.hud}}));
};
const shot = async (page, name) => { if (shots) await page.screenshot({path: shots + '/' + name + '.png'}); };
const S = r => r.social || {};
const trace = (n, pid, msg, look, name = 'Lou', sys = 'Véga') => ({lt: 1, n, msg, planet: pid, planetName: 'Fixture', fromName: name, fromSys: sys, track: ['PlanèteDot', 'GuillaumDot', 'sc'], look, ts: Date.now()});
try {
  if (part('terre')){
    const {context, page, errors, warnings} = await open('advanced=1&world10=1&cosmic=1&cosmicStage=4');
    const P = await page.evaluate(() => window.__pdLot8.setup(11, 5));
    await page.evaluate(() => window.__pdLot8.zoom(.2));
    let r = await until(page, x => x.diveable && S(x).belt && S(x).belt.draws > 0, 'ceinture dessinée en orbite');
    assert.equal(r.glError, 0); assert.equal(S(r).belt.on, true);
    await page.waitForTimeout(600); await shot(page, '1-orbite-ceinture');
    ok('terre : ceinture en orbite', S(r).belt.rocks + ' roches, ' + S(r).belt.shown + ' visibles (les autres derrière le disque), ' + S(r).belt.draws + ' appel(s) de dessin, constellation ' + S(r).constellation.count + ' planète');
    await page.keyboard.press('Shift');
    await page.evaluate(() => window.__pdLot8.zoom(.1));
    r = await until(page, x => S(x).pads >= 8 && S(x).hud && S(x).hud.shown && x.pill && x.pill.includes(' on'), 'diorama : emplacements et pastille « Traces »');
    assert.equal(r.blur, 0, 'aucun flou d\'arrière-plan');
    ok('terre : diorama', S(r).pads + ' emplacements de capsule, pastille « ' + r.pill.split('|')[1].replace('Traces', 'Traces ') + ' »');
    // Trace reçue (forme d'une ligne de galaxy_transmissions) : capsule en vol puis posée, carte d'arrivée, visiteur.
    await page.evaluate(([pid, t]) => window.__pdLot8.inbox([t]), [P.id, trace('tr-lou', P.id, 'Ce drop à 13 s, incroyable', [3, 42])]);
    r = await until(page, x => S(x).flying > 0 && S(x).flightU >= .62, 'capsule en vol (fin de l\'entrée)', 60);
    await shot(page, '2-capsule-en-vol');
    const seen = S(r).seen, inWin = (x, y) => Math.abs(x) < .8 && y > -.62 && y < .62;
    assert.ok(inWin(seen[0], seen[1]), 'contact dans la fenêtre, au-dessus du HUD : ' + seen);
    r = await until(page, x => S(x).landings >= 1 && S(x).visitors >= 1 && x.card && x.card.includes(' on'), 'capsule posée, visiteur, carte d\'arrivée', 60);
    assert.match(r.cardText, /Lou · Véga/); assert.match(r.cardText, /Ce drop à 13 s/); assert.match(r.cardText, /♫ PlanèteDot — GuillaumDot/);
    await shot(page, '3-capsule-posee-carte');
    ok('terre : Voyageur de Piste', 'capsule posée (anneau de contact) au point ' + seen.slice(0, 2) + ' de la fenêtre, visiteur ' + S(r).visitors + ', carte « ' + r.cardText.slice(0, 60) + '… »');
    // Feuille : trace écrite (morceau simulé), invité → gardée sur l'appareil, sa capsule arrive.
    await page.evaluate(() => window.__pdLot8.track());
    await page.click('.pdSoPill');
    r = await until(page, x => x.sheet && x.sheet.includes(' on'), 'feuille ouverte', 10);
    await page.fill('.pdSoSheet textarea[maxlength]', 'Je repasse ce soir, garde-moi une place près du feu');
    await page.click('text=Envoyer une capsule');
    r = await until(page, x => x.notes.some(n => /Trace posée/.test(n)) && x.stored && x.stored.includes('garde-moi'), 'trace posée et gardée sur l\'appareil', 10);
    await shot(page, '4-feuille-traces');
    ok('terre : trace écrite', 'gardée sur cet appareil (pd.traces.v1), ' + S(r).traces + ' traces sur la planète');
    // Code-Planète : planète privée d'un autre système → rien ne sort ; publique → copie (repli manuel sans presse-papiers), relecture,
    // ajout refusé en invité.
    await page.click('text=Copier le code');
    await until(page, x => x.notes.some(n => /planète privée/.test(n)), 'Code-Planète refusé : planète privée', 10);
    await page.evaluate(() => window.__pdLot8.share());
    await page.click('text=Copier le code');
    r = await until(page, x => x.notes.some(n => /Code copié|Sélectionne le code/.test(n)), 'Code-Planète', 10);
    const code = await page.evaluate(() => { const b = [...document.querySelectorAll('.pdSoSheet textarea')].find(t => !t.maxLength || t.maxLength < 0 || t.maxLength > 140); return b && b.value; });
    const copied = code || await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    assert.match(copied, /^PD1\.[A-Za-z0-9_-]+\.[0-9a-f]{8}$/); assert.ok(copied.length < 4096, copied.length + ' caractères');
    await page.click('text=Coller un code');
    await page.fill('.pdSoSheet textarea:not([maxlength])', 'Regarde ma planète : ' + copied + ' !');
    await page.click('text=Lire le code');
    r = await until(page, x => x.notes.some(n => /Même graine, même monde/.test(n)), 'aperçu du Code-Planète', 10);
    await shot(page, '5-code-planete');
    const preview = r.notes.find(n => /Même graine/.test(n));
    await page.click('text=Ajouter à mon système');
    r = await until(page, x => x.notes.some(n => /Ouvre ton propre système/.test(n)), 'ajout refusé en invité', 10);
    ok('terre : Code-Planète', 'planète privée : refusé ; publique : ' + copied.length + ' caractères ; aperçu « ' + preview + ' » ; invité : ajout refusé proprement');
    await page.click('.pdSoX');
    r = await until(page, x => S(x).landings >= 2 && S(x).visitors >= 2, 'capsule de la trace écrite posée', 60);
    // Impact de météore (premier rendez-vous 10 à 28 s après l'arrivée au diorama).
    r = await until(page, x => S(x).falling || S(x).impacts >= 1, 'météore en chute', 240);
    if (S(r).falling){ r = await until(page, x => S(x).fallU >= .8 || S(x).impacts >= 1, 'météore en fin de chute', 30); await shot(page, '6-meteore-en-chute');
      r = await until(page, x => S(x).impacts >= 1, 'impact', 30); }
    await page.waitForTimeout(250); await shot(page, '7-impact-onde');
    assert.ok(inWin(S(r).seen[2], S(r).seen[3]), 'impact dans la fenêtre : ' + S(r).seen);
    ok('terre : impact', S(r).impacts + ' impact(s) au point ' + S(r).seen.slice(2) + ' de la fenêtre, onde de choc et sub-thump ; ' + S(r).landings + ' atterrissages, ' + S(r).visitors + ' visiteurs');
    await page.evaluate(() => window.__pdLot8.leave());
    r = await until(page, x => !(x.pill && x.pill.includes(' on')), 'planète quittée : HUD social caché', 30);
    assert.equal(r.glError, 0); assert.deepEqual(errors, [], 'erreurs de page');
    assert.deepEqual(warnings.filter(w => /cosmique|cosmic|social|ceinture|Ocular/i.test(w)), [], 'avertissements du pack');
    ok('terre : planète quittée', 'HUD social caché, constellation en veille, aucune erreur');
    await context.close();
  }
  if (part('gazeuse')){
    const {context, page, errors, warnings} = await open('advanced=1&world10=1&cosmic=1');
    const P = await page.evaluate(() => window.__pdLot8.setup(2, 7));
    await page.evaluate(() => window.__pdLot8.zoom(.2));
    let r = await until(page, x => x.diveable, 'gazeuse : plongée permise');
    await page.evaluate(z => window.__pdLot8.zoom(z), r.zoomMin);
    r = await until(page, x => S(x).pads === 12 && S(x).hud && S(x).hud.shown, 'gazeuse : 12 quais de la Citadelle');
    await page.evaluate(([pid, a, b, c]) => window.__pdLot8.inbox([a, b, c]), [P.id, trace('g1', P.id, 'Les anneaux vibrent', [6, 11], 'Ana', 'Lyra'),
      trace('g2', P.id, 'Quelle basse', [1, 22], 'Tom', 'Orion'), trace('g3', P.id, 'On revient demain', [4, 33], 'Zoé', 'Deneb')]);
    r = await until(page, x => S(x).flying >= 1 && S(x).flightU >= .62, 'gazeuse : capsules en vol', 60);
    await shot(page, '8-gazeuse-capsules-en-vol');
    r = await until(page, x => S(x).landings >= 3 && S(x).visitors >= 3, 'gazeuse : 3 capsules aux quais, 3 visiteurs sur la coursive', 60);
    await page.waitForTimeout(2500); await shot(page, '9-gazeuse-quais-coursive');
    ok('gazeuse : rafale', '3 capsules (1,6 s) accostées aux quais de la Citadelle d\'Anneau, ' + S(r).visitors + ' visiteurs sur la coursive, rien au sol');
    assert.equal(r.glError, 0); assert.deepEqual(errors, [], 'erreurs de page');
    assert.deepEqual(warnings.filter(w => /cosmique|cosmic|social|ceinture|Ocular/i.test(w)), [], 'avertissements du pack');
    await context.close();
  }
} finally {
  await browser.close();
}
