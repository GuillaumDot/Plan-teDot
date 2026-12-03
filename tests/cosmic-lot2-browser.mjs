// Pack cosmique · LOT 2 · contrôle navigateur (Chromium + WebGL2 logiciel ; ce n'est PAS un test iPhone).
// Prérequis : Playwright, et le dépôt servi en local :  python3 -m http.server 8080  puis  node tests/cosmic-lot2-browser.mjs [dossier-captures]
// Vérifie, dans la vraie appli (index.html instrumenté seulement dans ce navigateur de test) :
//   1) sans ?cosmic=1 : aucun fichier du pack chargé, zoom planète plafonné à 0,2 comme la V10.0.7 ;
//   2) avec ?world10=1&cosmic=1 sur une planète earth : programmes compilés sans erreur, plongée P1 → P4 continue,
//      tranche du stade 1 (maison, véhicule, props du LOT 5 ; la famille du LOT 2 devient le premier foyer de la démographie,
//      au moins 3 habitants dessinés), santé OK, GPU du pack sous le budget du palier, jour et nuit ;
//   3) sur une géante gazeuse : aucun village au sol, jamais de ras du sol (LOT 3 : seule la Citadelle d'Anneau, en vol) ;
//   4) aucune erreur de page, aucune erreur WebGL.
import {createRequire} from 'node:module';
import {readFileSync, mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = process.env.PD_BASE || 'http://127.0.0.1:8080';
const shots = process.argv[2] || null;
if (shots) mkdirSync(shots, {recursive: true});
const raw = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const patch = (s, a, b) => { assert.ok(s.includes(a) && s.indexOf(a) === s.lastIndexOf(a), 'crochet de test absent ou ambigu : ' + a); return s.replace(a, b); };
const fixture = `window.__pdLot2={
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
  await page.waitForFunction(() => !!window.__pdLot2, null, {timeout: 90000});
  return {context, page, errors, warnings, requested};
}
const until = async (page, fn, arg, tries = 200, wait = 60) => {
  let r;
  for (let i = 0; i < tries; i++){ r = await page.evaluate(() => window.__pdLot2.tick()); if (fn(r, arg)) return r; await page.waitForTimeout(wait); }
  return r;
};
const shot = async (page, name) => { if (shots) await page.screenshot({path: shots + '/' + name + '.png'}); };
try {
  // 1) Sans le drapeau : la V10.0.7 telle quelle.
  {
    const {context, page, errors, requested} = await open('advanced=1&world10=1');
    await page.evaluate(() => window.__pdLot2.setup(11, 7));
    const r = await until(page, x => x.state === 'ready' && x.draws >= 0 && x.cosmic === null && x.mode === 'planet');
    assert.equal(r.state, 'ready'); assert.equal(r.cosmic, null); assert.equal(r.diveable, false);
    await page.evaluate(() => window.__pdLot2.zoom(.05));
    const z = await page.evaluate(() => window.__pdLot2.tick(2));
    assert.equal(z.pz, .2, 'sans drapeau, le zoom planète reste plafonné à 0,2');
    assert.equal(z.zoomMin, .2);
    assert.ok(!requested.some(p => /cosmic-(layer|ground|instances|meshes|dive|pack-gpu|mesh-worker|models-worker|world-models|village)|mega-vbo-factory|src\/vbo\//.test(p)), 'aucun fichier du pack sans ?cosmic=1');
    const t0 = await page.evaluate(() => window.__pdLot2.tapCenter());
    assert.equal(t0.hit, true, 'sans drapeau, une touche sur la planète est prise comme avant'); assert.equal(t0.mode, 'planet');
    assert.equal(z.glError, 0); assert.deepEqual(errors, []);
    await shot(page, '0-sans-drapeau');
    ok('sans ?cosmic=1 : rien de nouveau chargé, zoom plafonné à 0,2 (V10.0.7)');
    await context.close();
  }
  // 2) Avec le drapeau, planète earth.
  {
    const {context, page, errors, warnings, requested} = await open('advanced=1&world10=1&cosmic=1&diagnostics=1&cosmicStage=1');   // stade 1 = la tranche du LOT 2
    await page.evaluate(() => window.__pdLot2.setup(11, 7));
    await page.evaluate(() => window.__pdLot2.zoom(.2));
    let r = await until(page, x => x.diveable || (x.cosmic && x.cosmic.state === 'error'), null, 400, 80);
    assert.ok(r.cosmic, 'couche cosmique créée'); assert.equal(r.cosmic.state, 'ready', 'couche prête : ' + JSON.stringify(r.cosmic));
    assert.deepEqual(r.cosmic.errors, []); assert.equal(r.diveable, true); assert.equal(r.zoomMin, .08);
    assert.ok(requested.some(p => /cosmic-layer\.mjs/.test(p)));
    const t1 = await page.evaluate(() => window.__pdLot2.tapCenter());
    assert.equal(t1.hit, true, 'avec drapeau, en orbite, la touche reste celle de l\'appli');
    await shot(page, '1-P1-orbite');
    ok('earth : couche prête, programmes compilés sans erreur', 'palier appli ' + r.tier);
    const stages = [];
    for (const [z, name] of [[.16, '2-P2-approche'], [.12, '3-P2-descente'], [.1, '4-P3-vue-3-4'], [.08, '5-P4-ras-du-sol']]){
      await page.evaluate(z => window.__pdLot2.zoom(z), z);
      r = await until(page, x => x.cosmic && Math.abs(x.cosmic.dive - (z <= .08 ? 1 : 0)) >= 0 && x.cosmic.dive > 0, null, 5, 30);
      for (let i = 0; i < 40; i++) r = await page.evaluate(() => window.__pdLot2.tick());
      stages.push({z, dive: r.cosmic.dive, palier: r.cosmic.palier, draws: r.cosmic.draws, inst: r.cosmic.instances});
      await shot(page, name);
    }
    console.log('  plongée :', JSON.stringify(stages));
    assert.ok(stages.every((s, i) => i === 0 || s.dive > stages[i - 1].dive), 'plongée croissante');
    assert.equal(stages.at(-1).palier, 4); assert.ok(stages.at(-1).dive > .95);
    const L = r.cosmic.life;   // LOT 5 : bloc statique (maison, véhicule, props) puis habitants dessinés, foyer de 3 habitants au moins
    assert.ok(r.cosmic.statics >= 2 && r.cosmic.statics <= 10, 'bloc statique du stade 1 : ' + r.cosmic.statics);
    assert.ok(L && L.drawn >= 3 && L.residents >= 3 * L.homes && r.cosmic.instances === r.cosmic.statics + L.drawn, 'habitants ' + JSON.stringify(L));
    assert.ok(r.cosmic.draws >= 4, 'sol, maquettes, ciel : ' + r.cosmic.draws);
    const t2 = await page.evaluate(() => window.__pdLot2.tapCenter());
    assert.equal(t2.hit, false, 'au ras du sol, une touche ne choisit pas une zone de la vue orbitale'); assert.equal(t2.mode, 'planet');
    assert.deepEqual(errors, [], 'touche en plongée sans erreur');
    const ui = await page.evaluate(() => ({dive: document.body.classList.contains('pdDive'), rail: getComputedStyle(document.getElementById('rail')).opacity}));
    assert.equal(ui.dive, true, 'cartes de la planète masquées au ras du sol');
    assert.equal(r.cosmic.health, 0, 'santé : ' + r.cosmic.healthText);
    const budget = [0, 1, 2, 3][Math.max(0, Math.min(3, r.cosmic && r.tier === 2 ? 2 : r.tier))] * 1048576;
    assert.ok(r.cosmic.bytes > 0 && r.cosmic.bytes < 1048576, 'GPU du pack ' + r.cosmic.bytes + ' o (budget palier 1 : 1 Mio)');
    ok('plongée P1 → P4 continue, ' + r.cosmic.statics + ' statiques + ' + L.drawn + ' habitants, santé OK', (r.cosmic.bytes / 1048576).toFixed(2) + ' Mio, ' + r.cosmic.triangles + ' triangles, budget ' + budget / 1048576 + ' Mio');
    // Nuit : la planète tourne d'un demi-tour, le site passe du côté nuit (la caméra suit la surface).
    await page.evaluate(() => window.__pdLot2.spin(Math.PI));
    for (let i = 0; i < 20; i++) r = await page.evaluate(() => window.__pdLot2.tick());
    await shot(page, '6-P4-nuit');
    await page.evaluate(() => window.__pdLot2.zoom(.1));
    for (let i = 0; i < 60; i++) r = await page.evaluate(() => window.__pdLot2.tick());
    await shot(page, '7-P3-nuit');
    // Remontée : retour à l'orbite, la caméra de l'appli n'a pas bougé.
    await page.evaluate(() => window.__pdLot2.zoom(.2));
    for (let i = 0; i < 80; i++) r = await page.evaluate(() => window.__pdLot2.tick());
    assert.ok(r.cosmic.dive < .01, 'remontée complète : ' + r.cosmic.dive);
    assert.equal(await page.evaluate(() => document.body.classList.contains('pdDive')), false, 'cartes revenues en orbite');
    await shot(page, '8-retour-orbite');
    assert.equal(r.glError, 0); assert.deepEqual(errors, []);
    const cosmicWarn = warnings.filter(w => /cosmique|cosmic/i.test(w));
    assert.deepEqual(cosmicWarn, [], 'avertissements du pack');
    ok('nuit, remontée à l\'orbite, aucune erreur de page ni WebGL');
    await context.close();
  }
  // 3) Géante gazeuse : pas de sol, donc aucun village ni ras du sol (le LOT 3 y ajoute la Citadelle d'Anneau, en vol, vue 3/4 au plus).
  {
    const {context, page, errors} = await open('advanced=1&world10=1&cosmic=1');
    await page.evaluate(() => window.__pdLot2.setup(2, 7));
    await page.evaluate(() => window.__pdLot2.zoom(.2));
    let r = await until(page, x => x.state === 'ready', null, 200, 60);
    for (let i = 0; i < 30; i++) r = await page.evaluate(() => window.__pdLot2.tick());
    await page.evaluate(() => window.__pdLot2.zoom(.08));
    r = await page.evaluate(() => window.__pdLot2.tick(3));
    assert.ok(r.pz >= .1154 - 1e-3, 'pas de ras du sol ' + r.pz); assert.ok(!r.cosmic || (r.cosmic.stage === 0 && r.cosmic.statics <= 8 && r.cosmic.palier <= 3), JSON.stringify(r.cosmic));
    assert.equal(r.glError, 0); assert.deepEqual(errors, []);
    await shot(page, '9-gazeuse');
    ok('géante gazeuse : aucun village au sol, pas de ras du sol (verrou gazeuse)');
    await context.close();
  }
} finally { await browser.close(); }
