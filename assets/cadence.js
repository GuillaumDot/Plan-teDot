/* PlanèteDot V10.10.5 · cadence réelle de l'écran. En économie d'énergie, l'iPhone limite toute page à 30 images par seconde, même sans rien à dessiner.
   Les réglages automatiques prenaient cela pour de la lenteur et baissaient la netteté et les planètes au minimum pour rien (mesuré le 30/12/2026).
   Ici : si l'écran ne rend jamais une image plus vite que 25 ms dans une scène légère, sa cadence est de 30 ; k ramène alors les durées à l'échelle habituelle. */
(function (w) {
  'use strict';
  function create() { var prev = 0, n = 0, sum = 0, short = 0, S = {locked: false, fresh: false, k: 1};
    // now en ms à chaque appel de l'écran ; light : scène légère (accueil du logo, galaxie) ou qualité déjà au plancher
    S.raw = function (now, light) { var d = now - prev; prev = now; if (!(d > 4) || d > 120) return; n++; sum += d; if (d < 25) short++;
      if (n < 60) return; if (short >= n * .3 && sum / n < 25) S.locked = false;   // V10.10.6 : quelques images courtes après un retard ne suffisent plus
       else if (short <= n * .05 && sum / n < 41 && light && !S.locked) S.locked = S.fresh = true;
      S.k = S.locked ? .5 : 1; n = sum = short = 0; };
    return S; }
  // Laisse passer deux images entre deux préparations lourdes, pour ne pas les additionner dans un seul gel.
  w.PDPause = function (t) { if (w.PDPerf && w.PDPerf.note) w.PDPerf.note(t); return new Promise(function (r) { w.setTimeout(r, 70); }); };
  w.PDCadence = create(); w.PDCadence.create = create;
})(typeof window !== 'undefined' ? window : globalThis);
