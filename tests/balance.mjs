/** Banc de simulation reproductible, sans réseau ni données de joueurs.
 * Node 24 : node tests/balance.mjs [terrains=32] [graine=20261231] [initial|final]
 */
import assert from "node:assert/strict";
import { KINDS, HEROES, act, ai, createBattle, moves, SIZE } from "../lib/battle.ts";
const n = Number(process.argv[2] ?? 32);
let seed = Number(process.argv[3] ?? 20261231);
const original = seed;
assert(Number.isInteger(n) && n > 0 && n <= 2000 && Number.isSafeInteger(seed));
const initial = process.argv[4] === "initial";
if (initial) {
  const baseHp = [96, 107, 99, 95, 111, 92, 94, 101, 101];
  HEROES.forEach((h, i) => (KINDS[h].hp = baseHp[i]));
  KINDS[10].spells[0].damage = 8;
  KINDS[10].spells[1].damage = 7;
  KINDS[12].spells[0].sweetSpot = 3;
  KINDS[0].spells[0].damage = 8;
  KINDS[1].spells[0].damage = 11;
}
const rand = (limit) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 4294967296) * limit);
};
function pos() {
  return { x: rand(SIZE), y: rand(SIZE) };
}
function dist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}
function draw() {
  const a = pos(),
    b = pos(),
    d = dist(a, b);
  if (d < 5 || d > 12) return draw();
  const walls = [];
  const total = 4 + rand(7);
  for (let i = 0; i < total; ) {
    const p = pos();
    if ([a, b, ...walls].some((q) => !dist(p, q))) continue;
    walls.push(p);
    i++;
  }
  const state = createBattle({ name: "A", kind: 0 }, { name: "B", kind: 1 });
  Object.assign(state.units[0], a, { mp: SIZE * SIZE });
  Object.assign(state.units[1], b);
  state.blocks = walls;
  if (moves(state).length !== SIZE * SIZE - total - 2) return draw();
  return { a, b, walls };
}
const maps = Array.from({ length: n }, draw);
let turns = [],
  actions = 0;
function play(h, k, map, lead, bonus) {
  let b = createBattle({ name: "A", kind: h, bonus }, { name: "B", kind: k });
  if (map) {
    Object.assign(b.units[0], map.a);
    Object.assign(b.units[1], map.b);
    b.blocks = map.walls;
  }
  if (HEROES.includes(k)) {
    const ward = initial ? 0 : b.units[1].opening;
    b.units[1].opening = b.units[1].shield = 0;
    b.units[1 - lead].opening = b.units[1 - lead].shield = ward;
  }
  b.active = lead;
  while (b.winner === null && b.turn <= 50 && b.rev < 250) {
    b = act(b, b.active, ai(b));
  }
  assert.notEqual(b.winner, null, "impasse : " + JSON.stringify({ h, k, map, lead, original }));
  assert.equal(b.units[1 - b.winner].hp, 0);
  assert(b.units[b.winner].hp > 0);
  turns.push(b.turn);
  actions += b.rev;
  return b.winner;
}
function sample() {
  turns.sort((a, b) => a - b);
  const mean = (v) => +(v / turns.length).toFixed(2);
  console.log({
    battles: turns.length,
    actions,
    meanActions: mean(actions),
    meanTurns: mean(turns.reduce((x, y) => x + y, 0)),
    median: turns[Math.floor(turns.length * 0.5)],
    p95: turns[Math.floor(turns.length * 0.95)],
    min: turns[0],
    max: turns.at(-1),
  });
  turns = [];
  actions = 0;
}
const names = HEROES.map((h) => KINDS[h].name);
const wins = names.map(() => names.map(() => 0));
const success = names.map(() => [0, 0]);
let startWins = 0;
if (process.argv[4] !== "rooms") {
  for (const map of maps) {
    for (const [i, h] of HEROES.entries())
      for (const [j, k] of HEROES.entries())
        if (i < j) {
          for (const lead of [0, 1]) {
            const v = play(h, k, map, lead),
              w = v ? j : i,
              l = v ? i : j;
            wins[w][l]++;
            success[w][v === lead ? 0 : 1]++;
            if (v === lead) startWins++;
          }
        }
  }
  const pct = (wins, all) => +((100 * wins) / all).toFixed(2);
  console.log({
    seed: original,
    maps: n,
    initial,
    firstWins: startWins,
    firstPct: pct(startWins, turns.length),
  });
  console.table(
    names.map((name, i) => ({
      name,
      first: success[i][0],
      second: success[i][1],
      pct: pct(success[i][0] + success[i][1], 2 * (HEROES.length - 1) * n),
      ...Object.fromEntries(names.map((_, j) => ["vs" + j, i === j ? "–" : pct(wins[i][j], 2 * n)])),
    })),
  );
  sample();
  if (process.argv[4] === "calibrate") process.exit();
  const standard = names.map((name, i) => ({ name, first: 0, second: 0 }));
  for (const [i, h] of HEROES.entries())
    for (const [j, k] of HEROES.entries())
      if (i !== j) {
        const victor = play(h, k, null, 0);
        if (!victor) standard[i].first++;
        else standard[j].second++;
      }
  console.log("Terrains standards · 8 duels par classe dans chaque rôle");
  console.table(standard);
  sample();
  const gear = [
    { hp: 4, damage: 1, shield: 3 },
    { hp: 10, damage: 1, mp: 1 },
    { hp: 16, damage: 2, power: 3 },
  ];
  const pve = names.map((name, i) => {
    const h = HEROES[i],
      row = { name };
    for (const [j, k] of [13, 14, 15].entries()) {
      const trials = Math.min(n, 24);
      for (const equip of [false, true]) {
        const bonus = equip ? gear[j] : undefined;
        let tally = 0;
        for (const map of maps.slice(0, trials)) if (play(h, k, map, 0, bonus) === 0) tally++;
        row[k + (equip ? "Eq" : "Nu")] = tally;
      }
    }
    return row;
  });
  console.table(pve);
  sample();
}
// Les neuf salles du jeu sont également exercées telles quelles.
// Chaque salle est indépendante. L'équipement est celui acquis en validant les précédentes.
import { DUNGEONS, loadProfile, equip, dungeonBattle, resolveFight } from "../lib/adventure.ts";
const rooms = names.map((name, i) => {
  let p = loadProfile({ name, cls: HEROES[i] });
  const results = { name };
  for (const [id, dungeon] of DUNGEONS.entries())
    for (const [room] of dungeon.rooms.entries()) {
      let b = dungeonBattle(p, id);
      while (b.winner === null && b.turn <= 50 && b.rev < 250) b = act(b, b.active, ai(b));
      assert.notEqual(b.winner, null, "impasse dans une salle");
      turns.push(b.turn);
      actions += b.rev;
      results[id + 1 + "." + (room + 1)] = b.winner === 0 ? b.units[0].hp : -b.units[1].hp;
      // Le scénario suivant suppose cette récompense gagnée, même si l'IA vient de perdre.
      const reward = resolveFight(p, { type: "dungeon", id, room }, true);
      p = reward.loot.reduce((acc, item) => equip(acc, item), reward.profile);
    }
  return results;
});
console.table(rooms);
sample();
