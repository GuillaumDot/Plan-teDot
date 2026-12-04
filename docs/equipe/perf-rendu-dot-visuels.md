# Perf & rendu V10 · direction artistique des planètes · Dot Visuels

04.12.2026, ~18:10 (heure de Paris). Demande de Dot : 60 fps sur iPhone et meilleur rendu des planètes en V10 (`?world10=1&cosmic=1`, main `e6d2d95`).
**Lecture seule** : rien n'a été modifié dans le dépôt, aucune branche, rien n'a été poussé (règle d'équipe). Cette note est écrite dans `equipe/` comme les précédentes.
Base : ma note `revue-v10fp-dot-visuels.md` §1 (couleurs c1/c2, jeux PBR). Les valeurs ci-dessous **la complètent** (atmosphère, terminateur, nuit, bloom) sans la contredire.

## 0. Règles communes

- **Plafond #5B** : tout ce qui **émet sans être éclairé par le soleil** (côté nuit, ambiance, base du halo d'atmosphère, aurores au repos) garde chaque canal ≤ 0x5B (91). La face éclairée passe par l'ACES existant (`planet-fragment.glsl` l.128) et n'est pas bornée à #5B, sinon une planète au soleil serait grise. *Si Dot ou Guillaume veulent le plafond sur toute l'image, me le dire : je refais les valeurs.*
- **#1e8bf1 jamais dans une planète** (ni atmosphère, ni nuit, ni villes). Uniquement en trait de 2 px pour l'anneau de sélection ou le focus.
- **Aucun flou** : pas de passe gaussienne, pas de mip-chain de bloom, pas de `backdrop-filter`. Le « bloom » est **analytique**, calculé dans le shader de la planète :
  - halo de limbe : `glow = bloomK * exp(-d / (rim*R))` hors du disque (d = distance au bord), dans le même draw que l'atmosphère ;
  - éclats : lobe spéculaire élargi (`pow(NdotH, n)` avec un n plus bas, ajouté en plus du spéculaire net) ;
  - émission (lave, villes, aurores) : poussée au-delà de 1 avant l'ACES, c'est l'ACES qui fait « briller ».
  Coût : quelques ALU par pixel, zéro cible de rendu en plus. Bon pour 60 fps.
- **Paliers** (Dot Design) : palier 0 → bloom **coupé** (ACES seul), halo d'atmosphère gardé (1 exp) ; palier 1 → halo + émission ; palier 2 → halo + émission + éclats spéculaires élargis.
- **Terminateur** : `day = smoothstep(-w, +w, dot(N, L))`. `w` est la demi-largeur en N·L (0,02 = net, 0,30 = très doux).
- **Liseré d'atmosphère** : épaisseur `rim` en **fraction du rayon** (à 390 px de diamètre à l'écran : 1 % ≈ 2 px). Couleur multipliée par l'éclairage solaire, avec forward-scattering côté terminateur (`(1 + 0.6*pow(1 - abs(dot(V,L)), 3))`).
- **Nuit jamais noir pur** : couleur plancher ajoutée à `albedo * 0.05` (ambiance de nuit de ma note V10 §1). Valeurs en hex sRGB, toutes ≤ #5B.
- **Rugosité en uniforme** (les cartes roughness du dépôt sont des aplats, ne pas les charger). Métal 0 sauf Métallique et Mystique.

## 1. Tableau par type

| # Type | Atmosphère : couleur · liseré | Terminateur `w` | Côté nuit (plancher) | Bloom (analytique) | Surface PBR : R · M |
|---|---|---|---|---|---|
| 0 **Tellurique** | ocre poussière `#d8a868` · **2,5 %** | **0,10** (brume de poussière) | `#1a140f` brun très sombre | halo 0,10 · pas d'éclat | sol **0,80** / eau 0,25 · M 0 |
| 1 **Océanique** | bleu ciel `#7fb4e6` · **3,5 %** | **0,15** | `#081424` bleu nuit | halo 0,15 · reflet solaire **0,25** (palier 2) | eau **0,12-0,32** / îles 0,85 · M 0 |
| 2 **Géante gazeuse** | teinte de c1 éclaircie (L .75, S .35) · **6 %** (bord diffus, pas de bord net) | **0,22** (le plus doux des solides) | `#16121c` violet-brun | halo 0,12 · pas d'éclat | **0,68** · M 0 (normale plate : ne pas charger) |
| 3 **Glacée** | blanc-bleu `#cfe6ff` · **1,5 %** | **0,12** + sous-surface : bande `#3a6f9a` × 0,3 juste après le terminateur | `#0e1824` bleu glacier sombre | halo 0,08 · éclat rasant **0,15** | glace **0,48** / glace vive 0,20 · M 0 |
| 4 **Volcanique** | brun-orange fumée `#b0603a` · **2 %** | **0,08** | `#140806` + **lave émissive** (c2, 1 à 2,5 selon la pente) | halo 0,08 · **lave 0,35** (seul type où le bloom vient surtout de la nuit) | basalte **0,82** / obsidienne 0,35 · M 0 |
| 5 **Cristalline** *(V9 pour l'instant)* | lavande pâle `#c8b8ff` · **1 %** | **0,06** (net, pour faire claquer les facettes) | `#120f1e` | halo 0,06 · **éclats 0,25** (palier 2) | roche 0,55 / **cristal 0,08** · M 0 (F0 0,08) |
| 6 **Spectrale** | c2 (S .7, L .6) · **8 %** (le plus épais) | **0,30** (surface floue, fantôme) | `#1c1430` + respiration émissive ≤ #5B au repos | **halo 0,30** + aurores aux pôles | **0,90** · M 0 |
| 7 **Mystique** *(V9)* | or pâle `#e8d29a` · **3 %** | **0,18** | `#1e170a` or éteint + sillons de CD à L ≤ #5B | halo 0,20 · sillons 0,15 | **0,50** · **M 0,30** |
| 8 **Étoile** *(V9)* | aucune (c'est la source) · couronne **10 %** | sans objet (émissive) | sans objet | **halo 0,60** (couronne analytique), protubérances | émissif pur · aucun point d'étoile autour |
| 9 **Métallique** | quasi absente `#9aa8c0` · **0,8 %** | **0,04** (net, chrome) | `#0e1016` + reflet d'env. 2 tons (bleu-violet) à 0,15 | halo 0,05 · **éclat 0,20** (palier 2) | **0,18-0,30** · **M 0,9-1** |
| 10 **Rocheuse** | **aucune** · 0 % | **0,02** (dur, pas d'air) | `#0c0c0e` gris lune (lumière cendrée, pas du noir) | **0** | **0,90** · M 0 |
| 11 **Terre** | bleu Rayleigh `#6fa8ff` · **3 %**, orangé `#ff9a5a` au terminateur | **0,14** | `#0a1018` + **villes** sodium `#ffb35a` / LED `#dfe8ff` | halo 0,12 · villes 0,15 · reflet solaire 0,20 (palier 2) | terre **0,82** / eau 0,12-0,32 · M 0 |

Lisibilité à l'œil (< 64 px) : les 4 types fusionnés restent distincts grâce au liseré et au terminateur. **Tellurique** (liseré ocre, terminateur 0,10) contre **Rocheuse** (aucun liseré, terminateur 0,02). **Spectrale** (halo 8 %, terminateur 0,30) contre **Métallique** (liseré 0,8 %, terminateur 0,04, éclat).

## 2. Garde-fous

- « Réduire les animations » : pas de variation du bloom au rythme du son, lumière plafonnée à +20 % (règle Son & Com). Les prises audio de ma note V10 restent valables.
- Atterrissage 70-80° du soleil (note V10) : c'est l'angle où le terminateur et le liseré se voient le mieux. Ne pas changer.
- Aucune étoile ajoutée, ni en fond, ni en éclat.
- Si le budget 60 fps coince au palier 1 : couper d'abord les éclats spéculaires élargis, ensuite la sous-surface de Glacée, en dernier le halo de limbe (c'est lui qui donne l'identité).
