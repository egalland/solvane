/** Règles partagées du duel. Aucun accès réseau, horloge ou hasard dans ce module. */
export type Pos = { x: number; y: number };
export type Fighter = Pos & {
  name: string;
  kind: number;
  hp: number;
  maxHp: number;
  ap: number;
  mp: number;
  shield: number;
  power: number;
  slow: number;
  cd: number[];
  /** Dégâts fixes d'équipement, absents sur un duel V1 déjà en cours. */
  damage?: number;
  /** Protection du second joueur, conservée jusqu’à absorption. */
  opening?: number;
  /** Soin du Moussard par PA conservé à la fin du tour de sa cible. */
  spores?: number;
  /** Protection de Frimas contre la première attaque, sauf au contact. */
  givre?: number;
  /** Centre fixe de l’éruption, indépendante des déplacements de la cible. */
  lave?: Pos & { damage: number };
};
export type Battle = {
  units: [Fighter, Fighter];
  blocks: Pos[];
  active: number;
  turn: number;
  winner: number | null;
  log: string[];
  rev: number;
};
export type Action =
  | ({ type: "move" } & Pos)
  | ({ type: "cast"; spell: number } & Pos)
  | { type: "end" }
  | { type: "quit" };
type Effects = {
  heal?: number;
  slow?: number;
  power?: number;
  shield?: number;
  push?: number;
  swap?: boolean;
  bonusMp?: number;
  arc?: boolean;
  charge?: boolean;
  execute?: boolean;
  crush?: boolean;
  ambush?: boolean;
  rewind?: boolean;
  consumeSlow?: number;
  sacrifice?: number;
  fury?: number;
  sweetSpot?: number;
  collision?: number;
  spores?: number;
  givre?: number;
  lave?: number;
};
export type Spell = Effects & {
  name: string;
  desc: string;
  icon: string;
  color: string;
  target: "self" | "enemy" | "empty";
  cost: number;
  min: number;
  max: number;
  cooldown: number;
  damage: number;
};
export type Kind = { name: string; role: string; desc: string; hp: number; spells: Spell[] };
export const MAX_AP = 6,
  MAX_MP = 3,
  SIZE = 9;

// cooldown désigne le nombre de tours complets d'indisponibilité après le lancer.
function spell(
  name: string,
  icon: string,
  color: string,
  cost: number,
  min: number,
  max: number,
  damage: number,
  cooldown = 0,
  fx: Effects = {},
): Spell {
  const target = !max ? "self" : damage ? "enemy" : "empty";
  const parts: string[] = [];
  if (target === "empty") parts.push("Téléportation sur une case libre");
  if (fx.charge) parts.push("Bond au contact");
  if (damage) parts.push(damage + " dégâts");
  if (fx.rewind) parts.push("réduit de 1 tour les autres recharges");
  if (fx.consumeSlow) parts.push("+" + fx.consumeSlow + " en consommant le ralentissement");
  if (fx.sacrifice) parts.push("sacrifie " + fx.sacrifice + " PV sans passer sous 1");
  if (fx.fury) parts.push("+" + fx.fury + " à 50 % de tes PV ou moins");
  if (fx.sweetSpot) parts.push("+" + fx.sweetSpot + " à exactement 2 cases");
  if (fx.collision) parts.push("+" + fx.collision + " si la poussée est bloquée");
  if (fx.spores) parts.push("récupère " + fx.spores + " PV par PA inutilisé à la fin du tour adverse");
  if (fx.givre) parts.push("réduit la première attaque reçue de " + fx.givre + " sauf au contact");
  if (fx.lave)
    parts.push(
      "éruption de " + fx.lave + " dégâts sur la case visée et ses 4 voisines en fin de tour adverse",
    );
  if (fx.execute) parts.push("+8 si la cible a 40 % de ses PV ou moins");
  if (fx.ambush) parts.push("+8 si la cible a au moins 75 % de ses PV");
  if (fx.crush) parts.push("+6 sous bouclier");
  if (fx.push) parts.push((fx.push < 0 ? "attire" : "repousse") + " de " + Math.abs(fx.push) + " cases");
  if (fx.swap) parts.push("échange les positions");
  if (fx.heal) parts.push("soigne " + fx.heal + " PV");
  if (fx.shield) parts.push("bouclier de " + fx.shield + " jusqu’au prochain tour");
  if (fx.power) parts.push("+" + fx.power + " à la prochaine attaque");
  if (fx.bonusMp) parts.push("+" + fx.bonusMp + " PM");
  if (fx.slow) parts.push("−" + fx.slow + " PM au prochain tour");
  if (fx.arc && target === "enemy") parts.push("ignore les obstacles");
  const desc = parts.join(", ");
  return {
    name,
    icon,
    color,
    target,
    cost,
    min,
    max,
    damage,
    cooldown,
    ...fx,
    desc: desc.charAt(0).toUpperCase() + desc.slice(1) + ".",
  };
}

/** Présenter les dégâts de base, bonus fixe inclus, sans toucher au catalogue partagé. */
export function spellInfo(s: Spell, bonusDamage = 0): Spell {
  if (!s.damage || !bonusDamage) return s;
  const damage = s.damage + bonusDamage;
  return { ...s, damage, desc: s.desc.replace(s.damage + " dégâts", damage + " dégâts") };
}

// Les indices 6 à 9 sont ceux des monstres d’origine, y compris dans les sauvegardes.
export const OPENING_SHIELD = 10;
export const HEROES = [0, 1, 2, 3, 4, 5, 10, 11, 12];
export const isHero = (k: number) => HEROES.includes(k);

export const KINDS: Kind[] = [
  {
    name: "Sylvarc",
    role: "Archer",
    hp: 106,
    desc: "Garde tes distances. Ralentis ta cible, puis tire par-dessus les rochers.",
    spells: [
      spell("Trait de pin", "BowArrow", "#85d75a", 2, 1, 6, 9),
      spell("Rafale", "Wind", "#48cdb1", 3, 2, 6, 13, 1, { push: 2 }),
      spell("Ronces vives", "Sprout", "#b6d84b", 3, 1, 5, 12, 2, { slow: 2 }),
      spell("Pas de brume", "Feather", "#7ebff5", 2, 1, 3, 0, 2, { arc: true }),
      spell("Flèche comète", "Orbit", "#f8ae43", 4, 3, 7, 21, 1, { arc: true }),
    ],
  },
  {
    name: "Héliant",
    role: "Épéiste",
    hp: 103,
    desc: "Bondis au contact et charge ta lame de lumière pour achever les ennemis affaiblis.",
    spells: [
      spell("Taille ardente", "Sword", "#f19744", 2, 1, 1, 10),
      spell("Percée solaire", "Zap", "#ffcc52", 3, 1, 4, 14, 1, { charge: true }),
      spell("Halo", "Sun", "#ffe28a", 2, 0, 0, 0, 2, { power: 4, shield: 6 }),
      spell("Lasso de feu", "Lasso", "#ef7351", 3, 1, 4, 12, 1, { push: -2 }),
      spell("Crépuscule", "Sunset", "#f55d69", 4, 1, 1, 22, 1, { execute: true }),
    ],
  },
  {
    name: "Écumeur",
    role: "Mage",
    hp: 110,
    desc: "Bouscule les positions avec la marée et récupère tes forces à chaque siphon.",
    spells: [
      spell("Jet d’écume", "Droplet", "#5bcce9", 2, 1, 4, 9),
      spell("Déferlante", "Waves", "#519df8", 3, 1, 5, 13, 1, { push: 3 }),
      spell("Courant agile", "Shell", "#42dfc8", 2, 0, 0, 0, 2, { shield: 12, bonusMp: 1 }),
      spell("Siphon", "Tornado", "#aa96ff", 4, 1, 5, 16, 1, { heal: 7 }),
      spell("Ressac", "Repeat", "#79eeff", 2, 1, 5, 6, 2, { swap: true, slow: 1 }),
    ],
  },
  {
    name: "Noctule",
    role: "Roublard",
    hp: 90,
    desc: "Traverse les ombres, frappe fort dès l’ouverture et finis ta cible au poignard.",
    spells: [
      spell("Croc noir", "Sword", "#b492ef", 2, 1, 1, 11),
      spell("Aiguille spectrale", "Syringe", "#7aaff7", 2, 1, 5, 8, 0, { arc: true }),
      spell("Éclipse", "Moon", "#9185f8", 2, 1, 4, 0, 2, { arc: true, power: 6 }),
      spell("Morsure", "Droplets", "#de75b2", 3, 1, 3, 14, 1, { heal: 5 }),
      spell("Embuscade", "Swords", "#fc6c77", 4, 1, 1, 21, 1, { ambush: true }),
    ],
  },
  {
    name: "Bastion",
    role: "Gardien",
    hp: 104,
    desc: "Attire les fuyards. Protège-toi avec le granit pour renforcer ton coup de marteau.",
    spells: [
      spell("Poing de silex", "HandFist", "#d2bd85", 2, 1, 2, 10),
      spell("Éboulis", "Mountain", "#d6875d", 3, 1, 4, 13, 1, { slow: 1, arc: true }),
      spell("Peau de granit", "Shield", "#64bade", 2, 0, 0, 0, 2, { shield: 10 }),
      spell("Faille", "Shell", "#f28a49", 3, 1, 4, 12, 1, { push: -2 }),
      spell("Enclume", "Hammer", "#ffc463", 4, 1, 1, 20, 1, { crush: true }),
    ],
  },
  {
    name: "Floréale",
    role: "Guérisseuse",
    hp: 97,
    desc: "Entrave ton adversaire et profite du répit pour te soigner ou affûter tes épines.",
    spells: [
      spell("Épine", "Leaf", "#84d06d", 2, 1, 5, 9),
      spell("Rosée", "Droplets", "#78ead9", 3, 0, 0, 0, 2, { heal: 16 }),
      spell("Lierre", "Sprout", "#ccdf60", 3, 1, 4, 13, 1, { slow: 2 }),
      spell("Pollen d’or", "Flower2", "#f7be55", 2, 0, 0, 0, 2, { power: 9, shield: 5 }),
      spell("Rose vorace", "Flower", "#ff82ad", 4, 1, 5, 19, 1, { heal: 5 }),
    ],
  },
  {
    name: "Agarou",
    role: "Facile",
    hp: 56,
    desc: "Un petit champignon rouge qui se défend à coups de spores.",
    spells: [
      spell("Champicoup", "Zap", "#fdb459", 3, 1, 1, 7),
      spell("Spores", "Cloud", "#f78872", 3, 1, 3, 6, 1, { slow: 1 }),
    ],
  },
  {
    name: "Pistille",
    role: "Normal",
    hp: 73,
    desc: "Ce petit esprit des feuilles absorbe les forces de sa cible.",
    spells: [
      spell("Pépin", "Leaf", "#d8e960", 3, 1, 4, 9),
      spell("Sève", "Sprout", "#71dd7b", 3, 1, 4, 10, 1, { heal: 5 }),
    ],
  },
  {
    name: "Roncegroin",
    role: "Difficile",
    hp: 96,
    desc: "Un sanglier capable de charger et de te repousser en un seul tour.",
    spells: [
      spell("Défense", "Sword", "#bd86ef", 3, 1, 1, 11),
      spell("Ruée", "Zap", "#ef9e65", 3, 1, 4, 13, 1, { charge: true }),
      spell("Coup de tête", "Wind", "#b49dea", 3, 1, 1, 12, 1, { push: 2 }),
    ],
  },
  {
    name: "Rocor",
    role: "Élite",
    hp: 122,
    desc: "Les blocs lancés par ce colosse franchissent les obstacles.",
    spells: [
      spell("Marteau", "Hammer", "#dfa473", 3, 1, 2, 13),
      spell("Catapulte", "Mountain", "#eb8758", 3, 1, 5, 12, 1, { arc: true, slow: 1 }),
      spell("Quartz", "Gem", "#7bdcd2", 3, 0, 0, 0, 2, { shield: 10 }),
    ],
  },
  {
    name: "Méridienne",
    role: "Horlogère",
    hp: 106,
    desc: "Ralentis ton adversaire, puis choisis entre le garder à distance et libérer les dégâts de Minuit.",
    spells: [
      spell("Aiguille d’or", "Timer", "#efbd58", 2, 1, 5, 9),
      spell("Sables figés", "Hourglass", "#8fd9e6", 2, 1, 5, 8, 2, { slow: 2 }),
      spell("À rebours", "History", "#f7af52", 2, 0, 0, 0, 2, { rewind: true, shield: 8 }),
      spell("Contretemps", "Orbit", "#b799ed", 3, 1, 4, 12, 1, { swap: true, slow: 1 }),
      spell("Minuit", "MoonStar", "#b9a2ff", 4, 1, 6, 17, 1, { arc: true, consumeSlow: 8 }),
    ],
  },
  {
    name: "Brasail",
    role: "Pyromancien",
    hp: 105,
    desc: "Sacrifie une part de tes PV pour renforcer ton prochain coup. Fournaise frappe plus fort à mi-vie.",
    spells: [
      spell("Étincelle", "Spark", "#ffcb4b", 2, 1, 4, 9),
      spell("Dîme de braise", "Droplets", "#fd7557", 2, 0, 0, 0, 2, { sacrifice: 6, power: 17 }),
      spell("Ailes de cendre", "Feather", "#fb834c", 3, 1, 4, 13, 1, { charge: true, shield: 4 }),
      spell("Mue", "Shield", "#ffae6d", 3, 0, 0, 0, 2, { heal: 9, shield: 7 }),
      spell("Fournaise", "Flame", "#ff6044", 4, 1, 3, 19, 1, { fury: 9 }),
    ],
  },
  {
    name: "Alizée",
    role: "Lancière",
    hp: 87,
    desc: "Garde deux cases d’écart pour frapper de la pointe. Repousse ta cible contre un mur ou une roche.",
    spells: [
      spell("Pointe d’azur", "Spear", "#76caff", 2, 1, 2, 9, 0, { sweetSpot: 1 }),
      spell("Bourrasque", "Wind", "#92f2ea", 3, 1, 4, 12, 1, { push: 2, collision: 6 }),
      spell("Envol", "Feather", "#b5dfff", 2, 1, 4, 0, 2, { arc: true, power: 5 }),
      spell("Piqué", "MoveDown", "#8bb6fe", 3, 1, 5, 14, 1, { charge: true }),
      spell("Œil du cyclone", "Tornado", "#87dfff", 4, 1, 3, 19, 1, {
        sweetSpot: 6,
        push: 1,
        collision: 4,
      }),
    ],
  },
  {
    name: "Roi Batrac",
    role: "Boss",
    hp: 98,
    desc: "Sa langue t’attire à portée de ses mâchoires. Garde un moyen de bondir hors de sa portée.",
    spells: [
      spell("Langue royale", "Lasso", "#89ce62", 3, 1, 5, 9, 1, { push: -3 }),
      spell("Croque-mouche", "Crown", "#f3ce68", 3, 1, 1, 12, 0, { heal: 3 }),
      spell("Pluie vaseuse", "CloudRain", "#a9cb55", 3, 1, 4, 10, 2, { arc: true, slow: 1 }),
    ],
  },
  {
    name: "Sélénide",
    role: "Boss",
    hp: 112,
    desc: "Cette reine tisse une toile de cristal. Ses crocs brisent les liens pour infliger des dégâts supplémentaires.",
    spells: [
      spell("Fil de lune", "Orbit", "#e7b5ff", 2, 1, 6, 7, 1, { slow: 2 }),
      spell("Crocs de verre", "Gem", "#9d81ff", 4, 1, 3, 17, 0, { consumeSlow: 6 }),
      spell("Soie d’améthyste", "Shield", "#ad68df", 2, 0, 0, 0, 2, { shield: 10, power: 3 }),
      spell("Dard de quartz", "Zap", "#e78efb", 2, 1, 5, 8, 0, { arc: true }),
    ],
  },
  {
    name: "Varkhos",
    role: "Boss",
    hp: 148,
    desc: "Le dragon s’enrage à mi-vie. Évite les parois pour ne pas subir le choc de sa queue.",
    spells: [
      spell("Souffle de lave", "Flame", "#ff9153", 3, 1, 5, 14, 1, { fury: 6 }),
      spell("Fouet de basalte", "Wind", "#ed6956", 3, 1, 2, 14, 1, { push: 3, collision: 6 }),
      spell("Pluie de scories", "CloudRain", "#fbb754", 3, 1, 5, 12, 0, { arc: true }),
      spell("Serres de feu", "Swords", "#ffae45", 3, 1, 4, 14, 1, { charge: true }),
    ],
  },
  {
    name: "Moussard",
    role: "Facile",
    hp: 80,
    desc: "Ce hérisson se nourrit des PA que tu gardes. Dépense-les tous pour neutraliser ses spores.",
    spells: [
      spell("Piquants de mousse", "Sprout", "#9cd26a", 3, 1, 3, 9),
      spell("Nuage fertile", "Cloud", "#e7d86d", 3, 1, 5, 11, 1, { spores: 3, arc: true }),
      spell("Roulade de ronce", "Orbit", "#63ce99", 3, 1, 4, 10, 1, { charge: true }),
    ],
  },
  {
    name: "Frimas",
    role: "Difficile",
    hp: 117,
    desc: "Ce loup cristallise sa fourrure. Brise le givre au contact ou sacrifie un petit tir avant ton grand sort.",
    spells: [
      spell("Crocs de neige", "Swords", "#80cdff", 3, 1, 2, 12),
      spell("Hurlement polaire", "Wind", "#93edff", 3, 1, 5, 14, 1, { givre: 10, arc: true }),
      spell("Griffe de verre", "Gem", "#9eacff", 3, 1, 3, 13, 1, { push: 2 }),
    ],
  },
  {
    name: "Caldrin",
    role: "Élite",
    hp: 131,
    desc: "Cette salamandre marque le sol. Termine ton tour à deux cases ou plus du centre de l’éruption.",
    spells: [
      spell("Éclat de scorie", "Flame", "#ffb544", 3, 1, 5, 12, 0, { arc: true }),
      spell("Faille de lave", "Mountain", "#ff754c", 3, 1, 5, 14, 1, { lave: 14, arc: true }),
      spell("Morsure de soufre", "Zap", "#f7e765", 3, 1, 3, 14, 1),
    ],
  },
];

export type Bonus = { hp?: number; damage?: number; shield?: number; power?: number; mp?: number };
type Entrant = Pick<Fighter, "name" | "kind"> & { bonus?: Bonus };
function newUnit(p: Entrant, x: number, y: number): Fighter {
  if (!p || typeof p.name !== "string" || !Number.isInteger(p.kind) || !KINDS[p.kind])
    throw new Error("Combattant invalide.");
  const k = KINDS[p.kind];
  const { hp = 0, mp = 0, power = 0, shield = 0, damage = 0 } = p.bonus ?? {};
  if (![hp, mp, power, shield, damage].every((n) => Number.isSafeInteger(n) && n >= 0))
    throw new Error("Bonus invalide.");
  return {
    name: p.name,
    kind: p.kind,
    x,
    y,
    maxHp: k.hp + hp,
    hp: k.hp + hp,
    ap: MAX_AP,
    mp: MAX_MP + mp,
    shield,
    slow: 0,
    power,
    damage,
    cd: k.spells.map(() => 0),
  };
}
export function createBattle(a: Entrant, b: Entrant): Battle {
  const pvp = isHero(a?.kind) && isHero(b?.kind);
  if (pvp) {
    a = { name: a.name, kind: a.kind };
    b = { name: b.name, kind: b.kind };
  }
  const second = newUnit(b, 6, 2);
  if (pvp) second.shield = second.opening = OPENING_SHIELD;
  return {
    units: [newUnit(a, 2, 6), second],
    blocks: [
      { x: 1, y: 4 },
      { x: 4, y: 1 },
      { x: 4, y: 7 },
      { x: 7, y: 4 },
      { x: 3, y: 3 },
      { x: 5, y: 5 },
    ],
    active: 0,
    turn: 1,
    winner: null,
    rev: 0,
    log: ["Le duel commence."],
  };
}
const dist = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const same = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
const pos = ({ x, y }: Pos): Pos => ({ x, y });
const inside = ({ x, y }: Pos) =>
  Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < SIZE && y >= 0 && y < SIZE;
const isWall = (b: Battle, p: Pos) => b.blocks.some((o) => same(p, o));
const free = (b: Battle, p: Pos) => inside(p) && !isWall(b, p) && !b.units.some((u) => same(p, u));
const near = ({ x, y }: Pos) => [
  { x: x + 1, y },
  { x, y: y + 1 },
  { x: x - 1, y },
  { x, y: y - 1 },
];
const key = (p: Pos) => p.x + SIZE * p.y;
const cells = Array.from({ length: SIZE * SIZE }, (_, i) => ({ x: i % SIZE, y: Math.floor(i / SIZE) }));

/** Une file en largeur fournit à la fois la portée et un itinéraire sans diagonale. */
function routes(b: Battle, start: Pos, budget: number): Map<number, Pos[]> {
  const queue = [pos(start)];
  const paths = new Map<number, Pos[]>([[key(start), []]]);
  for (const p of queue) {
    const r = paths.get(key(p))!;
    if (r.length >= budget) break;
    for (const q of near(p))
      if (free(b, q) && !paths.has(key(q))) {
        paths.set(key(q), [...r, q]);
        queue.push(q);
      }
  }
  paths.delete(key(start));
  return paths;
}
export function moves(b: Battle): Array<Pos & { cost: number }> {
  if (b.winner !== null) return [];
  const u = b.units[b.active];
  return Array.from(routes(b, u, u.mp).values(), (r) => ({ ...r[r.length - 1], cost: r.length }));
}
export function path(b: Battle, to: Pos): Pos[] {
  if (b.winner !== null || !inside(to)) return [];
  const u = b.units[b.active];
  return routes(b, u, u.mp).get(key(to)) ?? [];
}
// Traverse les cases réellement coupées par le rayon. Frôler un coin ne bloque pas la vue.
function clear(b: Battle, a: Pos, z: Pos) {
  const dx = z.x - a.x,
    dy = z.y - a.y;
  let ix = 0,
    iy = 0;
  while (ix < Math.abs(dx) || iy < Math.abs(dy)) {
    const delta = (2 * ix + 1) * Math.abs(dy) - (2 * iy + 1) * Math.abs(dx);
    if (delta <= 0) ix++;
    if (delta >= 0) iy++;
    if (isWall(b, { x: a.x + ix * Math.sign(dx), y: a.y + iy * Math.sign(dy) })) return false;
  }
  return true;
}
function canReach(b: Battle, u: Fighter, s: Spell, p: Pos) {
  const d = dist(u, p);
  if (d < s.min || d > s.max || isWall(b, p) || (!s.arc && !clear(b, u, p))) return false;
  if (s.charge && d > 1 && !near(p).some((o) => free(b, o))) return false;
  return s.target !== "empty" || free(b, p);
}
export function range(b: Battle, i: number): Pos[] {
  const u = b.units[b.active],
    s = KINDS[u.kind].spells[i];
  if (b.winner !== null || !Number.isInteger(i) || !s) return [];
  return cells.filter((p) => canReach(b, u, s, p)).map(pos);
}
export function targets(b: Battle, i: number): Pos[] {
  const u = b.units[b.active],
    s = KINDS[u.kind].spells[i];
  if (b.winner !== null || !Number.isInteger(i) || !s || s.cost > u.ap || u.cd[i]) return [];
  if (s.target === "empty") return range(b, i);
  const p = s.target === "self" ? u : b.units[1 - b.active];
  return canReach(b, u, s, p) ? [pos(p)] : [];
}

function displace(b: Battle, u: Fighter, v: Fighter, distance: number) {
  const dx = v.x - u.x,
    dy = v.y - u.y;
  for (let j = 0; j < Math.abs(distance); j++) {
    // Pousser sur l'axe dominant, attirer en alternant les axes si nécessaire.
    const horizontal =
      distance > 0 ? Math.abs(dx) >= Math.abs(dy) : Math.abs(v.x - u.x) >= Math.abs(v.y - u.y);
    const destination = {
      x: v.x + (horizontal ? Math.sign(dx * distance) : 0),
      y: v.y + (horizontal ? 0 : Math.sign(dy * distance)),
    };
    if (!free(b, destination)) return true;
    Object.assign(v, destination);
  }
  return false;
}
function powerOf(u: Fighter, v: Fighter, s: Spell) {
  let d = s.damage + u.power + (u.damage ?? 0);
  if (s.fury && u.hp * 2 <= u.maxHp) d += s.fury;
  if (s.sweetSpot && dist(u, v) === 2) d += s.sweetSpot;
  if (s.consumeSlow && v.slow > 0) d += s.consumeSlow;
  if (s.ambush && v.hp * 4 >= v.maxHp * 3) d += 8;
  if (s.execute && v.hp * 5 <= v.maxHp * 2) d += 8;
  if (s.crush && u.shield > 0) d += 6;
  return d;
}
function applyHit(v: Fighter, hit: number, results: string[]) {
  const absorbed = Math.min(v.shield, hit);
  const hurt = Math.min(v.hp, hit - absorbed);
  v.shield -= absorbed;
  if (v.opening) v.opening = Math.max(0, v.opening - absorbed);
  v.hp -= hurt;
  if (hurt) results.push("−" + hurt + " PV");
  if (absorbed) results.push("−" + absorbed + " de bouclier");
}

function resolveWildEffects(b: Battle, u: Fighter, v: Fighter) {
  if (u.spores) {
    const heal = Math.min(v.maxHp - v.hp, u.ap * u.spores);
    v.hp += heal;
    delete u.spores;
    b.log.push(
      heal ? "Spores · " + v.name + " récupère " + heal + " PV." : "Les spores se dissipent sans soin.",
    );
  }
  if (u.lave) {
    const mark = u.lave;
    delete u.lave;
    if (dist(u, mark) > 1) {
      b.log.push(u.name + " esquive l’éruption.");
    } else {
      const results: string[] = [];
      applyHit(u, mark.damage, results);
      b.log.push("Éruption sur " + u.name + " · " + results.join(", "));
      if (!u.hp) {
        b.winner = 1 - b.active;
        b.log.push(v.name + " remporte le duel !");
      }
    }
  }
}

function cast(b: Battle, i: number, at: Pos) {
  const u = b.units[b.active],
    v = b.units[1 - b.active];
  const s = KINDS[u.kind].spells[i];
  if (!Number.isInteger(i) || !s) throw new Error("Sort inconnu.");
  if (u.cd[i]) throw new Error("Ce sort est en recharge.");
  if (u.ap < s.cost) throw new Error("Pas assez de PA.");
  if (!targets(b, i).some((p) => same(p, at))) {
    if (s.target === "self") throw new Error("Cible ton personnage.");
    if (s.target === "empty") throw new Error("Choisis une case libre à portée.");
    if (!same(v, at)) throw new Error("Cible ton adversaire.");
    throw new Error("Cible hors de portée ou masquée par un obstacle.");
  }
  const results: string[] = [];
  u.ap -= s.cost;
  if (s.cooldown) u.cd[i] = s.cooldown + 1;
  if (s.target === "empty") Object.assign(u, pos(at));
  if (s.charge && dist(u, v) > 1) {
    const cell = near(v)
      .filter((p) => free(b, p))
      .sort((a, z) => dist(a, u) - dist(z, u))[0];
    Object.assign(u, cell);
  }
  if (s.rewind) {
    u.cd = u.cd.map((n, j) => (i === j ? n : Math.max(0, n - 1)));
    results.push("recharges réduites");
  }
  if (s.sacrifice) {
    const cost = Math.min(u.hp - 1, s.sacrifice);
    u.hp -= cost;
    results.push("sacrifice de " + cost + " PV");
  }
  if (s.damage) {
    let hit = powerOf(u, v, s);
    // La charge atteint le contact avant le choc. La poussée intervient après.
    const frost = v.givre && dist(u, v) > 1 ? v.givre : 0;
    if (s.consumeSlow && v.slow > 0) {
      v.slow = 0;
      results.push("ralentissement consommé");
    }
    if (s.push && displace(b, u, v, s.push) && s.collision) {
      hit += s.collision;
      results.push("collision");
    }
    if (v.givre) {
      results.push(
        frost ? "givre · " + Math.min(hit, frost) + " dégâts bloqués" : "givre brisé au contact",
      );
      hit = Math.max(0, hit - frost);
      delete v.givre;
    }
    u.power = 0;
    applyHit(v, hit, results);
  }
  if (s.spores && v.hp) {
    v.spores = s.spores;
    results.push(
      "spores · " + u.name + " récupère " + s.spores + " PV par PA inutilisé en fin de tour adverse",
    );
  }
  if (s.givre && v.hp) {
    u.givre = s.givre;
    results.push("givre · " + s.givre + " dégâts bloqués au premier coup, sauf au contact");
  }
  if (s.lave && v.hp) {
    v.lave = { ...pos(v), damage: s.lave };
    results.push(
      "lave · éloigne-toi de 2 cases avant la fin de ton tour pour éviter " + s.lave + " dégâts",
    );
  }
  if (s.swap) {
    const start = pos(u);
    Object.assign(u, pos(v));
    Object.assign(v, start);
  }
  if (s.slow) {
    v.slow = Math.min(MAX_MP, v.slow + s.slow);
    results.push("−" + s.slow + " PM");
  }
  if (s.bonusMp) u.mp += s.bonusMp;
  if (s.shield) {
    u.shield += s.shield;
    results.push("+" + s.shield + " de bouclier");
  }
  if (s.power) {
    u.power += s.power;
    results.push("+" + s.power + " de puissance");
  }
  if (s.heal) {
    const amount = Math.min(u.maxHp - u.hp, s.heal);
    u.hp += amount;
    if (amount) results.push("+" + amount + " PV");
  }
  b.log.push(u.name + " lance " + s.name + (results.length ? " · " + results.join(", ") : ""));
  if (!v.hp) {
    b.winner = b.active;
    b.log.push(u.name + " remporte le duel !");
  }
}

/** Une action produit un nouvel état. La révision précédente reste disponible pour l'animation. */
export function act(before: Battle, side: number, action: Action): Battle {
  if (before.winner !== null) throw new Error("Combat terminé.");
  if (side !== 0 && side !== 1) throw new Error("Combattant inconnu.");
  if (!action || typeof action !== "object") throw new Error("Action invalide.");
  if (side !== before.active && action.type !== "quit") throw new Error("Attends ton tour.");
  const clone = (f: Fighter): Fighter => ({ ...f, cd: [...f.cd] });
  const b: Battle = {
    ...before,
    units: [clone(before.units[0]), clone(before.units[1])],
    blocks: before.blocks.map(pos),
    log: before.log.slice(-18),
    rev: before.rev + 1,
  };
  const u = b.units[side],
    v = b.units[1 - side];
  switch (action.type) {
    case "move": {
      const cost = path(b, action).length;
      if (!cost) throw new Error("Case inaccessible.");
      u.mp -= cost;
      Object.assign(u, pos(action));
      b.log.push(u.name + " avance de " + cost + (cost > 1 ? " cases." : " case."));
      break;
    }
    case "cast":
      cast(b, action.spell, action);
      break;
    case "end":
      resolveWildEffects(b, u, v);
      if (b.winner !== null) break;
      b.active = 1 - side;
      b.turn++;
      v.ap = MAX_AP;
      v.mp = Math.max(0, (b.turn === 2 ? v.mp : MAX_MP) - v.slow);
      v.slow = 0;
      v.shield = v.opening ?? 0;
      v.cd = v.cd.map((n) => Math.max(0, n - 1));
      b.log.push("Au tour de " + v.name + ".");
      break;
    case "quit":
      b.winner = 1 - side;
      b.log.push(u.name + " abandonne le duel.");
      break;
    default:
      throw new Error("Action inconnue.");
  }
  return b;
}

// Recherche sur les sorts d'un seul tour. Le budget de PA borne naturellement la profondeur.
type Plan = { score: number; action: Action };
function bestCast(b: Battle): Plan {
  const side = b.active,
    u = b.units[side],
    v = b.units[1 - side];
  let best: Plan = { score: 0, action: { type: "end" } };
  for (const [i, s] of KINDS[u.kind].spells.entries()) {
    if (s.cost > u.ap || u.cd[i]) continue;
    let candidates = targets(b, i);
    if (s.target === "empty") {
      // Un seul point d'arrivée tactique à évaluer pour chaque téléportation.
      const melee = u.kind === 3 || u.kind === 12;
      candidates = candidates.sort((a, z) => (melee ? 1 : -1) * (dist(a, v) - dist(z, v))).slice(0, 1);
    }
    for (const p of candidates) {
      const action: Action = { type: "cast", spell: i, ...p };
      const next = act(b, side, action),
        me = next.units[side],
        them = next.units[1 - side];
      if (next.winner === side) return { score: 1000 + me.ap, action };
      let score = v.hp - them.hp + (v.shield - them.shield) * 0.9 + (me.hp - u.hp) * 0.9;
      score += (me.shield - u.shield) * 0.68 + (them.slow - v.slow) * 1.3;
      if (me.ap >= 2) score += bestCast(next).score;
      if (score > best.score) best = { score, action };
    }
  }
  return best;
}

/** Retourne une seule action légale. L'interface peut animer chaque décision, puis rappeler ai. */
export function ai(b: Battle): Action {
  if (b.winner !== null) throw new Error("Combat terminé.");
  const side = b.active,
    u = b.units[side],
    v = b.units[1 - side];
  if (u.ap < 2) return { type: "end" };
  let best = bestCast(b);
  if (best.score >= 1000) return best.action;
  const distance = routes(b, v, SIZE * SIZE);
  const steps = (p: Pos) => distance.get(key(p))?.length ?? SIZE * SIZE;
  const old = Math.min(
    ...near(u)
      .filter((p) => inside(p))
      .map((p) => (same(v, p) ? 1 : steps(p) + 1)),
  );
  for (const p of moves(b)) {
    const action: Action = { type: "move", ...pos(p) };
    // Les cases sont déjà validées par moves. Éviter de refaire tout le parcours ici.
    const after: Battle = { ...b, units: [b.units[0], b.units[1]] };
    after.units[side] = { ...u, x: p.x, y: p.y, mp: u.mp - p.cost };
    const future = bestCast(after);
    // Une avancée sans gain offensif sert à contourner les obstacles ou à rompre la distance.
    const advance = old - steps(p);
    const walk = advance > 0 && future.score < 10 ? advance * 0.4 : 0;
    const score = future.score + walk - p.cost * 0.02;
    if (score > best.score) best = { score, action };
  }
  return best.action;
}
