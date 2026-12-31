# Équilibrage de Solvane III

## Les monstres du Val

Lancer les deux tests avec Node 24 pour reproduire les 468 combats contre les nouveaux monstres et les 108 combats des neuf campagnes.

```sh
node --test tests/wild.test.ts tests/val.test.ts
```

Le test de chasse oppose les neuf classes à chacun des trois monstres sur quatre terrains et avec quatre profils de bonus. Chaque cellule donne les victoires du héros sur 36 essais. La colonne « Départ » utilise le premier ensemble d’équipement. Les deux colonnes suivantes correspondent aux bonus définis dans `tests/wild.test.ts`.

| Monstre | Sans bonus | Départ | Intermédiaire | Avancé |
| --- | ---: | ---: | ---: | ---: |
| Moussard | 36 | 36 | 36 | 36 |
| Frimas | 33 | 36 | 36 | 36 |
| Caldrin | 27 | 33 | 36 | 36 |

L’IA du héros sort de la zone de lave si elle allait terminer son tour dessus et s’il lui reste assez de PM. Dans une série supplémentaire de 36 combats sans équipement ni esquive volontaire, elle gagne seulement trois fois contre Caldrin. La zone dangereuse apparaît en rouge dans l’arène. Moussard récupère des PV pour chaque PA non dépensé après les spores. Le premier coup porté au contact de Frimas brise sa protection sans réduire les dégâts.

Le test de campagne joue les trois chasses et les neuf salles avec chaque classe, en équipant le butin et en consommant une fiole avant chaque chasse. Les neuf parcours ont abouti et les six quêtes ont été validées pour chaque héros. Les anciennes rencontres sont contrôlées séparément par les séries ci-dessous. Ces simulations déterministes vérifient la progression et les effets tactiques. Elles ne mesurent pas la difficulté ressentie par une personne.

## Référence des combats et duels de la V2

## Reproduire les mesures

Avec Node 24, depuis la racine du dépôt, exécuter les commandes successivement.

```sh
node --test tests/battle.test.ts
node tests/balance.mjs 32 20261231 initial
node tests/balance.mjs 32 20261231 final
```

Le mode `initial` rétablit les PV et dégâts du premier réglage V2 et désactive la protection d’ouverture. Les nouvelles classes sont donc présentes dans les deux séries. L’IA choisit ses actions avec les mêmes règles et le moteur réel les valide une à une. Le script s’arrête si un duel dépasse 50 tours individuels ou 250 actions, ou si le gagnant et les PV ne concordent pas.

## Duels entre héros

Les 36 paires de classes distinctes s’affrontent sur 32 terrains reproductibles, chacun testé dans les deux ordres d’initiative. Les départs sont distants de 5 à 12 cases, les cartes restent praticables et comportent 4 à 10 rochers. Cela représente 2 304 duels par série et 512 participations par classe. Les résultats « standard » correspondent à 72 duels supplémentaires sur le plateau du jeu, avec 8 duels en commençant et 8 en répondant pour chaque classe.

| Héros | Avant | Après | Victoires sur 512 | Standard, premier + second |
| --- | ---: | ---: | ---: | ---: |
| Sylvarc | 29,1 % | 42,77 % | 219 | 5 + 3 |
| Héliant | 81,84 % | 55,66 % | 285 | 2 + 6 |
| Écumeur | 34,77 % | 51,37 % | 263 | 5 + 4 |
| Noctule | 59,38 % | 52,93 % | 271 | 6 + 4 |
| Bastion | 61,52 % | 44,73 % | 229 | 1 + 4 |
| Floréale | 37,11 % | 58,01 % | 297 | 5 + 6 |
| Méridienne | 5,27 % | 50,39 % | 258 | 6 + 3 |
| Brasail | 57,23 % | 49,8 % | 255 | 1 + 5 |
| Alizée | 83,79 % | 44,34 % | 227 | 3 + 3 |

Le premier joueur gagne 1 459 duels sur 2 304 avant correction (63,32 %) et 1 123 après (48,74 %). Le second conserve désormais dix points de protection jusqu’à absorption, y compris si l’approche prend plusieurs tours. La version finale compte 65 844 actions en 2 304 duels, soit 28,58 actions et 8,11 tours individuels en moyenne. La médiane est de 8 tours, le 95e centile de 10 et le maximum de 12. Sur le seul plateau standard, le premier joueur gagne 34 duels sur 72.

Les points de vie ont été ajustés par classe. Trait de pin passe de 8 à 9 dégâts et Taille ardente de 11 à 10. Aiguille d’or et Sables figés gagnent chacun un point. Pointe d’azur reçoit 1 dégât supplémentaire à deux cases, au lieu de 3. L’équipement et les niveaux n’interviennent jamais dans les duels.

## Monstres et donjons

Deux essais complémentaires mesurent la difficulté avec la version finale.

1. Chaque boss affronte les neuf héros sur les 24 premiers terrains de simulation, avec et sans équipement de référence. Ces 1 296 affrontements servent à mesurer la sensibilité aux bonus. Le héros commence. Les bonus choisis sont volontairement modestes et distincts selon le boss. Face au Roi Batrac le héros reçoit 4 PV, 1 dégât par attaque et 3 points de bouclier. Pour Sélénide le héros reçoit 10 PV, 1 dégât et 1 PM initial. Pour Varkhos il reçoit 16 PV, 2 dégâts et 3 points de puissance initiale.
2. Chaque classe affronte chacune des neuf salles du jeu sur son terrain réel. Le héros gagne l’expérience de la salle et équipe chaque nouveau butin avant la suivante. Les 81 combats aboutissent à une victoire de l’IA du héros. La dernière colonne donne la plage de PV restants des vainqueurs pour ce second essai.

| Boss | Sans bonus | Bonus de référence | PV restants en donjon |
| --- | ---: | ---: | ---: |
| Roi Batrac | 216 / 216 | 216 / 216 | 33 à 66 |
| Sélénide | 191 / 216 | 216 / 216 | 30 à 67 |
| Varkhos | 0 / 216 | 114 / 216 | 8 à 38 |

## Contrôle et limites

La passe finale principale comprend 3 753 combats. Un contrôle séparé sur 16 terrains supplémentaires (`node tests/balance.mjs 16 20270101 calibrate`) ajoute 1 152 duels en conservant les mêmes réglages. Le premier joueur en remporte 567 (49,22 %). Les résultats par classe vont de 39,84 % pour Sylvarc à 57,81 % pour Floréale. Les 4 905 rencontres de ces deux passes finales ont toutes abouti.

Ces mesures concernent deux IA déterministes qui privilégient le tour courant. Elles ne prédisent ni les performances humaines ni la durée en minutes des parties. Certaines oppositions restent marquées. En particulier, sur les 32 terrains, Sylvarc ne gagne que 9 des 64 duels contre Floréale. Les durées de tour en ligne, la latence et les abandons n’entrent pas dans ces simulations.
