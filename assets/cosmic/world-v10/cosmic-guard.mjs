// Pack cosmique · LOT 1 · garde-fous (Claude, 02/12/2026).
// Module feuille : aucun import, aucune boucle, aucun appel GL par image. compileGuarded ne sert qu'au chargement d'un programme ;
// assertWorldHealth parcourt des tableaux préalloués sans rien créer ; le rapport n'est construit qu'à la demande (bouton).

// ShaderGuard : compile et lie sans jamais lever d'exception. En cas d'échec, renvoie la ligne exacte du compilateur
// (Safari/ANGLE : « ERROR: 0:LIGNE: message »), un extrait du source, et laisse l'appelant garder son rendu de secours.
export function compileGuarded(gl, vertexSource, fragmentSource, label = 'cosmic') {
  const fail = (stage, log, source) => ({program: null, error: describeShaderError(label, stage, log, source)});
  if (!gl || typeof gl.createShader !== 'function') return fail('context', 'pas de contexte WebGL2', '');
  if (gl.isContextLost && gl.isContextLost()) return fail('context', 'contexte WebGL perdu', '');
  const shaders = [];
  const compile = (type, source, stage) => {
    const s = gl.createShader(type);
    if (!s) return {log: 'createShader a renvoyé null'};
    gl.shaderSource(s, source); gl.compileShader(s);
    if (gl.getShaderParameter(s, gl.COMPILE_STATUS)){ shaders.push(s); return {shader: s}; }
    const log = gl.getShaderInfoLog(s) || 'échec de compilation sans journal'; gl.deleteShader(s);
    return {log, stage};
  };
  const clean = () => { for (const s of shaders) gl.deleteShader(s); shaders.length = 0; };
  const vs = compile(gl.VERTEX_SHADER, vertexSource, 'vertex');
  if (!vs.shader){ clean(); return fail('vertex', vs.log, vertexSource); }
  const fs = compile(gl.FRAGMENT_SHADER, fragmentSource, 'fragment');
  if (!fs.shader){ clean(); return fail('fragment', fs.log, fragmentSource); }
  const program = gl.createProgram();
  if (!program){ clean(); return fail('link', 'createProgram a renvoyé null', ''); }
  gl.attachShader(program, vs.shader); gl.attachShader(program, fs.shader); gl.linkProgram(program);
  const ok = gl.getProgramParameter(program, gl.LINK_STATUS), log = ok ? '' : gl.getProgramInfoLog(program) || 'échec de liaison sans journal';
  gl.detachShader(program, vs.shader); gl.detachShader(program, fs.shader); clean();
  if (!ok){ gl.deleteProgram(program); return fail('link', log, fragmentSource); }
  return {program, error: null};
}

// Première erreur lisible : étape, ligne, message (120 caractères au plus), et la ligne fautive du source avec ses voisines.
export function describeShaderError(label, stage, log, source) {
  const text = String(log || ''), m = /ERROR:\s*\d+:(\d+):\s*([^\n]*)/.exec(text), line = m ? +m[1] : 0;
  const message = (m ? m[2] : text.split('\n').find(Boolean) || '').trim().slice(0, 120);
  let excerpt = '';
  if (line > 0 && source){
    const lines = String(source).split('\n'), from = Math.max(1, line - 1), to = Math.min(lines.length, line + 1);
    for (let i = from; i <= to; i++) excerpt += (i === line ? '>' : ' ') + String(i).padStart(4) + ' | ' + lines[i - 1].slice(0, 120) + '\n';
  }
  return {label: String(label), stage, line, message, excerpt};
}

// Santé du monde : un masque de bits (0 = sain). Aucun objet créé, aucune exception.
export const HEALTH = Object.freeze({OK: 0, NON_FINITE: 1, GAS_LOCK: 2, HOUSEHOLDS: 4, GPU_BUDGET: 8, PACK_SIZE: 16});
const HEALTH_TEXT = [[1, 'valeur non finie (NaN/Infini) dans les données'], [2, 'verrou gazeuse : construction au sol sur une planète sans sol'],
  [4, 'moins de 3 habitants par maison'], [8, 'mémoire GPU au-dessus du budget du palier'], [16, 'bloc CosmicPack de mauvaise taille']];
// views : objet de allocateViews() (ou null si le pack est éteint). ctx : compteurs de l'hôte, lus tels quels.
export function assertWorldHealth(views, ctx) {
  let code = 0;
  if (views){
    for (const k in views){
      const v = views[k];
      if (v instanceof Float32Array){ for (let i = 0; i < v.length; i++) if (v[i] - v[i] !== 0){ code |= HEALTH.NON_FINITE; break; } }
      if (code & HEALTH.NON_FINITE) break;
    }
    if (!views.pack || views.pack.length !== 96) code |= HEALTH.PACK_SIZE;
  }
  if (ctx){
    if (ctx.surfaceCiv === false && ctx.surfaceBuildings > 0) code |= HEALTH.GAS_LOCK;
    if (ctx.houses > 0 && !(ctx.citizens >= ctx.houses * 3)) code |= HEALTH.HOUSEHOLDS;
    if (ctx.budgetBytes > 0 && ctx.gpuBytes > ctx.budgetBytes) code |= HEALTH.GPU_BUDGET;
  }
  return code;
}
export function healthText(code) {
  if (!code) return 'OK';
  let s = '';
  for (const [bit, text] of HEALTH_TEXT) if (code & bit) s += (s ? ' ; ' : '') + text;
  return s;
}

// Rapport d'erreur à copier : uniquement des champs techniques. Adresses, jetons, identifiants et paramètres d'URL
// hors liste blanche sont retirés avant affichage et copie (rien n'est envoyé nulle part).
const URL_FLAGS_KEPT = /^(world10|world10preview|v10[a-z]+|diagnostics|cosmic[A-Za-z0-9]*|pbrRolloutStage)$/;
export function sanitizeReportText(text) {
  return String(text ?? '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[adresse retirée]')
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[jeton retiré]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[identifiant retiré]')
    .replace(/\b(?:sb|sk|pk|key|token|secret)[-_][A-Za-z0-9_-]{12,}\b/gi, '[clé retirée]')
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, '[valeur longue retirée]');
}
export function keptUrlFlags(search) {
  const q = new URLSearchParams(search || ''), kept = [];
  for (const [k, v] of q) if (URL_FLAGS_KEPT.test(k) && /^[A-Za-z0-9._-]{0,12}$/.test(v)) kept.push(k + '=' + v);
  return kept.join('&');
}
// info : {version, engine, mode, tier, scale, fcap, fps, ms, p95, draws, gpuMiB, storage, health, shaderErrors:[…], flags, userAgent}
export function buildReport(info) {
  const i = info || {}, lines = [
    'PlanèteDot — rapport de diagnostic',
    'Version : ' + (i.version ?? '?') + ' · moteur : ' + (i.engine ?? '?') + ' · vue : ' + (i.mode ?? '?'),
    'Palier : ' + (i.tier ?? '?') + ' · échelle de rendu : ' + (i.scale ?? '?') + ' · plafond : ' + (i.fcap ?? '?') + ' i/s',
    'Images : ' + (i.fps ?? '?') + ' i/s · ' + (i.ms ?? '?') + ' ms en moyenne · p95 ' + (i.p95 ?? '?') + ' ms',
    'Appels de dessin V10 : ' + (i.draws ?? 'non mesuré') + ' · GPU suivi : ' + (i.gpuMiB ?? 'non mesuré'),
    'Stockage local : ' + (i.storage ?? '?') + ' · santé : ' + (i.health ?? 'pack éteint'),
    'Drapeaux d\'URL : ' + (i.flags || 'aucun'),
    'Appareil : ' + String(i.userAgent || '').slice(0, 160)
  ];
  const errs = Array.isArray(i.shaderErrors) ? i.shaderErrors.filter(Boolean) : [];
  if (!errs.length) lines.push('Shaders : aucune erreur signalée');
  for (const e of errs.slice(0, 4)){
    if (typeof e === 'string'){ lines.push('Shader : ' + e.slice(0, 200)); continue; }
    lines.push('Shader ' + e.label + ' (' + e.stage + ', ligne ' + e.line + ') : ' + e.message);
    if (e.excerpt) lines.push(e.excerpt.replace(/\n$/, ''));
  }
  return sanitizeReportText(lines.join('\n'));
}
// Copie dans le presse-papiers ; à appeler dans le geste de l'utilisateur (exigence de Safari iOS).
export async function copyText(text) {
  try { if (navigator.clipboard && window.isSecureContext){ await navigator.clipboard.writeText(text); return true; } } catch (_){ /* repli ci-dessous */ }
  try {
    const t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(t); t.select(); t.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy'); t.remove(); return !!ok;
  } catch (_){ return false; }
}
