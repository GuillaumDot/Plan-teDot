// Perf V10 · contrôle navigateur (Chromium + WebGL2 logiciel SwiftShader, viewport iPhone 390×844 ; ce n'est PAS un iPhone).
// Prérequis : Playwright (ou playwright-core + PD_CHROME=/chemin/chrome) et le dépôt servi en local :  python3 -m http.server 8080
// puis  node tests/perf-v10-browser.mjs
//   1) sans drapeau : aucun miroir d'état GL installé (V9 inchangée), 0 erreur ;
//   2) ?world10=1 puis ?world10=1&cosmic=1 (orbite, gros plan, plongée, vue système) : le miroir gl-state donne à chaque image
//      exactement ce que répond la carte (toutes les valeurs suivies), avant et après la passe V10 ; 0 erreur de page ni WebGL ;
//   3) pd10ViewInto (sans allocation) = viewOf (historique) ;
//   4) ?dpr=1 : netteté du canevas fixée à 1,0.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch (_){ pw = req('playwright-core'); }
const base = process.env.PD_BASE || 'http://127.0.0.1:8080';
const raw = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const patch = (s, a, b) => { assert.ok(s.includes(a) && s.indexOf(a) === s.lastIndexOf(a), 'crochet de test absent ou ambigu : ' + a); return s.replace(a, b); };
const fixture = `window.__pdPerf={
  bad:[],n:0,view:0,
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
    const F=window.__pdPerf,fs=frameSafe;frameSafe=function(t){fs(t);const S=gl.__pdState;if(S){F.n++;const b=S.verify();if(b.length&&F.bad.length<20)F.bad.push('fin d\\'image : '+b.join(','));}};
    return {type:p.type,seed:p.seed};
  },
  wrapHost(){ if(!PD10Host||PD10Host.__w)return !!PD10Host; const F=this; if(F.sv&&F.sv<1)F.small(F.sv);d=PD10Host.draw.bind(PD10Host);
    PD10Host.draw=function(a){const S=gl.__pdState;if(S){const b=S.verify();if(b.length&&F.bad.length<20)F.bad.push('avant V10 : '+b.join(','));}
      if(a&&a.planet&&curP&&F.view<200){const p=a.planet;for(let i=0;i<3;i++){const ax=[0,0,0];ax[i]=1;const v=viewOf(p,ax),o=[0,0,0];pd10ViewInto(p,i,o);for(let k=0;k<3;k++)if(Math.abs(v[k]-o[k])>1e-9&&F.bad.length<20)F.bad.push('viewOf '+i+k+' '+v[k]+' '+o[k]);}F.view++;}
      const r=d(a);if(S){const b=S.verify();if(b.length&&F.bad.length<20)F.bad.push('après V10 : '+b.join(','));}return r;};PD10Host.__w=true;return true; },
  small(v){v=v||.3;this.sv=v;if(v<1&&typeof PD10_GOV!=='undefined'&&PD10_GOV){PD10_GOV.forced=true;PD10_GOV.dpr=v;}scale=v;resize();return RS;},   // essais rapides : petite image, régulateur figé
  zoom(z){pz=z;return pz;},
  leave(){backToSystem();return mode;},
  info(){return {state:pd10Status(),mode,mirror:!!gl.__pdState,n:this.n,bad:this.bad.slice(),view:this.view,diveable:!!(PD10Host&&PD10Host.diveable),dive:PD10Host?PD10Host.dive:0,glError:gl.getError(),W,H,RS,DPR};}
};\n`;
const html = patch(raw, '/* ---------- ?perf=1 : a small live meter', fixture + '/* ---------- ?perf=1 : a small live meter');
const launch = {headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']};
if (process.env.PD_CHROME) launch.executablePath = process.env.PD_CHROME;
const browser = await pw.chromium.launch(launch);
async function open(query, fast = true){
  const context = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block'});
  await context.addInitScript(() => { try { localStorage.setItem('planetedot.quality', '2'); } catch (_){} });
  await context.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin !== base) return r.abort(); if (u.pathname === '/index.html') return r.fulfill({contentType: 'text/html; charset=utf-8', body: html}); return r.continue(); });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && /shader|GL_INVALID|WebGL|program|compile|repli/i.test(t) && !/preload/i.test(t)) errors.push(t.slice(0, 300)); });
  await page.goto(base + '/index.html' + query, {waitUntil: 'domcontentloaded', timeout: 120000});
  await page.waitForFunction(() => !!window.__pdPerf, null, {timeout: 120000});
  if (fast) await page.evaluate(() => window.__pdPerf.small());   // rendu logiciel : petite image pour aller vite (la logique est la même)
  return {context, page, errors};
}
const info = p => p.evaluate(() => window.__pdPerf.info());
const until = async (p, fn, what, sec = 240) => { let r; const t0 = Date.now(); while (Date.now() - t0 < sec * 1000){ r = await info(p); if (fn(r)) return r; await p.waitForTimeout(250); } assert.fail('délai : ' + what + ' ' + JSON.stringify(r)); };
const res = {};
try {
  { const {context, page, errors} = await open('');
    await page.evaluate(() => window.__pdPerf.setup(11, 5)); await page.waitForTimeout(3000); const r = await info(page);
    assert.equal(r.mirror, false, 'sans drapeau : aucun miroir GL'); assert.deepEqual(errors, []); assert.equal(r.glError, 0); res.v9 = {mirror: r.mirror}; await context.close(); }
  for (const q of ['?world10=1', '?world10=1&cosmic=1']){
    const {context, page, errors} = await open(q);
    await page.evaluate(() => window.__pdPerf.setup(11, 5));
    await until(page, r => r.state === 'ready' || r.state === 'fallback', 'V10 prêt'); await page.waitForFunction(() => window.__pdPerf.wrapHost(), null, {timeout: 60000});
    await page.waitForTimeout(3000); let r = await info(page); assert.equal(r.state, 'ready'); assert.ok(r.mirror, 'miroir installé');
    await page.evaluate(() => window.__pdPerf.zoom(.2)); await page.waitForTimeout(3000);
    if (q.includes('cosmic')){ await until(page, x => x.diveable, 'pack prêt'); await page.keyboard.press('Shift'); await page.evaluate(() => window.__pdPerf.zoom(.1)); await until(page, x => x.dive > .5, 'plongée', 120); await page.waitForTimeout(2000); }
    await page.evaluate(() => window.__pdPerf.leave()); await page.waitForTimeout(2500);
    r = await info(page);
    assert.deepEqual(r.bad, [], 'miroir GL = carte ' + q); assert.ok(r.n > 20, 'images vérifiées ' + r.n); assert.ok(r.view > 3, 'viewOf comparé'); assert.deepEqual(errors, [], 'erreurs ' + q); assert.equal(r.glError, 0);
    res[q] = {images: r.n, viewOf: r.view, mode: r.mode}; await context.close();
  }
  { const {context, page, errors} = await open('?world10=1&dpr=1', false);
    await page.evaluate(() => window.__pdPerf.setup(11, 5)); await page.waitForTimeout(2500); const r = await info(page);
    assert.ok(Math.abs(r.RS - 1) < .01, '?dpr=1 : netteté 1,0 (' + r.RS + ')'); assert.deepEqual(errors, []); res.dpr1 = {RS: r.RS, W: r.W, H: r.H}; await context.close(); }
  console.log(JSON.stringify(res)); console.log('perf-v10-browser : OK');
} finally { await browser.close(); }
