import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DUNGEONS,
  ITEMS,
  SLOTS,
  WILD_XP,
  bonuses,
  dungeonBattle,
  equip,
  formatBonus,
  loadProfile,
  lv,
  resolveFight,
  unlocked,
  type Encounter,
} from "../lib/adventure.ts";
import { createBattle, HEROES, KINDS, MAX_MP, moves, SIZE } from "../lib/battle.ts";

const old = { name: "L’Épine-7", cls: 5, hue: 240, xp: 1264, wins: [12, 0, 7, 42] };
const stage = (id: number, room: number): Encounter => ({ type: "dungeon", id, room });

test("Les identités, statistiques et niveaux V1 sont conservés sans réécriture de la source", () => {
  for (const cls of HEROES) {
    const raw = { ...old, cls };
    const p = loadProfile(JSON.stringify(raw));
    assert.deepEqual({ name: p.name, cls: p.cls, hue: p.hue, xp: p.xp, wins: p.wins }, raw);
    assert.equal(p.version, 2);
    assert.equal(lv(p.xp), 13);
    assert.deepEqual(p.equipped, [0, 1, 2]);
    assert.deepEqual(p.owned, [0, 1, 2]);
    assert.deepEqual(loadProfile(p), p);
  }
  const p = loadProfile(old);
  p.wins[0]++;
  assert.equal(old.wins[0], 12);
});

test("Les données illisibles sont isolées et le butin des salles validées est récupéré", () => {
  const base = loadProfile(null);
  for (const raw of ["{", true, null, [], {}, 0, undefined]) assert.deepEqual(loadProfile(raw), base);
  const p = loadProfile({
    name: "<  >",
    cls: 13,
    hue: -60,
    xp: -10,
    wins: [1, Infinity, "3", 5, 6],
    clears: [1, -3, 5],
    rooms: [1, 2, 1],
    owned: [0, 2, 4, 4, 38, "8", {}],
    equipped: [1, 10, -1],
    losses: -1,
    pvpWins: 3.2,
  });
  assert.equal(p.name, "Kaël");
  assert.equal(p.cls, 1);
  assert.equal(p.hue, 300);
  assert.deepEqual([p.xp, p.losses, p.pvpWins], [0, 0, 0]);
  assert.deepEqual(p.wins, [1, 0, 0, 5]);
  assert.deepEqual(p.rooms, [1, 2, 0]);
  assert.deepEqual(p.clears, [1, 0, 0]);
  assert.deepEqual(p.owned, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(p.equipped, [0, 1, -1]);
  assert.deepEqual(loadProfile(JSON.stringify(p)), p);
});

test("Trois parcours de trois salles avec reprise, butins uniques et rejeu", () => {
  let p = loadProfile(null);
  assert.throws(() => dungeonBattle(p, 1), /verrouillé/);
  assert.throws(() => resolveFight(p, stage(2, 0), true), /verrouillé/);
  assert.throws(() => resolveFight(p, stage(0, 1), true), /active/);
  assert.equal(unlocked(p, -1), false);
  assert.equal(unlocked(p, 0.1), false);
  assert.equal(unlocked(p, 3), false);
  const layouts = new Set<string>();
  for (const [id, dungeon] of DUNGEONS.entries()) {
    assert.equal(unlocked(p, id), true);
    assert.equal(unlocked(p, id + 1), false);
    for (const [room, info] of dungeon.rooms.entries()) {
      const b = dungeonBattle(p, id);
      assert.equal(b.units[1].kind, room === 2 ? id + 13 : info.kind);
      assert.equal(b.units[1].hp, KINDS[info.kind].hp + (info.bonus?.hp ?? 0));
      layouts.add(JSON.stringify(b.blocks));
      // Aucun rocher sous un combattant, aucune case libre isolée.
      b.units[0].mp = SIZE * SIZE;
      assert.equal(moves(b).length, SIZE * SIZE - b.blocks.length - 2);
      const original = JSON.stringify(p);
      const loss = resolveFight(p, stage(id, room), false);
      assert.equal(loss.xp, 0);
      assert.deepEqual(loss.profile, { ...p, losses: p.losses + 1 });
      assert.deepEqual(loss.loot, []);
      assert.equal(loss.completed, false);
      const win = resolveFight(p, stage(id, room), true);
      assert.equal(original, JSON.stringify(p));
      assert.equal(win.xp, info.xp);
      assert.deepEqual(win.loot, [3 + id * 3 + room]);
      assert.equal(win.completed, room === 2);
      assert.equal(win.profile.rooms[id], (room + 1) % 3);
      assert.deepEqual(win.profile.equipped, [0, 1, 2]);
      assert.throws(() => resolveFight(win.profile, stage(id, room), true), /active/);
      p = loadProfile(JSON.stringify(win.profile));
      assert.deepEqual(p, win.profile);
    }
  }
  assert.equal(layouts.size, 9);
  assert.equal(p.xp, 985);
  assert.deepEqual(p.wins, [1, 1, 2, 2]);
  assert.deepEqual(p.clears, [1, 1, 1]);
  assert.deepEqual(
    p.owned,
    ITEMS.map((_, id) => id),
  );
  for (let room = 0; room < 3; room++) {
    const win = resolveFight(p, stage(0, room), true);
    assert.deepEqual(win.loot, []);
    assert.ok(win.xp > 0);
    p = win.profile;
  }
  assert.deepEqual(p.clears, [2, 1, 1]);
  assert.equal(p.owned.length, 12);
});

test("Chaque pièce agit dans son seul emplacement et le bonus de niveau reste borné", () => {
  const base = loadProfile(null);
  const empty = base.equipped.reduce(equip, base);
  assert.deepEqual(empty.equipped, [-1, -1, -1]);
  assert.deepEqual(bonuses(empty), { hp: 0, damage: 0, power: 0, shield: 0, mp: 0 });
  assert.deepEqual(bonuses(base), { hp: 4, damage: 1, power: 0, shield: 3, mp: 0 });
  assert.equal(equip(base, 4), base);
  assert.equal(equip(base, 100), base);
  assert.equal(bonuses({ ...empty, xp: 99 }).hp, 0);
  assert.equal(bonuses({ ...empty, xp: 100 }).hp, 1);
  assert.equal(bonuses({ ...empty, xp: 34500 }).hp, 20);
  assert.equal(lv(34500), 99);
  for (const [id, item] of ITEMS.entries()) {
    assert.equal(item.slot, id % SLOTS.length);
    assert.equal(item.tier, Math.floor(id / SLOTS.length));
    const before = loadProfile({ ...empty, owned: [id] });
    const p = equip(before, id);
    assert.equal(p.equipped[item.slot], id);
    assert.deepEqual(equip(p, id), before);
    const bonus = bonuses(p);
    assert.deepEqual(bonus, { ...bonuses(empty), ...item.bonus });
    assert.match(formatBonus(bonus), /\+/);
    const [u] = dungeonBattle(p, 0).units;
    assert.equal(u.hp, KINDS[p.cls].hp + bonus.hp);
    assert.equal(u.damage, bonus.damage);
    assert.equal(u.shield, bonus.shield);
    assert.equal(u.power, bonus.power);
    assert.equal(u.mp, MAX_MP + bonus.mp);
  }
});

test("Séparation des gains PvE et PvP et règles des duels à niveau égal", () => {
  const p = loadProfile({ ...old, xp: 65 });
  const first = resolveFight(p, { type: "wild", kind: 6 }, true);
  assert.ok(first.levelUp);
  assert.equal(first.profile.xp, 100);
  assert.deepEqual(first.profile.wins, [13, 0, 7, 42]);
  assert.throws(() => resolveFight(p, { type: "wild", kind: 10 }, true), /inconnu/);
  for (const [i, xp] of WILD_XP.entries()) {
    const encounter: Encounter = { type: "wild", kind: i + 6 };
    assert.equal(resolveFight(p, encounter, true).xp, xp);
    assert.deepEqual(resolveFight(p, encounter, false).profile, { ...p, losses: 1 });
  }
  const win = resolveFight(p, { type: "pvp" }, true);
  const loss = resolveFight(win.profile, { type: "pvp" }, false);
  assert.deepEqual(loss.profile, { ...p, pvpWins: 1, pvpLosses: 1, xp: 130 });
  const hero = { name: p.name, kind: p.cls, bonus: bonuses(p) };
  const rival = { name: "Sève", kind: 10 };
  const [u] = createBattle(hero, rival).units;
  assert.equal(u.hp, KINDS[p.cls].hp);
  assert.equal(u.damage, 0);
  assert.equal(u.shield, 0);
});
