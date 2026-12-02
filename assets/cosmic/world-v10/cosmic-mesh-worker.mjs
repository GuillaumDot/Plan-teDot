// Pack cosmique · LOT 2 : construction des maquettes (et cuisson de leur occlusion) hors du fil principal, une fois par session.
import {sliceMeshes} from './cosmic-meshes.mjs';
self.onmessage = () => {
  try {
    const meshes = sliceMeshes().map(m => ({vertices: m.vertices, indices: m.indices, triangles: m.triangles, vertexCount: m.vertexCount}));
    self.postMessage({ok: true, meshes}, meshes.flatMap(m => [m.vertices, m.indices.buffer]));
  } catch (e) { self.postMessage({ok: false, error: String(e?.message ?? e)}); }
};
