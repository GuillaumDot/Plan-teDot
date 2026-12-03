// Pack cosmique · LOT 7 (Claude, 03/12/2026) : réactivité musicale à 4 signaux (Phase 4).
// Entrée : un spectre d'octets de 128 cases au format AnalyserNode.getByteFrequencyData (fftSize 256, −100 → −30 dB) :
//  - piste principale : spectre fftSize 256 précalculé par l'appli et rejoué en phase avec <audio> (`fbuf`). Sur iPhone, le lecteur natif
//    ne peut alimenter un AnalyserNode qu'en passant par Web Audio, ce qui couperait la musique à l'écran verrouillé : on ne le branche jamais ;
//  - toute source qui passe déjà par Web Audio : AnalyserNode léger (fftSize 256) via createSpectrumAnalyser() puis tapAnalyser() ;
//  - repli : bandes du paquet audio V10 de l'image (frame.fp.aud.u : basses, médiums, aigus, niveau, kick) quand aucun spectre ne vit.
// Sortie : 4 signaux lissés (signals, Float32Array(4)) recopiés dans CosmicPack[3] : x basses (cpAudB), y médiums (cpAudM),
// z aigus (cpAudA), w drop (cpAudDrop). Les noms uAudA / uAudB restent ceux du moteur V10 (autre sens), d'où le préfixe cp.
// Zéro allocation par image : état dans des Float64Array préalloués ; les nombres de l'image arrivent par io (Float64Array), jamais en
// argument (sous V8, un nombre décimal passé à une fonction non intégrée est mis en boîte). Aucun DOM, aucun minuteur, aucune boucle.
// Verrous : Blitz 60 s → multiplicateur 0,30 (io.DUCK, adouci par le moteur du Blitz) ; « réduire les animations » → aucun drop ;
// drop au plus 3 fois par seconde (WCAG 2.3.1) et plafonné par le verrou OLED (io.CAP = CLIMATE.w, #5B anti-néon) ; réglage Off/Doux/Plein (io.GAIN).
export const FFT_SIZE = 256, SPECTRUM_BINS = 128, HOST_BIN_HZ = 93.75, AUDIO_SLOT = 3;
export const BLITZ_REACTIVITY = .30;   // part de la réactivité visuelle gardée pendant le Blitz (même valeur que MUSIC_DUCK du moteur)
export const DROP_MIN_GAP = .34;       // ≥ 0,34 s entre deux drops : au plus 3 éclats par seconde
export const DROP_DECAY = .18;         // impulsion courte : 63 % de retombée en 0,18 s
// Bandes (Hz) : basses 40–300 (marées, échappements, forges), médiums 300–2 400 (bannières, brumes, organes), aigus 2,4–11 kHz
// (aurores, prismes, fenêtres). Le spectre de l'appli s'arrête vers 11 kHz (décodage à 22 050 Hz).
export const BANDS_HZ = Object.freeze([Object.freeze([40, 300]), Object.freeze([300, 2400]), Object.freeze([2400, 11000])]);
const ATTACK = Float64Array.of(.025, .07, .02), RELEASE = Float64Array.of(.16, .3, .11);   // basses franches, médiums amples, aigus vifs
const WEIGHT = Float64Array.of(.5, .3, .2);    // énergie globale du détecteur de drop
// io : entrées numériques de l'image, écrites par l'appelant avant update().
export const IO = Object.freeze({DT: 0, DUCK: 1, GAIN: 2, CAP: 3, REDUCED: 4});
// Indices de l'état S : moyennes lentes (3), crêtes (3), sorties lissées (3), énergie rapide, lente, écart de référence, drop, temps
// depuis le dernier drop, nombre de drops, horloge, source courante (0 rien, 1 spectre, 2 paquet V10), détecteur armé.
const FLOOR = 0, PEAK = 3, OUT = 6, EF = 9, ES = 10, DEV = 11, DROP = 12, SINCE = 13, DROPS = 14, CLOCK = 15, SRC = 16, ARMED = 17;
const DEV_START = .05;   // écart de référence au départ d'une source : 5 % de l'énergie pleine échelle
// Cases [début, fin[ de chaque bande pour une largeur de case donnée (93,75 Hz pour l'appli, sampleRate / 256 pour un AnalyserNode).
// Cases larges (≥ 120 Hz) : la case 0 porte le sub (40–90 Hz), elle entre dans les basses.
export function bandRanges(binHz, out = new Int32Array(6)) {
  const w = binHz > 1 ? binHz : HOST_BIN_HZ;
  for (let b = 0; b < 3; b++){
    let lo = Math.max(1, Math.ceil(BANDS_HZ[b][0] / w)), hi = Math.min(SPECTRUM_BINS, Math.floor(BANDS_HZ[b][1] / w) + 1);
    if (b === 0 && w >= 120) lo = 0;
    if (b > 0 && lo < out[b * 2 - 1]) lo = out[b * 2 - 1];
    if (hi <= lo) hi = Math.min(SPECTRUM_BINS, lo + 1);
    out[b * 2] = lo; out[b * 2 + 1] = hi;
  }
  return out;
}
// AnalyserNode léger (fftSize 256, sans lissage interne : les enveloppes sont faites ici) branché sur une source Web Audio.
// Jamais sur l'élément <audio> de la musique : une source d'élément média la ferait passer par Web Audio (coupure à l'écran verrouillé).
export function createSpectrumAnalyser(ctx, source) {
  const a = ctx.createAnalyser();
  a.fftSize = FFT_SIZE; a.smoothingTimeConstant = 0; a.minDecibels = -100; a.maxDecibels = -30;
  if (source) source.connect(a);
  return a;
}
// Déverrouillage Safari iOS au premier geste : pointerdown et touchend (plus pointerup, click, keydown : iOS n'accepte que la fin d'un
// toucher). Reprend le contexte donné par getCtx() et joue un tampon muet d'un échantillon ; les écouteurs partent dès que le contexte
// tourne. Ne crée aucun contexte, ne touche jamais au lecteur de musique. Renvoie disarm().
export function armAudioUnlock(target, getCtx, onRunning) {
  const EVENTS = ['pointerdown', 'touchend', 'pointerup', 'click', 'keydown'], opts = {capture: true, passive: true};
  let done = false;
  if (!target || typeof target.addEventListener !== 'function') return () => {};
  const disarm = () => { if (done) return; done = true; for (const ev of EVENTS) target.removeEventListener(ev, kick, opts); };
  const ready = c => { if (done || !c || c.state !== 'running') return; disarm(); try { onRunning?.(c); } catch (_){ /* rien */ } };
  function kick() {
    if (done) return;
    let c = null; try { c = getCtx(); } catch (_){ c = null; }
    if (!c || c.state === 'closed') return;
    if (c.state === 'running'){ ready(c); return; }
    try { const r = c.resume(); if (r && typeof r.then === 'function') r.then(() => ready(c), () => {}); } catch (_){ /* geste suivant */ }
    try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(c.destination); s.start(0); } catch (_){ /* rien */ }
  }
  for (const ev of EVENTS) target.addEventListener(ev, kick, opts);
  return disarm;
}
export function createMusicReactivity4({binHz = HOST_BIN_HZ} = {}) {
  const S = new Float64Array(18), io = new Float64Array(8), signals = new Float32Array(4), x = new Float64Array(3);
  const range = new Int32Array(6), bins = new Uint8Array(SPECTRUM_BINS);
  let analyser = null, hostBins = binHz;
  bandRanges(hostBins, range);
  function reset() {
    S.fill(0); signals.fill(0); x.fill(0); S[SINCE] = 9; S[DEV] = DEV_START; S[ARMED] = 1;
    io[IO.DT] = 0; io[IO.DUCK] = 1; io[IO.GAIN] = 1; io[IO.CAP] = 1; io[IO.REDUCED] = 0;
  }
  reset();
  const R = {
    io, signals,
    // Une image : spectre (Uint8Array ≥ 128, ou null), bandes V10 (Float32Array(8), ou null). Lit io, écrit signals.
    update(spectrum, bands) {
      const raw = io[IO.DT], dt = raw > 0 ? (raw < .25 ? raw : .25) : 0;
      S[CLOCK] += dt; S[SINCE] += dt;
      let spec = spectrum, src = 0, e = 0;
      if (!spec && analyser){ analyser.getByteFrequencyData(bins); spec = bins; }
      if (spec && spec.length >= SPECTRUM_BINS){
        src = 1;
        // Nouvelle source : fonds et crêtes partent du spectre présent (sans emballement des premières secondes).
        const fresh = S[SRC] !== 1, aSlow = 1 - Math.exp(-dt / 3), dPeak = Math.exp(-dt / 4);
        for (let b = 0; b < 3; b++){
          const lo = range[b * 2], hi = range[b * 2 + 1];
          let s = 0; for (let i = lo; i < hi; i++) s += spec[i];
          const v = s / ((hi - lo) * 255);
          if (fresh){ S[FLOOR + b] = v; S[PEAK + b] = v; }
          const fl = S[FLOOR + b] + (v - S[FLOOR + b]) * aSlow, pk = S[PEAK + b] * dPeak;
          S[FLOOR + b] = fl; S[PEAK + b] = v > pk ? v : pk;
          // Au-dessus du fond lent (90 %), rapporté à la crête récente : une bande forte et stable reste vers 0,6, ses coups montent à 1,
          // une bande faible reste basse, quel que soit le mixage du morceau.
          const base = fl * .9, span = S[PEAK + b] - base;
          const q = (v - base) / (span > .15 ? span : .15);
          x[b] = q > 0 ? (q < 1 ? q : 1) : 0;   // borne en ligne : sous Maglev (V8), un appel non intégré met le nombre en boîte
          e += v * WEIGHT[b];
        }
      } else if (bands){
        // Repli : bandes V10 déjà normalisées par l'appli (au-dessus de leur moyenne) ; le kick renforce les basses.
        src = 2;
        const kick = .85 * bands[4];
        const b0 = bands[0] > kick ? bands[0] : kick, b1 = bands[1], b2 = bands[2], b3 = bands[3];
        x[0] = b0 > 0 ? (b0 < 1 ? b0 : 1) : 0; x[1] = b1 > 0 ? (b1 < 1 ? b1 : 1) : 0; x[2] = b2 > 0 ? (b2 < 1 ? b2 : 1) : 0;
        e = b3 > 0 ? (b3 < 1 ? b3 : 1) : 0;
      } else { x[0] = x[1] = x[2] = 0; }
      // Changement de source (spectre prêt en cours de morceau, pause) : le détecteur repart de l'énergie présente, sans faux drop.
      if (src !== S[SRC]){ S[SRC] = src; S[EF] = S[ES] = e; S[DEV] = DEV_START; S[ARMED] = 1; if (S[SINCE] > 0) S[SINCE] = 0; }
      for (let b = 0; b < 3; b++){
        const o = S[OUT + b], t = x[b];
        S[OUT + b] = o + (t - o) * (1 - Math.exp(-dt / (t > o ? ATTACK[b] : RELEASE[b])));
      }
      // Drop / pic d'énergie : l'énergie rapide (60 ms) dépasse la lente (1,6 s) bien au-delà de l'écart de référence. La référence
      // monte lentement vers les écarts (0,4 s) et retombe en 6 s : les kicks d'un rythme régulier la tiennent au-dessus d'eux, une
      // relance après un pont la dépasse d'un coup. Réarmement quand l'écart repasse sous la moitié du seuil : pas de rafale sur un
      // passage fort ; pendant 0,12 s l'impulsion suit encore la montée (un seul éclat).
      S[EF] += (e - S[EF]) * (1 - Math.exp(-dt / .06)); S[ES] += (e - S[ES]) * (1 - Math.exp(-dt / 1.6));
      const dev = S[EF] - S[ES], ref = S[DEV], thr0 = 1.8 * ref + .02, thr = thr0 > .06 ? thr0 : .06, amp = .55 + .9 * (dev / thr - 1);
      S[DEV] = dev > ref ? ref + (dev - ref) * (1 - Math.exp(-dt / .4)) : ref * Math.exp(-dt / 6);
      if (S[ARMED] > 0){
        if (src > 0 && dev > thr && S[SINCE] >= DROP_MIN_GAP && S[EF] > .2){ S[DROP] = amp < 1 ? amp : 1; S[SINCE] = 0; S[DROPS] += 1; S[ARMED] = 0; }
      } else {
        if (S[SINCE] < .12 && amp > S[DROP]) S[DROP] = amp < 1 ? amp : 1;
        if (dev < .5 * thr) S[ARMED] = 1;
      }
      S[DROP] *= Math.exp(-dt / DROP_DECAY);
      const gain = io[IO.GAIN] > 0 ? (io[IO.GAIN] < 1 ? io[IO.GAIN] : 1) : 0, duck = io[IO.DUCK] > 0 ? (io[IO.DUCK] < 1 ? io[IO.DUCK] : 1) : 0;
      const g = gain * duck, cap = io[IO.CAP] > 0 ? (io[IO.CAP] < 1 ? io[IO.CAP] : 1) : 0;
      signals[0] = S[OUT] * g; signals[1] = S[OUT + 1] * g; signals[2] = S[OUT + 2] * g;
      signals[3] = io[IO.REDUCED] > 0 ? 0 : S[DROP] * g * cap;
    },
    // CosmicPack[3] (x B, y M, z A, w Drop) : écrit en place, rien d'autre.
    write(pack) {
      const o = AUDIO_SLOT * 4;
      pack[o] = signals[0]; pack[o + 1] = signals[1]; pack[o + 2] = signals[2]; pack[o + 3] = signals[3];
      return pack;
    },
    // Source Web Audio (fftSize 256 imposé) ; null revient au spectre de l'hôte. Les bandes suivent la largeur de case du contexte.
    tapAnalyser(node) {
      if (node && node.fftSize !== FFT_SIZE){ try { node.fftSize = FFT_SIZE; } catch (_){ node = null; } }
      analyser = node || null;
      bandRanges(analyser ? (analyser.context?.sampleRate || 48000) / FFT_SIZE : hostBins, range);
      return !!analyser;
    },
    setBinHz(hz) { hostBins = hz > 1 ? hz : HOST_BIN_HZ; if (!analyser) bandRanges(hostBins, range); },
    reset,
    get drops() { return S[DROPS]; },
    get source() { return S[SRC] === 1 ? (analyser ? 'analyser' : 'spectre') : S[SRC] === 2 ? 'paquet V10' : 'aucune'; },
    get ranges() { return range; },
    // Diagnostic seulement (objet neuf à chaque lecture : jamais dans la boucle).
    get stats() {
      const r = v => Math.round(v * 1000) / 1000;
      return {bass: r(signals[0]), mid: r(signals[1]), high: r(signals[2]), drop: r(signals[3]), drops: S[DROPS], source: R.source, gain: r(io[IO.GAIN] * io[IO.DUCK])};
    }
  };
  return R;
}
