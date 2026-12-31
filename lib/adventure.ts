import { recover, beasts, xpWild, drop, type Journal } from "./vale.ts";
import { createBattle, isHero, KINDS, type Battle, type Bonus } from "./battle.ts";
export type { Bonus } from "./battle.ts";

/** Les quatre entrées de wins conservent leur ordre historique, du champignon au golem. */
export type Profile = {
  name: string;
  cls: number;
  hue: number;
  xp: number;
  wins: number[];
  version: 3;
  journal: Journal;
  owned: number[];
  equipped: number[];
  rooms: number[];
  clears: number[];
  losses: number;
  pvpWins: number;
  pvpLosses: number;
};

export type Encounter =
  | { type: "wild"; kind: number }
  | { type: "dungeon"; id: number; room: number }
  | { type: "pvp" };

type Item = { name: string; slot: number; tier: number; bonus: Bonus };
type Room = {
  name: string;
  kind: number;
  xp: number;
  loot: number;
  // Coordonnées des rochers encodées en dizaines (x) et unités (y).
  rocks: number[];
  bonus?: Bonus;
};

export const WILD_XP = [35, 55, 80, 100];
export const SLOTS = ["Arme", "Armure", "Relique"];

// L'indice est l'identifiant permanent dans les sauvegardes. Ajouter sans réordonner.
export const ITEMS: Item[] = [
  { name: "Lame de voyage", slot: 0, tier: 0, bonus: { damage: 1 } },
  { name: "Veste de cuir", slot: 1, tier: 0, bonus: { hp: 4 } },
  { name: "Galet d’ambre", slot: 2, tier: 0, bonus: { shield: 3 } },
  { name: "Lame des roseaux", slot: 0, tier: 1, bonus: { damage: 1, power: 5 } },
  { name: "Cotte de lierre", slot: 1, tier: 1, bonus: { hp: 9, shield: 5 } },
  { name: "Graine de brise", slot: 2, tier: 1, bonus: { mp: 1, hp: 3 } },
  { name: "Éclat d’améthyste", slot: 0, tier: 2, bonus: { damage: 2, hp: 5 } },
  { name: "Plastron d’écho", slot: 1, tier: 2, bonus: { hp: 11, mp: 1 } },
  { name: "Œil du prisme", slot: 2, tier: 2, bonus: { power: 11 } },
  { name: "Tranche-braise", slot: 0, tier: 3, bonus: { damage: 3 } },
  { name: "Cuirasse de basalte", slot: 1, tier: 3, bonus: { hp: 21 } },
  { name: "Cœur de la forge", slot: 2, tier: 3, bonus: { damage: 1, shield: 8 } },
];

export const DUNGEONS: { name: string; desc: string; rooms: Room[] }[] = [
  {
    name: "Marais du trône",
    desc: "Remonte le cours de la rivière jusqu’au roi des crapauds.",
    rooms: [
      { name: "Gué des spores", kind: 6, xp: 50, loot: 3, rocks: [24, 35, 53, 64] },
      { name: "Jardin flottant", kind: 7, xp: 70, loot: 4, rocks: [13, 23, 45, 54, 67, 76] },
      { name: "Cour des nénuphars", kind: 13, xp: 100, loot: 5, rocks: [22, 33, 55, 66, 14, 74] },
    ],
  },
  {
    name: "Mines de l’écho",
    desc: "Franchis les galeries de cristal avant que la reine ne referme sa toile.",
    rooms: [
      {
        name: "Puits des ronces",
        kind: 8,
        xp: 80,
        loot: 6,
        rocks: [23, 24, 32, 56, 64, 65],
        bonus: { hp: 6 },
      },
      { name: "Faille bleue", kind: 9, xp: 100, loot: 7, rocks: [16, 33, 34, 41, 47, 54, 55, 72] },
      { name: "Nid de verre", kind: 14, xp: 140, loot: 8, rocks: [13, 22, 36, 44, 52, 66, 75] },
    ],
  },
  {
    name: "Forge du couchant",
    desc: "Traverse les coulées de lave et réveille le dragon sous la montagne.",
    rooms: [
      {
        name: "Galerie des scories",
        kind: 8,
        xp: 110,
        loot: 9,
        rocks: [22, 25, 34, 54, 63, 66],
        bonus: { hp: 22, damage: 2 },
      },
      {
        name: "Enclume noire",
        kind: 9,
        xp: 135,
        loot: 10,
        rocks: [14, 24, 36, 42, 46, 52, 64, 74],
        bonus: { hp: 12, damage: 1 },
      },
      { name: "Fournaise du dragon", kind: 15, xp: 200, loot: 11, rocks: [23, 32, 35, 53, 56, 65] },
    ],
  },
];

const counter = (n: unknown) => (typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : 0);
const add = (n: number, inc: number) => Math.min(Number.MAX_SAFE_INTEGER, n + inc);
export const lv = (xp: number) => Math.min(99, 1 + Math.floor(counter(xp) / 100));
const starter = [0, 1, 2];

/** Lecture tolérante des objets V1, V2 ou de la valeur JSON stockée par le navigateur. */
export function loadProfile(raw: unknown): Profile {
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = null;
    }
  }
  const p = (raw && typeof raw === "object" ? raw : {}) as Partial<Profile>;
  const name =
    typeof p.name === "string"
      ? Array.from(p.name.replace(/[^\p{L}\p{M}\p{N} ’'_-]/gu, "").trim())
          .slice(0, 16)
          .join("")
      : "";
  const arrays = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const rooms = DUNGEONS.map((d, i) => {
    const n = counter(arrays(p.rooms)[i]);
    return n < d.rooms.length ? n : 0;
  });
  const clears = DUNGEONS.map((_, i) => counter(arrays(p.clears)[i]));
  for (let i = 1; i < DUNGEONS.length; i++) {
    if (!clears[i - 1]) rooms[i] = clears[i] = 0;
  }
  const owned = new Set(starter);
  for (const id of arrays(p.owned)) {
    if (typeof id === "number" && Number.isInteger(id) && ITEMS[id]) owned.add(id);
  }
  // Une liste de butin partiellement illisible ne fait pas perdre les salles déjà remportées.
  for (const [i, dungeon] of DUNGEONS.entries()) {
    for (const [j, room] of dungeon.rooms.entries()) {
      if (clears[i] > 0 || j < rooms[i]) owned.add(room.loot);
    }
  }
  const equipped = starter.map((fallback, slot) => {
    const id = arrays(p.equipped)[slot];
    if (id === -1) return -1;
    return typeof id === "number" && owned.has(id) && ITEMS[id].slot === slot ? id : fallback;
  });
  return {
    version: 3,
    journal: recover(p.journal),
    name: name || "Kaël",
    cls: typeof p.cls === "number" && isHero(p.cls) ? p.cls : 1,
    hue: typeof p.hue === "number" && Number.isFinite(p.hue) ? ((Math.round(p.hue) % 360) + 360) % 360 : 0,
    xp: counter(p.xp),
    wins: WILD_XP.map((_, i) => counter(arrays(p.wins)[i])),
    owned: Array.from(owned).sort((a, b) => a - b),
    equipped,
    rooms,
    clears,
    losses: counter(p.losses),
    pvpWins: counter(p.pvpWins),
    pvpLosses: counter(p.pvpLosses),
  };
}

export function equip(p: Profile, id: number): Profile {
  if (!p.owned.includes(id) || !ITEMS[id]) return p;
  const equipped = [...p.equipped];
  const slot = ITEMS[id].slot;
  equipped[slot] = equipped[slot] === id ? -1 : id;
  return { ...p, equipped };
}

/** Les duels entre joueurs ne consomment jamais ces bonus. */
export function bonuses(p: Profile): Required<Bonus> {
  const total = { hp: Math.min(lv(p.xp) - 1, 20), damage: 0, shield: 0, power: 0, mp: 0 };
  for (const [slot, id] of p.equipped.entries()) {
    const item = ITEMS[id];
    if (!item || item.slot !== slot || !p.owned.includes(id)) continue;
    for (const key of Object.keys(total) as (keyof Bonus)[]) total[key] += item.bonus[key] ?? 0;
  }
  const j = p.journal;
  if (j.missions[1] === 2 && p.equipped[1] >= 0) total.hp += 5;
  if (j.missions[3] === 2 && p.equipped[2] >= 0) total.shield += 5;
  if (j.missions[5] === 2 && p.equipped[0] >= 0) total.damage++;
  if (j.drink === 0) total.hp += 14;
  if (j.drink === 1) total.mp += 2;
  if (j.drink === 2) total.power += 12;
  return total;
}

export function formatBonus(b: Bonus): string {
  return (
    [
      b.hp && "+" + b.hp + " PV",
      b.damage && "+" + b.damage + (b.damage === 1 ? " dégât" : " dégâts") + " par attaque",
      b.shield && "+" + b.shield + " de bouclier au départ",
      b.power && "+" + b.power + " à la première attaque",
      b.mp && "+" + b.mp + " PM au premier tour",
    ]
      .filter(Boolean)
      .join(" · ") || "Aucun bonus"
  );
}

export function unlocked(p: Profile, id: number): boolean {
  return Number.isInteger(id) && !!DUNGEONS[id] && (id === 0 || p.clears[id - 1] > 0);
}

function currentRoom(p: Profile, id: number): Room {
  if (!unlocked(p, id)) throw new Error("Donjon verrouillé.");
  const room = DUNGEONS[id].rooms[p.rooms[id]];
  if (!room) throw new Error("Salle inconnue.");
  return room;
}

/** Chaque salle démarre à pleine vie, sur son propre terrain. */
export function dungeonBattle(p: Profile, id: number): Battle {
  const room = currentRoom(p, id);
  const b = createBattle(
    { name: p.name, kind: p.cls, bonus: bonuses(p) },
    { name: KINDS[room.kind].name, kind: room.kind, bonus: room.bonus },
  );
  b.blocks = room.rocks.map((code) => ({ x: Math.floor(code / 10), y: code % 10 }));
  b.log = [DUNGEONS[id].name + " · " + room.name];
  return b;
}

export type Reward = {
  profile: Profile;
  xp: number;
  loot: number[];
  completed: boolean;
  levelUp: boolean;
};

/** Appeler une fois par résultat validé. Un ancien résultat de salle ne peut pas faire avancer la suivante. */
export function resolveFight(p: Profile, encounter: Encounter, won: boolean): Reward {
  const profile: Profile = {
    ...p,
    journal: recover(p.journal),
    owned: [...p.owned],
    wins: [...p.wins],
    rooms: [...p.rooms],
    clears: [...p.clears],
  };
  const loot: number[] = [];
  let completed = false,
    xp = 0;
  if (encounter.type === "pvp") {
    if (won) {
      xp = 65;
      profile.pvpWins = add(p.pvpWins, 1);
    } else profile.pvpLosses = add(p.pvpLosses, 1);
  } else {
    let kind: number;
    if (encounter.type === "wild") {
      kind = encounter.kind;
      if (!Number.isInteger(kind) || !beasts.includes(kind)) throw new Error("Monstre inconnu.");
      if (won) {
        xp = xpWild[beasts.indexOf(kind)];
        const j = profile.journal;
        if (kind >= 16) j.hunts[kind - 16] = add(j.hunts[kind - 16], 1);
        j.stock[drop(kind)] = add(j.stock[drop(kind)], 1);
      }
    } else {
      const { id, room } = encounter;
      const stage = currentRoom(p, id);
      if (room !== p.rooms[id]) throw new Error("Cette salle n’est plus active.");
      kind = stage.kind;
      if (won) {
        xp = stage.xp;
        if (!p.owned.includes(stage.loot)) {
          loot.push(stage.loot);
          profile.owned.push(stage.loot);
          profile.owned.sort((a, b) => a - b);
        }
        completed = room + 1 === DUNGEONS[id].rooms.length;
        profile.rooms[id] = completed ? 0 : room + 1;
        if (completed) profile.clears[id] = add(p.clears[id], 1);
      }
    }
    if (!won) profile.losses = add(p.losses, 1);
    else if (WILD_XP[kind - 6]) profile.wins[kind - 6] = add(p.wins[kind - 6], 1);
  }
  profile.xp = add(p.xp, xp);
  return { profile, xp, loot, completed, levelUp: lv(profile.xp) > lv(p.xp) };
}
