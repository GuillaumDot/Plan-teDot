/* PlanèteDot V10.10.4 · logo 3D vu de loin. Le maillage complet (66 000 triangles) était dessiné à chaque image même quand le logo ne fait que
   quelques dizaines de pixels : des triangles bien plus petits qu'un pixel, l'un des plus gros postes de l'accueil et de la galaxie.
   Ici : même tampon de sommets, seconde liste d'indices où les sommets voisins (moins d'un pixel et demi à l'écran) sont réunis.
   Le logo proche (intro, visite) garde toujours le maillage complet. Retour : ?logolod=0 */
(function (w) {
  'use strict';
  // d : 7 nombres par sommet (position, normale, face) ; ix : indices ; cell : pas de regroupement, en unités du logo (demi-largeur = 1)
  function lod(d, ix, cell) {
    var n = d.length / 7, seen = new Map(), to = new Uint16Array(n), out = new Uint16Array(ix.length), k = 0, B = 512;
    for (var i = 0; i < n; i++) { var p = i * 7, nx = d[p + 3], ny = d[p + 4], nz = d[p + 5], ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      var face = az >= ax && az >= ay ? (nz > 0 ? 0 : 1) : ax >= ay ? (nx > 0 ? 2 : 3) : ny > 0 ? 4 : 5;
      var key = ((Math.round(d[p] / cell) + B) * 1024 + Math.round(d[p + 1] / cell) + B) * 1024 + Math.round(d[p + 2] / cell) + B; key = key * 32 + face * 4 + (Math.round(d[p + 6]) & 3);
      var r = seen.get(key); if (r === undefined) { seen.set(key, i); r = i; } to[i] = r; }
    for (var t = 0; t < ix.length; t += 3) { var a = to[ix[t]], b = to[ix[t + 1]], c = to[ix[t + 2]]; if (a !== b && b !== c && a !== c) { out[k++] = a; out[k++] = b; out[k++] = c; } }
    return out.slice(0, k); }
  var off = false; try { off = /[?&]logolod=0(&|#|$)/.test(w.location.search); } catch (e) { /* hors page */ }
  var CELLS = [{px: 48, cell: .03}, {px: 110, cell: .013}];   // px : demi-largeur du logo à l'écran, en pixels
  // Un seul tampon d'indices : maillage complet, puis les listes allégées ; at = décalage en octets.
  function pack(d, ix) { if (off) return {all: ix, lods: []};
    var L = CELLS.map(function (c) { return {px: c.px, s: lod(d, ix, c.cell)}; }), n = ix.length, all; L.forEach(function (l) { l.at = n * 2; l.n = l.s.length; n += l.n; });
    all = new Uint16Array(n); all.set(ix); L.forEach(function (l) { all.set(l.s, l.at / 2); l.s = null; }); return {all: all, lods: L}; }
  w.PDLogoLod = {lod: lod, pack: pack, CELLS: CELLS};
})(typeof window !== 'undefined' ? window : globalThis);
