# V10.3 · Brief Dot Design (UI, typo, micro-animations)

Branche `audit/v10-3`, partie de main 8e86a26 (10.2.2). Verrous : zéro backdrop-filter, #1e8bf1 seulement en trait de 2 px, V9 identique au pixel sans drapeau.

**Mission** : zones d'appui, lisibilité, animations sans flou, retour d'appui et « réduire les animations » sous le pack cosmique.

## Retour reçu
Fichier `audit-v103-dot-design.md` de Dot Design (05/12), relu sur main 67c5bad (V10.1.0) ; sélecteurs revérifiés sur 8e86a26.

## Ce qui a été fait (bloc `<style id="pdV103">`, seulement sous `html.pdThumb`, donc `?world10=1&cosmic=1`)
1. Zones d'appui ≥ 44 px : `::before` en `inset:-7px` sur `.tab`, `.circ`, `.playbig` (dessin inchangé).
2. Texte lu ≥ 12 px : `#np span`, `.lab`, `#toast`.
3. Apparitions sans flou : `filter:none` sur `#dock.down`, `#sheet.off`, `.hide`, `#mpanel.off`, `#gp.off`, `#card.off` ; `swap`/`npSwap` → fondu + translateY(8px), `tpop` → scale(.96), courbe unique `cubic-bezier(.16,1,.3,1)`, 320 ms. Restent avec flou : `pdRise`/`pdLeave`/`#pdIntroImg` (écran d'accueil, avant le pack).
4. Appui : `scale:.96` sur `.tab`, `.circ`, `.chip`, `.tr` (propriété `scale`, indépendante des `transform` existants ; instantané, pas de transition ajoutée pour ne pas écraser les listes de transitions existantes). Aucun `:hover` dans la page : rien à mettre sous `@media(hover:hover)`.
5. Une seule règle `prefers-reduced-motion` (boucles comprises) sous `html.pdThumb` ; les 13 règles V9 restent pour ne pas toucher V9.

Non touché (décision de Guillaume) : remplissages bleus `.playbig` #0a84ff + halo, `.badge` et barre en #3aa8ff.
