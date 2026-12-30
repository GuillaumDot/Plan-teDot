// V10.11 · netteté reconstruite des planètes, verre dépoli calculé par la 3D, lumière et atmosphère.
import test from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
import {planetMatrix, relative} from '../assets/cosmic/world-v10/planet-resolve.mjs'; import {v111Flag} from '../assets/cosmic/world-v10/v106-flags.mjs'; import {FROST_CSS, createFrostGlass} from '../src/ui/frost-glass.mjs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), Q = '?world10=1&cosmic=1';
const apply = (m, v) => [0, 1, 2].map(r => m[r] * v[0] + m[3 + r] * v[1] + m[6 + r] * v[2]);
test('drapeau : actif par défaut, retours cpack111 et cpack110', () => { assert.equal(v111Flag(Q), true); assert.equal(v111Flag(Q + '&cpack111=0'), false); assert.equal(v111Flag(Q + '&cpack110=0'), false); assert.equal(v111Flag(''), false); });
test('reprojection : un point de la planète retrouve sa place d’avant après rotation et changement de vue', () => {
  const v0 = [1, 0, 0, 0, 1, 0, 0, 0, 1], c = Math.cos(.3), s = Math.sin(.3), v1 = [c, 0, -s, 0, 1, 0, s, 0, c];
  const A = planetMatrix(.4, .2, v0, []), B = planetMatrix(.55, .2, v1, []), M = relative(A, B, []), n = [.36, .48, .8], p = apply(B, n), q = apply(A, apply(M, n));
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(p[i] - q[i]) < 1e-9);
  assert.ok(Math.abs(Math.hypot(...apply(M, n)) - 1) < 1e-9); const I = relative(A, A, []); [1, 0, 0, 0, 1, 0, 0, 0, 1].forEach((x, i) => assert.ok(Math.abs(I[i] - x) < 1e-9)); });
test('même ordre de rotation que le shader photo', () => { const h = read('index.html'); assert.ok(h.includes('mat3 RM=rotY(uAng)*rotZ(uTilt)*uVW;')); });
test('verre : aucun flou CSS, aucune boucle ni minuteur, panneaux transparents seulement quand il est dessiné', () => {
  const f = read('src/ui/frost-glass.mjs'), p = read('assets/cosmic/world-v10/planet-resolve.mjs'), code = f.replace(/\/\/.*$/gm, '');
  assert.ok(!/backdrop-filter|blur\(/.test(code)); for (const x of [f, p]) assert.ok(!/requestAnimationFrame|setInterval|setTimeout/.test(x));
  for (const l of FROST_CSS.split('\n')) if (l.trim()) assert.ok(l.includes('html.pd111'), l); assert.equal(createFrostGlass({}, {doc: {}, search: Q + '&cpack111=0'}), null);
  const h = read('index.html'); assert.ok(h.includes('if (!this.on){ if (PD111F) PD111F.off(); return; }')); assert.ok(h.includes('skip: () => !!STORY || PDART.busy')); });
test('shader : finitions V10.11 sous uP111, échelle de détail neutre par défaut', () => { const h = read('index.html'); assert.ok(h.includes('#define uR (uR*(1.+uRk))')); assert.ok(h.includes("q9.get('cpack111') !== '0') SP.set('uP111', 1)")); assert.ok(read('assets/cosmic/world-v10/photo-budget.mjs').includes("gl.uniform1f(u.uRk, 0)")); });
