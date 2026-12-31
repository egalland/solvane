import { test } from "node:test";
import assert from "node:assert/strict";
import {
  land,
  home,
  landmarks,
  trail,
  dist,
  change,
  spend,
  goals,
  ready,
  xy,
  current,
  objective,
  quests,
  zones,
  zone,
} from "../lib/vale.ts";
import { loadProfile, resolveFight, equip, dungeonBattle, bonuses } from "../lib/adventure.ts";
import { KINDS, HEROES, createBattle, act, ai, type Battle } from "../lib/battle.ts";
test("Chaque habitant, ressource, monstre et entrée reste accessible sans traverser de décor bloqué", () => {
  const points = [home, ...landmarks];
  assert.equal(landmarks.length, 22);
  assert.equal(new Set(landmarks.map(zone)).size, zones.length);
  for (const a of points)
    for (const b of points) {
      assert(land(a) && land(b));
      let p = a;
      for (const t of trail(a, b)) {
        assert(land(t));
        const stop = xy(t);
        assert(stop.x >= 0 && stop.y >= 0 && stop.x <= 1 && stop.y <= 1);
        const size = Math.ceil(dist(p, t) / 3);
        for (let j = 1; j < size; j++)
          assert(land({ x: p.x + ((t.x - p.x) * j) / size, y: p.y + ((t.y - p.y) * j) / size }));
        p = t;
      }
      assert.deepEqual({ x: p.x, y: p.y }, { x: b.x, y: b.y });
    }
  for (const p of [
    { x: 0, y: 0 },
    { x: 1200, y: 800 },
    { x: 1170, y: 350 },
  ])
    assert(land(trail(home, p).at(-1)!));
});
test("Import V2 et journal V3 sans mutation, rattrapage des victoires et validation unique", () => {
  const legacy = {
    name: "Mina",
    version: 2,
    cls: 12,
    hue: 180,
    xp: 765,
    wins: [4, 3, 2, 1],
    equipped: [6, 7, 5],
    clears: [1, 0, 0],
    rooms: [0, 2, 0],
    owned: [0, 1, 2, 3, 4, 5, 6, 7],
    pvpWins: 5,
    pvpLosses: 2,
  };
  const old = JSON.stringify(legacy);
  let p = loadProfile(legacy);
  assert.equal(p.version, 3);
  for (const k of Object.keys(legacy) as (keyof typeof legacy)[])
    if (k !== "version") assert.deepEqual(p[k], legacy[k]);
  assert.equal(change(p, { type: "talk", id: 1 }), p);
  p = change(p, { type: "talk", id: 0 });
  assert.equal(change(p, { type: "talk", id: 0 }), p);
  p = change(p, { type: "gather", id: 0 });
  assert.equal(change(p, { type: "gather", id: 0 }), p);
  assert.equal(change(p, { type: "brew", id: 0 }), p);
  p = change(p, { type: "gather", id: 1 });
  p = change(p, { type: "brew", id: 0 });
  assert(ready(p, 0));
  assert.equal(p.journal.stock[0], 0);
  p = change(p, { type: "talk", id: 0 });
  assert.equal(p.xp, 820);
  assert.equal(change(p, { type: "talk", id: 0 }), p);
  assert.equal(current(p, 0), 1);
  p = change(p, { type: "talk", id: 1 });
  assert.deepEqual(
    goals(p, 1).map((g) => g.done),
    [false, true],
  );
  assert.deepEqual(loadProfile(JSON.stringify(p)), p);
  assert.equal(JSON.stringify(legacy), old);
  const invalid = loadProfile({
    ...p,
    journal: { found: [-1, 2, 2, 10], missions: [0, 2, 12], stock: [-1, 1.5], drink: 2, track: -1 },
  });
  assert.deepEqual(invalid.journal.found, [2]);
  assert.equal(invalid.journal.drink, -1);
  assert.equal(invalid.journal.missions[1], 0);
});
test("Fioles et gravures en solo, déséquipement, défaite et neutralité du duel", () => {
  for (let i = 0; i < 3; i++) {
    let p = loadProfile({ journal: { stock: [2, 2, 2], missions: [2, 2, 2, 2, 2, 2] } });
    p = change(p, { type: "brew", id: i });
    p = change(p, { type: "select", id: i });
    assert.equal(change(p, { type: "select", id: i }).journal.drink, -1);
    const b = bonuses(p),
      hero = { name: p.name, kind: p.cls, bonus: b };
    assert.deepEqual(b, {
      hp: i === 0 ? 23 : 9,
      shield: 8,
      damage: 2,
      power: i === 2 ? 12 : 0,
      mp: i === 1 ? 2 : 0,
    });
    const mob = dungeonBattle(p, 0);
    assert.equal(mob.units[0].hp, KINDS[p.cls].hp + b.hp);
    const duel = createBattle(hero, { name: "Élise", kind: 0 });
    assert.equal(duel.units[0].hp, KINDS[p.cls].hp);
    assert.equal(duel.units[0].damage, 0);
    assert.deepEqual(resolveFight(p, { type: "pvp" }, true).profile.journal, p.journal);
    const used = spend(p);
    assert.equal(used.journal.drink, -1);
    assert.equal(spend(used), used);
    assert.equal(used.journal.stock[i + 3], 0);
    const lost = resolveFight(used, { type: "wild", kind: 16 + i }, false);
    assert.deepEqual(lost.profile.journal, used.journal);
    assert.deepEqual(bonuses([0, 1, 2].reduce((a, id) => equip(a, id), used)), {
      hp: 0,
      shield: 0,
      damage: 0,
      power: 0,
      mp: 0,
    });
  }
});
function run(b: Battle) {
  while (b.winner === null && b.rev < 180) b = act(b, b.active, ai(b));
  assert.notEqual(b.winner, null);
  return b.winner;
}
test("Campagne complète de chaque classe avec reprise, 6 missions, chasses, 9 salles et 3 gravures", () => {
  for (const cls of HEROES) {
    let p = loadProfile({ cls });
    for (let n = 0; n < 3; n++) {
      const a = 2 * n,
        b = a + 1,
        kind = 16 + n;
      p = change(p, { type: "talk", id: a });
      for (let i = 0; i < 2; i++) p = change(p, { type: "gather", id: n * 3 + i });
      p = change(change(p, { type: "brew", id: n }), { type: "select", id: n });
      const wild = createBattle(
        { name: p.name, kind: cls, bonus: bonuses(p) },
        { name: KINDS[kind].name, kind },
      );
      assert.equal(run(wild), 0, KINDS[cls].name + " contre " + KINDS[kind].name);
      p = resolveFight(spend(p), { type: "wild", kind }, true).profile;
      assert.equal(p.journal.stock[n], 1);
      assert(ready(p, a));
      p = change(p, { type: "talk", id: a });
      p = change(p, { type: "talk", id: b });
      assert.equal(objective(p, b).target.type, "gate");
      for (let room = 0; room < 3; room++) {
        const battle = dungeonBattle(p, n);
        assert.equal(run(battle), 0);
        const reward = resolveFight(p, { type: "dungeon", id: n, room }, true);
        p = loadProfile(JSON.stringify(equip(reward.profile, reward.loot[0])));
      }
      assert(ready(p, b));
      p = change(p, { type: "talk", id: b });
      assert.equal(change(p, { type: "talk", id: b }), p);
    }
    assert.deepEqual(p.journal.missions, [2, 2, 2, 2, 2, 2]);
    assert.deepEqual(p.journal.hunts, [1, 1, 1]);
    assert.equal(p.xp, 985 + 285 + quests.reduce((s, q) => s + q.xp, 0));
    assert.deepEqual(p.equipped, [9, 10, 11]);
  }
});
