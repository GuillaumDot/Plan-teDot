// Pack cosmique · LOT 5 (Claude, 02/12/2026) : programme GLSL ES 3.00 des objets instanciés, sorti de cosmic-instances.mjs
// (verrou : fichiers ≤ 350 lignes). Vertex : animation des organes par partId (LOT 4) et poses des habitants (LOT 5 : marche,
// travail, feu, abri, manifestation) ; fragment : matières, 4 couches de tenue des habitants, feuillage des props, héros.
// LOT 6 : piles du Blitz (banque tactique) : couleurs de la doctrine au village, Dissonants sourds, liseré de faction plafonné.
// LOT 7 : 4 signaux musicaux (cpAudB basses, cpAudM médiums, cpAudA aigus, cpAudDrop) : échappements, flotte, feux et forges aux basses ;
// tissus, fanions, queues et brume aux médiums ; fenêtres, hublots et prismes qui scintillent aux aigus ; drop bref sur les prismes.
// Le solide ne bouge jamais : seuls les organes, les tissus, la lumière et l'air réagissent ; toute émission reste plafonnée (CLIMATE.w).
// LOT 8 : classe ROCK (5) : ceinture d'astéroïdes (échelle non uniforme et culbute lente tirées de la graine), météores (culbute rapide),
// traînées d'entrée (étirées par la phase, inclinées à l'angle d'entrée), roches refroidies ; capsules-émissaires (bande peinte au biome
// d'origine) ; Voyageurs de Piste (faction 7) vêtus aux couleurs de leur planète d'origine ; chaleur ambre plafonnée (verrou OLED #5B).
import {COSMIC_PACK_UBO_GLSL, COSMIC_AUDIO_GLSL, COSMIC_DECODE_GLSL} from './cosmic-contracts.mjs';
import {ENTRY_PITCH} from '../../../src/vbo/orbital-events-vbo.mjs';
export const VS = `#version 300 es
precision highp float;
precision highp int;
${COSMIC_PACK_UBO_GLSL}
${COSMIC_AUDIO_GLSL}
${COSMIC_DECODE_GLSL}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aInfo;
layout(location=3) in vec4 aInst;
layout(location=4) in uint aMeta;
uniform mat4 uMVP;
uniform vec3 uEast, uUp, uNorth;
uniform int uKind;    // classe d'animation (ANIM de mega-vbo-factory.mjs) : 0 bâtiment, 1 personnage, 2 véhicule, 3 vaisseau, 4 créature, 5 roche
// Pivots (repère de la maquette) : 0 à 2 = organes 1 à 3 ; 3 à 7 = moyeux 1 à 5 désignés par le sommet (aInfo.w : roues, ailes).
// w = axe (0 x, 1 y, 2 z) ; + 4 : balancement aller-retour au lieu d'une rotation continue ; w < 0 : organe fixe.
uniform vec4 uPivots[8];
uniform vec4 uBeat;   // phase du battement (tours), amplitude 0..1, angle lent, croissance
out vec3 vPos;
out vec3 vNrm;
out vec3 vInfo;
flat out uint vMeta;
vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
// Pivot d'un sommet : son moyeu propre s'il en a un, sinon celui de son organe.
vec4 pivotOf(int part, int hub){ return hub > 0 ? uPivots[clamp(hub + 2, 3, 7)] : uPivots[clamp(part - 1, 0, 2)]; }
// Rotation d'un organe autour de son pivot (axe x, y ou z) ; la normale tourne avec lui.
void turn(inout vec3 p, inout vec3 n, vec4 pv, float a){
  if (pv.w < -.5) return;
  float ax = mod(pv.w, 4.);
  vec3 q = p - pv.xyz;
  if (ax < .5){ q.yz = rot2(q.yz, a); n.yz = rot2(n.yz, a); }
  else if (ax < 1.5){ q.xz = rot2(q.xz, a); n.xz = rot2(n.xz, a); }
  else { q.xy = rot2(q.xy, a); n.xy = rot2(n.xy, a); }
  p = q + pv.xyz;
}
// Angle d'un organe : rotation continue, ou balancement si son pivot le demande (w ≥ 4).
float organ(vec4 pv, float spinA, float swayA){ return pv.w > 3.5 ? swayA : spinA; }
void main(){
  vec3 sw = cpPosW(aInst.w);
  int part = int(aInfo.z * 255. + .5), hub = int(aInfo.w * 255. + .5);
  vec3 p = aPos, n = aNrm, off = vec3(0.);
  float amp = uBeat.y, beat = uBeat.x + sw.z, t = uCosmicPack[4].w, yaw = sw.y;
  uint pose = cpPose(aMeta);
  if (uKind == 1){
    // Personnages : genoux au tempo (organe 1 = jambes), cheveux, cape et pans de manteau (2) qui flottent,
    // bras droit et objet tenu (3) qui se balancent autour de l'épaule ; pose 1 : salut ; pose 2 : petits sauts.
    // LOT 5 (démographie) : 3 marche (jambes en ciseaux sur la phase du pas sw.z, bras en balancier, petit rebond), 4 travail
    // (bras qui frappe au tempo), 5 mains vers le feu, 6 bras au-dessus de la tête (abri), 7 poing levé (manifestation, au tempo).
    float bounce = .5 - .5 * cos(6.2831853 * beat), st = sin(6.2831853 * sw.z), sb = sin(3.1415927 * beat);
    float knee = amp * bounce * (pose == 2u ? .09 : .05);
    vec4 hip = uPivots[0], arm = uPivots[2];
    float hipY = hip.w < -.5 ? .47 : hip.y;
    bool walk = pose == 3u;
    if (walk){ if (part == 1 && hip.w > -.5) turn(p, n, vec4(hip.xyz, 0.), (aPos.x < 0. ? .45 : -.45) * st); p.y += .025 * abs(st); }
    else if (part == 1) p.y *= 1. - knee; else p.y -= hipY * knee;
    if (pose == 2u && part != 1) p.y += amp * .06 * max(0., sin(3.1415927 * fract(beat)));
    if (part == 2) p.x += .012 * amp * sin(6.2831853 * beat + p.y * 9.) * (1. + 1.4 * cpAudM);   // tissus : médiums
    if (arm.w > -.5){
      vec4 fwd = vec4(arm.xyz, 0.);   // même épaule, axe x : le bras va vers l'avant ou l'arrière
      if (part == 3){
        if (walk) turn(p, n, fwd, .4 * st);
        else if (pose == 4u) turn(p, n, fwd, -1.1 - .45 * sin(6.2831853 * (beat + sw.z)));
        else if (pose == 5u) turn(p, n, fwd, -1.25 + .06 * sb);
        else turn(p, n, arm, pose == 1u ? 2.35 + .35 * sb : pose == 6u ? 2.75 : pose == 7u ? 2.95 + .2 * sb : .1 * sin(3.1415927 * beat + 6.2831853 * sw.z) + .06 * amp * cpAudB);
      }
    } else if (pose == 1u && aPos.x > .14 && aPos.y > .42 && aPos.y < .83){
      // habitant du LOT 2 (maquette sans pivots) : bras levé repéré par sa position
      float a = 2.35 + .35 * sin(6.2831853 * beat * .5);
      vec2 q = rot2(p.xy - vec2(.185, .80), a); p.xy = q + vec2(.185, .80);
      n.xy = rot2(n.xy, a);
    }
    float sway = walk ? 0. : .1 * amp * sb;
    p.xz = rot2(p.xz, sway); n.xz = rot2(n.xz, sway);
  } else if (uKind == 2){
    // Véhicule : châssis fixe (0). Pose 1 = manœuvre (aller-retour de ±1,2 u sur son axe) : chaque roue (1) tourne autour
    // de son essieu de la distance parcourue ; échappements (2) qui vibrent et s'étirent au kick ; tourelle, grue (3) qui se balancent.
    float d = pose == 1u ? 1.2 * sin(6.2831853 * (t / 16. + sw.z)) : 0.;
    if (part == 1){ vec4 pv = pivotOf(1, hub); if (pv.w < -.5) p.y += .012 * cpAudB * sin(t * 31. + p.z * 3.); else turn(p, n, pv, d / max(pv.y, .2)); }   // sans moyeu (porte-convoi du LOT 2) : roues au ralenti du moteur
    if (part == 2){
      vec4 pv = pivotOf(2, hub);
      p.xz += .006 * (1. + 2. * cpAudB) * vec2(sin(t * 61. + p.y * 13.), cos(t * 53. + p.y * 11.));   // échappements : basses
      if (pv.w > -.5) p.y = pv.y + (p.y - pv.y) * (1. + .12 * cpAudB + .08 * cpAudDrop);
    }
    if (part == 3){ vec4 pv = pivotOf(3, hub); turn(p, n, pv, organ(pv, uBeat.z, .28 * sin(6.2831853 * (t / 7.2 + sw.z)) * (1. + .6 * cpAudM) + .12 * amp * cpAudB)); }   // fanion : médiums
    p.z += d;
  } else if (uKind == 3){
    // Vaisseau (verrou gazeuse : rien ne touche un sol) : coque fixe (0) qui flotte ; nacelles de portance (1) en bascule douce
    // et au kick ; anneaux-prismes (2) en rotation continue (sens alternés d'un moyeu à l'autre) ; tourelle, grue, fanion (3)
    // qui se balancent, ou balise qui tourne avec les basses (Citadelle).
    float ph = 6.2831853 * (uBeat.x * .25 + sw.z);
    if (part == 1) turn(p, n, pivotOf(1, hub), .12 * sin(ph) + .18 * amp * cpAudB);
    if (part == 2) turn(p, n, pivotOf(2, hub), (uBeat.z + .25 * cpAudA + .3 * cpAudDrop) * (hub == 0 ? .5 : hub == 2 || hub == 4 ? -1.3 : .9));   // prismes : aigus, drop
    if (part == 3){ vec4 pv = pivotOf(3, hub); turn(p, n, pv, organ(pv, uBeat.z * 2. + 1.5 * amp * cpAudB, .3 * sin(ph * .5) * (1. + .5 * cpAudM) + .15 * amp * cpAudB)); }
    p.y += .06 * sin(ph * .5);
  } else if (uKind == 4){
    // Créature (dragons) : corps fixe (0) ; ailes (1) qui battent en miroir autour de leur moyeu ; queue (2) qui ondule ;
    // cou et tête (3) qui se balancent. Pose 1 : vol circulaire au-dessus du village (rayon 7 u, un tour en 24 s, incliné).
    bool fly = pose == 1u;
    float ph = 6.2831853 * (t * (fly ? .45 : .3) + sw.z);
    if (part == 1) turn(p, n, pivotOf(1, hub), ((fly ? .55 : .22) * sin(ph) + .1 * amp * cpAudB) * (aPos.x < 0. ? -1. : 1.));
    if (part == 2) turn(p, n, pivotOf(2, hub), .3 * sin(ph * .5) * (1. + .5 * cpAudM));
    if (part == 3) turn(p, n, pivotOf(3, hub), .12 * sin(ph * .25) + .1 * amp * cpAudB);
    p.y += (fly ? .2 : .02) * sin(ph);
    if (fly){
      float th = 6.2831853 * (t / 24. + sw.z);
      p.xy = rot2(p.xy, .28); n.xy = rot2(n.xy, .28);
      yaw = -th; off = vec3(7. * cos(th), 0., 7. * sin(th));
    }
  } else if (uKind == 5){
    // LOT 8 · roches (orbital-events-vbo.mjs) : pose 0 ceinture (culbute lente), 1 météore (culbute rapide), 2 traînée (étirée par la
    // phase, +y du modèle couché à l'angle d'entrée vers l'arrière de la trajectoire), 3 roche refroidie (immobile). Échelle non uniforme
    // (3 axes, ×1 à ×1,55) et axe de culbute tirés de la graine : une seule maquette, autant de formes et d'allures que de roches.
    uint sd = cpBits(aMeta, 24u, 8u);
    if (pose == 2u){ p.y *= .15 + .85 * sw.z; p.yz = rot2(p.yz, ${ENTRY_PITCH.toFixed(5)}); n.yz = rot2(n.yz, ${ENTRY_PITCH.toFixed(5)}); }
    else {
      vec3 k = 1. + .55 * vec3(float(sd & 3u), float((sd >> 2u) & 3u), float((sd >> 4u) & 3u)) / 3.;
      p *= k; n /= k;
      if (pose < 2u){
        float a = t * (pose == 1u ? 2.4 : .05 + .07 * float(sd >> 6u)) + 6.2831853 * sw.z, c = cos(a), s = sin(a);
        vec3 ax = normalize(vec3(float(sd & 7u) - 3.5, 2.5, float((sd >> 3u) & 7u) - 3.5));
        p = p * c + cross(ax, p) * s + ax * dot(ax, p) * (1. - c);
        n = n * c + cross(ax, n) * s + ax * dot(ax, n) * (1. - c);
      }
    }
  } else {
    // Bâtiment : murs fixes ; l'organe 3 (ailes, lentilles, anneaux) tourne lentement, ou se balance (grues).
    if (part == 3){ vec4 pv = pivotOf(3, hub); turn(p, n, pv, organ(pv, uBeat.z * .6, .35 * sin(6.2831853 * (t / 9. + sw.z)) * (1. + .5 * cpAudM))); }
    // LOT 5 : flamme des feux de camp (props, matière d'instance 16, sommets en lave) qui vacille et s'élève aux basses.
    if (cpMaterial(aMeta) == 16u && int(aInfo.x * 255. + .5) == 24) p.y *= 1. + .16 * sin(t * 9. + sw.z * 40.) + .18 * amp * cpAudB + .1 * cpAudDrop;   // forge : basses, drop
  }
  if (cpIsHero(aMeta)) p *= 1.25;   // héros : échelle × 1,25 (bit isHero), liseré doré dans le fragment
  float s = sw.x;
  p *= s;
  vec2 h = rot2(p.xz, -yaw); n.xz = rot2(n.xz, -yaw);
  vec3 local = aInst.xyz + off + vec3(h.x, p.y, h.y);   // aInst.y < 0 : bâtiment encore sous terre (croissance d'un stade, 1,8 s)
  vPos = uEast * local.x + uUp * local.y + uNorth * local.z;
  vNrm = uEast * n.x + uUp * n.y + uNorth * n.z;
  vInfo = aInfo.xyz;
  vMeta = aMeta;
  gl_Position = uMVP * vec4(vPos, 1.);
}`;
export const FS = `#version 300 es
precision highp float;
precision highp int;
${COSMIC_PACK_UBO_GLSL}
${COSMIC_AUDIO_GLSL}
${COSMIC_DECODE_GLSL}
in vec3 vPos;
in vec3 vNrm;
in vec3 vInfo;
flat in uint vMeta;
uniform int uKind;
uniform vec3 uEye, uLight, uUp, uSun, uSky, uBounce;
uniform float uNight;
uniform vec4 uLamp;   // position de la lanterne (repère du site, u) et puissance
uniform vec4 uFog;    // couleur de l'air et densité par u
out vec4 outColor;
// Matières (linéaires) : albédo, rugosité. Index = MAT de cosmic-meshes.mjs (0 à 18), puis WORLD_MAT de mega-vbo-factory.mjs (19 à 31).
const vec4 MATS[32] = vec4[32](
  vec4(.33,.31,.28,.9), vec4(.74,.68,.58,.85), vec4(.27,.17,.10,.75), vec4(.42,.15,.09,.7), vec4(.035,.05,.065,.06),
  vec4(.22,.11,.06,.6), vec4(.52,.53,.55,.35), vec4(.9,.78,.55,.4), vec4(.5,.34,.24,.6), vec4(.5,.12,.08,.85),
  vec4(.1,.11,.14,.9), vec4(.08,.05,.03,.7), vec4(.66,.4,.06,.45), vec4(.035,.035,.04,.92), vec4(.22,.2,.18,.5),
  vec4(.43,.3,.16,.8), vec4(.42,.18,.11,.85), vec4(.07,.05,.04,.8), vec4(.8,.8,.74,.1),
  vec4(.55,.72,.85,.25), vec4(.86,.89,.92,.8), vec4(.72,.6,.48,.85), vec4(.78,.76,.72,.3), vec4(.06,.055,.05,.75),
  vec4(.2,.05,.01,.6), vec4(.36,.2,.11,.7), vec4(.42,.3,.68,.2), vec4(.03,.025,.04,.25), vec4(.6,.62,.66,.35),
  vec4(.05,.12,.16,.3), vec4(.7,.62,.48,.9), vec4(.62,.46,.16,.3));
const vec3 SKIN[6] = vec3[6](vec3(.53,.36,.25), vec3(.42,.27,.18), vec3(.30,.18,.11), vec3(.62,.45,.34), vec3(.2,.12,.08), vec3(.48,.33,.22));
const vec3 TOPS[8] = vec3[8](vec3(.55,.12,.08), vec3(.1,.22,.45), vec3(.12,.35,.18), vec3(.62,.45,.12), vec3(.35,.12,.4), vec3(.75,.72,.65), vec3(.08,.3,.38), vec3(.45,.22,.1));
const vec3 BOTTOMS[4] = vec3[4](vec3(.1,.11,.15), vec3(.2,.16,.12), vec3(.08,.14,.22), vec3(.25,.24,.22));
const vec3 HAIRS[5] = vec3[5](vec3(.03,.02,.015), vec3(.1,.06,.03), vec3(.3,.18,.08), vec3(.45,.35,.18), vec3(.2,.2,.2));
const vec3 PAINTS[4] = vec3[4](vec3(.66,.4,.06), vec3(.12,.3,.55), vec3(.55,.1,.07), vec3(.2,.35,.18));
const vec3 ROOFS[3] = vec3[3](vec3(.42,.15,.09), vec3(.15,.16,.18), vec3(.25,.3,.27));
// Héros (bit isHero) : tenue et écailles (CLOTH_TOP) aux couleurs de la doctrine de leur planète (0 à 6, MASTER_BUILD_V2 §D).
const vec3 DOCTRINE[7] = vec3[7](vec3(.22,.42,.18), vec3(.36,.2,.6), vec3(.06,.33,.42), vec3(.6,.72,.84), vec3(.55,.08,.08), vec3(.75,.58,.22), vec3(.45,.26,.14));
// LOT 5 : métiers des habitants (cultivateur, artisan, pêcheur, garde, marchand, érudit, enfant) ; feuillage des props et accent
// des héros par biome (earth, aquatic, rock, volcanic, ice, spectralMetallic, gas : BIOMES de src/vbo/micro-props.mjs).
const vec3 METIER[7] = vec3[7](vec3(.32,.4,.16), vec3(.5,.3,.14), vec3(.12,.3,.45), vec3(.42,.1,.1), vec3(.42,.16,.42), vec3(.14,.16,.34), vec3(.75,.55,.12));
const vec3 FOLIAGE[7] = vec3[7](vec3(.13,.3,.08), vec3(.16,.36,.1), vec3(.26,.34,.13), vec3(.2,.16,.12), vec3(.07,.18,.12), vec3(.28,.18,.42), vec3(.2,.3,.12));
const vec3 BIOME[7] = vec3[7](vec3(.25,.4,.15), vec3(.1,.35,.5), vec3(.45,.25,.12), vec3(.6,.15,.05), vec3(.7,.8,.9), vec3(.4,.25,.65), vec3(.7,.55,.2));
void main(){
  int mat = int(vInfo.x * 255. + .5);
  float ao = vInfo.y;
  vec4 M = MATS[clamp(mat, 0, 31)];
  vec3 albedo = M.rgb; float rough = M.a, metal = mat == 6 || mat == 14 || mat == 25 || mat == 28 || mat == 31 ? .8 : 0.;
  uint seed = cpBits(vMeta, 24u, 8u), outfit = cpOutfit(vMeta), imat = cpMaterial(vMeta);
  bool citizen = imat == 8u;            // habitant de la démographie : identité sur 6 bits, usure sur les 2 bits hauts
  uint idn = citizen ? seed & 63u : seed;
  if (mat == 8) albedo = SKIN[int(idn % 6u)];
  else if (mat == 9) albedo = citizen ? METIER[int(min(outfit >> 1u, 6u))] * ((outfit & 1u) == 1u ? .78 : 1.) : TOPS[int((seed * 7u + outfit) % 8u)];
  else if (mat == 10) albedo = BOTTOMS[int((idn / 3u) % 4u)];
  else if (mat == 11) albedo = HAIRS[int((idn * 3u + 1u) % 5u)];
  else if (mat == 12) albedo = PAINTS[int(outfit % 4u)];
  else if (mat == 3) albedo = ROOFS[int(outfit % 3u)];
  if (imat == 16u && mat == 9) albedo = FOLIAGE[int(min(outfit, 6u))] * (.85 + .3 * cpSeedColor(vMeta));   // feuillage des props
  // LOT 6 · Blitz (banque tactique : ARBITER.w ≥ 0,5) : les habitants sont à l'abri ; les bits de riposte des piles ne disent plus la
  // loyauté. Le village porte les couleurs de sa doctrine, les Dissonants (matière d'instance 21) une teinte sourde.
  bool tactical = uCosmicPack[5].w >= .5;
  if (citizen && (mat == 9 || mat == 10)){
    // 4 couches de tenue : métier (couleur ci-dessus), loyauté (riposteState : 0 fidèle aux couleurs de la doctrine, 2 terne,
    // 3 brassard rouge des manifestants), climat (givre, pluie, poussière, plus bas), usure (2 bits hauts de la graine).
    uint band = tactical || cpFaction(vMeta) == 7u ? 0u : cpRiposte(vMeta), wear = seed >> 6u;
    if (band == 0u && mat == 9 && cpFaction(vMeta) != 7u) albedo = mix(albedo, DOCTRINE[int(min(cpFaction(vMeta), 6u))], tactical ? .6 : .35);
    if (band == 2u) albedo = mix(albedo, vec3(dot(albedo, vec3(.3, .59, .11))), .45);
    if (band == 3u && mat == 9) albedo = mix(albedo, vec3(.62, .06, .04), .55);
    albedo *= 1. - .1 * float(wear); rough = min(1., rough + .05 * float(wear));
  }
  if (imat == 21u && (mat == 3 || mat == 9 || mat == 10 || mat == 12)) albedo = vec3(.2, .16, .24) * (mat == 10 ? .65 : 1.);
  // LOT 8 : bande peinte de la capsule-émissaire et tenue des Voyageurs de Piste (faction 7) : biome de leur planète d'origine (tenue).
  if (imat == 22u && mat == 12) albedo = BIOME[int(min(outfit, 6u))] * .85;
  if (citizen && cpFaction(vMeta) == 7u && (mat == 9 || mat == 10)) albedo = BIOME[int(min(outfit, 6u))] * (mat == 9 ? .92 : .42);
  bool hero = cpIsHero(vMeta);
  if (hero && mat == 9) albedo = mix(DOCTRINE[int(min(cpFaction(vMeta), 6u))], BIOME[int(min(outfit, 6u))], .3);   // biome d'évolution
  if (hero && mat == 10) albedo = BIOME[int(min(outfit, 6u))] * .8;
  vec3 N = normalize(vNrm), V = normalize(uEye - vPos), L = normalize(uLight);
  if (uKind > 0 && uKind < 5){
    // Climat du site (bits givre, mouillé, poussière) sur les personnages, véhicules et créatures.
    uint fx = cpClimateFx(vMeta); float upF = max(dot(N, uUp), 0.);
    if ((fx & 1u) != 0u) albedo = mix(albedo, vec3(.86, .9, .95), .35 * upF);
    if ((fx & 2u) != 0u){ albedo *= .82; rough *= .6; }
    if ((fx & 4u) != 0u) albedo = mix(albedo, vec3(.62, .5, .36), .18 * (.4 + .6 * upF));
  }
  // LOT 8 : roche de la ceinture dans l'ombre de la planète (bit 0 de la tenue, posé par le CPU) : plus de soleil direct.
  float nl = uKind == 5 && (outfit & 1u) == 1u ? 0. : max(dot(N, L), 0.), up = dot(N, uUp);
  vec3 H = normalize(L + V);
  float fres = .04 + .96 * pow(1. - max(dot(H, V), 0.), 5.);
  vec3 f0 = mix(vec3(.04), albedo, metal);
  float spec = pow(max(dot(N, H), 0.), mix(220., 6., rough)) * mix(1., .25, rough);
  vec3 direct = (albedo * (1. - metal) * (1. - fres) + mix(f0, vec3(1.), fres) * spec) * nl * uSun;
  // Ciel (demi-sphère) + rebond du sol, pondérés par l'occlusion cuite.
  vec3 ambient = albedo * ao * (uSky * (.6 + .4 * up) + uBounce * (.5 - .5 * up));
  // Lanterne : la nuit, une lumière chaude près de la porte (atténuation douce, pas d'ombre).
  vec3 toLamp = uLamp.xyz - vPos; float dl = dot(toLamp, toLamp);
  vec3 lamp = albedo * vec3(1., .66, .34) * uLamp.w * max(dot(N, toLamp * inversesqrt(max(dl, 1e-4))), 0.) / (dl + .6);
  float cap = clamp(uCosmicPack[6].w, 0., .25), tNow = uCosmicPack[4].w;
  float pulse = 1. + min(.12 * cpAudB + .08 * cpAudDrop, min(.2, cap));
  // LOT 7 · aigus : chaque fenêtre (cellule de 0,43 u) scintille avec sa propre phase, +30 % au plus et jamais au-delà du plafond.
  float cell = fract(sin(dot(floor(vPos * 2.3), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float twinkle = 1. + min(.3 * cpAudA * (.5 + .5 * sin(tNow * 11. + cell * 40.)), cap);
  vec3 emit = vec3(0.);
  if (mat == 4 && uKind == 0) emit = vec3(1., .6, .28) * 1.35 * uNight * pulse * twinkle;        // fenêtres des bâtiments
  if (mat == 4 && uKind == 3) emit = vec3(.55, .8, 1.) * (.2 + 1.1 * uNight) * pulse * twinkle;   // hublots de la flotte
  if (mat == 24) emit = vec3(1., .32, .06) * (.9 + .5 * cpAudB + min(.3 * cpAudDrop, cap));        // lave, braises, forges : basses
  if (mat == 26){   // prismes et cristal arcanique : teinte spectrale qui glisse avec les aigus ; drop = éclat bref, plafonné
    vec3 prism = mix(vec3(.55, .35, 1.), vec3(.3, .62, .95), .5 + .5 * sin(dot(vPos, vec3(1.7, 2.3, 1.1)) + tNow * 2. + 3. * cpAudA));
    emit = prism * ((.12 + .9 * uNight) * pulse + min(.35 * cpAudA + .5 * cpAudDrop, .6 * cap));
  }
  if (mat == 29) emit = vec3(.3, .85, 1.) * (.6 + .9 * cpAudB);                         // moteurs de la flotte : basses
  if (mat == 7) emit = vec3(1., .72, .38) * (.15 + 3.2 * uNight) * pulse;               // lanterne
  if (mat == 18) emit = vec3(.95, .93, .85) * 2.2 * uNight;                             // phares
  if (mat == 14) emit = vec3(1., .42, .12) * (.05 + .55 * cpAudB);                    // échappement qui rougeoie aux basses
  if (mat == 4 && uKind == 2) emit = vec3(.08, .1, .12) * uNight;
  // LOT 8 : traînée d'entrée et faces chaudes du météore (chaleur dans l'occlusion : tête 1, queue 0,35) ; roche refroidie (pose 3) presque
  // éteinte ; ambre-orangé plafonné en linéaire (verrou OLED #5B : CLIMATE.w), jamais la couleur de base.
  if (uKind == 5 && mat == 24) emit = min(vec3(1., .5, .16) * (.35 + .65 * ao) * (cpPose(vMeta) == 3u ? .16 : 1.) * (1. + .25 * cpAudB),
    vec3(.9 * clamp(uCosmicPack[6].w, .35, 1.)));
  if (hero) emit += vec3(1., .74, .28) * pow(1. - max(dot(N, V), 0.), 3.) * (.5 + .5 * uNight) * pulse;   // liseré doré des héros
  // Blitz : liseré de faction (banque 16 village, 17 Dissonants : couleur, force), plus vif sur la pile active (riposte 3), terne
  // après sa riposte (2) ; émission plafonnée en linéaire (verrou OLED, CLIMATE.w), jamais la couleur de base.
  if (tactical && (citizen || hero || imat >= 20u)){
    uint rp = cpRiposte(vMeta); vec4 R = imat == 21u ? uCosmicPack[17] : uCosmicPack[16];
    float rim = pow(1. - max(dot(N, V), 0.), 2.) * R.w * (rp == 3u ? 1.8 : rp == 2u ? .45 : 1.) * uCosmicPack[5].w;
    emit += min(R.rgb * rim, vec3(.32 * clamp(uCosmicPack[6].w, .35, 1.)));
  }
  vec3 c = direct + ambient + lamp + emit;
  float dist = length(uEye - vPos);
  c = mix(c, uFog.rgb, 1. - exp(-dist * uFog.w * (1. + .35 * cpAudM)));   // brume qui respire aux médiums (comme le sol)
  c = c / (1. + c);
  outColor = vec4(pow(max(c, vec3(0.)), vec3(1. / 2.2)), 1.);
}`;
