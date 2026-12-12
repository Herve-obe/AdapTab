# Décisions prises pendant le développement

Une ligne par décision non couverte par `docs/SPEC.md` (règle 12.2).

- Branche de travail `dev/v1`, pull request vers `main` à la fin (consigne d'Hervé).
- TypeScript 6.0.3 et non 7.x : c'est la dernière version acceptée par `typescript-eslint` 8.75 (dépendance de pair).
- `@playwright/test` fixé à 1.63.0 : c'est la version dont le navigateur Chromium est préinstallé dans l'environnement de développement.
- Ordre des étapes 2 et 3 : la consigne d'Hervé interdit toute interface avant que les tests du moteur passent. L'étape 2 livre donc d'abord l'outillage (Vite, lint, tests, palette, PWA, CI) ; la coquille à quatre onglets est écrite juste après l'étape 3.
- Moteur : `adapt` reçoit un septième paramètre optionnel `context` (débuts de mesure, ticks par noire, fondamentales d'accord du fichier, rythme non renseigné), car ces informations ne sont pas dans `NoteEvent`. Par défaut : mesures à 4/4, 960 ticks par noire.
- Moteur : le rapport porte un champ supplémentaire `difficultyByBarBefore` (difficulté du morceau tel qu'écrit, pour une main complète), nécessaire au « score de difficulté avant et après » de 4.2.
- Moteur : les drapeaux `tied`, `hammerOrPull` et `slide` sont portés par la note d'arrivée ; la note de départ est la note précédente sur la même corde d'origine.
- Moteur : un glissé impossible (5.6) est traité comme une liaison impossible et marqué `legatoRemoved`.
- Moteur : une note cesse de sonner quand sa corde d'origine est rejouée, même si sa durée écrite est plus longue (une corde ne porte qu'une note).
- Moteur : une note est `refingered` quand son doigt diffère du doigté du fichier, ou à défaut du doigté qu'une main complète recevrait pour les mêmes placements (calcul de référence au niveau Doigtés seulement).
- Moteur : un seul type de changement par note, par priorité : `unplayable`, `octave`, `legatoRemoved`, `moved`, `refingered`.
- Moteur : les mesures signalées (`flaggedBars`) sont celles qui contiennent une note retirée, déplacée d'une octave, une liaison retirée ou une note non jouable. Un simple redoigté ou déplacement ne signale pas la mesure.
- Moteur, replis 5.9 : la fondamentale qui n'est pas à la basse se retire après les extensions et avant la septième (le tableau ne la classe pas) ; les notes étouffées se retirent en premier ; aux étapes 1 et 2 chaque note est d'abord retirée seule, puis les retraits se cumulent, pour retirer le moins possible.
- Moteur, replis 5.9 : si une note tenue empêche de jouer même une seule des notes attaquées, les notes attaquées de la tranche sont retirées et journalisées (dernier recours) ; une note verrouillée par l'utilisateur n'est jamais retirée, la tranche est alors marquée non jouable.
- Moteur : fichier `slices.ts` ajouté à l'arborescence de 9.1 pour le découpage de 5.2.
- Dictionnaire : une position qui n'est qu'une partie d'une position mieux classée (mêmes cases, moins de cordes) est retirée de la liste (lecture de « dédoublonner », 8.2 point 5).
- Grilles d'accords : un nom latin doit commencer par une majuscule (Do, Ré, Sol) pour ne pas prendre des paroles comme « la la la » pour des accords ; « Do7 » se lit Do septième, pas Ré diminué.
