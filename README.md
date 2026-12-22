# Huitième rangée

Application web pour apprendre les échecs, de 400 à plus de 2000 Elo : parcours de 46 leçons, 9 000 problèmes, ouvertures, finales, parties contre un moteur et analyse de PGN. Aucune installation, aucune compilation.

## Mise en ligne avec GitHub Pages

1. Dépose tous les fichiers de ce dossier à la racine du dépôt.
2. Ouvre Settings, puis Pages. Choisis « Deploy from a branch », la branche `main` et le dossier `/ (root)`.
3. L'adresse du site s'affiche sur cette page une fois la publication terminée.

L'application doit être servie par un site web : ouvrir `index.html` par un double-clic ne suffit pas, car le navigateur bloque le chargement des problèmes et du moteur. En local : `python3 -m http.server`, puis http://localhost:8000.

## Fichiers

- `index.html` : page et styles. La palette est en tête du fichier.
- `app.js` : application.
- `contenu.js` : paliers, leçons, ouvertures et finales.
- `problemes.json`, `ouvertures.json` : données.
- `mini.js` : adversaires de 400 à 1200.
- `stockfish-18-lite-single.js` et `.wasm` : moteur d'analyse.
- `logo.svg`, `icone-*.png`, `manifest.webmanifest` : logo et icônes.

La progression est enregistrée dans le navigateur. Pour la transférer : Progrès, Réglages, Transférer ma progression.

## Crédits et licences

- Problèmes et noms d'ouvertures : base ouverte Lichess (CC0), sélection issue de https://github.com/cocodedk/chess-puzzles
- Stockfish.js 18 : GPLv3, voir `LICENCE-Stockfish.txt`. Code source : https://github.com/nmrugg/stockfish.js
- chess.js 1.4.0 : BSD-2-Clause, voir `LICENCE-chessjs.txt`
- Pièces : Colin M.L. Burnett (CC BY-SA 3.0)
