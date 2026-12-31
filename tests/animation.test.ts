import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KINDS, isHero, act, createBattle, targets } from "../lib/battle.ts";
import { spells, gestures, voices } from "../lib/soundset.ts";
import { clips } from "../lib/samples.ts";
import { latestSpell, repertoire } from "../lib/visuals.ts";
import { tracks } from "../lib/music.ts";

test("Chaque sort du catalogue déclenche un visuel et deux sons sur un vrai lancer", () => {
  let count = 0;
  for (const [kind, program] of KINDS.entries()) {
    assert.equal(spells[kind].length, program.spells.length);
    assert.equal(repertoire[kind].length, program.spells.length);
    for (const [index, s] of program.spells.entries()) {
      const battle = createBattle({ kind, name: "Alba" }, { kind: kind === 0 ? 1 : 0, name: "Iris" });
      battle.blocks = [];
      const actor = battle.units[0],
        foe = battle.units[1];
      actor.x = 1;
      actor.y = 4;
      foe.x = 1 + Math.max(s.min, 1);
      foe.y = 4;
      if (s.heal) actor.hp -= 8;
      const dest = targets(battle, index)[0];
      assert.ok(dest, s.name);
      const next = act(battle, 0, { type: "cast", spell: index, x: dest.x, y: dest.y });
      assert.equal(latestSpell(battle, next), index, s.name);
      assert.ok(repertoire[kind][index]);
      for (const sound of spells[kind][index]) assert.ok(clips[sound]);
      count++;
    }
  }
  assert.equal(count, 75);
});
test("Quand le passage du tour arrive avec le sort, une seule animation est retenue", () => {
  const a = createBattle({ kind: 1, name: "Ylva" }, { kind: 3, name: "Lune" });
  const b = act(a, 0, { type: "cast", spell: 2, x: 2, y: 6 });
  const c = act(b, 0, { type: "end" });
  assert.equal(latestSpell(a, c), 2);
  assert.equal(latestSpell(b, c), -1);
  assert.equal(latestSpell(c, c), -1);
});
test("Chaque monstre et chaque émote ont un effet dans la banque locale", () => {
  assert.equal(gestures.length, 6);
  assert.equal(new Set(gestures).size, 6);
  for (const id of gestures) assert.ok(clips[id]);
  KINDS.forEach((_, i) => {
    if (!isHero(i)) {
      const [v, pitch] = voices[i];
      assert.ok(clips[v]);
      assert.ok(pitch > 0);
    }
  });
  let end = 0;
  for (const [offset, len] of Object.values(clips)) {
    assert.ok(offset > end && len > 0);
    end = offset + len;
  }
  assert.ok(end <= 21.541);
  assert.equal(new Set(tracks.map((t) => t.file)).size, 5);
  for (const file of [...tracks.map((t) => t.file), "/foley.mp3"]) {
    const audio = readFileSync(new URL("../public" + file, import.meta.url));
    assert.ok(audio.length > 100000 && audio.toString("ascii", 0, 3) === "ID3", file);
  }
});
