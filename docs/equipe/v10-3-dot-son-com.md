# V10.3 · Brief Dot Son & Com (textes, méta, partage, accessibilité)

Branche `audit/v10-3`, partie de main 8e86a26 (10.2.2). Verrous : ne pas toucher à l'audio, à MediaSession ni à visibilitychange.

**Mission** : méta et partage propres, accessibilité VoiceOver, sans changer un pixel.

## Retour reçu
Fichier `v10-3-meta-a11y-dot-son.md` de Dot Son & Com (05/12, lecture de 8e86a26).

## Ce qui a été fait (après arbitrage de Guillaume, t179u : « je ne valide pas les propositions de textes »)
- Gardé, sans aucun texte rédigé : `og:image:type`, `link rel=canonical`, canevas `role="img"` (libellé d'origine « Univers planèteDot » inchangé), manifest `"id": "./"` et `"categories"`.
- **Retiré, remis à l'identique de main 8e86a26** : `og:image:alt`, `twitter:title`, `twitter:description`, `twitter:image:alt` (ils n'existaient pas sur main). Aucune modification de og:title/description, de la graphie, du nom d'artiste, de la date de sortie ni du texte de partage.

## Laissé à Guillaume (rien changé)
- Viewport : retirer `maximum-scale=1,user-scalable=no` (WCAG 1.4.4) change les gestes : à tester sur iPhone avant.
- `aria-live` de `#sheet`, `aria-label`/`aria-pressed` des boutons générés, style de focus unique : à faire dans un lot dédié.
- Graphie (« planèteDot » dans `<title>`), nom d'artiste, date de sortie, texte de partage, icône maskable, polices Google hébergées localement (RGPD).
