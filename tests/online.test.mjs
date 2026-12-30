// node --test tests/online.test.mjs sous Node 24, sans accès réseau
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { stripTypeScriptTypes } from "node:module";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const app = existsSync(join(root, "app/api/game/route.ts"));
const route = readFileSync(join(root, app ? "app/api/game/route.ts" : "online/route.ts"), "utf8");
const source = pathToFileURL(join(root, app ? "lib/battle.ts" : "battle.ts")).href;
const { targets, moves } = await import(source);
const sql = new DatabaseSync(":memory:");
if (app) {
  for (const migration of readdirSync(join(root, "drizzle"))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    sql.exec(readFileSync(join(root, "drizzle", migration), "utf8"));
  }
} else {
  sql.exec(
    "CREATE TABLE presence (id TEXT PRIMARY KEY,avatar TEXT,busy INT,seen INT,sent INT DEFAULT 0); CREATE TABLE duels (id TEXT PRIMARY KEY,a TEXT,b TEXT,state TEXT,rev INT,deadline INT,expires INT);",
  );
}
globalThis.testD1 = {
  prepare(query) {
    const stmt = sql.prepare(query);
    return {
      bind(...args) {
        return {
          first: () => stmt.get(...args) || null,
          run: () =>
            stmt.columns().length
              ? { results: stmt.all(...args), meta: {} }
              : { results: [], meta: stmt.run(...args) },
        };
      },
    };
  },
  batch(stmts) {
    sql.exec("BEGIN");
    try {
      const results = stmts.map((stmt) => stmt.run());
      sql.exec("COMMIT");
      return results;
    } catch (e) {
      sql.exec("ROLLBACK");
      throw e;
    }
  },
};
const patched = route
  .replace('import { env } from "cloudflare:workers";', "const env = {DB:globalThis.testD1};")
  .replace("@/lib/battle", source)
  .replace('return reply({ error: "Connexion au serveur impossible." }, 503);', "throw e;");
const { POST } = await import(
  "data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(patched)).toString("base64")
);
const tokens = Array.from({ length: 4 }, () => crypto.randomUUID());
const heroes = ["Halley", "Iri", "Ono", "Myr"].map((name, cls) => ({
  name,
  cls,
  hue: 0,
  level: 1,
  x: 0.15,
  y: 0.45,
  busy: false,
}));
async function call(i, command = { type: "poll" }, status = 200, principal = "first") {
  const response = await POST(
    new Request("https://example.org/api/game", {
      method: "POST",
      headers: { "Content-Type": "application/json", "oai-authenticated-user-id": principal },
      body: JSON.stringify({ token: tokens[i], me: heroes[i], command }),
    }),
  );
  const data = await response.json();
  assert.equal(response.status, status, data.error || JSON.stringify(data));
  assert.ok(tokens.every((token) => !JSON.stringify(data).includes(token)));
  return data;
}
let now = Date.now();
Date.now = () => now;
test("Défi entre deux onglets : autorisations, concurrence, coups, résultat et délais", async () => {
  const a = (await call(0)).id,
    b = (await call(1)).id;
  assert.notEqual(a, b);
  assert.notEqual(a, (await call(0, undefined, 200, "second")).id);
  heroes[0].x = 0.42;
  await call(0);
  assert.equal((await call(1)).players.find((p) => p.id === a).x, 0.42);
  const challenge = { type: "challenge", target: b };
  await call(1, challenge, 400);
  heroes[1].busy = true;
  await call(1);
  await call(0, challenge, 400);
  heroes[1].busy = false;
  await call(1);
  const id = (await call(0, challenge)).invite.id;
  assert.equal((await call(1)).invite.id, id);
  const accept = { type: "accept", id };
  await call(0, accept, 400);
  await call(2, accept, 400);
  await call(2, challenge, 400);
  const accepted = (await call(1, accept)).match;
  assert.equal(accepted.side, 1);
  const match = (await call(0)).match;
  assert.deepEqual(match.battle, accepted.battle);
  assert.equal(match.side, 0);
  const end = { type: "action", id, rev: 0, action: { type: "end" } };
  await call(1, end, 400);
  await call(2, end, 400);
  await call(0, { ...end, action: { type: "move", x: 9, y: 2 } }, 400);
  await call(0, { ...end, action: { type: "cast", spell: -1, x: 0, y: 0 } }, 400);
  const cell = moves(match.battle).find(
    (p) => p.x !== match.battle.units[0].x || p.y !== match.battle.units[0].y,
  );
  const walk = { ...end, action: { type: "move", x: cell.x, y: cell.y } };
  const walked = (await call(0, walk)).match;
  assert.equal(walked.rev, 1);
  assert.equal(walked.deadline, match.deadline);
  await call(0, walk, 400);
  let latest = walked;
  const spell = [0, 1, 2, 3, 4].find((i) => targets(walked.battle, i).length);
  assert.notEqual(spell, undefined);
  const aim = targets(walked.battle, spell)[0];
  latest = (await call(0, { ...end, rev: 1, action: { type: "cast", spell, ...aim } })).match;
  assert.equal(latest.rev, 2);
  assert.deepEqual((await call(1)).match.battle, latest.battle);
  now += 5_000;
  const passed = (await call(0, { ...end, rev: 2 })).match;
  assert.equal(passed.battle.active, 1);
  assert.equal(passed.deadline, now + 60_000);
  await call(0, { ...end, rev: 3 }, 400);
  now += 60_001;
  await Promise.all([0, 1].map(async (i) => assert.equal((await call(i)).match.battle.winner, 0)));
  const leave = { type: "leave", id };
  assert.equal((await call(0, leave)).match, null);
  assert.equal((await call(1)).match.battle.winner, 0);
  assert.equal((await call(1, leave)).match, null);
  const id2 = (await call(0, challenge)).invite.id;
  await call(1, { type: "decline", id: id2 });
  assert.equal((await call(0)).invite, null);
  await call(0, challenge, 400);
  now += 4_000;
  const id3 = (await call(0, challenge)).invite.id;
  await call(0, { type: "decline", id: id3 });
  assert.equal((await call(1)).invite, null);
  now += 4_000;
  await call(0, challenge);
  now += 30_001;
  assert.equal((await call(0)).invite, null);
  assert.deepEqual((await call(0)).players, []);
  await call(1);
  const id4 = (await call(0, challenge)).invite.id;
  await call(1, { type: "accept", id: id4 });
  await call(1, { type: "leave", id: id4 });
  assert.equal((await call(0)).match.battle.winner, 0);
  assert.equal((await call(1)).match, null);
});

test("Deux prétendants et deux clics simultanés ne produisent qu’un seul résultat", async () => {
  now += 240_000;
  const b = (await call(1)).id;
  const challenge = { type: "challenge", target: b };
  const results = await Promise.allSettled([call(0, challenge), call(2, challenge)]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(results.find((r) => r.status === "rejected").reason.actual, 400);
  const winner = results[0].status === "fulfilled" ? 0 : 2;
  const loser = winner === 0 ? 2 : 0;
  const { id } = (await call(1)).invite;
  assert.equal((await call(loser)).invite, null);
  await call(1, { type: "accept", id });
  const command = { type: "action", id, rev: 0, action: { type: "end" } };
  const actions = await Promise.allSettled([call(winner, command), call(winner, command)]);
  assert.equal(actions.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(actions.find((r) => r.status === "rejected").reason.actual, 400);
  assert.equal((await call(1)).match.rev, 1);
  await call(winner, { type: "leave", id });
  assert.equal((await call(1)).match.battle.winner, 1);
  await call(1, { type: "leave", id });
});
