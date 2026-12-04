// Pack cosmique · LOT 6 (Claude, 03/12/2026) : raccord du Blitz 60 s côté couche cosmique (cosmic-layer.mjs).
// Le pont de la vie (cosmic-life.mjs) tient le moteur, les piles dessinées et le verrou de caméra ; ce raccord tient le DOM et le GL :
// - HUD OLED et pavé du pouce (blitz-renderer-hud.mjs), créés au premier gros plan où le Blitz est possible, dans le document du
//   canevas WebGL (aucun accès global) ; bouton « Blitz 60 s » (« Tenir 60 s » sur une planète de paix) proposé à la vue 3/4 ;
// - vue tactile du pouce remplie à chaque image depuis la caméra de plongée (zero-misclick-input.mjs), sans allocation ;
// - grille 7 × 5 et anneaux (programme compilé au premier Blitz), banque tactique du CosmicPack (16..23), arbitre ARBITER.w ;
// - réactivité musicale à 30 % (paquet audio V10 de l'image, avant toute lecture : planète, sol, objets, tempo des habitants).
// Les demandes du HUD (lancer, quitter) s'appliquent à l'image suivante, dans la boucle existante (aucune seconde boucle de rendu).
// LOT 8 : le même programme d'anneaux dessine les ondes de choc et de contact (waves), compilé à la première onde si aucun Blitz n'a eu lieu.
// Garde-fou : quand l'appli ne dessine plus la planète en gros plan (retour au système, planète réduite, repli V9), l'hôte appelle away() :
// le HUD se cache et le Blitz s'arrête à la prochaine image de la planète. Aucun minuteur ni boucle d'images (écran verrouillé : la partie attend).
import {PACK} from './cosmic-contracts.mjs';
import {UNIT} from './cosmic-dive.mjs';
import {createTouchView, createZeroMisclick} from '../../../src/combat/zero-misclick-input.mjs';
import {createBlitzGridRenderer, createBlitzHud, writeRings} from '../../../src/combat/blitz-renderer-hud.mjs';
import {STACKS, HEX, BV, G as BG} from '../../../src/combat/blitz-60s-engine.mjs';
const B = PACK.BANK * 4, ARB = PACK.ARBITER * 4;
// Banque tactique : liserés de faction (village bleu ardoise, Dissonants brique sourde : couleur, force), grille, chrono et état.
const RIM_VILLAGE = Float32Array.of(.36, .52, .76, .55), RIM_DISSONANT = Float32Array.of(.74, .34, .28, .55);
export function createBlitzLink(life, views, relayout, onSfx = null) {   // LOT 7 : onSfx(name) → true si l'ambiance Ocular joue le son
  const E = life.blitz, battle = views.battle, view = createTouchView(), input = createZeroMisclick(E, view);
  const rings = new Float32Array(STACKS * 4), look = new Float32Array(3);
  let gl = null, hud = null, grid = null, failed = false, want = 0, reduced = false, offered = false, warned = false;
  // Programme de la grille compilé au premier Blitz seulement (compileGuarded : une erreur de shader coupe le Blitz, pas l'appli).
  function gridReady() {
    if (!grid && gl && !failed){
      grid = createBlitzGridRenderer(gl);
      if (grid.error){ failed = true; grid = null; if (!warned){ warned = true; try { console.warn('[PlanèteDot cosmique] grille du Blitz indisponible, Blitz désactivé'); } catch (_){ /* rien */ } } }
    }
    return !!grid;
  }
  function makeHud(g) {
    const canvas = g && g.canvas, doc = canvas && canvas.ownerDocument;
    if (!doc || !doc.body || hud) return;
    gl = g;
    const win = doc.defaultView;
    hud = createBlitzHud(doc, canvas, input, view, {start: () => { want = 1; }, exit: () => { want = -1; }, power: () => E.armPower(!E.armed),
      sfx: name => { if (onSfx?.(name)) return; if (typeof win?.sfx === 'function') win.sfx(name); }});
  }
  return {
    input, view,
    get on() { return life.battle; },
    get bytes() { return grid ? grid.bytes : 0; },
    request(v) { want = v > 0 ? 1 : v < 0 ? -1 : 0; return true; },
    // Planète plus dessinée en gros plan : bouton et HUD cachés, sortie propre à la prochaine image de la planète (sans allocation).
    away() {
      if (!hud) return;
      if (offered){ offered = false; hud.offer(false, false); }
      if (life.battle && want >= 0){ input.cancel(input.state.id); hud.show(false); want = -1; }
    },
    // Avant la caméra : demandes du HUD, sortie automatique (planète quittée, site perdu), moteur et verrou Diorama Nord (pont de la
    // vie), puis réactivité musicale (paquet de l'image × 0,3 → 1, adouci) ; ok = gros plan prêt avec un site disposé.
    step(dt, mask, ok, au, red, ctx, touch) {
      reduced = !!red;
      if (life.battle && (want < 0 || !ok)){ input.cancel(input.state.id); life.exitBlitzBattle(); hud?.show(false); relayout(); }
      else if (want > 0 && ok && !life.battle && gridReady() && life.startBlitzBattle(ctx, reduced)){ relayout(); hud?.show(true); }
      want = 0;
      life.blitzStep(dt, mask, reduced, touch);
      const duck = E.duck;
      if (au && duck < 1) for (let k = 0; k < 5; k++) au[k] *= duck;
    },
    // Après la caméra : offre du bouton, vue tactile (carré de la planète, fenêtre visible, rayons, repère du site, grille), suivi de
    // l'aperçu sous un doigt immobile, HUD (chrono, ATB, pouvoir, aperçu, bilan). c = objet de prepare (body, width, win, delta).
    frame(g, out, c, can) {
      if (!hud){ if (!can || failed) return; makeHud(g); if (!hud) return; }
      const off = !!can && !life.battle && !failed;
      if (off !== offered || off){ offered = off; hud.offer(off, life.peace); }
      if (!life.battle || !out) return;
      const b = c.body, w = c.win, V = view;
      V.ok = !!(b && b.r > 0 && Number.isFinite(b.x) && Number.isFinite(b.y));
      if (V.ok){
        V.bx = b.x; V.by = b.y; V.R = b.r / .92;
        if (w){ V.cx = (w[0] + w[2]) / 2; V.cy = (w[1] + w[3]) / 2; V.hx = (w[2] - w[0]) / 2; V.hy = (w[3] - w[1]) / 2; } else { V.cx = V.cy = 0; V.hx = V.hy = 1; }
        for (let k = 0; k < 3; k++){ V.eye[k] = out.eye[k]; V.rayR[k] = out.rayR[k]; V.rayU[k] = out.rayU[k]; V.rayF[k] = out.rayF[k]; V.site[k] = out.site[k];
          V.east[k] = out.east[k]; V.north[k] = out.north[k]; V.grid[k] = E.grid[k]; }
        for (let k = 0; k < 16; k++) V.mvp[k] = out.mvp[k];
        const cw = hud.cssWidth; V.unit = UNIT; V.px = cw > 0 && c.width > 0 ? c.width / cw : 1;
      }
      input.frame(Math.max(0, Math.min(.05, Number(c.delta) || 0)));
      hud.update(E, battle);
    },
    // Dans la passe du pack, après les objets opaques : grille et anneaux (profondeur lue, non écrite) ; renvoie les appels de dessin.
    draw(U, time) {
      if (!life.battle || !grid) return 0;
      writeRings(E, battle, rings);
      look[0] = U.night; look[1] = reduced ? 0 : 1; look[2] = (time || 0) % 3600;
      return grid.draw(U, battle, rings, look, life.gas ? 0 : .035);
    },
    // LOT 8 : ondes (orbital-events-vbo.mjs : writeWaves), dans la passe du pack après les objets opaques ; g = contexte de la couche.
    waves(g, U, data, n, time, lift) {
      if (!(n > 0) || failed) return 0;
      if (!gl) gl = g;
      if (!gridReady()) return 0;
      look[0] = U.night; look[1] = reduced ? 0 : 1; look[2] = (time || 0) % 3600;
      return grid.drawWaves(U, data, n, look, lift);
    },
    // Après le remplissage du pack : arbitre (contemplation → affrontement) et banque tactique tant que le Blitz est en cours ;
    // G.clear : ombres des nuages écartées sous le Diorama Nord (bascule et retour suivent le ressort de la caméra).
    pack(p, G) {
      if (G) G.clear = life.lock.w;
      const w = life.battle ? life.lock.w : 0;
      if (!(w > 0)) return;
      p[ARB] = 1 - w; p[ARB + 3] = w;
      if (w < .5) return;
      p.set(RIM_VILLAGE, B); p.set(RIM_DISSONANT, B + 4);
      const g = BV.G;
      p[B + 8] = battle[g + BG.GX]; p[B + 9] = battle[g + BG.GY]; p[B + 10] = battle[g + BG.GZ]; p[B + 11] = HEX;
      p[B + 12] = battle[g + BG.TIME] / 60; p[B + 13] = battle[g + BG.PHASE]; p[B + 14] = battle[g + BG.ACTIVE]; p[B + 15] = battle[g + BG.STOP];
      p[B + 16] = battle[g + BG.DUCK]; p[B + 17] = battle[g + BG.MODE]; p[B + 18] = battle[g + BG.RESULT]; p[B + 19] = battle[g + BG.COMBOS];
    },
    disposeGL() { grid?.dispose(); grid = null; },
    contextLost() { grid = null; failed = true; },
    dispose() { grid?.dispose(); grid = null; hud?.dispose(); hud = null; }
  };
}
