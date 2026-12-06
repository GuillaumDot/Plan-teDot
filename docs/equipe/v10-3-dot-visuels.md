# V10.3 · Brief Dot Visuels (rendu des planètes et du ciel)

Branche `audit/v10-3`, partie de main 8e86a26 (10.2.2). Verrous : V9 identique au pixel sans drapeau, plafond #5B pour ce qui émet sans soleil, zéro allocation par image, zéro dépendance.

**Mission** : rendre le ciel et les planètes plus beaux sous `?world10=1&cosmic=1`, sans coût mesurable, et trouver le prochain levier de fluidité du ciel plein écran (programme `BG`, ~35 ms par image en rendu logiciel).

## Retour reçu (05/12, posté par Dot Visuels dans le groupe Équipe PlanèteDot, relayé par Dot)
1. Galaxies : retirer les points d'étoiles `step(.982,h3(...))` → nœud diffus `exp(-r2*40.)*.25`.
2. Tramage anti-bandes ±0,5/255 (bruit en gradient entrelacé) en fin de planet-fragment.glsl et dans le ciel.
3. Bord de sphère net sans MSAA via `fwidth`.
4. Ombre des nuages au sol (palier 2).

## Ce qui a été fait (mesures : Chromium + SwiftShader, 390×844 DPR 3 ; pas un iPhone)
- §1 **gardé**, seulement sous `?world10=1&cosmic=1` (chaîne `PD_GLSL.galPts`) ; sans drapeau la source GLSL est identique à l'octet. Effet visible faible : la galaxie texturée (`uGal`, mélange à 82 %) porte ses propres points. Pour aller plus loin il faudrait retoucher la texture des galaxies : à toi de jouer.
- §2 **gardé** : planet-fragment.glsl (V10 seulement) et ciel `BG` sous `?world10=1`. Coût : non mesurable (planète 26,7 → 26,7 ms, ciel dans le bruit).
- §3 **écarté (déjà en place)** : bord analytique par `fwidth` dans scene-bridge.mjs (uEdge) depuis 10.2.0.
- §4 **écarté (déjà en place)** : `worldCloudShadow` (relief-atmosphere.glsl) relit déjà les nuages décalés vers le soleil (0,025) et assombrit jusqu'à 35 %.
- Ciel : les étoiles procédurales pèsent ~15 ms sur ~33 ms (essai sans étoiles : 33,4 → 18,7 ms). Une sortie anticipée au-delà de 12 rayons n'a rien changé en rendu logiciel (pas de vrai branchement) : écartée faute de preuve. Piste suivante : précalculer le champ d'étoiles fixe dans une texture (parallaxe par décalage d'UV) et ne garder en direct que le scintillement.
