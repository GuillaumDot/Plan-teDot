// Pack cosmique · LOT 3 : fabrique du tampon commun (maquettes du LOT 2 + maquettes des 7 mondes) hors du fil principal, une fois par session.
import {buildMegaVBO} from './mega-vbo-factory.mjs';
import {WORLD_MODELS} from './cosmic-world-models.mjs';
self.onmessage = () => {
  try {
    const a = buildMegaVBO(WORLD_MODELS);
    const atlas = {vertices: a.vertices, indices: a.indices, table: a.table, triangles: a.triangles, vertexCount: a.vertexCount, bytes: a.bytes};
    self.postMessage({ok: true, atlas}, [a.vertices, a.indices.buffer]);
  } catch (e) { self.postMessage({ok: false, error: String(e?.message ?? e)}); }
};
