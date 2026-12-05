# V10.3 · Brief Dot Son & Com (textes, méta, partage, accessibilité)

Branche `audit/v10-3`, partie de main 8e86a26 (10.2.2). Verrous : ne pas toucher à l'audio, à MediaSession ni à visibilitychange.

**Mission** : méta et partage propres, accessibilité VoiceOver, sans changer un pixel.

## Retour reçu
Fichier `v10-3-meta-a11y-dot-son.md` de Dot Son & Com (05/12, lecture de 8e86a26).

## Ce qui a été fait
- `og:image:type`, `og:image:alt`, `link rel=canonical`, `twitter:title`, `twitter:description`, `twitter:image:alt`.
  Le texte alternatif proposé (« un alien dans l'espace ») ne correspond pas à `share.jpg` (logo chromé + texte) : texte réécrit d'après l'image.
- Canevas : `role="img"`, libellé « Univers PlanèteDot ».
- Manifest : `"id": "./"`, `"categories": ["music","entertainment"]`.

## Laissé à Guillaume (rien changé)
- Viewport : retirer `maximum-scale=1,user-scalable=no` (WCAG 1.4.4) change les gestes : à tester sur iPhone avant.
- `aria-live` de `#sheet`, `aria-label`/`aria-pressed` des boutons générés, style de focus unique : à faire dans un lot dédié.
- Graphie (« planèteDot » dans `<title>`), nom d'artiste, date de sortie, texte de partage, icône maskable, polices Google hébergées localement (RGPD).
