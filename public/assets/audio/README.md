# Son intégré et pistes facultatives

Appuyez sur **Jouer avec le son** pour commencer immédiatement avec les onze bruitages de la structure. Le réglage **BPM → Bruitages** ajuste leur niveau. Les étapes suivantes sont facultatives.

Utilisez uniquement des enregistrements que vous avez le droit d’utiliser. Ce dossier peut servir à ranger des ressources redistribuables. Tout ce qui est placé sous `public/` peut être servi aux visiteurs. Pour conserver des fichiers privés, sélectionnez-les directement sur votre appareil, en dehors du dépôt.

1. Préparez des boucles ayant le même tempo, le même premier temps et une durée en mesures entières. Préférez le WAV PCM pour éviter le silence de remplissage de certains formats compressés. Les formats acceptés dépendent du navigateur.
2. Dans le menu **BPM**, ouvrez **Pistes musicales facultatives** et réglez le tempo de 120 à 145 BPM. Ce réglage aligne l’horloge du jeu. Il n’étire pas les enregistrements et ne détecte pas automatiquement leur tempo.
3. Sur **Base**, importez une boucle ou une piste complète. Elle joue en continu et le filtrage réagit aux gestes. Importez séparément les six couches facultatives. Pour plusieurs variantes d’une couche, sélectionnez plusieurs fichiers dans son sélecteur.
4. Ajustez les volumes. Les couches directionnelles se lancent en phase à gain nul, sauf si vous cochez **Active**. Gardez une marge de volume pour éviter la saturation lorsque les couches s’additionnent.
5. Choisissez **Reprendre**. Un import recale le premier temps. Une simple pause conserve la position. Chaque geste réussi augmente le gain de la couche correspondante au prochain quart de temps. La charge de la branche détermine sa variante. Un maintien ou un arc agit sur le filtre. L’analyseur du mix influence les pulsations et les panneaux.
6. Si le jeu indique régulièrement +60 ms sur des gestes ressentis comme justes, réglez **Décalage** sur +60 ms. Les retards Bluetooth varient selon le matériel.

Le navigateur décode les fichiers en mémoire via Web Audio. Utilisez des boucles courtes, surtout sur mobile. Les fichiers choisis ne sont ni téléversés ni conservés après rechargement. Le mixeur offre niveaux, activation, panoramique et filtrage. Il n’intègre ni réverbération, ni export audio, ni correction de tempo automatique.

## Distribuer le jeu avec une piste autorisée

Pour intégrer une bande-son originale dont vous détenez les droits, placez un seul fichier nommé `base.mp3` (ou `.wav`, `.ogg`, `.m4a`, `.flac`) dans `src/soundtrack/` puis relancez la compilation. L’accueil proposera **Jouer avec le son**. Le navigateur commencera la lecture après cette action. Le fichier sera public dans la distribution et incorporé au HTML autonome. Vérifiez le décodage du morceau sur les navigateurs cibles avant de le distribuer.
