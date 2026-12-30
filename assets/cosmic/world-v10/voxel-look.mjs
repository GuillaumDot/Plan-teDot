// PlanèteDot V10.10 (Claude, 30/12/2026) · rendu voxel du village : tonalité partagée par le sol, le ciel et les objets (mêmes noirs, mêmes
// couleurs), matières en blocs (chaque brique, planche ou tuile a sa nuance), toits variés, pied des murs assombri, vitres qui reflètent
// le ciel, contre-jour doux. Remplacements appliqués au shader des objets (cosmic-instances-glsl.mjs inchangé) ; ?cpack110=0 : V10.9.
export const TONE = `vec3 pdTone(vec3 c){c=max(c,vec3(0.))*1.12;c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);float y=dot(c,vec3(.3,.59,.11));return pow(max(mix(vec3(y),c,1.08),vec3(0.)),vec3(1./2.2));}`;
const swap = (s, a, b) => { if (!s.includes(a)) throw Error('voxel-look : ' + a.slice(0, 40)); return s.replace(a, b); };
export function voxelVS(s){ s = swap(s, 'out vec3 vInfo;', 'out vec3 vInfo;\nout vec3 vLoc;'); return swap(s, '  vInfo = aInfo.xyz;', '  vInfo = aInfo.xyz; vLoc = aPos;'); }
export function voxelFS(s){
  s = swap(s, 'in vec3 vInfo;', 'in vec3 vInfo;\nin vec3 vLoc;\n' + TONE + `
float pdCell(vec3 p){return fract(sin(dot(floor(p),vec3(127.1,311.7,74.7)))*43758.5453);}`);
  s = swap(s, 'vec3(.42,.15,.09), vec3(.15,.16,.18), vec3(.25,.3,.27)', 'vec3(.47,.15,.075), vec3(.13,.17,.25), vec3(.34,.21,.11)');
  s = swap(s, 'albedo = ROOFS[int(outfit % 3u)];', 'albedo = ROOFS[int((outfit + seed) % 3u)];');
  s = swap(s, '  vec3 N = normalize(vNrm),', `  float eyeD = length(uEye - vPos), fine = 1. - smoothstep(26., 70., eyeD);
  if (uKind == 0 && mat != 4 && mat != 7){   // blocs : rangées décalées, joints fins, nuance par bloc
    vec3 k = mat == 3 ? vec3(2.6, 5.2, 2.6) : mat == 0 ? vec3(2.2, 3.4, 2.2) : mat == 2 || mat == 5 ? vec3(1.4, 4.5, 1.4) : vec3(1.6, 2.6, 1.6), q = vLoc * k + 1e-3; q.xz += .5 * mod(floor(q.y), 2.);
    float j = abs(fract(q.y) - .5) * 2., tint = pdCell(q + float(seed));
    albedo *= mix(1., (.86 + .26 * tint) * (1. - .22 * smoothstep(.8, .98, j)), fine * (mat == 1 ? .45 : 1.));
  }
  if (uKind == 0){ float hB = dot(vPos, uUp); ao *= .62 + .38 * smoothstep(0., 1.5, hB); albedo = mix(albedo, vec3(.21, .15, .1), .35 * (1. - smoothstep(0., .7, hB))); }
  vec3 N = normalize(vNrm),`);
  s = swap(s, '  vec3 ambient = albedo * ao', '  if (mat == 4) direct += uSky * (1.6 + 2.6 * max(reflect(-V, N).y, 0.)) * (.25 + .75 * fres) * (1. - uNight);\n  direct *= 1.75; direct += albedo * uSun * pow(1. - max(dot(N, V), 0.), 4.) * .22 * smoothstep(-.3, .5, -dot(L, V)) ;\n  vec3 ambient = 2.1 * albedo * ao');
  s = swap(s, '  c = c / (1. + c);\n  outColor = vec4(pow(max(c, vec3(0.)), vec3(1. / 2.2)), 1.);', '  outColor = vec4(pdTone(c), 1.);');
  return s;
}
