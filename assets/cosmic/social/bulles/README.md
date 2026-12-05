# Bulles de zone

Rendu par défaut depuis la V10.2.2 (rendu V9 et gros plan V10) ; `?bulles=0` revient aux anciennes bulles V9. Les SVG de 44 unités forment le sceau derrière l’initiale. Le texte et l’heure sont du texte natif. Aucun atlas ni tampon GPU supplémentaire.

| Gabarit | Source | Forme |
| --- | --- | --- |
| message.svg | Réaction à un titre ou à une playlist | Orbite et bord souple |
| reponse.svg | Réaction à un titre reçu en transmission, marquée dans la charge sociale existante | Flèche de retour et double liseré |
| dot.svg | Identifiant auteur canonique `GD_ID` | Étoile à quatre pointes et filet supérieur |

Un pseudonyme « Dot », le propriétaire de la planète cible et le nom de l’artiste du morceau ne prouvent pas l’identité de l’expéditeur. Les comptes UUID nécessitent une correspondance officielle pour recevoir ce sceau.

La carte reprend le biome numérique de la zone de conquête (lave, canyon, métal, cristal, toundra, forêt, savane, prairie). Taille 168 × 52 px CSS. Les aplats décoratifs restent sous #5B par canal. Le texte clair suit la typographie du HUD et le focus utilise un trait bleu de 2 px.

Le rendu projette la direction de la zone dans le repère du corps déjà dessiné. Un message de playlist suit la zone en écoute. La face arrière, un astre occultant le point, les marges sûres, la rangée du pouce et la fiche limitent la visibilité. Les cartes de surface s’effacent à l’entrée du diorama. Toucher une carte ouvre le détail des messages regroupés. Le détail reste lisible après expiration.

`src/social/zone-bubbles.mjs` prépare 16 boutons, les libellés de comptage et les coordonnées CSS au montage/redimensionnement. La passe de positionnement emprunte la RAF existante. Un rappel de 100 ms relit l’historique hors du rendu. Une carte DOM appartient à l’interface et ne figure pas dans un export brut du canvas.

## Variantes et transitions (05/12/2026, Claude)

- Sceau : affiche de la réaction tirée de Cosmic Reactions V3 (`../assets/*-1.png`, 96 px, ou la pose des danses), sur le gabarit SVG ; l'initiale passe en pastille. L'émoji reste dans le texte.
- Messages reçus : signature Silent Signals V6 stable par auteur (`operator` filet seul, `social` carte, `ghost` voile 0,62). Réponse et Dot gardent leur forme.
- Message envoyé par toi (`sent`) : sceau à droite, bord miroir, « Toi · envoyé ».
- Barre de durée V6 (6 s) qui reprend au bon endroit après une occultation (délais précalculés).
- Entrée 160 ms (dévoilement depuis la tige, clip-path + 3 px), sortie 180 ms (fondu + 3 px vers le haut), détail 160 ms. « Réduire les animations » : ni entrée, ni sortie animée, ni barre.
- Aperçus : docs/bulles-cosmiques/bulles-variantes.webp.
