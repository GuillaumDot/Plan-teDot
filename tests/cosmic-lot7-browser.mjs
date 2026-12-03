// Pack cosmique · LOT 7 · contrôle navigateur de la musique à 4 signaux et de l'ambiance Ocular (Chromium + WebGL2 logiciel ;
// ce n'est PAS un test iPhone). Prérequis : Playwright, et le dépôt servi en local :  python3 -m http.server 8080
// puis  node tests/cosmic-lot7-browser.mjs [dossier-captures]
//   1) Terre, stade 4 : shaders du pack compilés avec cpAudB/M/A/Drop (état « ready », aucune erreur WebGL) ; touche → contexte audio
//      de l'appli déverrouillé ; plongée au diorama → ambiance Ocular en route dans le contexte de l'appli (jamais suspendu par elle),
//      bouton « Ambiance » visible ; bouton → coupé puis rétabli ; page cachée → arrêt, retour → reprise ; planète quittée → silence ;
//   2) géante gazeuse : flotte et ambiance sans sol, aucune erreur ;
//   3) rendu hors ligne (OfflineAudioContext, 8 s) du vrai moteur : niveau audible sans saturation, musique −6 dB, Blitz 30 %, away = silence.
import {createRequire} from 'node:module';
import {readFileSync, mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = process.env.PD_BASE || 'http://127.0.0.1:8080';
const shots = process.argv[2] || null;
if (shots) mkdirSync(shots, {recursive: true});
const raw = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const patch = (s, a, b) => { assert.ok(s.includes(a) && s.indexOf(a) === s.lastIndexOf(a), 'crochet de test absent ou ambigu : ' + a); return s.replace(a, b); };
const fixture = `window.__pdLot7={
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
    return {type:p.type,seed:p.seed};
  },
  zoom(z){pz=z;return pz;},
  leave(){backToSystem();return mode;},
  hide(h){Object.defineProperty(document,'hidden',{value:!!h,configurable:true});document.dispatchEvent(new Event('visibilitychange'));return document.hidden;},
  info(){const s=PD10Host?PD10Host.stats:null,b=document.querySelector('.pdOcBtn');
    return {state:pd10Status(),mode,pz,zoomMin:pdZoomMin(),diveable:!!(PD10Host&&PD10Host.diveable),glError:gl.getError(),
      cosmic:s&&s.cosmic?{palier:s.cosmic.palier,health:s.cosmic.health,gas:s.cosmic.gas,audio:s.cosmic.audio}:null,
      actx:actx?actx.state:null,suspends:window.__pdSuspends|0,pdaOk:!!(PDA&&PDA.S&&PDA.S.ok),btn:b?b.className:null,label:b?b.getAttribute('aria-label'):null};}
};
(()=>{const P=(window.AudioContext||window.webkitAudioContext).prototype,s=P.suspend;P.suspend=function(){window.__pdSuspends=(window.__pdSuspends|0)+1;return s.apply(this,arguments);};})();\n`;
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
  await page.waitForFunction(() => !!window.__pdLot7, null, {timeout: 90000});
  return {context, page, errors, warnings};
}
const info = page => page.evaluate(() => window.__pdLot7.info());
const until = async (page, fn, what, sec = 90) => {
  let r; const t0 = Date.now();
  while (Date.now() - t0 < sec * 1000){ r = await info(page); if (fn(r)) return r; await page.waitForTimeout(150); }
  assert.fail('délai dépassé : ' + what + ' ' + JSON.stringify({state: r.state, mode: r.mode, actx: r.actx, pda: r.pdaOk, btn: r.btn, audio: r.cosmic && r.cosmic.audio}));
};
const shot = async (page, name) => { if (shots) await page.screenshot({path: shots + '/' + name + '.png'}); };
const oc = r => r.cosmic && r.cosmic.audio ? r.cosmic.audio.ocular : null;
async function dive(page, family, gas) {
  let r = await until(page, x => x.diveable, family + ' : plongée permise');
  assert.equal(r.glError, 0, family + ' : erreur WebGL'); assert.equal(r.state, 'ready');
  await page.keyboard.press('Shift');   // geste : déverrouille le contexte audio de l'appli (PDA)
  r = await until(page, x => x.actx === 'running' && x.pdaOk, family + ' : contexte audio de l\'appli en marche');
  await page.evaluate(z => window.__pdLot7.zoom(z), gas ? r.zoomMin : .1);
  r = await until(page, x => oc(x) && oc(x).running, family + ' : ambiance Ocular en route');
  return r;
}
try {
  {
    const {context, page, errors, warnings} = await open('advanced=1&world10=1&cosmic=1&cosmicStage=4');
    await page.evaluate(() => window.__pdLot7.setup(11, 7));
    await page.evaluate(() => window.__pdLot7.zoom(.2));
    let r = await dive(page, 'terre', false);
    r = await until(page, x => x.btn && x.btn.includes('on'), 'bouton « Ambiance » au diorama');
    const o = oc(r), m = r.cosmic.audio.music;
    assert.equal(o.voices, 5); assert.equal(o.bufferBytes, 132300); assert.equal(o.muted, false);
    assert.ok(['paquet V10', 'aucune'].includes(m.source), 'source musicale sans morceau : ' + m.source);
    await page.waitForTimeout(1500);
    r = await info(page);
    const lv = oc(r).levels;
    assert.ok(lv[0] > 0 && lv[1] > 0 && lv[5] > 0, 'niveaux du diorama ' + lv);
    await shot(page, 'terre-diorama-ambiance');
    ok('terre : ambiance Ocular au diorama', 'contexte de l\'appli ' + r.actx + ', 5 voix 3D, tampon ' + o.bufferBytes + ' octets, niveaux ' + lv.join(' / ') + ', musique : ' + m.source);
    // Bouton « Ambiance » : coupe puis rétablit, sans toucher au contexte.
    await page.click('.pdOcBtn');
    r = await until(page, x => oc(x).muted && !oc(x).running && x.btn.includes(' m'), 'ambiance coupée');
    assert.match(r.label, /coupée/);
    await shot(page, 'terre-ambiance-coupee');
    await page.click('.pdOcBtn');
    r = await until(page, x => !oc(x).muted && oc(x).running, 'ambiance rétablie');
    ok('terre : bouton « Ambiance »', 'coupe (aria « ' + r.label + ' ») puis rétablit ; contexte ' + r.actx);
    // Page cachée : arrêt des sources ; retour : reprise (le contexte n'est jamais suspendu par le pack).
    const b0 = oc(r).builds;
    await page.evaluate(() => window.__pdLot7.hide(true));
    r = await until(page, x => !oc(x).running, 'page cachée : ambiance arrêtée', 10);
    await page.evaluate(() => window.__pdLot7.hide(false));
    r = await until(page, x => oc(x).running && oc(x).builds > b0, 'page revenue : ambiance reprise', 20);
    assert.equal(r.suspends, 0, 'contexte suspendu');
    ok('terre : page cachée puis revenue', 'arrêt puis reprise (' + oc(r).builds + ' départs), aucune suspension du contexte');
    // Planète quittée : silence et bouton caché.
    await page.evaluate(() => window.__pdLot7.leave());
    r = await until(page, x => !(oc(x) && oc(x).running) && !(x.btn && x.btn.includes('on')), 'planète quittée : silence', 30);
    ok('terre : planète quittée', 'ambiance arrêtée, bouton caché');
    assert.equal(r.glError, 0); assert.deepEqual(errors, [], 'erreurs de page');
    assert.deepEqual(warnings.filter(w => /cosmique|cosmic|Ocular|ambiance/i.test(w)), [], 'avertissements du pack');
    await context.close();
  }
  {
    const {context, page, errors, warnings} = await open('advanced=1&world10=1&cosmic=1');
    await page.evaluate(() => window.__pdLot7.setup(2, 7));
    await page.evaluate(() => window.__pdLot7.zoom(.2));
    const r = await dive(page, 'gazeuse', true);
    assert.equal(r.cosmic.gas, true); assert.equal(r.glError, 0);
    await page.waitForTimeout(1200);
    const lv = oc(await info(page)).levels;
    assert.ok(lv[0] > 0, 'souffle de la géante ' + lv); assert.equal(lv[8], 0, 'pas de pas sans sol');
    await shot(page, 'gazeuse-ambiance');
    ok('géante gazeuse : ambiance sans sol', 'niveaux ' + lv.join(' / '));
    assert.deepEqual(errors, [], 'erreurs de page');
    assert.deepEqual(warnings.filter(w => /cosmique|cosmic|Ocular|ambiance/i.test(w)), [], 'avertissements du pack');
    await context.close();
  }
  {
    // Rendu hors ligne du vrai moteur : 8 s à 44,1 kHz, le moteur avancé toutes les 1/15 s pendant le rendu.
    const {context, page, errors} = await open('advanced=1');
    const res = await page.evaluate(async () => {
      const {createOcularEngine, OC} = await import('/src/audio/ocular-audio-engine.mjs');
      const {createRateClock, tickRates} = await import('/assets/cosmic/world-v10/cosmic-contracts.mjs');
      const SR = 44100, SEC = 8, oc = new OfflineAudioContext(2, SR * SEC, SR);
      const ctx = new Proxy(oc, {get: (t, k) => k === 'state' ? 'running' : typeof t[k] === 'function' ? t[k].bind(t) : t[k]});
      const eng = createOcularEngine({getContext: () => ctx}), io = eng.io, clk = createRateClock();
      io[OC.ACTIVE] = 1; io[OC.LOCAL] = 1; io[OC.CITY] = 1; io[OC.WATER] = 1; io[OC.ENGINE] = 1; io[OC.DOCTRINE] = 4; io[OC.TIER] = 2;
      eng.pos.set([10, 0, -10, 3, 1, -8, 2, .5, -4, -3, .5, -5, .5, 0, -1]);
      const step = () => { eng.frame(tickRates(clk, 1 / 15)); for (let k = 0; k < 9; k++) eng.frame(1); };
      step();
      for (let i = 1; i < SEC * 15; i++){
        const t = i / 15;
        oc.suspend(t).then(() => {
          if (t >= 2 && t < 4) io[OC.MUSIC] = 1; else io[OC.MUSIC] = 0;
          io[OC.BLITZ] = t >= 4 && t < 6 ? .3 : 1;
          if (t < 6.5) step(); else eng.away();
          oc.resume();
        });
      }
      const buf = await oc.startRendering(), L = buf.getChannelData(0), Rc = buf.getChannelData(1);
      const rms = (a, b) => { let s = 0; for (let i = a * SR; i < b * SR; i++) s += (L[i] * L[i] + Rc[i] * Rc[i]) / 2; return Math.sqrt(s / ((b - a) * SR)); };
      let peak = 0; for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rc[i]));
      return {base: rms(1, 2), music: rms(3, 4), blitz: rms(5, 6), away: rms(7.6, 8), peak};
    });
    const db = v => 20 * Math.log10(v);
    assert.ok(res.peak < .9, 'saturation ' + res.peak);
    assert.ok(db(res.base) > -45 && db(res.base) < -10, 'niveau de l\'ambiance ' + db(res.base).toFixed(1) + ' dBFS');
    assert.ok(Math.abs(db(res.music / res.base) + 6) < 1.5, 'musique : ' + db(res.music / res.base).toFixed(2) + ' dB');
    assert.ok(Math.abs(res.blitz / res.base - .3) < .06, 'Blitz : ' + (res.blitz / res.base).toFixed(3));
    assert.ok(res.away < res.base * .01, 'away : ' + db(res.away / res.base).toFixed(1) + ' dB');
    ok('rendu hors ligne du moteur Ocular', 'ambiance ' + db(res.base).toFixed(1) + ' dBFS, crête ' + res.peak.toFixed(3) + ', musique ' + db(res.music / res.base).toFixed(2)
      + ' dB, Blitz × ' + (res.blitz / res.base).toFixed(2) + ', away ' + db(res.away / res.base).toFixed(0) + ' dB');
    assert.deepEqual(errors, [], 'erreurs de page');
    await context.close();
  }
} finally { await browser.close(); }
