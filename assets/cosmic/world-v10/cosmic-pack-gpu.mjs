// Pack cosmique · LOT 2 (Claude, 02/12/2026) : bloc uniforme CosmicPack côté GPU.
// Un seul tampon de 384 octets (24 vec4, std140), un seul bufferSubData par image, partagé par tous les programmes du pack
// au point de liaison 3. Aucun état WebGL laissé derrière soi : chaque appel rend la liaison qu'il a trouvée.
import {PACK_BYTES, PACK_BINDING, PACK_FLOATS} from './cosmic-contracts.mjs';
export function createPackBuffer(gl) {
  if (!gl || typeof gl.bindBufferBase !== 'function') throw Error('CosmicPack : WebGL2 requis');
  const buffer = gl.createBuffer();
  if (!buffer) throw Error('CosmicPack : allocation refusée');
  const prev = gl.getParameter(gl.UNIFORM_BUFFER_BINDING);
  gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
  gl.bufferData(gl.UNIFORM_BUFFER, PACK_BYTES, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.UNIFORM_BUFFER, prev);
  let sent = -1, closed = false, bound = false, uploads = 0;
  const saved = [null, null];   // liaison indexée 3 et liaison générique trouvées à bind() (tableau réutilisé : rien d'alloué par image)
  return {
    // Relie le bloc d'un programme au point 3 et vérifie sa taille (384 octets) : un bloc mal aligné est refusé, pas rattrapé.
    attach(program, label = 'cosmic') {
      const index = gl.getUniformBlockIndex(program, 'CosmicPack');
      if (index === gl.INVALID_INDEX) return false;
      const size = gl.getActiveUniformBlockParameter(program, index, gl.UNIFORM_BLOCK_DATA_SIZE);
      if (size !== PACK_BYTES) throw Error(`CosmicPack ${label} : ${size} octets au lieu de ${PACK_BYTES}`);
      gl.uniformBlockBinding(program, index, PACK_BINDING);
      return true;
    },
    // Un seul envoi par image (frameId) : les appels suivants de la même image ne renvoient rien.
    upload(pack, frameId) {
      if (closed || frameId === sent) return false;
      if (!pack || pack.length !== PACK_FLOATS) throw Error('CosmicPack : 96 flottants attendus');
      sent = frameId; uploads++;
      if (bound){ gl.bufferSubData(gl.UNIFORM_BUFFER, 0, pack); return true; }   // déjà lié par bind() : aucune requête d'état de plus
      const prevBuf = gl.getParameter(gl.UNIFORM_BUFFER_BINDING);
      gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, pack);
      gl.bindBuffer(gl.UNIFORM_BUFFER, prevBuf);
      return true;
    },
    // Liaison indexée pendant les dessins du pack, puis restitution de celle d'avant (autres modules, autres moteurs).
    bind() {
      if (closed || bound) return;
      saved[0] = gl.getIndexedParameter(gl.UNIFORM_BUFFER_BINDING, PACK_BINDING); saved[1] = gl.getParameter(gl.UNIFORM_BUFFER_BINDING);
      gl.bindBufferBase(gl.UNIFORM_BUFFER, PACK_BINDING, buffer);   // lie aussi la cible générique
      bound = true;
    },
    unbind() {
      if (!bound) return;
      gl.bindBufferBase(gl.UNIFORM_BUFFER, PACK_BINDING, saved[0]);
      gl.bindBuffer(gl.UNIFORM_BUFFER, saved[1]);
      saved[0] = saved[1] = null; bound = false;
    },
    dispose() { if (closed) return; closed = true; gl.deleteBuffer(buffer); },
    get bytes() { return closed ? 0 : PACK_BYTES; },
    get uploads() { return uploads; }
  };
}
