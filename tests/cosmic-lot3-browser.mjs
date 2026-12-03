// Pack cosmique · LOT 3, LOT 4 et LOT 5 · contrôle navigateur (Chromium + WebGL2 logiciel ; ce n'est PAS un test iPhone).
// Prérequis : Playwright, et le dépôt servi en local :  python3 -m http.server 8080  puis  node tests/cosmic-lot3-browser.mjs [dossier-captures]
// Vérifie, dans la vraie appli (index.html instrumenté seulement dans ce navigateur de test) :
//   1) les 6 mondes à surface (earth, aquatic, rock, volcanic, ice, spectralMetallic) : plongée jusqu'au sol, village du stade 4
//      (bloc statique : bâtiments, véhicule du monde, héros des strates, micro-props ; les emplacements sur un terrain interdit sont retirés ;
//      LOT 5 : bloc des habitants dessinés, foyers d'au moins 3 habitants, 6 villes → strates), bâtiments du monde, santé OK, GPU sous le budget ;
//   2) croissance d'un stade (?cosmicStage=demo) : le village gagne ses emplacements et la croissance se termine en 1,8 s ;
//   3) géante gazeuse : Citadelle d'Anneau, flotte et Amiral d'Anneau au-dessus des nuages, plongée arrêtée à la vue 3/4, rien au sol (verrou gazeuse :
//      les 5 foyers vivent sur la coursive et le pont de la navette-foyer) ;
//   4) aucune erreur de page, aucune erreur WebGL, aucun avertissement du pack.
import {createRequire} from 'node:module';
import {readFileSync, mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = process.env.PD_BASE || 'http://127.0.0.1:8080';
const shots = process.argv[2] || null;
// PD_ONLY=mondes|croissance|gazeuse : une seule partie (relance rapide après une correction).
const only = process.env.PD_ONLY || '', part = name => !only || only === name;
if (shots) mkdirSync(shots, {recursive: true});
const raw = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const patch = (s, a, b) => { assert.ok(s.includes(a) && s.indexOf(a) === s.lastIndexOf(a), 'crochet de test absent ou ambigu : ' + a); return s.replace(a, b); };
const fixture = `window.__pdLot3={
  setup(type,seed){
    pdStopFrame();
    // Banc de test seulement : on retire l'ouverture vidéo, l'accueil et la page de connexion pour voir la planète.
    try{if(INTRO.on){INTRO.on=false;INTRO.gl=false;}const el=document.getElementById('pdIntro');if(el)el.remove();document.body.classList.remove('pdT');
      $('#hint').classList.add('hide');hudEl.style.opacity=0;const g=document.getElementById('authGate');if(g){g.hidden=true;g.classList.add('pdi');}pdBootStatus.style.opacity=0;}catch(_){}
    guestMode=true;remoteReady=false;authUser=null;ME=null;
    SYS=fixSys(defaultSystem());SYS.name='Fixture';SYS.user='Fixture';
    const p=makePlanet('Fixture',type,{seed,auto:false,ring:0,moons:0});
    SYS.planets=[p];SYS=fixSys(SYS);VIEW=SYS;readonly=true;
    enterSystem(SYS,true);land(p);pdStopFrame();
    return {type:p.type,seed:p.seed,version:p.generatorVersion??null};
  },
  tick(n=1){for(let i=0;i<n;i++)frame(performance.now(),true);return this.info();},
  zoom(z){pz=z;return pz;},
  spin(a){const p=VIEW.planets[0];p._ang=(p._ang||0)+a;},
  // Touche au centre de la planète (même chemin qu'un doigt : tap → tapPlanet) ; renvoie si la touche a été prise par la planète.
  tapCenter(){const hit=curP?tapPlanet(curP.x,curP.y):null;tap(curP?curP.x:W/2,curP?curP.y:H/2);return {hit,mode};},
  info(){const s=PD10Host?PD10Host.stats:null;return {state:pd10Status(),mode,pz,zoomMin:pdZoomMin(),diveable:!!(PD10Host&&PD10Host.diveable),cosmic:s?s.cosmic:null,draws:s?s.draws:0,gpu:s?s.gpuBytes:0,tier:TIER,glError:gl.getError()};}
};\n`;
const html = patch(raw, '/* ---------- ?perf=1 : a small live meter', fixture + '/* ---------- ?perf=1 : a small live meter');
const browser = await chromium.launch({headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']});
const ok = (name, detail = '') => console.log('✓ ' + name + (detail ? ' — ' + detail : ''));
// Palier forcé comme le réglage « Qualité d'affichage » de l'appli (1 = Équilibrée, celui de l'iPhone de Guillaume au LOT 1) :
// le moteur logiciel de Chromium serait sinon classé palier 0, où le pack ne dessine rien.
async function open(query, tier = 1) {
  const context = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 1, serviceWorkers: 'block'});
  await context.addInitScript(t => { try { localStorage.setItem('planetedot.quality', String(t)); } catch (_){ /* rien */ } }, tier);
  const requested = [];
  await context.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== base) return route.abort();
    requested.push(u.pathname);
    if (u.pathname === '/index.html') return route.fulfill({contentType: 'text/html; charset=utf-8', body: html});
    return route.continue();
  });
  const page = await context.newPage(), errors = [], warnings = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') warnings.push(m.text()); });
  await page.goto(base + '/index.html?' + query, {waitUntil: 'domcontentloaded', timeout: 90000});
  await page.waitForFunction(() => !!window.__pdLot3, null, {timeout: 90000});
  return {context, page, errors, warnings, requested};
}
const until = async (page, fn, arg, tries = 200, wait = 60) => {
  let r;
  for (let i = 0; i < tries; i++){ r = await page.evaluate(() => window.__pdLot3.tick()); if (fn(r, arg)) return r; await page.waitForTimeout(wait); }
  return r;
};
const shot = async (page, name) => { if (shots) await page.screenshot({path: shots + '/' + name + '.png'}); };
try {
  // 1) Les 6 mondes à surface, stade 4 (citadelle). Types de l'appli : 11 Terre, 1 Océanique, 10 Rocheuse, 4 Volcanique, 3 Glacée, 6 Spectrale.
  const WORLDS = [[11, 'earth', 7], [1, 'aquatic', 5], [10, 'rock', 9], [4, 'volcanic', 3], [3, 'ice', 11], [6, 'spectralMetallic', 4]];
  for (const [type, family, seed] of part('mondes') ? WORLDS : []){
    const {context, page, errors, warnings} = await open('advanced=1&world10=1&cosmic=1&cosmicStage=4');
    await page.evaluate(([t, s]) => window.__pdLot3.setup(t, s), [type, seed]);
    await page.evaluate(() => window.__pdLot3.zoom(.2));
    let r = await until(page, x => x.diveable || (x.cosmic && x.cosmic.state === 'error'), null, 400, 80);
    assert.ok(r.cosmic && r.cosmic.state === 'ready', family + ' : couche prête ' + JSON.stringify(r.cosmic));
    assert.equal(r.diveable, true, family + ' : plongée permise');
    await page.evaluate(() => window.__pdLot3.zoom(.1));
    for (let i = 0; i < 50; i++) r = await page.evaluate(() => window.__pdLot3.tick());
    await shot(page, family + '-P3');
    await page.evaluate(() => window.__pdLot3.zoom(.08));
    for (let i = 0; i < 50; i++) r = await page.evaluate(() => window.__pdLot3.tick());
    await shot(page, family + '-P4');
    assert.equal(r.cosmic.palier, 4, family + ' : ras du sol');
    // Bloc statique du stade 4 (ceux qui tomberaient à l'eau ou sur la lave sont retirés), puis les habitants dessinés (LOT 5).
    const L = r.cosmic.life;
    assert.equal(r.cosmic.stage, 4, family + ' : stade 4'); assert.ok(r.cosmic.statics >= 8 && r.cosmic.statics <= 60, family + ' : bloc statique ' + r.cosmic.statics);
    assert.ok(L && L.drawn >= 3 && r.cosmic.instances === r.cosmic.statics + L.drawn && r.cosmic.instances <= 256, family + ' : habitants dessinés ' + JSON.stringify(L));
    assert.ok(L.homes >= 1 && L.residents >= 3 * L.homes && L.population <= 500, family + ' : zéro maison vide ' + L.residents + ' habitants, ' + L.homes + ' foyers');
    assert.equal(L.cities, 6, family + ' : stade 4 = 6 villes'); assert.ok(L.strata >= 1, family + ' : héros de strate ' + L.strata);
    assert.equal(r.cosmic.models, 55, family + ' : 55 maquettes dans le tampon commun'); assert.ok(r.cosmic.drawnModels >= 4, family + ' : maquettes dessinées ' + r.cosmic.drawnModels);
    assert.equal(r.cosmic.health, 0, family + ' : santé ' + r.cosmic.healthText);
    assert.ok(r.cosmic.bytes > 0 && r.cosmic.bytes < 1048576, family + ' : GPU du pack ' + r.cosmic.bytes + ' o (budget palier 1 : 1 Mio)');
    assert.equal(r.glError, 0); assert.deepEqual(errors, [], family + ' : erreurs de page');
    assert.deepEqual(warnings.filter(w => /cosmique|cosmic/i.test(w)), [], family + ' : avertissements du pack');
    ok(family + ' : plongée, stade 4 : ' + r.cosmic.statics + ' statiques + ' + L.drawn + ' habitants dessinés (' + L.residents + ' dans ' + L.homes + ' foyers, strate ' + L.strata + ' : ' + L.heroes.filter(Boolean).join(', ') + '), santé OK',
      r.cosmic.draws + ' appels, ' + r.cosmic.drawnTriangles + ' triangles dessinés, ' + (r.cosmic.bytes / 1048576).toFixed(2) + ' Mio');
    await context.close();
  }
  // 2) Croissance : ?cosmicStage=demo fait grandir le village d'un stade toutes les 7 s quand on est au sol.
  if (part('croissance')) {
    const {context, page, errors} = await open('advanced=1&world10=1&cosmic=1&cosmicStage=demo');
    await page.evaluate(() => window.__pdLot3.setup(11, 7));
    await page.evaluate(() => window.__pdLot3.zoom(.2));
    let r = await until(page, x => x.diveable, null, 400, 80);
    await page.evaluate(() => window.__pdLot3.zoom(.1));
    r = await until(page, x => x.cosmic && x.cosmic.statics > 0, null, 200, 30);
    const first = {stage: r.cosmic.stage, n: r.cosmic.statics};
    r = await until(page, x => x.cosmic.stage !== first.stage, null, 600, 30);
    assert.equal(r.cosmic.stage, first.stage % 4 + 1, 'stade suivant'); assert.ok(r.cosmic.statics > first.n, 'nouveaux emplacements');
    assert.equal(r.cosmic.growing, true, 'croissance en cours');
    await shot(page, 'croissance-debut');
    const t0 = Date.now();
    r = await until(page, x => !x.cosmic.growing, null, 400, 20);
    const sec = (Date.now() - t0) / 1000;
    await shot(page, 'croissance-fin');
    assert.equal(r.cosmic.growing, false); assert.equal(r.cosmic.health, 0, 'santé ' + r.cosmic.healthText);
    assert.equal(r.glError, 0); assert.deepEqual(errors, []);
    ok('croissance d\'un stade', 'stade ' + first.stage + ' → ' + r.cosmic.stage + ', ' + first.n + ' → ' + r.cosmic.statics + ' instances statiques, ~' + sec.toFixed(1) + ' s (horloge du banc)');
    await context.close();
  }
  // 3) Géante gazeuse : la Citadelle d'Anneau flotte au-dessus des nuages ; la plongée s'arrête à la vue 3/4 (aucun sol).
  if (part('gazeuse')) {
    const {context, page, errors, warnings} = await open('advanced=1&world10=1&cosmic=1');
    await page.evaluate(() => window.__pdLot3.setup(2, 7));
    await page.evaluate(() => window.__pdLot3.zoom(.2));
    let r = await until(page, x => x.diveable || (x.cosmic && x.cosmic.state === 'error'), null, 400, 80);
    assert.equal(r.diveable, true, 'gazeuse : plongée permise (citadelle présente) ' + JSON.stringify(r.cosmic));
    assert.ok(r.zoomMin > .11 && r.zoomMin < .12, 'gazeuse : plancher du zoom à la vue 3/4 ' + r.zoomMin);
    // Le pincement s'arrête au plancher (clamp de l'appli) ; un zoom sous le plancher serait ramené à 0,2 par l'appli.
    await page.evaluate(z => window.__pdLot3.zoom(z), r.zoomMin);
    for (let i = 0; i < 60; i++) r = await page.evaluate(() => window.__pdLot3.tick());
    await shot(page, 'gas-P3');
    assert.equal(r.cosmic.gas, true); assert.equal(r.cosmic.fleet, true); assert.equal(r.cosmic.palier, 3, 'gazeuse : vue 3/4 au plus');
    assert.ok(r.cosmic.dive <= .6001, 'plongée plafonnée ' + r.cosmic.dive); assert.equal(r.cosmic.statics, 6, 'citadelle, flotte et amiral');
    const L = r.cosmic.life;   // verrou gazeuse : 4 foyers de coursive + la navette-foyer, aucun au sol
    assert.ok(L && L.homes === 5 && L.residents >= 15 && L.drawn >= 3 && r.cosmic.instances === 6 + L.drawn, 'gazeuse : habitants de la flotte ' + JSON.stringify(L));
    assert.deepEqual(L.heroes, ['amiral-anneau', null, null], 'gazeuse : l\'Amiral d\'Anneau seul');
    assert.equal(r.cosmic.stage, 0); assert.equal(r.cosmic.health, 0, 'santé ' + r.cosmic.healthText);
    assert.equal(r.glError, 0); assert.deepEqual(errors, []); assert.deepEqual(warnings.filter(w => /cosmique|cosmic/i.test(w)), []);
    ok('géante gazeuse : Citadelle d\'Anneau, flotte et amiral au-dessus des nuages, vue 3/4 au plus, rien au sol', L.residents + ' habitants sur la coursive et la navette-foyer, ' + r.cosmic.draws + ' appels, ' + r.cosmic.drawnTriangles + ' triangles dessinés');
    await context.close();
  }
} finally { await browser.close(); }
