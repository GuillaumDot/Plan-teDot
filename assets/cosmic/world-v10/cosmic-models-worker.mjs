// Pack cosmique · LOT 3 : fabrique du tampon commun (maquettes du LOT 2 + maquettes des 7 mondes) hors du fil principal, une fois par session.
import {buildWorldAtlas} from './cosmic-world-models.mjs';
self.onmessage = async ({data}) => {
  try {
    const a = await buildWorldAtlas(data?.arcade === true);
    const atlas = {vertices: a.vertices, indices: a.indices, table: a.table, triangles: a.triangles, vertexCount: a.vertexCount, bytes: a.bytes};
    self.postMessage({ok: true, atlas}, [a.vertices, a.indices.buffer]);
  } catch (e) { self.postMessage({ok: false, error: String(e?.message ?? e)}); }
};
