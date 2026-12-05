// Phase 5 · son écran verrouillé iOS et MediaSession (validés par Guillaume le 03/12/2026) : node --test tests/phase5-lockscreen.test.mjs
// a) radio en <audio> natif (plus de createMediaElementSource) ; b) fondu auFade sur une horloge, volume final posé tout de suite page cachée ;
// c) lecteur de secours : commandes de l'écran verrouillé ; métadonnées « Dot » / « Planète Dot » et pochette alien dans les deux lecteurs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const between = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i + a.length); assert.ok(i >= 0 && j > i, a); return html.slice(i, j); };
test('a) radio : sortie en <audio> natif, aucun createMediaElementSource ni routage Web Audio de la radio', () => {
  assert.doesNotMatch(html, /createMediaElementSource\(/);
  assert.match(html, /function radioFX\(\)\{ return null; \}/);
  const sp = between('function radioSpatial(dt){', '\nlet radioT');
  assert.doesNotMatch(sp, /actx|\.connect\(|setTargetAtTime/); assert.match(sp, /ra\.volume = v/);
  assert.match(between('async function toggleRadio(auto){', 'function stopRadio'), /ra\.play\(\)/);
});
// auFade extrait d'index.html et exécuté avec un faux lecteur, une fausse horloge et une fausse page.
function fadeKit(hidden) {
  let now = 0; const timers = new Map(); let id = 0;
  const env = {au: {volume: 1}, document: {hidden}, performance: {now: () => now},
    setInterval: (f, ms) => { timers.set(++id, {f, ms}); return id; }, clearInterval: i => { timers.delete(i); },
    requestAnimationFrame: () => { throw new Error('rAF interdit dans auFade'); }, clamp: (x, a, b) => Math.min(b, Math.max(a, x))};
  const src = between('let auFadeTimer = 0;', '\nau.addEventListener(\'timeupdate\'');
  const make = new Function(...Object.keys(env), 'let auFadeGeneration = 0;\n' + src + '\nreturn {auFade, timers: () => auFadeTimer};');
  const kit = make(...Object.values(env));
  const run = ms => { for (let t = 0; t < ms; t += 40){ now += 40; for (const {f} of [...timers.values()]) f(); } };
  return {env, kit, timers, run};
}
test('b) auFade : minuteur basé sur le temps (pas de rAF), courbe douce, interruptible ; page cachée : volume final tout de suite, jamais bloqué à 0,15', () => {
  const v = fadeKit(false);
  v.kit.auFade(.15, 1); assert.equal(v.timers.size, 1, 'un setInterval'); assert.equal([...v.timers.values()][0].ms, 40);
  v.run(500); assert.ok(v.env.au.volume < 1 && v.env.au.volume > .15, 'à mi-chemin : ' + v.env.au.volume);
  v.run(600); assert.equal(v.env.au.volume, .15); assert.equal(v.timers.size, 0, 'minuteur arrêté à la fin');
  v.kit.auFade(1, .9); v.run(200); v.kit.auFade(.5, .3); assert.equal(v.timers.size, 1, 'un nouveau fondu remplace l\'ancien'); v.run(400); assert.equal(v.env.au.volume, .5);
  // Écran verrouillé pendant un fondu : la tique suivante pose la valeur finale.
  v.kit.auFade(1, 2); v.run(200); v.env.document.hidden = true; v.run(40); assert.equal(v.env.au.volume, 1); assert.equal(v.timers.size, 0);
  // Page cachée dès le départ (fin de morceau écran verrouillé, puis morceau suivant) : aucun minuteur, valeurs finales tout de suite.
  const h = fadeKit(true); h.kit.auFade(.15, 1.4); assert.equal(h.env.au.volume, .15); assert.equal(h.timers.size, 0);
  h.env.au.volume = .15; h.kit.auFade(1, .9); assert.equal(h.env.au.volume, 1, 'jamais bloqué à 0,15'); assert.equal(h.timers.size, 0);
  assert.doesNotMatch(between('function auFade(', '\nau.addEventListener'), /requestAnimationFrame/);
});
test('c) lecteur de secours : play, pause, suivant, précédent, position ; état de lecture ; mêmes métadonnées que l\'appli', () => {
  const lite = between('function pdLite(why, err){', '\n// main() stopped');
  for (const a of ['play', 'pause', 'nexttrack', 'previoustrack', 'seekto']) assert.match(lite, new RegExp("act\\('" + a + "'"), a);
  assert.match(lite, /ms\.playbackState = 'playing'/); assert.match(lite, /ms\.setPositionState\(/);
  assert.match(lite, /new MediaMetadata\(\{title: ALB\[cur\]\[0\], artist: pdMsArtist\(ALB\[cur\]\[1\]\), album: PD_MS_ALBUM, artwork: PD_MS_ART\}\)/); assert.match(lite, /addEventListener\('pd-ms-art', liteMeta\)/);
  assert.match(lite, /A\.src = 'audio\/' \+ \(i \+ 1\) \+ '\.mp3'/, 'chemin direct des fichiers de l\'album (aucune préparation asynchrone)');
  // Appli : load() → fetchBlob (repli sur l'URL directe) ou ensureBlob (synthèse), puis msMeta().
  const load = between('function load(){', '\n/* V6.2');
  assert.match(load, /ensureBlob\(t\)\.then\(ok => \{ if \(ok && Q\[qi\] === t\.id\) load\(\); \}\)/); assert.match(load, /\.catch\(\(\) => \{ if \(TRACKS\.get\(Q\[qi\]\) !== t\) return; au\.src = t\.url;/); assert.match(load, /msMeta\(\); \}$/);
});
test('MediaSession : artiste « Dot », album « Planète Dot », titre inchangé, pochette alien 96 à 512 px (PNG < 80 Ko) dans les deux lecteurs', async () => {
  assert.match(html, /const PD_MS_ARTIST = 'Dot', PD_MS_ALBUM = 'Planète Dot';/);
  assert.match(html, /import\('\.\/assets\/mediasession\/cover-art\.mjs\?v=10\.2\.0'\)/); assert.match(html, /out\.push\(\{src, sizes: n \+ 'x' \+ n, type: 'image\/png'\}\)/);
  const pdMsArtist = new Function('PD_MS_ARTIST', 'return ' + between('const pdMsArtist = ', ';   //').slice('const pdMsArtist = '.length))('Dot');
  assert.equal(pdMsArtist('GuillaumDot'), 'Dot'); assert.equal(pdMsArtist('GuillaumDot ft. Solver Inn'), 'Dot ft. Solver Inn'); assert.equal(pdMsArtist(''), 'Dot');
  const meta = between('function msMeta(){', '\n/* the playing planet');
  assert.match(meta, /new MediaMetadata\(\{title: t\.title, artist, album, artwork: PD_MS_ART\}\)/);
  assert.match(meta, /pdMsArtLoad\(\); const artist = alb \? pdMsArtist\(t\.artist\)/); assert.match(html, /addEventListener\('pd-ms-art', \(\) => msMeta\(\)\);/); assert.match(meta, /album = alb \? PD_MS_ALBUM/);
  assert.equal((html.match(/new MediaMetadata\(/g) || []).length, 2, 'deux lecteurs seulement');
  assert.doesNotMatch(html, /album: 'PlanèteDot'\}?\s*,\s*artwork/);
  const {COVERS} = await import('../assets/mediasession/cover-art.mjs');
  assert.deepEqual(COVERS.map(c => c[0]), [96, 128, 192, 256, 384, 512]);
  for (const [n, u] of COVERS){
    const b = Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'); assert.ok(u.startsWith('data:image/png;base64,'));
    assert.deepEqual([...b.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'PNG'); assert.equal(b.readUInt32BE(16), n); assert.equal(b.readUInt32BE(20), n);
    assert.ok(b.length < 80 * 1024, n + ' px : ' + b.length + ' o');
  }

});
test('verrou OLED : aucun backdrop-filter: blur dans index.html (V9 comprise) ; #1e8bf1 seulement en trait de 2 px du HUD à une main', () => {
  assert.doesNotMatch(html, /backdrop-filter\s*:\s*blur/i);
  assert.doesNotMatch(html, /#1e8bf1/i);
  const hud = readFileSync(new URL('../src/ui/thumb-hud.mjs', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.deepEqual(hud.match(/[^;{]*#1e8bf1[^;}]*/g).map(s => s.trim().replace(/^.*\{/, '')), ['outline:2px solid #1e8bf1', 'box-shadow:0 0 0 2px #1e8bf1']);
});
