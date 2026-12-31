import assert from "node:assert/strict";
import test from "node:test";
import { act, ai, createBattle, HEROES, isHero, KINDS, moves } from "../lib/battle.ts";
import type { Battle, Bonus, Pos } from "../lib/battle.ts";

const monsters = [16, 17, 18];
function fight(hero: number, wild: number, bonus: Bonus = {}) {
  return createBattle(
    { kind: hero, name: KINDS[hero].name, bonus },
    { kind: wild, name: KINDS[wild].name },
  );
}
function cast(b: Battle, spell: number) {
  const { x, y } = b.units[1 - b.active];
  return act(b, b.active, { type: "cast", spell, x, y });
}
const end = (b: Battle) => act(b, b.active, { type: "end" });
function marked(monster: number, hero = 0) {
  const b = fight(hero, monster);
  b.blocks = [];
  Object.assign(b.units[0], { x: 2, y: 4 });
  Object.assign(b.units[1], { x: 5, y: 4 });
  return end(cast(end(b), 1));
}

test("Catalogue sauvage après les trois boss et hors du choix des héros", () => {
  assert.deepEqual(
    monsters.map((i) => KINDS[i].name),
    ["Moussard", "Frimas", "Caldrin"],
  );
  for (const i of monsters) {
    assert.ok(!isHero(i));
    assert.equal(KINDS[i].spells.length, 3);
  }
  assert.deepEqual(HEROES, [0, 1, 2, 3, 4, 5, 10, 11, 12]);
  // Aucun nouveau statut dans les sauvegardes des combats antérieurs.
  for (let i = 0; i < 16; i++) {
    const b = end(end(fight(0, i)));
    assert.ok(b.units.every((u) => !("spores" in u || "givre" in u || "lave" in u)));
  }
});

test("Les spores soignent selon les PA restants, une seule fois, sans dépasser le maximum", () => {
  const b = marked(16);
  assert.equal(b.units[0].spores, 3);
  b.units[1].hp = 20;
  const one = cast(b, 0);
  assert.equal(one.units[0].ap, 4);
  const healed = end(one);
  assert.equal(healed.units[1].hp, one.units[1].hp + 12);
  assert.equal(healed.units[0].spores, undefined);
  assert.match(healed.log.join(" "), /récupère 12 PV/);
  assert.equal(end(end(healed)).units[1].hp, healed.units[1].hp);
  b.units[1].hp = b.units[1].maxHp - 1;
  assert.equal(end(b).units[1].hp, b.units[1].maxHp);
  const spent = cast(cast(cast(b, 0), 0), 0);
  assert.equal(end(spent).units[1].hp, spent.units[1].hp);
});

test("Le givre bloque une attaque à distance, se brise au contact et se conserve si on ne frappe pas", () => {
  const b = marked(17);
  assert.equal(b.units[1].givre, 10);
  assert.equal(end(b).units[1].givre, 10);
  const first = cast(b, 0);
  assert.equal(first.units[1].hp, b.units[1].hp);
  assert.equal(first.units[1].givre, undefined);
  assert.equal(cast(first, 0).units[1].hp, b.units[1].hp - 9);
  assert.equal(cast(b, 4).units[1].hp, b.units[1].hp - 11);
  const charge = cast(marked(17, 1), 1);
  assert.match(charge.log.at(-1)!, /givre brisé au contact/);
  assert.equal(charge.units[1].hp, b.units[1].hp - 14);
  assert.equal(b.units[1].givre, 10);
});

test("La lave marque une croix fixe, esquivable par marche ou téléportation", () => {
  const b = marked(18);
  const hero = b.units[0];
  assert.deepEqual(hero.lave, { x: 2, y: 4, damage: 14 });
  for (const [x, y, damage] of [
    [2, 3, 14],
    [2, 5, 14],
    [1, 4, 14],
    [3, 4, 14],
    [3, 5, 0],
    [2, 6, 0],
  ]) {
    const after = end(act(b, 0, { type: "move", x, y }));
    assert.equal(after.units[0].hp, hero.hp - damage);
    assert.equal(after.units[0].lave, undefined);
    assert.match(after.log.join(" "), damage ? /Éruption sur/ : /esquive/);
  }
  assert.equal(end(act(b, 0, { type: "cast", spell: 3, x: 4, y: 4 })).units[0].hp, hero.hp);
  const swap = marked(18, 2);
  assert.equal(end(cast(swap, 4)).units[0].hp, swap.units[0].hp);
  const fatal = marked(18);
  Object.assign(fatal.units[0], { hp: 4, shield: 10 });
  const loss = end(fatal);
  assert.equal(loss.winner, 1);
  assert.equal(loss.turn, fatal.turn);
  assert.equal(loss.units[0].hp, 0);
  assert.equal(loss.units[0].shield, 0);
  assert.match(loss.log.at(-1)!, /Caldrin remporte/);
  assert.throws(() => end(loss), /Combat terminé/);
});

// Les bonus sont des profils de simulation. Le héros joue en premier comme en exploration.
const equipment: Bonus[] = [
  {},
  { hp: 4, damage: 1, shield: 3 },
  { hp: 20, damage: 2, mp: 2 },
  { hp: 29, damage: 3, power: 11 },
];
const distance = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
function simulate(hero: number, monster: number, bonus: Bonus, layout: number, dodge: boolean) {
  let b = fight(hero, monster, bonus);
  if (layout === 1) b.blocks = [];
  if (layout === 2) Object.assign(b.units[0], { x: 3, y: 5 });
  if (layout === 3) {
    Object.assign(b.units[0], { x: 1, y: 7 });
    b.blocks = [22, 33, 55, 66, 14, 74].map((n) => ({ x: Math.floor(n / 10), y: n % 10 }));
  }
  while (b.winner === null && b.rev < 160) {
    const action = ai(b);
    const mark = b.units[0].lave;
    // Utiliser les PM restants si l'IA allait terminer son tour sous la lave.
    if (dodge && b.active === 0 && action.type === "end" && mark && distance(mark, b.units[0]) <= 1) {
      const safe = moves(b).find((p) => distance(p, mark) > 1);
      if (safe) b = act(b, 0, { type: "move", x: safe.x, y: safe.y });
    }
    b = act(b, b.active, action);
  }
  assert.notEqual(b.winner, null);
  return { win: Number(b.winner === 0), life: b.units[0].hp / b.units[0].maxHp, turns: b.turn };
}

test("Combats déterministes des neuf héros avec quatre niveaux d’équipement et quatre terrains", () => {
  const summary = [];
  for (const monster of monsters) {
    for (const [level, bonus] of equipment.entries()) {
      const results = HEROES.flatMap((hero) =>
        [0, 1, 2, 3].map((layout) => simulate(hero, monster, bonus, layout, true)),
      );
      const wins = results.reduce((total, match) => total + match.win, 0);
      const life = Math.round((100 * results.reduce((sum, match) => sum + match.life, 0)) / results.length);
      const turns = +(results.reduce((sum, match) => sum + match.turns, 0) / results.length).toFixed(1);
      summary.push({ monster: KINDS[monster].name, level, wins, fights: results.length, life, turns });
    }
  }
  console.table(summary);
  assert.ok(summary[0].wins >= 30);
  assert.ok(summary[0].life > summary[4].life && summary[4].life > summary[8].life);
  assert.ok(summary[0].wins > summary[4].wins && summary[4].wins > summary[8].wins);
  assert.ok(summary[11].wins > summary[8].wins);
  const noDodge = HEROES.flatMap((hero) =>
    [0, 1, 2, 3].map((layout) => simulate(hero, 18, equipment[0], layout, false)),
  );
  const wins = noDodge.reduce((total, match) => total + match.win, 0);
  console.log("Caldrin sans équipement, victoires sans esquive volontaire", wins, "/", noDodge.length);
  assert.ok(wins < summary[8].wins);
});
