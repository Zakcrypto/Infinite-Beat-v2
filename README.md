# Infinite Beat

Jeu de rythme et d’exploration fractale en français. Appuyez sur **Jouer avec le son**. Onze bruitages sont intégrés au jeu. Aucun fichier à sélectionner. Le tempo initial est de 128 BPM, réglable dans le menu BPM.

## Accès au site

Le fichier [docs/index.html](docs/index.html) est la version autonome complète. Téléchargez-le et ouvrez-le dans un navigateur compatible WebGL 2 pour jouer indépendamment du serveur. Les pistes que vous choisissez dans le jeu restent sur votre appareil.

Pour actualiser GitHub Pages après une modification, utilisez `npm run pages`, puis incluez le contenu généré de `docs/` dans le commit. La source à choisir dans **Settings → Pages → Deploy from a branch** est **main /docs**. Le site tient dans un seul fichier, sans chemin absolu ni dépendance à un CDN.

## Lancer le jeu

Prérequis de développement : Node.js 22.13+ ou 24, npm et un navigateur avec WebGL 2. Versions utilisées ici : Node 24.22.3 et npm 11.19.1.

```sh
npm install
npm run dev
```

Le serveur écoute sur le port 3000. Pour un téléphone sur le même réseau, utilisez l’adresse réseau indiquée par Vite. Dans le cloud, utilisez le lien d’aperçu authentifié. Pour une installation strictement conforme au verrou de versions, utilisez `npm ci` à la place de `npm install`.

Pour construire et servir la version optimisée, arrêtez le serveur de développement puis lancez les commandes suivantes.

```sh
npm run build
npm run preview
```

Le dossier `dist/` peut être hébergé à la racine d’un site statique. La commande facultative `npm run standalone` crée ensuite `dist/Infinite-Beat.html`, avec le code, les polices et le logo incorporés. Ouvrez-le dans un navigateur autorisant les pages locales. Une nouvelle compilation standard remplace le contenu de `dist/`.

## Premiers gestes

1. Glissez quand le noyau brille. Le geste peut partir du centre ou du bas de l’écran. Les points lumineux indiquent les directions qui donnent un bonus.
2. Pour apprendre sans rater de temps, ouvrez **Pause → Changer de mode → Commencer · Freestyle**. Le changement de mode remplace la construction en cours. Autre possibilité, cochez **Sans pénalité** dans les réglages.
3. Réussissez trois gestes courts vers une même branche. Un geste long ou tenu 420 ms compte pour deux charges. Un anneau indique qu’elle est mûre.
4. Glissez de nouveau dans cette direction et gardez le doigt en place pendant au moins 0,7 s. Le cœur secondaire devient le nouveau centre. Répétez pour aller plus loin.
5. Pour faire pivoter le mécanisme intérieur, tracez un arc autour du noyau. Pour capturer l’image, choisissez **Pause → Capturer la structure**.

| Touche | Direction | Couche | Géométrie |
| --- | --- | --- | --- |
| 1 | Haut | Mélodie | Croissance axiale |
| 2 | Haut droite | Synthé | Éventail |
| 3 | Bas droite | Percussions | Trois modules |
| 4 | Bas | Basse | Expansion |
| 5 | Bas gauche | Charleston | Petites articulations |
| 6 | Haut gauche | Atmosphère | Rotation |

Le maintien fonctionne aussi au clavier. Espace ouvre ou ferme la pause. La partie se met en pause quand la page passe en arrière-plan.

## Rythme et progression

- Le temps de franchissement du seuil est évalué en millisecondes. Les fenêtres initiales sont ±50 (Perfect), ±110 (Good) et ±170 (OK). Un Miss réduit le Flow et remet le combo à zéro. Un seul geste par créneau est compté. La profondeur et les demi-temps resserrent les fenêtres.
- Le score tient compte de la précision, du combo, du Flow, de la variété, des directions suggérées, des découvertes et de la profondeur. Les cinq paliers vont d’Éveil à Infini.
- Les motifs reconnus sont Couronne, Spirale, Symétrie et Rosace. Exemple : trois directions voisines consécutives dans le même sens forment une spirale.
- La génération conserve la filiation, l’énergie, la graine et les gestes. Les six palettes parcourues en boucle sont Origin, Bloom, Crystal, Orbit, Ember et Aether. Origin et Bloom se distinguent par leurs panneaux, leurs matériaux et leur ambiance. Les autres sont des variations sur ces mécanismes.
- Une partie et le record sont conservés dans le stockage local du navigateur pour l’adresse utilisée. Aucun compte n’est nécessaire. Un autre navigateur ou une autre origine a son propre stockage.

## Musique

Pendant la partie, l’indicateur près du tempo suit le niveau du mix. Les transitions entre profondeurs conservent la lecture et le réglage du tempo préserve la position dans le morceau. Une interruption audio du navigateur met le jeu en pause. Cliquez sur **BPM** pour régler le mix. Le guide [Intégration audio](public/assets/audio/README.md) explique l’import de boucles et le réglage de la latence. Les [bruitages CC0 de Wyzowl](src/effects/CREDITS.md) accompagnent le lancement, les six gestes, les erreurs, les maintiens, les rotations et les passages. Le volume des effets se règle séparément.

## Structure du code

| Fichier | Responsabilité |
| --- | --- |
| src/main.ts | Boucle, affichage, coordination des actions |
| src/game.ts | Graphe, fenêtres de précision, motifs, score, Flow |
| src/input.ts | Pointer Events, clavier, maintien, rotation |
| src/audio.ts | Transport, décodage, mixage et analyse Web Audio |
| src/effects.ts et src/effects/ | Échantillons embarqués et lecture interactive des bruitages |
| src/geometry.ts | Maillages procéduraux, charnières, couronnes et branches |
| src/materials.ts | Shaders GLSL du métal et de l’orbe |
| src/scene.ts et src/ornaments.ts | Perspective, animation, transitions, niveaux de détail et fond |
| src/menu.ts, src/save.ts, src/style.css | Menus, réglages, persistance et mise en page |

## Vérifications reproductibles

```sh
npm test
# Laisser npm run dev ou npm run preview actif dans un autre terminal
npm run test:browser
```

Le second test utilise Chromium avec Playwright. Si nécessaire, installez le navigateur avec `npx playwright install chromium` ou indiquez son exécutable via `CHROMIUM`. Pour changer la cible, indiquez `GAME_URL`.

Les cinq tests de logique couvrent les directions, les seuils, le score, les motifs, la filiation sur 1 000 passages simulés et l’effet de l’ordre des gestes. Le parcours dans Chromium mesure le signal audio au lancement sans import, vérifie les six effets directionnels, le rejet des fichiers illisibles, six glissements tactiles émulés, la souris, le clavier, la pause, la restauration, deux transitions, le mode libre et le traitement de deux WAV silencieux. Le test vérifie les paramètres audio programmés, sans évaluer une composition à l’écoute.

## Limites de ce prototype

- Les vidéos de référence et les pistes musicales étaient absentes. Le visuel suit le descriptif écrit. Cette distribution ne contient aucun morceau. Les bruitages sont jouables immédiatement, indépendamment de la musique.
- Aucun test sur téléphone physique ni garantie de 60 images par seconde. La qualité Économique réduit la résolution. Les vibrations dépendent du navigateur.
- Le rendu réutilise un nombre borné d’objets et recentre le monde. L’historique, lui, grandit avec la partie. Le quota local peut limiter les sauvegardes très longues.
- Aucun mode Challenge, classement en ligne, partage, galerie ou retour à un ancien cœur. La capture PNG et la sauvegarde locale sont disponibles.
- Les shaders simulent les reflets. L’analyse fréquentielle porte sur le mix général. La calibration est manuelle.
