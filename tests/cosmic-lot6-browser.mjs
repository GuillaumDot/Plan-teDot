// Pack cosmique · LOT 6 · contrôle navigateur du Blitz 60 s (Chromium + WebGL2 logiciel ; ce n'est PAS un test iPhone).
// Prérequis : Playwright, et le dépôt servi en local :  python3 -m http.server 8080  puis  node tests/cosmic-lot6-browser.mjs [dossier-captures]
// La boucle d'images de l'appli reste en marche (le garde-fou du HUD sonde les images d'affichage). Vérifie dans la vraie appli :
//   1) Terre, stade 4 : bouton du Blitz à la vue 3/4 ; Blitz lancé (phase, HUD, Diorama Nord verrouillé, réactivité musicale à 30 %,
//      piles dessinées), aucun backdrop-filter dans le HUD ; pouce : aperçu sur une case, glissé hors grille puis relâché = rien,
//      relâché sur une case de déplacement = déplacement ; ✕ : sortie, habitants revenus ;
//   2) planète quittée pendant le Blitz (retour au système) : HUD caché par le garde-fou, sortie propre au retour ;
//   3) géante gazeuse : formation aérienne au-dessus des nuages (bouton, Blitz, aucune pile au sol) ;
//   4) aucune erreur de page, aucune erreur WebGL, aucun avertissement du pack.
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
const fixture = `window.__pdLot6={
  setup(type,seed){
    pdStopFrame();
    try{if(INTRO.on){INTRO.on=false;INTRO.gl=false;}const el=document.getElementById('pdIntro');if(el)el.remove();document.body.classList.remove('pdT');
      $('#hint').classList.add('hide');hudEl.style.opacity=0;const g=document.getElementById('authGate');if(g){g.hidden=true;g.classList.add('pdi');}pdBootStatus.style.opacity=0;}catch(_){}
    guestMode=true;remoteReady=false;authUser=null;ME=null;
    SYS=fixSys(defaultSystem());SYS.name='Fixture';SYS.user='Fixture';
    const p=makePlanet('Fixture',type,{seed,auto:false,ring:0,moons:0});
    SYS.planets=[p];SYS=fixSys(SYS);VIEW=SYS;readonly=true;
    enterSystem(SYS,true);land(p);
    running=true;last=performance.now();lastDraw=0;pdQueueFrame();   // boucle d'images de l'appli relancée
    return {type:p.type,seed:p.seed};
  },
  zoom(z){pz=z;return pz;},
  leave(){backToSystem();return mode;},
  back(){land(VIEW.planets[0]);return mode;},
  finger(type,x,y){const pad=document.querySelector('.pdBzPad');pad.dispatchEvent(new PointerEvent(type,{pointerId:7,clientX:x,clientY:y,bubbles:true,cancelable:true,isPrimary:true,pointerType:'touch'}));return true;},
  frames(n=1){return new Promise(r=>{let k=0;const f=()=>{if(++k>=n)r(true);else requestAnimationFrame(f);};requestAnimationFrame(f);});},
  info(){const s=PD10Host?PD10Host.stats:null,q=x=>document.querySelector(x),go=q('.pdBzGo'),root=q('.pdBz'),tip=q('.pdBzTip');
    const blur=root?[root,...root.querySelectorAll('*')].filter(e=>{const c=getComputedStyle(e);return (c.backdropFilter&&c.backdropFilter!=='none')||(c.webkitBackdropFilter&&c.webkitBackdropFilter!=='none');}).length:-1;
    return {state:pd10Status(),mode,pz,zoomMin:pdZoomMin(),diveable:!!(PD10Host&&PD10Host.diveable),cosmic:s?s.cosmic:null,glError:gl.getError(),blur,
      go:go?{cls:go.className,text:go.textContent}:null,hud:root?root.className:null,tip:tip?{cls:tip.className,text:tip.textContent}:null};}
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
  await page.waitForFunction(() => !!window.__pdLot6, null, {timeout: 90000});
  return {context, page, errors, warnings};
}
const info = page => page.evaluate(() => window.__pdLot6.info());
const until = async (page, fn, what, sec = 90) => {
  let r; const t0 = Date.now();
  while (Date.now() - t0 < sec * 1000){ r = await info(page); if (fn(r)) return r; await page.waitForTimeout(150); }
  assert.fail('délai dépassé : ' + what + ' ' + JSON.stringify({state: r.state, mode: r.mode, go: r.go, hud: r.hud, blitz: r.cosmic && r.cosmic.blitz, palier: r.cosmic && r.cosmic.palier}));
};
const shot = async (page, name) => { if (shots) await page.screenshot({path: shots + '/' + name + '.png'}); };
// Pouce posé en (x, y) le temps d'une image : texte de l'aperçu (vide : aucune case sous le doigt), puis doigt levé ou annulé.
async function probe(page, x, y) {
  await page.evaluate(([a, b]) => window.__pdLot6.finger('pointerdown', a, b), [x, y]);
  await page.evaluate(() => window.__pdLot6.frames(2));
  const r = await info(page);
  await page.evaluate(([a, b]) => window.__pdLot6.finger('pointercancel', a, b), [x, y]);
  return r.tip && r.tip.cls.includes('on') ? r.tip.text : '';
}
async function blitz(page, family, gas) {
  let r = await until(page, x => x.diveable, family + ' : plongée permise');
  await page.evaluate(z => window.__pdLot6.zoom(z), gas ? r.zoomMin : .1);
  r = await until(page, x => x.go && x.go.cls.includes('on'), family + ' : bouton du Blitz à la vue 3/4');
  const label = r.go.text, citizens = r.cosmic.instances;
  assert.ok(/Blitz 60 s|Tenir 60 s/.test(label), family + ' : libellé ' + label);
  await shot(page, family + '-offre');
  await page.click('.pdBzGo');
  r = await until(page, x => x.cosmic.blitz && x.cosmic.blitz.on && x.cosmic.blitz.phase === 2 && x.hud.includes('on'), family + ' : Blitz lancé');
  r = await until(page, x => x.cosmic.blitz.lock > .99, family + ' : Diorama Nord verrouillé');
  const B = r.cosmic.blitz;
  assert.ok(Math.abs(B.duck - .3) < .02, family + ' : réactivité musicale ' + B.duck);
  assert.ok(B.drawn >= 6 && B.units >= 3, family + ' : piles dessinées ' + JSON.stringify(B));
  assert.equal(r.blur, 0, family + ' : backdrop-filter dans le HUD'); assert.equal(r.go.cls.includes('on'), false, family + ' : bouton caché pendant le Blitz');
  assert.equal(r.cosmic.palier, 3, family + ' : vue 3/4'); assert.equal(r.cosmic.health, 0, family + ' : santé ' + r.cosmic.healthText);
  await shot(page, family + '-blitz');
  return {label, citizens, r};
}
try {
  if (part('terre')) {
    const {context, page, errors, warnings} = await open('advanced=1&world10=1&cosmic=1&cosmicStage=4');
    await page.evaluate(() => window.__pdLot6.setup(11, 7));
    await page.evaluate(() => window.__pdLot6.zoom(.2));
    const {label, citizens} = await blitz(page, 'terre', false);
    // Pouce : attendre une pile du village prête, puis chercher les cases sous une ligne verticale et une ligne horizontale.
    let r = await until(page, x => x.cosmic.blitz.active >= 0, 'pile du village prête');
    const hits = [];
    for (let y = 300; y <= 740; y += 14){ const t = await probe(page, 195, y); if (t) hits.push([195, y, t]); }
    assert.ok(hits.length >= 3, 'aucune case sous le pouce au centre de l\'écran');
    const mid = hits[hits.length >> 1][1];
    for (let x = 24; x <= 366; x += 18){ const t = await probe(page, x, mid); if (t) hits.push([x, mid, t]); }
    const move = hits.find(h => h[2].includes('Déplacement')), any = hits[0];
    assert.ok(move, 'aucune case de déplacement trouvée : ' + JSON.stringify(hits.map(h => h[2])));
    // Glissé hors grille (vers le ciel) puis relâché : rien ne se passe.
    r = await info(page); const m0 = r.cosmic.blitz.moves, i0 = r.cosmic.blitz.impacts;
    await page.evaluate(([a, b]) => window.__pdLot6.finger('pointerdown', a, b), [any[0], any[1]]);
    await page.evaluate(() => window.__pdLot6.frames(2));
    await page.evaluate(() => window.__pdLot6.finger('pointermove', 195, 120));
    await page.evaluate(() => window.__pdLot6.frames(2));
    r = await info(page); assert.ok(r.tip.text.includes('annule'), 'aperçu hors grille : ' + r.tip.text);
    await shot(page, 'terre-pouce-hors-grille');
    await page.evaluate(() => window.__pdLot6.finger('pointerup', 195, 120));
    await page.evaluate(() => window.__pdLot6.frames(2));
    r = await info(page); assert.equal(r.cosmic.blitz.moves, m0, 'déplacement joué hors grille'); assert.ok(r.cosmic.blitz.impacts >= i0);
    // Relâché sur une case de déplacement : la pile avance.
    r = await until(page, x => x.cosmic.blitz.active >= 0, 'pile du village prête (2)');
    await page.evaluate(([a, b]) => window.__pdLot6.finger('pointerdown', a, b), [move[0], move[1]]);
    await page.evaluate(() => window.__pdLot6.frames(2));
    r = await info(page); const preview = r.tip.text;
    await shot(page, 'terre-pouce-apercu');
    await page.evaluate(([a, b]) => window.__pdLot6.finger('pointerup', a, b), [move[0], move[1]]);
    r = await until(page, x => x.cosmic.blitz.moves > m0 || !preview.includes('Déplacement'), 'déplacement joué');
    if (preview.includes('Déplacement')) assert.ok(r.cosmic.blitz.moves > m0, 'déplacement non joué');
    ok('terre : Blitz « ' + label + ' »', hits.length + ' points sur des cases, aperçu « ' + preview.replace(/\n/g, ' / ') + ' », glissé hors grille = rien, ' + r.cosmic.blitz.moves + ' déplacements');
    // ✕ : sortie, habitants revenus.
    await page.click('.pdBzX');
    r = await until(page, x => !x.cosmic.blitz.on && !x.hud.includes('on'), 'sortie du Blitz');
    const back = x => x.cosmic.blitz.lock < .02 && !x.cosmic.blitz.on && x.cosmic.life && x.cosmic.life.drawn >= 3 && x.cosmic.instances === x.cosmic.statics + x.cosmic.life.drawn;
    r = await until(page, back, 'retour du village');
    ok('terre : ✕ quitte le Blitz', 'Diorama relâché, ' + r.cosmic.statics + ' statiques + ' + r.cosmic.life.drawn + ' habitants dessinés (' + citizens + ' instances avant le Blitz)');
    // Planète quittée pendant le Blitz : le garde-fou cache le HUD ; au retour, sortie propre.
    r = await until(page, x => x.go && x.go.cls.includes('on'), 'bouton proposé à nouveau');
    await page.click('.pdBzGo');
    r = await until(page, x => x.cosmic.blitz.on && x.hud.includes('on'), 'Blitz relancé');
    await page.evaluate(() => window.__pdLot6.leave());
    r = await until(page, x => !x.hud.includes('on') && !(x.go && x.go.cls.includes('on')), 'HUD caché hors de la planète', 30);
    await shot(page, 'terre-systeme');
    await page.evaluate(() => window.__pdLot6.back());
    await page.evaluate(() => window.__pdLot6.zoom(.1));
    r = await until(page, x => x.mode === 'planet' && x.cosmic && x.cosmic.blitz && !x.cosmic.blitz.on, 'sortie propre au retour sur la planète');
    ok('terre : planète quittée pendant le Blitz', 'HUD et bouton cachés hors de la planète, Blitz terminé au retour');
    assert.equal(r.glError, 0); assert.deepEqual(errors, [], 'erreurs de page');
    assert.deepEqual(warnings.filter(w => /cosmique|cosmic|Blitz/i.test(w)), [], 'avertissements du pack');
    await context.close();
  }
  if (part('gazeuse')) {
    const {context, page, errors, warnings} = await open('advanced=1&world10=1&cosmic=1');
    await page.evaluate(() => window.__pdLot6.setup(2, 7));
    await page.evaluate(() => window.__pdLot6.zoom(.2));
    const {label, r} = await blitz(page, 'gazeuse', true);
    assert.equal(r.cosmic.gas, true); assert.equal(r.cosmic.blitz.mode, 0, 'gazeuse : jamais « Tenir 60 s »');
    assert.ok(/Blitz 60 s/.test(label), 'gazeuse : libellé ' + label);
    ok('géante gazeuse : formation aérienne', r.cosmic.blitz.units + ' piles, ' + r.cosmic.blitz.drawn + ' figurines, Citadelle d\'Anneau au nord');
    assert.equal(r.glError, 0); assert.deepEqual(errors, [], 'erreurs de page');
    assert.deepEqual(warnings.filter(w => /cosmique|cosmic|Blitz/i.test(w)), [], 'avertissements du pack');
    await context.close();
  }
} finally { await browser.close(); }
