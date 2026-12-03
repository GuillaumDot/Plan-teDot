// Pack cosmique · LOT 7 (Claude, 03/12/2026) : moteur d'ambiance « Ocular Surround » (Web Audio 3D), Phase 4.
// Extension de l'atmosphère de l'appli : même AudioContext (un seul contexte pour tout le son sauf la musique, fourni par getContext),
// sortie dans le master de l'appli (limiteur commun) quand l'hôte le donne (output, uiOutput : nœuds ou fonctions qui les rendent). La musique reste sur <audio> : ce moteur ne la lit pas,
// ne la règle pas et ne suspend jamais le contexte. Page cachée : gain à 0, puis arrêt de ses sources (rien ne tourne écran
// verrouillé) ; elles renaissent au retour, à la prochaine image de la planète.
// Synthèse procédurale : un seul tampon de bruit (1,5 s à 22 050 Hz : 129 Kio < 180 Kio), oscillateurs et filtres ; aucun fichier.
// Lits sans position : souffle cosmique grave (orbite P1–P2), vent, pluie, givre. Voix spatialisées (5 sur 10 permises ; PannerNode
// HRTF dès le palier 1, equalpower au palier 0) : vagues, murmure de ville, moteurs, forge, pas (P4). Effets ponctuels : sub-thump
// du Blitz et micro-clics de 10 ms (sons d'interface de l'appli quand l'hôte donne son bus).
// Mix : orbite = souffle grave, diorama P3–P4 = vie locale. Musique en cours : −6 dB (linearRampToValueAtTime), retour en pause.
// Blitz : ambiance et bruitages à 30 %. Coupure « Ambiance » indépendante du lecteur (setMuted, toggle, createAmbienceToggle).
// Aucune allocation par image : état préalloué ; niveaux en tourniquet (une couche par image), positions à 15 Hz, musique, volume et
// garde-fou à 2 Hz ; Web Audio n'est appelé que sur changement.
export const NOISE_RATE = 22050, NOISE_SEC = 1.5, NOISE_BYTES = Math.ceil(NOISE_RATE * NOISE_SEC) * 4, AUDIO_BUDGET_BYTES = 180 * 1024;
export const MUSIC_DUCK_DB = -6, MUSIC_DUCK = Math.pow(10, MUSIC_DUCK_DB / 20), BLITZ_AMBIENCE = .30, MAX_SPATIAL = 10;
export const MUTE_KEY = 'pd.ocular.mute';
// Entrées de l'image (io, Float64Array) écrites par l'hôte : actif, poids orbite / diorama / ras du sol, Blitz (1 → 0,3), musique,
// nuit, pluie, givre, eau proche, ville, moteurs, forges, marcheurs, vent, volume (préférence de l'appli), sons d'interface, doctrine, palier.
export const OC = Object.freeze({ACTIVE: 0, ORBIT: 1, LOCAL: 2, GROUND: 3, BLITZ: 4, MUSIC: 5, NIGHT: 6, RAIN: 7, FROST: 8, WATER: 9, CITY: 10,
  ENGINE: 11, FORGE: 12, STEPS: 13, WIND: 14, VOLUME: 15, UI: 16, DOCTRINE: 17, TIER: 18});
// Voix spatialisées : position dans le repère de l'écoute (x droite, y haut, −z devant ; unité u, un adulte), écrites dans pos.
export const VOICE = Object.freeze({WATER: 0, CITY: 1, ENGINE: 2, FORGE: 3, STEPS: 4});
// Distance (u) sous laquelle une voix sonne à plein : l'œil reste à ~10 u du sol en P4 (8,5 u sous 83°) et à ~30 u du foyer en P3.
const VOICES = 5, REF = Float64Array.of(24, 20, 12, 14, 10);
// Lit sonore par doctrine (ordre DOCTRINES de cosmic-contracts.mjs) : souffle, vent, couleur du vent (Hz), eau, ville, moteurs, forge,
// pas, givre cristallin, fondamentale du souffle (Hz).
export const BEDS = Object.freeze([
  Float32Array.of(.5, .55, 520, .45, .35, .15, .25, .6, 0, 49),       // PAIX_NATURE
  Float32Array.of(.7, .35, 900, .2, .3, .2, .35, .5, .45, 58.3),      // ARCANIQUE_SPECTRALE
  Float32Array.of(.45, .5, 600, .9, .35, .25, .2, .5, 0, 43.7),       // OCEANIQUE
  Float32Array.of(.55, .75, 1100, .3, .25, .2, .2, .55, .7, 51.9),    // GLACIAIRE
  Float32Array.of(.5, .5, 560, .4, .55, .35, .5, .6, 0, 46.2),        // TEMPEREE_ROYAUME
  Float32Array.of(.9, .6, 380, 0, .2, .6, 0, 0, 0, 36.7),             // GAZEUSE_ANNEAUX (flotte : pas de sol)
  Float32Array.of(.55, .6, 700, .15, .4, .5, .7, .5, 0, 41.2)]);      // ROCHEUSE_FERRAILLE
const SPACE = 0, WIND = 1, WIND_HZ = 2, WATER = 3, CITY = 4, ENGINE = 5, FORGE = 6, STEPS = 7, SHIMMER = 8, DRONE_HZ = 9;
// Niveaux des couches (index de lv) et temps du moteur (index de T).
const LV_SPACE = 0, LV_WIND = 1, LV_RAIN = 2, LV_FROST = 3, LV_WATER = 4, LV_CITY = 5, LV_ENGINE = 6, LV_FORGE = 7, LV_STEPS = 8, LAYERS = 9;
const T_STEP = 0, T_FORGE = 1, T_DUCK0 = 2, T_DUCK1 = 3, T_DUCKA = 4, T_DUCKB = 5, T_MUSIC = 6, T_BLITZ = 7, T_VOL = 8, T_SIDE = 9;
const clamp01 = v => v > 0 ? (v < 1 ? v : 1) : 0;
// Bruit blanc déterministe (graine fixe, pas de tirage du navigateur : même son d'une session à l'autre).
export function fillNoise(data, seed = 0x0c0a1a) {
  let a = seed | 0;
  for (let i = 0; i < data.length; i++){ a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; data[i] = ((t ^ t >>> 14) >>> 0) / 2147483648 - 1; }
  return data;
}
export function createOcularEngine({getContext = () => null, output = null, uiOutput = null, doc = null, storage = null} = {}) {
  const io = new Float64Array(20), pos = new Float32Array(VOICES * 3), lastPos = new Float32Array(VOICES * 3), dist = new Float64Array(VOICES);
  const lv = new Float64Array(LAYERS), T = new Float64Array(12), rng = new Uint32Array(1);
  let g = null, old = null, noise = null, muted = false, hidden = !!doc?.hidden, builds = 0, steps = 0, strikes = 0, slot = 0, docNow = 0;
  rng[0] = 0x51ed;
  io[OC.BLITZ] = 1; io[OC.VOLUME] = 1; io[OC.UI] = 1; io[OC.TIER] = 1;
  try { muted = storage?.getItem(MUTE_KEY) === '1'; } catch (_){ muted = false; }
  const rand = () => { const a = rng[0] = rng[0] + 0x6D2B79F5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const ctxNow = () => { try { return getContext() || null; } catch (_){ return null; } };
  const node = (o, c) => { let n = null; try { n = typeof o === 'function' ? o() : o; } catch (_){ n = null; } return n && n.context === c ? n : null; };
  function ensureNoise(c) {
    if (!noise){ noise = c.createBuffer(1, Math.ceil(NOISE_RATE * NOISE_SEC), NOISE_RATE); fillNoise(noise.getChannelData(0)); }
    return noise;
  }
  // Graphe complet : couches → Blitz (× 0,3) → musique (−6 dB) → master (volume, coupure, page visible) → garde-fou → sortie.
  function build(c) {
    if (old){ try { old.alive.disconnect(); } catch (_){ /* déjà détaché */ } old = null; }
    ensureNoise(c);
    const now = c.currentTime, src = [], pans = [];
    const G = v => { const n = c.createGain(); n.gain.value = v; return n; };
    const F = (type, f, q) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    const N = rate => { const n = c.createBufferSource(); n.buffer = noise; n.loop = true; n.playbackRate.value = rate; src.push(n); return n; };
    const O = (type, f) => { const n = c.createOscillator(); n.type = type; n.frequency.value = f; src.push(n); return n; };
    const L = (f, depth, param) => { const d = G(depth); O('sine', f).connect(d); d.connect(param); };
    const P = () => {
      const p = c.createPanner(); p.panningModel = io[OC.TIER] >= 1 ? 'HRTF' : 'equalpower'; p.distanceModel = 'linear';
      p.refDistance = 1; p.maxDistance = 10000; p.rolloffFactor = 0; p.coneInnerAngle = 360; pans.push(p); return p;
    };
    const chain = (...n) => { for (let i = 0; i + 1 < n.length; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
    const out = node(output, c) || c.destination, alive = G(1), master = G(0), duck = G(io[OC.MUSIC] > 0 ? MUSIC_DUCK : 1), blitz = G(io[OC.BLITZ]);
    chain(blitz, duck, master, alive, out);
    const bed = BEDS[Math.max(0, Math.min(6, io[OC.DOCTRINE] | 0))], lvl = [];
    for (let k = 0; k < LAYERS; k++){ lvl.push(G(0)); lv[k] = 0; }
    // Souffle cosmique grave : bruit très filtré, fondamentale et quinte, respiration lente.
    const breath = G(.7); L(.05, .3, breath.gain);
    const drone = O('sine', bed[DRONE_HZ]), fifth = O('sine', bed[DRONE_HZ] * 1.498), dg = G(.22), fg = G(.1);
    const over = O('sine', bed[DRONE_HZ] * 4), og = G(.035);   // harmonique douce : le souffle reste perceptible sur un haut-parleur de téléphone
    chain(N(.37), F('lowpass', 300, .5), breath); chain(drone, dg, breath); chain(fifth, fg, breath); chain(over, og, breath); chain(breath, lvl[LV_SPACE], blitz);
    // Vent : bande qui glisse, rafales lentes, largeur stéréo mouvante.
    const wf = F('bandpass', bed[WIND_HZ], .7), gust = G(.65); L(.07, bed[WIND_HZ] * .45, wf.frequency); L(.11, .35, gust.gain);
    const sp = c.createStereoPanner ? c.createStereoPanner() : null;
    chain(N(.71), wf, gust, lvl[LV_WIND]); if (sp){ L(.03, .6, sp.pan); chain(lvl[LV_WIND], sp, blitz); } else lvl[LV_WIND].connect(blitz);
    chain(N(1), F('highpass', 2600, .4), F('lowpass', 9000, .3), lvl[LV_RAIN], blitz);                             // pluie
    const trem = G(.6); L(4.7, .4, trem.gain); chain(N(1.13), F('bandpass', 6800, 2.5), trem, lvl[LV_FROST], blitz);  // givre
    const swell = G(.55); L(.09, .45, swell.gain); chain(N(.53), F('lowpass', 650, .3), swell, lvl[LV_WATER], P(), blitz);   // vagues
    const hum = G(.6); L(.23, .3, hum.gain); chain(N(.89), F('bandpass', 380, .8), hum, lvl[LV_CITY], P(), blitz);   // ville
    const e1 = O('sawtooth', 46), e2 = O('sawtooth', 69.3), ef = F('lowpass', 300, 1.2); L(.4, 15, e1.detune);
    e1.connect(ef); e2.connect(ef); chain(ef, lvl[LV_ENGINE], P(), blitz);                                          // moteurs
    const ring = F('bandpass', 2300, 9), envF = G(0), body = O('sine', 196), envB = G(0), fp = P();                  // forge
    chain(N(1.31), ring, envF, lvl[LV_FORGE]); chain(body, envB, lvl[LV_FORGE]); chain(lvl[LV_FORGE], fp, blitz);
    const sf = F('bandpass', 950, 1.4), envS = G(0); chain(N(1.21), sf, envS, lvl[LV_STEPS], P(), blitz);          // pas
    for (const s of src){ try { s.start(now + .02, s.buffer ? rand() * NOISE_SEC : 0); } catch (_){ s.start(now + .02); } }
    master.gain.setTargetAtTime(0, now, .01);
    g = {c, src, pans, alive, master, duck, blitz, lvl, wf, drone, fifth, over, ring, envF, body, envB, sf, envS};
    T[T_MUSIC] = io[OC.MUSIC] > 0 ? 1 : 0; T[T_DUCKA] = T[T_DUCKB] = io[OC.MUSIC] > 0 ? MUSIC_DUCK : 1; T[T_DUCK0] = T[T_DUCK1] = now;
    T[T_BLITZ] = io[OC.BLITZ]; T[T_VOL] = -1; docNow = Math.max(0, Math.min(6, io[OC.DOCTRINE] | 0)); slot = 0; T[T_STEP] = T[T_FORGE] = now + .3;
    lastPos.fill(1e9); builds++;
  }
  // Fondu puis arrêt des sources (aucune suspension du contexte) ; le graphe éteint est détaché au prochain départ.
  function halt(fast) {
    if (!g) return;
    if (old){ try { old.alive.disconnect(); } catch (_){ /* rien */ } }
    const c = g.c, now = c.currentTime;
    try { g.master.gain.cancelScheduledValues(now); g.master.gain.setTargetAtTime(0, now, fast ? .04 : .18); for (const s of g.src) s.stop(now + (fast ? .3 : 1)); } catch (_){ /* contexte fermé */ }
    old = g; g = null;
  }
  // Musique : rampe linéaire depuis la valeur du moment (calculée ici : aucune lecture de AudioParam.value).
  function duckTo(target, now, sec) {
    const a = T[T_DUCKA], b = T[T_DUCKB], t0 = T[T_DUCK0], t1 = T[T_DUCK1];
    const cur = now >= t1 ? b : now <= t0 ? a : a + (b - a) * (now - t0) / (t1 - t0), p = g.duck.gain;
    p.cancelScheduledValues(now); p.setValueAtTime(cur, now); p.linearRampToValueAtTime(target, now + sec);
    T[T_DUCKA] = cur; T[T_DUCKB] = target; T[T_DUCK0] = now; T[T_DUCK1] = now + sec;
  }
  // Une image : à 2 Hz doctrine, musique, volume et garde-fou ; puis une couche en tourniquet (≈ 6,7 Hz chacune à 60 i/s). Appelée à
  // chaque image, la fonction est compilée par le JIT : aucun nombre mis en boîte (une fonction à 2 Hz resterait interprétée).
  function mix(c, mask) {
    if (mask & 4){
      const now = c.currentTime, doc = Math.max(0, Math.min(6, io[OC.DOCTRINE] | 0));
      if (doc !== docNow){ docNow = doc; const bed = BEDS[doc]; g.wf.frequency.setTargetAtTime(bed[WIND_HZ], now, .8); g.drone.frequency.setTargetAtTime(bed[DRONE_HZ], now, .8);
        g.fifth.frequency.setTargetAtTime(bed[DRONE_HZ] * 1.498, now, .8); g.over.frequency.setTargetAtTime(bed[DRONE_HZ] * 4, now, .8); }
      const music = io[OC.MUSIC] > 0 ? 1 : 0;
      if (music !== T[T_MUSIC]){ T[T_MUSIC] = music; duckTo(music ? MUSIC_DUCK : 1, now, music ? .6 : 1.2); }
      const vol = clamp01(io[OC.VOLUME]) * .9;
      if (Math.abs(vol - T[T_VOL]) > .005){ T[T_VOL] = vol; g.master.gain.setTargetAtTime(vol, now, .3); }
      // Garde-fou : si l'hôte cesse d'appeler (sans away ni page cachée), le son s'éteint seul en 1,7 s, sans minuteur.
      const a = g.alive.gain; a.cancelScheduledValues(now); a.setTargetAtTime(1, now, .05); a.setValueAtTime(1, now + 1.2); a.linearRampToValueAtTime(0, now + 1.7);
    }
    const k = slot; slot = k + 1 < LAYERS ? k + 1 : 0;
    const bed = BEDS[docNow], local = clamp01(io[OC.LOCAL]);
    let v = 0;
    switch (k){
      case LV_SPACE: v = bed[SPACE] * (.25 + .75 * clamp01(io[OC.ORBIT])) * (1 - .6 * local) * .3; break;
      case LV_WIND: v = bed[WIND] * (.3 + .7 * local) * (1 + .5 * clamp01(io[OC.WIND])) * .2; break;
      case LV_RAIN: v = clamp01(io[OC.RAIN]) * (.2 + .8 * local) * .16; break;
      case LV_FROST: v = Math.max(clamp01(io[OC.FROST]), bed[SHIMMER] * .6) * (.2 + .8 * local) * .07; break;
      case LV_WATER: v = bed[WATER] * clamp01(io[OC.WATER]) * (.15 + .85 * local) * .3; break;
      case LV_CITY: v = bed[CITY] * clamp01(io[OC.CITY]) * local * (1 - .5 * clamp01(io[OC.NIGHT])) * .22; break;
      case LV_ENGINE: v = bed[ENGINE] * clamp01(io[OC.ENGINE]) * local * .18; break;
      case LV_FORGE: v = bed[FORGE] * clamp01(io[OC.FORGE]) * local * .35; break;
      default: v = bed[STEPS] * clamp01(io[OC.STEPS]) * clamp01(io[OC.GROUND]) * .4;
    }
    if (k >= LV_WATER){ const d = dist[k - LV_WATER], r = REF[k - LV_WATER]; if (d > r) v *= r / d; }   // voix : atténuation au-delà de REF
    if (Math.abs(v - lv[k]) > .002){ lv[k] = v; g.lvl[k].gain.setTargetAtTime(v, c.currentTime, .35); }
  }
  // Enveloppe d'un coup (pas, enclume) : les coups sont programmés dans l'ordre, sans chevauchement ; rien à annuler.
  function hit(p, t, peak, attack, decay) { p.setTargetAtTime(peak, t, attack / 3); p.setTargetAtTime(0, t + attack, decay / 3); }
  function heroic(c) {    // 15 Hz : Blitz, positions des voix, pas et forge programmés à l'heure du contexte
    const now = c.currentTime, b = io[OC.BLITZ] > BLITZ_AMBIENCE ? (io[OC.BLITZ] < 1 ? io[OC.BLITZ] : 1) : BLITZ_AMBIENCE;
    if (Math.abs(b - T[T_BLITZ]) > .01){ T[T_BLITZ] = b; g.blitz.gain.setTargetAtTime(b, now, .06); }
    for (let v = 0; v < VOICES; v++){
      const o = v * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2];
      dist[v] = Math.sqrt(x * x + y * y + z * z);
      if (Math.abs(x - lastPos[o]) + Math.abs(y - lastPos[o + 1]) + Math.abs(z - lastPos[o + 2]) < .03 * (1 + dist[v]) || lv[LV_WATER + v] < 1e-4) continue;
      lastPos[o] = x; lastPos[o + 1] = y; lastPos[o + 2] = z;
      const p = g.pans[v];
      if (p.positionX){ p.positionX.setTargetAtTime(x, now, .05); p.positionY.setTargetAtTime(y, now, .05); p.positionZ.setTargetAtTime(z, now, .05); }
      else p.setPosition(x, y, z);
    }
    if (lv[LV_STEPS] > 1e-4){
      if (T[T_STEP] < now - .1) T[T_STEP] = now + .05;
      while (T[T_STEP] < now + .1){
        const t = T[T_STEP]; T[T_SIDE] = 1 - T[T_SIDE];
        g.sf.frequency.setValueAtTime(800 + 400 * rand() + 120 * T[T_SIDE], t); hit(g.envS.gain, t, .7 + .3 * rand(), .004, .08);
        T[T_STEP] = t + (.56 - .16 * clamp01(io[OC.STEPS])) * (.85 + .3 * rand()); steps++;
      }
    }
    if (lv[LV_FORGE] > 1e-4){
      if (T[T_FORGE] < now - .1) T[T_FORGE] = now + .05;
      while (T[T_FORGE] < now + .1){
        const t = T[T_FORGE];
        g.ring.frequency.setValueAtTime(2000 + 600 * rand(), t); hit(g.envF.gain, t, .9, .002, .5); hit(g.envB.gain, t, .5, .003, .25);
        T[T_FORGE] = t + (rand() < .3 ? .2 : .85 + .85 * rand()); strikes++;   // parfois un double coup sur l'enclume
      }
    }
  }
  function onVisibility() {
    hidden = !!doc?.hidden;
    if (hidden) halt(true);   // gain à 0 puis arrêt : le contexte n'est jamais suspendu ici (la musique ne passe pas par lui)
  }
  doc?.addEventListener?.('visibilitychange', onVisibility);
  // Effets ponctuels (créés au moment de l'événement, jamais à chaque image) : vers le bus d'interface de l'appli s'il existe.
  function fxReady() { const c = ctxNow(); return c && c.state === 'running' && !hidden && io[OC.UI] > 0 ? c : null; }
  const R = {
    io, pos,
    // Une image ; mask = cadences de tickRates (1 image, 2 = 15 Hz, 4 = 2 Hz, 8 = 0,2 Hz).
    frame(mask) {
      const want = io[OC.ACTIVE] > 0 && !muted && !hidden && io[OC.VOLUME] > 0;
      if (!want){ if (g) halt(false); return; }
      const c = ctxNow();
      if (!c || c.state !== 'running'){ if (g && c && c.state === 'closed'){ g = null; } return; }
      if (g && g.c !== c) halt(true);
      if (!g){ build(c); mask = 15; }
      if (mask & 2) heroic(c);
      mix(c, mask);
    },
    away() { if (g) halt(false); },
    // LOT 8 : pan (−1 gauche … 1 droite) pour l'atterrissage d'une capsule ou un impact hors de l'axe de l'écoute (panoramique d'un seul événement).
    thump(strength = 1, pan = 0) {
      const c = fxReady(); if (!c) return false;
      const t = c.currentTime + .005, k = .4 + .6 * clamp01(strength), bus = node(uiOutput, c) || node(output, c) || c.destination;
      const sp = Number.isFinite(pan) && Math.abs(pan) > .05 && c.createStereoPanner ? c.createStereoPanner() : null, out = sp || bus;
      if (sp){ sp.pan.value = Math.max(-1, Math.min(1, pan)); sp.connect(bus); }
      const o = c.createOscillator(), og = c.createGain(), n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain();
      o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(36, t + .26);
      og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(.55 * k, t + .006); og.gain.setTargetAtTime(0, t + .006, .09);
      n.buffer = ensureNoise(c); nf.type = 'lowpass'; nf.frequency.value = 1400;
      ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(.22 * k, t + .003); ng.gain.setTargetAtTime(0, t + .003, .025);
      o.connect(og); og.connect(out); n.connect(nf); nf.connect(ng); ng.connect(out);
      o.start(t); o.stop(t + .7); n.start(t, rand()); n.stop(t + .25);
      return true;
    },
    // Micro-clic de 10 ms (kind 0 : visée, 1 : pouvoir) : là où la vibration n'existe pas (iPhone).
    click(kind = 0) {
      const c = fxReady(); if (!c) return false;
      const t = c.currentTime + .003, o = c.createOscillator(), gg = c.createGain();
      o.type = 'triangle'; o.frequency.value = kind ? 3400 : 2600;
      gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(kind ? .05 : .04, t + .0015); gg.gain.exponentialRampToValueAtTime(.0005, t + .011);
      o.connect(gg); gg.connect(node(uiOutput, c) || node(output, c) || c.destination); o.start(t); o.stop(t + .03);
      return true;
    },
    setMuted(m) { muted = !!m; try { storage?.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (_){ /* stockage refusé */ } if (muted) halt(false); return muted; },
    toggle() { return R.setMuted(!muted); },
    get muted() { return muted; },
    get running() { return !!g; },
    get bytes() { return noise ? noise.length * 4 : 0; },
    get voices() { return g ? g.pans.length : 0; },
    get stats() { return {running: !!g, muted, hidden, builds, steps, strikes, voices: g ? g.pans.length : 0, sources: g ? g.src.length : 0, bufferBytes: R.bytes,
      levels: Array.from(lv, v => Math.round(v * 1000) / 1000), duck: T[T_DUCKB], blitz: T[T_BLITZ]}; },
    dispose() { halt(true); if (old){ try { old.alive.disconnect(); } catch (_){ /* rien */ } old = null; } doc?.removeEventListener?.('visibilitychange', onVisibility); }
  };
  return R;
}
// Bouton « Ambiance » prêt à brancher : rond fumé (sans flou d'arrière-plan), en bas à gauche, au-dessus du lecteur ; n'agit que sur
// l'ambiance du diorama, jamais sur la musique. show(v) sans allocation (classe changée seulement quand l'état change).
const TOGGLE_CSS = `.pdOc{position:fixed;inset:0;z-index:5;pointer-events:none}
.pdOcBtn{position:fixed;left:14px;bottom:calc(92px + env(safe-area-inset-bottom,0px));width:44px;height:44px;border-radius:22px;padding:0;display:none;
align-items:center;justify-content:center;pointer-events:auto;background:rgba(14,18,24,.78);border:1px solid rgba(255,255,255,.14);color:rgba(234,238,244,.92);
-webkit-tap-highlight-color:transparent;touch-action:manipulation;box-shadow:none}
.pdOcBtn.on{display:flex}.pdOcBtn svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.pdOcBtn .x{display:none}.pdOcBtn.m .x{display:inline}.pdOcBtn.m .w{display:none}.pdOcBtn.m{color:rgba(234,238,244,.55)}`;
export function createAmbienceToggle(doc, engine, onTap) {
  if (!doc?.body) return null;
  if (!doc.getElementById('pdOcCss')){ const s = doc.createElement('style'); s.id = 'pdOcCss'; s.textContent = TOGGLE_CSS; doc.head.appendChild(s); }
  const root = doc.createElement('div'), btn = doc.createElement('button');
  root.className = 'pdOc'; btn.type = 'button'; btn.className = 'pdOcBtn';
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10h3l4-3.5v11L7 14H4z"/><path class="w" d="M15 9.5a3.5 3.5 0 0 1 0 5M17.6 7a7 7 0 0 1 0 10"/>'
    + '<path class="x" d="M15.5 9.5l5 5M20.5 9.5l-5 5"/></svg>';
  root.appendChild(btn); doc.body.appendChild(root);
  let shown = false, state = -1;
  const sync = () => {
    const m = engine.muted ? 1 : 0; if (m === state) return;
    state = m; btn.className = 'pdOcBtn' + (shown ? ' on' : '') + (m ? ' m' : '');
    btn.setAttribute('aria-pressed', m ? 'true' : 'false'); btn.setAttribute('aria-label', m ? 'Ambiance spatiale, désactivée' : 'Ambiance spatiale, activée');
  };
  btn.addEventListener('click', () => { engine.toggle(); sync(); try { onTap?.(); } catch (_){ /* rien */ } });
  sync();
  return {
    show(v) { const on = !!v; if (on === shown) return; shown = on; state = -1; sync(); },
    sync, get shown() { return shown; }, button: btn,
    dispose() { root.remove(); }
  };
}
