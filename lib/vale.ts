import type { Pos } from "./battle.ts";
import type { Profile } from "./adventure.ts";
export const zones = ["Bourg d’Ambre", "Marais des lys", "Cols de givre", "Terres de braise"];
export const zone = (p: Pos) => (p.x < 590 ? (p.y < 348 ? 0 : 1) : p.y < 368 ? 2 : 3);
export const home = { x: 316, y: 237 };
export const xy = (p: Pos) => ({ x: p.x / 1200, y: p.y / 800 });
export const dist = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.y - b.y);
export const names = ["Sauge", "Ornik", "Yara"];
export const flora = ["Lys solaire", "Quartz bleu", "Charbon vif"];
export const bottles = ["Rosée de lys", "Brume de quartz", "Feu liquide"];
export const effects = ["+14 PV", "+2 PM au premier tour", "+12 à la première frappe"];
export const marks = ["Armure · +5 PV", "Relique · +5 de bouclier", "Arme · +1 dégât par frappe"];
export const beasts = [6, 7, 8, 9, 16, 17, 18];
export const xpWild = [35, 55, 80, 100, 65, 95, 125];
export const drop = (k: number) => [0, 0, 2, 1, 0, 1, 2][beasts.indexOf(k)];
export type Spot = Pos & { type: "folk" | "gate" | "beast" | "node"; i: number };
const spots = (type: Spot["type"], points: number[][]): Spot[] =>
  points.map(([x, y], i) => ({ x, y, i, type }));
export const folk = spots("folk", [
  [207, 207],
  [903, 185],
  [955, 515],
]);
export const portals = spots("gate", [
  [117, 650],
  [1060, 116],
  [1074, 474],
]);
export const critters = spots("beast", [
  [424, 184],
  [391, 304],
  [774, 629],
  [729, 208],
  [317, 549],
  [878, 292],
  [912, 646],
]);
export const harvest = spots("node", [
  [209, 304],
  [213, 475],
  [451, 645],
  [692, 307],
  [786, 155],
  [997, 224],
  [665, 508],
  [805, 440],
  [1016, 592],
]);
export const landmarks = [...folk, ...portals, ...critters, ...harvest];
// Masque de terrain du Val, en coordonnées logiques 1200 x 800.
const shore = [
  [91, 195],
  [128, 161],
  [278, 98],
  [340, 91],
  [417, 116],
  [481, 130],
  [587, 160],
  [609, 155],
  [680, 129],
  [943, 116],
  [1006, 132],
  [1078, 94],
  [1041, 151],
  [1094, 195],
  [1075, 270],
  [955, 326],
  [906, 397],
  [995, 457],
  [1110, 450],
  [1050, 512],
  [1103, 580],
  [994, 681],
  [828, 712],
  [672, 668],
  [601, 631],
  [599, 698],
  [462, 729],
  [258, 721],
  [105, 652],
  [200, 622],
  [153, 532],
  [89, 469],
  [46, 476],
  [87, 425],
  [199, 452],
  [236, 398],
  [103, 422],
  [226, 338],
  [145, 292],
  [139, 242],
];
export function land(p: Pos) {
  let hit = false;
  for (let i = 0, j = shore.length - 1; i < shore.length; j = i++) {
    const [x, y] = shore[i],
      [u, v] = shore[j];
    if (y > p.y !== v > p.y && p.x < ((u - x) * (p.y - y)) / (v - y) + x) hit = !hit;
  }
  return hit;
}
const stride = 121,
  point = (n: number) => ({ x: (n % stride) * 10, y: Math.floor(n / stride) * 10 });
const field = Array.from({ length: stride * 81 }, (_, i) => land(point(i)));
const nearest = (p: Pos) => {
  const direct = Math.round(p.y / 10) * stride + Math.round(p.x / 10);
  if (field[direct] && dist(p, point(direct)) < 10) return direct;
  let best = Infinity,
    index = 0;
  for (let i = 0; i < field.length; i++)
    if (field[i]) {
      const d = dist(point(i), p);
      if (d < best) {
        best = d;
        index = i;
      }
    }
  return index;
};
function straight(a: Pos, b: Pos) {
  const n = Math.ceil(dist(a, b) / 3);
  for (let i = 1; i < n; i++)
    if (!land({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return false;
  return true;
}
export function trail(from: Pos, goal: Pos) {
  const start = nearest(from),
    end = nearest(goal);
  const dest = land(goal) ? goal : point(end);
  if (straight(from, dest)) return [dest];
  const prev = new Int32Array(field.length).fill(-1),
    q = [start];
  prev[start] = start;
  for (let t = 0; t < q.length && prev[end] === -1; t++) {
    const cur = q[t];
    for (const d of [1, -1, stride, -stride, stride + 1, stride - 1, -stride - 1, 1 - stride]) {
      const next = cur + d;
      if (!field[next] || prev[next] !== -1 || !straight(point(cur), point(next))) continue;
      prev[next] = cur;
      q.push(next);
    }
  }
  if (prev[end] === -1) return [];
  const path = [dest];
  for (let i = end; i !== start; i = prev[i]) path.push(point(i));
  path.push(point(start));
  const result: Pos[] = [];
  let pos = from;
  while (path.length) {
    const n = path.findIndex((p) => straight(pos, p));
    if (n < 0) return [];
    pos = path[n];
    result.push(pos);
    path.length = n;
  }
  return result;
}
export const quests = [
  {
    title: "Les deux soleils",
    xp: 55,
    story:
      "Les lanternes du moulin ont perdu leur éclat. Deux lys solaires suffiraient pour passer la nuit.",
    hint: "Cherche le premier près du sentier au sud du bourg. Les autres poussent dans le marais.",
    end: "Les ailes du moulin brillent à nouveau ! Emporte cette rosée pour la route.",
  },
  {
    title: "Le chant des roseaux",
    xp: 100,
    story:
      "Les spores du Moussard ont fait taire les grenouilles. Chasse la bête puis rends sa voix au roi du marais.",
    hint: "Dépense tes PA avant que les spores ne le soignent. Traverse ensuite le Marais du trône.",
    end: "Tu entends ce concert ? Je vais broder un signe de vie sur ton armure.",
  },
  {
    title: "Un éclat sous la neige",
    xp: 80,
    story:
      "Mon pic ne mord plus la glace. Il me faut deux veines de quartz et un passage sûr au-delà du loup.",
    hint: "Frappe Frimas au contact pour briser sa carapace de givre. Le quartz pousse sur les hauteurs.",
    end: "Le quartz chante quand je le frappe. Voilà de quoi alléger tes pas.",
  },
  {
    title: "La dernière galerie",
    xp: 145,
    story: "Sélénide a tendu sa toile dans nos tunnels. Rallume la lanterne au fond des Mines de l’écho.",
    hint: "Le sceau des mines s’ouvre après la chute du Roi Batrac. Équipe les objets du marais.",
    end: "Tout le village peut redescendre à la mine. Cette gravure renforcera ta relique.",
  },
  {
    title: "Le cœur du brasier",
    xp: 110,
    story:
      "Mon four a refroidi. Cherche deux morceaux de charbon vif et repousse le Caldrin qui couve les braises.",
    hint: "Quand le sol rougit, sors de la croix de lave avant de finir ton tour.",
    end: "La forge est chaude. Ce flacon renferme la première étincelle.",
  },
  {
    title: "Le souffle de Varkhos",
    xp: 210,
    story:
      "La montagne gronde encore. Traverse la Forge du couchant et affronte Varkhos pour calmer sa colère.",
    hint: "Termine les mines pour ouvrir la forge. Éloigne-toi des murs et garde de quoi achever le dragon.",
    end: "Le Val respire enfin. Je graverai le sceau du couchant sur chacune de tes armes.",
  },
];
export type Journal = {
  missions: number[];
  found: number[];
  stock: number[];
  hunts: number[];
  drink: number;
  track: number;
};
export function recover(j?: Partial<Journal>): Journal {
  const count = (n: unknown) => (typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : 0);
  const list = (a: unknown, n: number) =>
    Array.from({ length: n }, (_, i) => (Array.isArray(a) ? count(a[i]) : 0));
  const missions = list(j?.missions, 6).map((v) => (v > 2 ? 0 : v));
  for (const i of [1, 3, 5]) if (missions[i - 1] !== 2) missions[i] = 0;
  const stock = list(j?.stock, 6);
  const drink = j?.drink ?? -1,
    track = j?.track ?? 0;
  return {
    missions,
    stock,
    found: harvest.map((_, i) => i).filter((i) => Array.isArray(j?.found) && j.found.includes(i)),
    hunts: list(j?.hunts, 3),
    drink: [0, 1, 2].includes(drink) && stock[drink + 3] ? drink : -1,
    track: quests[track] && Number.isInteger(track) ? track : 0,
  };
}
export const current = (p: Profile, n: number) => n * 2 + Number(p.journal.missions[n * 2] === 2);
export function goals(p: Profile, id: number) {
  const n = Math.floor(id / 2),
    j = p.journal;
  const tasks: { label: string; done: boolean; target: Spot }[] = [];
  if (id % 2 === 0) {
    const collected = j.found.filter((i) => Math.floor(i / 3) === n).length;
    tasks.push({
      label: flora[n] + " · " + Math.min(2, collected) + "/2",
      done: collected >= 2,
      target: harvest.find((t) => Math.floor(t.i / 3) === n && !j.found.includes(t.i)) ?? harvest[n * 3],
    });
  }
  if (id === 1 || id === 2 || id === 4)
    tasks.push({
      label: "Vaincre " + ["Moussard", "Frimas", "Caldrin"][n],
      done: j.hunts[n] > 0,
      target: critters[n + 4],
    });
  if (id % 2 === 1) {
    const k = n > 0 && !p.clears[n - 1] ? (n === 2 && !p.clears[0] ? 0 : n - 1) : n;
    tasks.push({
      label: "Vaincre " + ["le Roi Batrac", "Sélénide", "Varkhos"][n],
      done: p.clears[n] > 0,
      target: portals[k],
    });
  }
  return tasks;
}
export const ready = (p: Profile, id: number) => goals(p, id).every((t) => t.done);
export function objective(p: Profile, id: number) {
  const n = Math.floor(id / 2),
    state = p.journal.missions[id];
  if (state === 1) {
    const next = goals(p, id).find((g) => !g.done);
    if (next) return next;
  }
  return {
    label: state === 2 ? "Quête terminée" : (state ? "Revoir " : "Parler à ") + names[n],
    target: folk[n],
    done: state === 2,
  };
}
export type Change = { type: "gather" | "talk" | "track" | "brew" | "select"; id: number };
export function change(p: Profile, { type, id }: Change): Profile {
  const j = recover(p.journal);
  if (!Number.isInteger(id) || id < 0) return p;
  let xp = p.xp;
  if (type === "gather") {
    if (!harvest[id] || j.found.includes(id)) return p;
    j.found.push(id);
    j.found.sort((a, b) => a - b);
    j.stock[Math.floor(id / 3)]++;
  } else if (type === "talk" || type === "track") {
    const n = Math.floor(id / 2);
    if (!quests[id] || current(p, n) !== id || j.missions[id] === 2) return p;
    j.track = id;
    if (type === "talk") {
      if (j.missions[id] === 0) j.missions[id] = 1;
      else if (ready(p, id)) {
        j.missions[id] = 2;
        xp = Math.min(Number.MAX_SAFE_INTEGER, xp + quests[id].xp);
        if (id % 2 === 0) j.stock[n + 3]++;
        j.track = j.missions.findIndex((v) => v === 1);
        if (j.track < 0) j.track = j.missions.findIndex((v) => v === 0);
        if (j.track < 0) j.track = id;
      } else return p;
    }
  } else if (type === "brew" && id < 3 && j.stock[id] >= 2) {
    j.stock[id] -= 2;
    j.stock[id + 3]++;
  } else if (type === "select" && id < 3 && j.stock[id + 3] > 0) j.drink = j.drink === id ? -1 : id;
  else return p;
  return { ...p, xp, journal: j };
}
export function spend(p: Profile) {
  const j = recover(p.journal);
  if (j.drink < 0) return p;
  j.stock[j.drink + 3]--;
  j.drink = -1;
  return { ...p, journal: j };
}
