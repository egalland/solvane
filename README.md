# Solvane

Solvane est un jeu tactique isométrique en français, jouable à la souris, au clavier ou sur écran tactile. Une clairière, six peuples et classes, trente sorts de héros et quatre créatures aux comportements distincts.

## Jouer

- Ouvre le portrait pour choisir ton nom, ton peuple, ta classe et une palette. Chaque peuple est associé à une classe. Les victoires donnent de l’expérience. Le niveau ne modifie pas les caractéristiques du duel.
- Clique sur le sol ou la mini-carte, utilise ZQSD ou les flèches. Touche un monstre ou ouvre le bestiaire pour le combattre.
- Le bouton **Défier** propose les autres joueurs présents et une partie locale à deux sur un seul écran. Le portail ouvre le même menu. Un lien de jeu ne change pas les droits d’accès du site.
- Dans l’arène de 9 × 9 cases, dépense les points de mouvement (PM) pour avancer en vert. Dépense les points d’action (PA) pour les sorts. Les cases bleues affichent la portée. Une attaque vise l’adversaire en surbrillance, un renfort vise ton personnage et un bond vise une case libre. Les rochers bloquent les déplacements et les tirs directs.
- Les touches 1 à 5 sélectionnent un sort, Échap annule le ciblage et Espace termine le tour. P ouvre le personnage, B le bestiaire et G le grimoire en exploration.

| Peuple | Classe | Spécialité |
| --- | --- | --- |
| Elfe des bois | Sylvarc | Archer, entrave, distance |
| Humain des cimes | Héliant | Épéiste, charge et puissance |
| Ondine | Écumeur | Mage, déplacement des cibles et siphon |
| Félin de la nuit | Noctule | Mobilité, embuscade |
| Nain des crêtes | Bastion | Protection, attraction |
| Dryade | Floréale | Soin, plantes et ralentissement |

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
node --test tests/battle.test.ts tests/online.test.mjs
node node_modules/typescript/bin/tsc --noEmit
```

Les tests couvrent les effets des sorts, la portée, les collisions, les tours, les combats simulés, les invitations concurrentes, les délais et la synchronisation à partir du schéma SQL.

## Architecture et données

- `lib/battle.ts` contient les règles déterministes et l’IA. Les combats contre les créatures et les duels sur un écran sont locaux.
- `app/api/game/route.ts` valide les actions des duels en ligne. L’état partagé en D1 inclut la présence, des identifiants pseudonymes, les caractéristiques visibles et les duels. Un défi expire après 30 secondes. Un tour en ligne expire après 60 secondes et entraîne un forfait. Le serveur compare les révisions pour bloquer les doubles coups.
- `lib/online.ts` attribue une session distincte par onglet. La présence est actualisée périodiquement. Après 20 secondes sans signal, un joueur ne figure plus dans la liste. Un nettoyage opportuniste élimine les données expirées au fil des requêtes.
- Le personnage, les victoires et les réglages sont sauvegardés dans le navigateur. Les duels supposent des joueurs occasionnels. Aucun classement compétitif ni compte de progression centralisé.
- `app/world.tsx` gère les déplacements continus, la lumière et la carte adaptée à l’orientation. `app/arena.tsx` projette la grille isométrique et anime les trajets et les impacts. Les illustrations originales sont stockées dans `public`. Les polices Alegreya et DM Sans sont fournies avec leurs licences. Les petits effets sonores synthétisés sont désactivés par défaut.

Le dépôt ne contient aucune sauvegarde de joueur, base d’exécution ou clé d’accès. Pour un hébergement distinct, configurer son propre projet et la liaison D1 nommée `DB`.
