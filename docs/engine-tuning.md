# Journal des réglages du moteur

Tous les poids et seuils vivent dans `src/engine/weights.ts` (section 5.12 de la spécification).
Les tests de la section 11.1 fixent des comportements, pas des valeurs : chaque écart par rapport
aux valeurs de départ de la spécification est consigné ici, avec le test qui l'a motivé.

## Valeurs de départ

Toutes les valeurs des tableaux 5.4, 5.5 et 5.6 sont reprises telles quelles : écarts de confort
et maximaux, étirement 6, position 0,1 et 0,3, barrés 1 / 2 / 3,5 / 5, doigts 0 / 0 / 0,3 / 0,8 /
2,5, croisement 3, corde muette 2, note déplacée 1,5, doigté d'origine −0,3, démanché 2 + 1 par
30 mm, facteurs 0,5 et 0,7, même doigt 4 / 2,5 / 1,5, vitesse 250 ms bornée entre 0,5 et 4.

## Ajustements

| Date | Changement | Test qui l'a motivé | Raison |
| --- | --- | --- | --- |
| 2026-12-12 | Terme ajouté `ringPinkySplit` = 0,5 : annulaire et auriculaire posés sur deux cases différentes dans la même forme | Tableau 8.6, Ré majeur `xx0232` (petit barré de l'index attendu) | Avec les seuls poids de départ, le doigté index, annulaire, auriculaire coûte 1,1 et le petit barré plus annulaire 1,3 : le test échouait. Aucun jeu de poids existants ne satisfait à la fois Ré majeur (barré attendu) et La majeur (barré complet ou 1, 3, 4 attendus, jamais un barré de deux cordes plus l'annulaire) : il faudrait barré 2 cordes < auriculaire et auriculaire < barré 2 cordes. Le nouveau terme traduit une réalité anatomique : l'annulaire et l'auriculaire sont peu indépendants. Il ne s'applique pas quand ils sont sur la même case (Mi, La, Sol du tableau). |
| 2026-12-12 | Seuils ajoutés `chordChangeEasyBelow` = 4 et `chordChangeHardAbove` = 8 : niveau affiché pour le coût de transition (5.6) entre deux positions du dictionnaire (8.4, priorité 2). Aucun poids existant n'est modifié. | `tests/engine/chord-change.test.ts` | Les seuils se lisent dans les poids de 5.6 : facile en dessous d'un saut de doigt (`sameFingerJump` = 4), difficile au-dessus de deux sauts (8), moyen entre les deux, bornes comprises. Un roulé (2,5) ou un glissé (1,5) seul reste facile ; deux sauts et un roulé (Sol vers Ré à trois doigts, 10,5) sont difficiles. Le coût est lu au facteur de vitesse 1, sans silence, toutes les notes du second accord étant attaquées. |

## Interprétations fixées dans le code

Ces points ne sont pas des changements de poids mais des lectures de la spécification, utiles pour
un futur réglage.

- Coût de barré : compté sur le nombre de cordes que le doigt tient (notes frettées par ce doigt),
  pas sur l'étendue couverte. La largeur maximale (règle 4) est, elle, comptée sur l'étendue.
- Démanché : 2 + distance / 30 mm, en valeur continue (pas d'arrondi par tranche entière), pour
  départager finement deux positions voisines.
- Le facteur de taille de main multiplie l'écart de confort comme l'écart maximal.
- Position au-delà de la case 12 : comptée depuis le sillet réel (capo compris), puisqu'elle
  traduit l'accès au haut du manche.
- Recherche : 12 formes par tranche et par façon de tenir les notes encore sonnantes, faisceau de
  16 nœuds par tranche (`beamWidth`), 240 combinaisons de placements au plus par tranche
  (`maxCombos`).
- Quand aucune paire de candidats ne respecte une liaison, la pénalité `legatoBreak` (20) ne sert
  qu'à classer les candidats entre eux ; elle n'entre pas dans la difficulté affichée.

## Mesures

- Couverture de lignes de `src/engine` : 96,95 % (seuil 85 %).
- 3 000 notes adaptées au niveau « Jouable avant tout » : voir `docs/RELEASE-CHECK.md`.
