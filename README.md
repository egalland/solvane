# Solvane II

Solvane est un jeu tactique isométrique en français, jouable à la souris, au clavier ou sur écran tactile. Choisis l’un des neuf héros et ses cinq sorts, explore la Clairière d’Ambre et ses trois donjons, ou défie un autre joueur. La V2 ajoute quinze sorts, neuf salles, trois boss et douze objets.

## Jouer

- Ouvre le portrait pour choisir ton nom, ton peuple, ta classe et une palette. Chaque peuple est associé à une classe. Les victoires donnent de l’expérience. Le niveau ne modifie pas les caractéristiques du duel.
- Clique sur le sol ou la mini-carte, utilise ZQSD ou les flèches. Touche un monstre ou ouvre le bestiaire pour le combattre.
- Le bouton **Défier** propose les autres joueurs présents et une partie locale à deux sur un seul écran. Un lien de jeu ne change pas les droits d’accès du site.
- Dans l’arène de 9 × 9 cases, dépense les points de mouvement (PM) pour avancer en vert. Dépense les points d’action (PA) pour les sorts. Les cases bleues affichent la portée. Une attaque vise l’adversaire en surbrillance, un renfort vise ton personnage et un bond vise une case libre. Les rochers bloquent les déplacements et les tirs directs.
- Les touches 1 à 5 sélectionnent un sort, Échap annule le ciblage et Espace termine le tour. En exploration, P ouvre le personnage, B le bestiaire, G le grimoire, I l’équipement et J les donjons. Le portail près de la cascade mène aussi aux donjons.

| Peuple | Classe | Spécialité |
| --- | --- | --- |
| Elfe des bois | Sylvarc | Archer, entrave, distance |
| Humain des cimes | Héliant | Épéiste, charge et puissance |
| Ondine | Écumeur | Mage, déplacement des cibles et siphon |
| Félin de la nuit | Noctule | Mobilité, embuscade |
| Nain des crêtes | Bastion | Protection, attraction |
| Dryade | Floréale | Soin, plantes et ralentissement |
| Gnomide | Méridienne | Ralentir, échanger les positions et déclencher Minuit |
| Drakéide | Brasail | Sacrifier des PV pour renforcer une frappe |
| Ailée | Alizée | Combattre à deux cases, pousser contre un obstacle |

## Donjons et équipement

Le **Marais du trône** est ouvert dès le début. Sélectionne une salle pour voir l’ennemi et son butin, puis entre dans la salle active. Les salles se débloquent dans l’ordre et commencent à pleine vie. Une défaite conserve les salles réussies. Après chaque boss, le donjon suivant devient disponible et le parcours terminé peut être rejoué.

| Donjon | Boss | XP des trois salles | Butin d’une première traversée |
| --- | --- | ---: | --- |
| Marais du trône | Roi Batrac | 220 | Lame des roseaux, Cotte de lierre, Graine de brise |
| Mines de l’écho | Sélénide | 320 | Éclat d’améthyste, Plastron d’écho, Œil du prisme |
| Forge du couchant | Varkhos | 445 | Tranche-braise, Cuirasse de basalte, Cœur de la forge |

- Le héros commence avec trois objets équipés. Chaque salle offre un objet à la première victoire et de l’XP à chaque victoire. On peut équiper le butin depuis l’écran de victoire ou comparer les bonus dans le sac. Les emplacements sont l’arme, l’armure et la relique.
- Tous les 100 XP, le héros gagne un niveau, jusqu’au niveau 99. Contre les monstres, chaque niveau gagné apporte 1 PV supplémentaire, dans la limite de 20 PV. Les quatre monstres de la clairière rapportent 35 à 100 XP.
- En duel, les deux adversaires jouent avec les caractéristiques de base de leur classe. Le second joueur reçoit 10 points de bouclier qui persistent jusqu’à absorption. Une victoire en ligne rapporte 65 XP. Les parties sur un seul écran restent des matchs amicaux sans gain.

## Développement

Le projet utilise React, TypeScript, Vinext et un Worker Cloudflare avec D1. Utiliser Node.js 24 et npm. Sur un nouveau clone, générer la configuration du Worker puis appliquer la migration à la base locale une seule fois.

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_lame_archangel.sql
npm run dev
```

Ouvrir l’adresse indiquée par le serveur. Deux onglets permettent de tester un défi, y compris le rechargement du duel dans le même onglet. Pour essayer la version compilée, lancer `npm start` après la compilation et l’initialisation locale de D1.

```sh
node --test tests/battle.test.ts tests/adventure.test.ts tests/online.test.mjs
node node_modules/typescript/bin/tsc --noEmit
```

Les 28 tests couvrent les sorts, les collisions, la progression, les sauvegardes, les récompenses, les invitations concurrentes, les délais et la reprise de duels. Les tests réseau exécutent le client et le gestionnaire HTTP avec le schéma SQL dans une base en mémoire.

Le [rapport d’équilibrage](BALANCE.md) décrit les commandes, les résultats et les limites des 4 905 simulations finales. Dans les 1 152 duels de contrôle entre IA, le premier joueur gagne 49,22 % des rencontres. Les résultats varient selon les classes et la carte.

## Architecture et données

- `lib/battle.ts` contient les règles déterministes et l’IA. Les combats contre les créatures et les duels sur un écran sont locaux.
- `lib/adventure.ts` gère les salles, le butin, les bonus, les victoires et la lecture des sauvegardes. `app/voyage.tsx` affiche le sac, les donjons et les récompenses.
- `app/api/game/route.ts` valide les actions des duels en ligne. L’état partagé en D1 inclut la présence, des identifiants pseudonymes, les caractéristiques visibles et les duels. Un défi expire après 30 secondes. Un tour en ligne expire après 60 secondes et entraîne un forfait. Le serveur compare les révisions pour bloquer les doubles coups.
- `lib/online.ts` attribue une session distincte par onglet. La présence est actualisée périodiquement. Après 20 secondes sans signal, un joueur ne figure plus dans la liste. Un nettoyage opportuniste élimine les données expirées au fil des requêtes.
- Le héros et sa progression sont propres au navigateur et au domaine du jeu. Sans profil V2, le jeu relit `solvane-hero-v1` avec son nom, sa classe, sa couleur, son expérience et ses victoires. Les changements sont enregistrés séparément dans `solvane-hero-v2`. La sauvegarde d’origine et les réglages existants sont conservés. Plusieurs onglets du même navigateur partagent cette progression. Pour jouer avec deux profils indépendants, utiliser deux navigateurs ou deux appareils autorisés.
- La progression locale est prévue pour un usage amical. Effacer les données du site retire les profils et les réglages de ce navigateur. La migration V2 ne modifie pas le schéma SQL des duels existants.
- `app/world.tsx` gère les déplacements continus, la lumière et la carte adaptée à l’orientation. `app/arena.tsx` projette la grille isométrique et anime les trajets et les impacts. Les illustrations originales sont stockées dans `public`. Les polices Alegreya et DM Sans sont fournies avec leurs licences. Les petits effets sonores synthétisés sont désactivés par défaut.

Le dépôt ne contient aucune sauvegarde de joueur, base d’exécution ou clé d’accès. Pour un hébergement distinct, configurer son propre projet et la liaison D1 nommée `DB`.
