// PlanèteDot V10.10 · lien entre la couche cosmique et les cartes de descente (photo-descent.mjs) : prépare les cartes à l'approche, retient la
// plongée le temps de leur cuisson, fournit le site (terre ferme de la photo), le fondu et l'allure. Sans cartes : plongée V10.8 inchangée.
import {v110Flag} from './v106-flags.mjs?v=10.10.0';
import {diveFromZoom} from './cosmic-dive.mjs?v=10.10.0';
export const WARM_ZOOM = .3, HOLD_MAX = 10, FADE_END = .07, PACE_FREE = .62, PACE_HAND = 1.3;
export function createPhotoLink({search = '', pointUnderWindow, get = () => globalThis.PD110?.descent || null}){
  const enabled = v110Flag(search), R = [0, 0, 0], U = [0, 0, 0], F = [0, 0, 0], P = [0, 0, 1], PIN = [0, 0]; let D = null, on = false, held = 0;
  return {
    lean: false, get on(){ return on; }, get maps(){ return D; },
    // Rend faux tant que la plongée doit attendre ses cartes.
    step(ok, c, light, dive, dt){
      if (!enabled || !ok){ if (!(dive > 0)) on = false; return true; }
      if (dive > 0) return true;                      // plongée en cours : cartes gardées jusqu'au retour en orbite
      const d = get(), b = c.basis, w = c.win, body = c.body; if (!d || d.state === 'off' || !b || !w || !body?.pd9){ on = false; return true; }
      if (!(c.zoom < WARM_ZOOM)){ held = 0; on = false; return true; }
      for (let k = 0; k < 3; k++){ R[k] = b[k][0]; U[k] = b[k][1]; F[k] = b[k][2]; }
      pointUnderWindow(R, U, F, (w[0] + w[2]) / 2, (w[1] + w[3]) / 2, P);
      const urgent = diveFromZoom(c.zoom) > 0, ready = d.request(body.pd9.id, c.planet?.type, b, P, light, urgent);
      D = d; on = ready; if (ready || !urgent){ held = 0; return ready; }
      held += dt; return !this.lean && held > HOLD_MAX;             // garde : jamais de zoom bloqué
    },
    site(out){ if (!on || !D.land) return false; out[0] = D.site[0]; out[1] = D.site[1]; out[2] = D.site[2]; return true; },
    fade(d){ const t = Math.max(0, Math.min(1, d / FADE_END)); return t * t * (3 - 2 * t); },
    // Image (repère du carré de la planète) du point visé au début : la caméra grossit autour de lui.
    pin(){ PIN[0] = .92 * (R[0] * P[0] + R[1] * P[1] + R[2] * P[2]); PIN[1] = .92 * (U[0] * P[0] + U[1] * P[1] + U[2] * P[2]); return PIN; },
    // Allure : un pincement brusque ne traverse plus l'atmosphère en un clin d'œil (descente entière en 1,6 s au moins, doigt relâché).
    pace(DS, from, dt, hand){ const m = (hand ? PACE_HAND : PACE_FREE) * dt, d = DS[0] - from; if (d > m){ DS[0] = from + m; if (DS[1] > m / Math.max(dt, 1e-3)) DS[1] = m / Math.max(dt, 1e-3); } else if (d < -m * 1.4){ DS[0] = from - m * 1.4; if (DS[1] < -m * 1.4 / Math.max(dt, 1e-3)) DS[1] = -m * 1.4 / Math.max(dt, 1e-3); } }
  };
}
