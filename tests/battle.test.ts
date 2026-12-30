// Node 24, sans dépendance : node --test battle.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  KINDS,
  MAX_AP,
  MAX_MP,
  createBattle,
  act,
  ai,
  moves,
  path,
  targets,
  range,
} from "../lib/battle.ts";
import type { Pos, Battle, Action } from "../lib/battle.ts";

const duel = (a = 0, b = 1) => createBattle({ name: "Mina", kind: a }, { name: "Néo", kind: b });
const at = (b: Battle, a: Pos, z: Pos) => {
  Object.assign(b.units[0], a);
  Object.assign(b.units[1], z);
  return b;
};
const square = (x: number, y: number): Pos => ({ x, y });
const coord = (p: Pos) => square(p.x, p.y);
const cast = (b: Battle, i: number) => {
  const [p] = targets(b, i);
  assert.ok(p);
  return act(b, b.active, { type: "cast", spell: i, ...p });
};
const end = (b: Battle) => act(b, b.active, { type: "end" });
const round = (b: Battle) => end(end(b));
const legal = (b: Battle) => {
  const seen = new Set<string>();
  for (const p of [...b.blocks, ...b.units]) {
    assert.ok(p.x >= 0 && p.x <= 8 && p.y >= 0 && p.y <= 8);
    assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y));
    const key = JSON.stringify(coord(p));
    assert.ok(!seen.has(key));
    seen.add(key);
  }
  for (const f of b.units) {
    assert.ok(f.hp >= 0 && f.hp <= f.maxHp && f.ap >= 0 && f.ap <= MAX_AP);
    assert.ok(f.mp >= 0 && f.mp <= MAX_MP + 1 && f.shield >= 0 && f.slow >= 0 && f.slow <= MAX_MP);
    assert.equal(f.cd.length, KINDS[f.kind].spells.length);
    assert.ok(f.cd.every((c) => c >= 0));
  }
};

test("Chaque classe et chaque monstre a des sorts jouables, à coût exact", () => {
  assert.equal(KINDS.length, 10);
  KINDS.forEach((k, i) => {
    if (i < 6) assert.equal(k.spells.length, 5);
    k.spells.forEach((s, j) => {
      const b = at(duel(i, 0), square(2, 4), square(2 + Math.max(1, s.min), 4));
      b.units[0].hp -= 20;
      const snapshot = structuredClone(b);
      const legalTargets = targets(b, j);
      assert.ok(legalTargets.length);
      for (const t of legalTargets) {
        assert.ok(range(b, j).some((p) => p.x === t.x && p.y === t.y));
        const n = act(b, 0, { type: "cast", spell: j, ...t });
        assert.deepEqual(b, snapshot);
        assert.equal(n.units[0].ap, MAX_AP - s.cost);
        assert.equal(n.units[0].hp, b.units[0].hp + (s.heal || 0));
        assert.equal(n.units[0].cd[j], s.cooldown ? s.cooldown + 1 : 0);
        assert.ok(n.units[1].hp <= b.units[1].hp - s.damage);
        if (s.target === "empty") assert.deepEqual(coord(n.units[0]), t);
        legal(n);
      }
    });
  });
});

test("Trajets sans diagonale, ni obstacle, ni saut de case, ni collision", () => {
  const b = at(duel(), square(2, 3), square(2, 4));
  assert.deepEqual(path(b, square(2, 4)), []);
  assert.deepEqual(path(b, square(3, 3)), []);
  assert.deepEqual(path(b, square(4, 3)), []);
  const reachable = moves(b);
  assert.ok(reachable.length > 5);
  for (const p of reachable) {
    const steps = path(b, p);
    assert.equal(steps.length, p.cost);
    assert.deepEqual(steps.at(-1), coord(p));
    let c = coord(b.units[0]);
    for (const q of steps) {
      assert.equal(Math.abs(c.x - q.x) + Math.abs(c.y - q.y), 1);
      c = q;
    }
    const n = act(b, 0, { type: "move", ...p });
    assert.equal(n.units[0].mp, MAX_MP - p.cost);
    assert.equal(n.rev, b.rev + 1);
    legal(n);
  }
});

test("Ligne de vue symétrique, tirs en cloche, portée minimale", () => {
  const b = at(duel(0, 0), square(2, 3), square(6, 3));
  assert.deepEqual(targets(b, 0), []);
  assert.deepEqual(targets(b, 4), [square(6, 3)]);
  assert.deepEqual(targets(end(b), 0), []);
  assert.deepEqual(targets(end(b), 4), [square(2, 3)]);
  const close = at(duel(), square(2, 3), square(2, 4));
  assert.deepEqual(targets(close, 4), []);
  assert.ok(targets(close, 0).length);
});

test("Ralentissement sur un seul tour, réinitialisation des PA et PM, recharge", () => {
  let b = at(duel(), square(2, 4), square(5, 4));
  b = cast(b, 2);
  assert.equal(b.units[1].slow, 2);
  assert.throws(() => cast(b, 2));
  b = end(b);
  assert.equal(b.units[1].mp, 1);
  assert.equal(b.units[1].slow, 0);
  b = end(b);
  assert.equal(b.units[0].ap, MAX_AP);
  assert.equal(b.units[0].cd[2], 2);
  assert.equal(end(b).units[1].mp, MAX_MP);
  assert.deepEqual(targets(round(b), 2), []);
  assert.equal(targets(round(round(b)), 2).length, 1);
});

test("Un coup consomme la puissance, les boucliers expirent et absorbent en priorité", () => {
  let b = at(duel(1, 0), square(3, 4), square(4, 4));
  b = cast(b, 2);
  const next = cast(b, 0);
  assert.equal(next.units[0].power, 0);
  assert.equal(next.units[1].hp, b.units[1].hp - 15);
  assert.equal(round(b).units[0].shield, 0);
  const hit = cast(end(b), 0);
  assert.equal(hit.units[0].shield, 0);
  assert.equal(hit.units[0].hp, b.units[0].hp - 2);
});

test("Poussée interrompue au bord ou contre un obstacle, attirance et permutation", () => {
  const b = at(duel(2), square(3, 4), square(6, 4));
  assert.deepEqual(coord(cast(b, 1).units[1]), square(6, 4));
  assert.deepEqual(coord(cast(b, 4).units[0]), square(6, 4));
  assert.deepEqual(coord(cast(b, 4).units[1]), square(3, 4));
  const c = at(duel(1), square(3, 4), square(6, 4));
  assert.deepEqual(coord(cast(c, 3).units[1]), square(4, 4));
  assert.deepEqual(coord(cast(c, 1).units[0]), square(5, 4));
  const d = at(duel(2), square(5, 0), square(7, 0));
  assert.deepEqual(coord(cast(d, 1).units[1]), square(8, 0));
});

test("Actions falsifiées ou hors tour refusées, abandon possible hors tour, état final figé", () => {
  const b = duel();
  for (const a of [
    null,
    {},
    { type: "cast", spell: -1, x: 0, y: 0 },
    { type: "cast", spell: "4", x: 6, y: 2 },
    { type: "cast", spell: 0, x: 6, y: 2 },
    { type: "move", x: 1.9, y: 6 },
    { type: "move", x: "2", y: 5 },
    { type: "move", x: 11, y: 5 },
    { type: "move", x: NaN, y: 1 },
    { type: "move", x: 2, y: 6 },
    { type: "win" },
  ]) {
    assert.throws(() => act(b, 0, a as Action));
  }
  assert.throws(() => act(b, 1, { type: "end" }));
  assert.throws(() => act(b, 2, { type: "quit" }));
  assert.throws(() => duel(-1));
  const n = act(b, 1, { type: "quit" });
  assert.equal(n.winner, 0);
  assert.throws(() => act(n, 0, { type: "end" }));
  assert.deepEqual(moves(n), []);
  assert.deepEqual(targets(n, 3), []);
  assert.deepEqual(range(n, 0), []);
});

test("60 rencontres IA, état JSON, invariants et fin de partie", () => {
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < KINDS.length; j++) {
      let b = duel(i, j);
      while (b.winner === null && b.turn < 40 && b.rev < 200) {
        const before = JSON.parse(JSON.stringify(b));
        const a = ai(b);
        assert.deepEqual(b, before);
        const n = act(before, b.active, a);
        assert.equal(n.rev, b.rev + 1);
        assert.ok(n.log.length <= 20);
        legal(n);
        b = n;
      }
      assert.ok(b.winner !== null, KINDS[i].name + " contre " + KINDS[j].name);
      assert.equal(b.units[1 - b.winner].hp, 0);
      assert.ok(b.units[b.winner].hp > 0);
    }
});
