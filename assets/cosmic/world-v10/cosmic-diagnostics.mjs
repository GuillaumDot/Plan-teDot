// Pack cosmique · LOT 1 · diagnostic iPhone (Claude, 02/12/2026). Chargé UNIQUEMENT avec ?diagnostics=1.
// DOM seulement : aucune boucle d'animation (la boucle existante appelle tick), aucune requête GPU, aucun son, aucune sauvegarde.
// tick() ne fait qu'écrire un nombre dans un tableau préalloué ; l'affichage se met à jour 2 fois par seconde.
import {buildReport, copyText, keptUrlFlags} from './cosmic-guard.mjs';

const RING = 240;
export function mountDiagnostics(api) {
  const a = api || {}, ring = new Float32Array(RING), sorted = new Float32Array(RING);
  let n = 0, head = 0, open = false, timer = null, disposed = false, storage = 'non testé';
  try { localStorage.setItem('pd.diag.probe', '1'); localStorage.removeItem('pd.diag.probe'); storage = 'OK'; } catch (_){ storage = 'refusé (code-planète conseillé)'; }
  try { navigator.storage?.persisted?.().then(p => { if (storage === 'OK') storage = p ? 'OK, persistant' : 'OK, effaçable par Safari'; }).catch(() => {}); } catch (_){}

  const pill = document.createElement('button'), panel = document.createElement('section'), out = document.createElement('pre');
  const copyBtn = document.createElement('button'), closeBtn = document.createElement('button'), note = document.createElement('span');
  pill.id = 'pd-diag-pill'; pill.type = 'button'; pill.setAttribute('aria-expanded', 'false'); pill.setAttribute('aria-controls', 'pd-diag-panel');
  // opacity:1 en style en ligne : l'intro masque tous les enfants de body (règle body.pdT > …), le diagnostic doit rester lisible.
  pill.style.cssText = 'opacity:1!important;position:fixed;right:max(10px,env(safe-area-inset-right));top:calc(env(safe-area-inset-top) + 72px);z-index:2147483646;max-width:calc(100vw - 20px);padding:6px 9px;color:#cfe6ff;background:rgba(14,18,24,.78);border:1px solid rgba(255,255,255,.18);border-radius:8px;font:11px/1.3 ui-monospace,Menlo,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;touch-action:manipulation;cursor:pointer';
  panel.id = 'pd-diag-panel'; panel.hidden = true; panel.setAttribute('aria-label', 'Diagnostic PlanèteDot');
  panel.style.cssText = 'opacity:1!important;position:fixed;right:max(10px,env(safe-area-inset-right));top:calc(env(safe-area-inset-top) + 108px);z-index:2147483646;width:min(420px,calc(100vw - 20px));max-height:62vh;overflow:auto;padding:10px;color:#fff;background:rgba(14,18,24,.92);border:1px solid rgba(255,255,255,.18);border-radius:10px;box-sizing:border-box';
  out.style.cssText = 'margin:0 0 8px;white-space:pre-wrap;word-break:break-word;font:11px/1.35 ui-monospace,Menlo,monospace';
  const btnCss = 'margin-right:8px;padding:8px 10px;color:#fff;background:#24304a;border:1px solid rgba(255,255,255,.25);border-radius:8px;font:13px system-ui,sans-serif;touch-action:manipulation';
  copyBtn.type = closeBtn.type = 'button'; copyBtn.textContent = 'Copier le rapport'; closeBtn.textContent = 'Masquer';
  copyBtn.style.cssText = closeBtn.style.cssText = btnCss; note.style.cssText = 'font:12px system-ui,sans-serif;color:#9fd';
  panel.append(out, copyBtn, closeBtn, note);

  const r1 = v => Math.round(v * 10) / 10;
  function frameStats() {
    if (n < 2) return null;
    let sum = 0; for (let i = 0; i < n; i++){ sorted[i] = ring[i]; sum += ring[i]; }
    const view = sorted.subarray(0, n); view.sort();
    const ms = sum / n;
    return {fps: Math.round(1000 / ms), ms: r1(ms), p95: r1(view[Math.min(n - 1, Math.floor(n * .95))])};
  }
  const safe = (f, d) => { try { const v = f ? f() : d; return v ?? d; } catch (_){ return d; } };
  function snapshot() {
    const st = frameStats(), host = safe(a.host, null), gpu = host && Number.isFinite(host.gpuBytes) ? (host.gpuBytes + (host.targetBytes || 0)) / 1048576 : NaN;
    const shaderErr = safe(a.shaderErr, ''), extra = safe(a.cosmicErrors, null);
    return {
      version: safe(a.version, '?'), engine: safe(a.engine, '?'), mode: safe(a.mode, '?'), tier: safe(a.tier, '?'),
      scale: r1(+safe(a.scale, NaN) * 100) + ' %', fcap: safe(a.fcap, '?'),
      fps: st ? st.fps : '…', ms: st ? st.ms : '…', p95: st ? st.p95 : '…',
      draws: host && Number.isFinite(host.draws) ? host.draws : 'non mesuré', gpuMiB: Number.isFinite(gpu) ? gpu.toFixed(2) + ' Mio (suivi partiel)' : 'non mesuré',
      storage, health: safe(a.health, 'pack éteint'), flags: keptUrlFlags(location.search),
      shaderErrors: [shaderErr, ...(Array.isArray(extra) ? extra : [])], userAgent: navigator.userAgent
    };
  }
  function render() {
    if (disposed) return;
    const s = snapshot();
    pill.textContent = s.fps + ' i/s | ' + s.ms + ' ms | P' + s.tier + ' | ' + (s.engine === 'ready' ? 'V10' : 'V9') +
      ' | ' + (typeof s.draws === 'number' ? s.draws + ' dess.' : '— dess.') + ' | ' + (s.gpuMiB.startsWith('non') ? '— Mio' : s.gpuMiB.split(' ')[0] + ' Mio') +
      ' | ' + (s.storage.startsWith('OK') ? 'stock. OK' : 'stock. ✕') + ' | ' + (s.health === 'OK' || s.health === 'pack éteint' ? 'santé OK' : 'santé ✕');
    if (open) out.textContent = buildReport(s);
  }
  function schedule() { clearInterval(timer); timer = null; if (!disposed && !document.hidden) timer = setInterval(render, 500); }
  function toggle() { open = !open; panel.hidden = !open; pill.setAttribute('aria-expanded', String(open)); note.textContent = ''; render(); }
  pill.addEventListener('click', toggle); closeBtn.addEventListener('click', toggle);
  copyBtn.addEventListener('click', async () => { const ok = await copyText(buildReport(snapshot())); note.textContent = ok ? 'Copié : colle-le dans la conversation.' : 'Copie refusée : sélectionne le texte à la main.'; });
  const onVis = () => schedule(), onHide = () => { clearInterval(timer); timer = null; };
  document.addEventListener('visibilitychange', onVis); addEventListener('pagehide', onHide); addEventListener('pageshow', onVis);
  const mount = () => { if (!disposed && !document.getElementById(pill.id)){ document.body.append(pill, panel); render(); schedule(); } };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount, {once: true});

  return {
    // Appelé par frame() avec le rawDt de la boucle existante (secondes). Aucune allocation.
    tick(rawDt) { if (rawDt > 0 && rawDt < 1){ ring[head] = rawDt * 1000; head = (head + 1) % RING; if (n < RING) n++; } },
    report: () => buildReport(snapshot()),
    dispose() { disposed = true; clearInterval(timer); document.removeEventListener('visibilitychange', onVis); removeEventListener('pagehide', onHide); removeEventListener('pageshow', onVis); pill.remove(); panel.remove(); }
  };
}
