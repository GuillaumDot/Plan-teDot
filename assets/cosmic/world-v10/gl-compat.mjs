// Convert our controlled GLSL ES 1.00 sources, not arbitrary third-party shaders.
export function isWebGL2(gl){return typeof gl.createVertexArray==='function'&&typeof gl.bindVertexArray==='function';}
export function shaderSource(source,stage,webgl2){
 if(!webgl2)return source;
 let code=source.replace(/\battribute\b/g,'in').replace(/\bvarying\b/g,stage==='vertex'?'out':'in').replace(/\btexture(?:2D|Cube)\b/g,'texture');
 if(stage==='fragment'){
  code=code.replace(/\bgl_FragColor\b/g,'pdFragment');
  const precision=/precision\s+(?:lowp|mediump|highp)\s+float\s*;/;
  if(!precision.test(code))throw Error('Fragment precision required');
  code=code.replace(precision,m=>m+'\nout vec4 pdFragment;');
 }
 return '#version 300 es\n'+code;
}
// VAO isolates index/attribute state. Host retains framebuffer, viewport,
// depth, blending, scissor and color mask; caller must configure those.
// Perf V10 : sauvegardes dans des emplacements réservés (pile pour les appels imbriqués), aucune allocation par image ; sous
// ?world10=1 les getParameter sont servis par le miroir gl-state (aucune attente de la carte).
const SAVES=[];let depth=0;
export function withSharedGL(gl,vao,draw){
 if(!vao)return draw();
 const sv=SAVES[depth]||(SAVES[depth]={vao:null,prog:null,ab:null,unit:0,tex:new Array(12).fill(null)});depth++;
 sv.vao=gl.getParameter(gl.VERTEX_ARRAY_BINDING);sv.prog=gl.getParameter(gl.CURRENT_PROGRAM);sv.ab=gl.getParameter(gl.ARRAY_BUFFER_BINDING);sv.unit=gl.getParameter(gl.ACTIVE_TEXTURE);
 let n=0;
 try{
  for(let i=0;i<4;i++){gl.activeTexture(gl.TEXTURE0+i);sv.tex[i*3]=gl.getParameter(gl.TEXTURE_BINDING_2D);sv.tex[i*3+1]=gl.getParameter(gl.TEXTURE_BINDING_CUBE_MAP);sv.tex[i*3+2]=gl.getParameter(gl.SAMPLER_BINDING);n=i+1;gl.bindSampler(i,null);}
  gl.bindVertexArray(vao);
  return draw();
 }finally{
  gl.bindVertexArray(sv.vao);gl.bindBuffer(gl.ARRAY_BUFFER,sv.ab);gl.useProgram(sv.prog);
  for(let i=0;i<n;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,sv.tex[i*3]);gl.bindTexture(gl.TEXTURE_CUBE_MAP,sv.tex[i*3+1]);gl.bindSampler(i,sv.tex[i*3+2]);sv.tex[i*3]=sv.tex[i*3+1]=sv.tex[i*3+2]=null;}
  gl.activeTexture(sv.unit);sv.vao=sv.prog=sv.ab=null;depth--;
 }
}
