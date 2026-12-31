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
const { targets, moves, ai, createBattle, KINDS } = await import(source);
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
async function call(i, command = { type: "poll" }, status = 200, principal = "first", v2 = false, emote) {
  const response = await POST(
    new Request("https://example.org/api/game", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "oai-authenticated-user-id": principal,
        ...(v2 ? { "X-Solvane-Version": "2" } : {}),
      },
      body: JSON.stringify({ token: tokens[i], me: heroes[i], command, emote }),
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

// Chaque scénario reprend une base SQLite issue des migrations réelles.
const defaults = structuredClone(heroes);
function fresh(...classes) {
  now += 1_000;
  sql.exec("DELETE FROM presence; DELETE FROM duels;");
  for (let i = 0; i < heroes.length; i++) {
    heroes[i] = { ...defaults[i], cls: classes[i] ?? defaults[i].cls };
  }
}
async function pair(a, b) {
  const cible = await call(b);
  const { invite } = await call(a, { type: "challenge", target: cible.id });
  const result = await call(b, { type: "accept", id: invite.id });
  assert.equal(result.match.side, 1);
  return result.match;
}

test("V2 · neuf héros, aucun monstre jouable et cinq duels complets en passant par les deux clients", async () => {
  fresh();
  for (const invalid of [-1, 0.5, 6, 7, 8, 9, 13, 14, 15, 16, "10", null]) {
    heroes[0].cls = invalid;
    await call(0, undefined, 400);
  }
  for (const [a, b] of [
    [10, 0],
    [1, 11],
    [12, 2],
    [3, 4],
    [5, 10],
  ]) {
    fresh(a, b);
    heroes[0].bonus = { hp: 100, shield: 30, damage: 5, mp: 4, power: 12 };
    heroes[0].level = 99;
    let match = await pair(0, 1);
    const expected = createBattle({ name: heroes[0].name, kind: a }, { name: heroes[1].name, kind: b });
    assert.deepEqual(match.battle, expected);
    assert.equal(match.battle.units[0].maxHp, KINDS[a].hp);
    assert.ok(!("bonus" in match.players[0]));
    let casts = 0;
    while (match.battle.winner === null) {
      assert.ok(match.rev < 220, "Le duel doit se terminer par les armes.");
      const action = ai(match.battle);
      assert.notEqual(action.type, "quit");
      if (action.type === "cast") casts++;
      const actor = match.battle.active;
      const { id, rev } = match;
      now += 270;
      const next = await call(actor, { type: "action", id, rev, action });
      match = next.match;
      assert.equal(match.rev, rev + 1);
      const opposite = (await call(1 - actor)).match;
      assert.equal(opposite.rev, match.rev);
      assert.deepEqual(opposite.battle, match.battle);
    }
    assert.ok(casts > 2);
    assert.equal(match.battle.units[1 - match.battle.winner].hp, 0);
    const { id, rev } = match;
    await call(0, { type: "action", id, rev, action: { type: "end" } }, 400);
    const leave = { type: "leave", id };
    await Promise.all([call(0, leave), call(1, leave)]);
    assert.equal((await call(1)).match, null);
    assert.equal((await call(0)).match, null);
  }
});

test("V2 · deux arènes indépendantes, nouvelles invitations et clôture de la première partie", async () => {
  fresh(12, 11, 10, 4);
  const [one, two] = await Promise.all([pair(0, 1), pair(2, 3)]);
  assert.notEqual(one.id, two.id);
  const end = { type: "action", id: one.id, rev: 0, action: { type: "end" } };
  await call(2, end, 400);
  await call(0, end);
  assert.equal((await call(1)).match.rev, 1);
  assert.deepEqual((await call(3)).match.battle, two.battle);
  await call(0, { type: "leave", id: one.id });
  await call(3, { type: "leave", id: two.id });
  now += 4_000;
  const three = await pair(0, 3);
  assert.equal((await call(1)).match.battle.winner, 1);
  assert.equal((await call(2)).match.battle.winner, 0);
  await call(0, end, 400);
  assert.deepEqual((await call(3)).match.battle, three.battle);
});

test("V2 · départ en donjon, refus, destinataire hors ligne, invitation expirée et revanche", async () => {
  fresh(12, 0);
  const a = (await call(0)).id,
    b = (await call(1)).id;
  const send = async () => (await call(0, { type: "challenge", target: b })).invite.id;
  const first = await send();
  heroes[1].busy = true;
  const off = await call(1);
  assert.equal(off.invite, null);
  assert.equal(off.players.find((u) => u.id === a).busy, false);
  assert.equal((await call(0)).invite, null);
  await call(1, { type: "accept", id: first }, 400);
  now += 4_000;
  await call(0, { type: "challenge", target: b }, 400);
  heroes[1].busy = false;
  await call(1);
  const next = await send();
  const refused = await call(1, { type: "decline", id: next });
  assert.equal(refused.players.find((u) => u.id === a).busy, false);
  now += 4_000;
  const third = await send();
  now += 21_000;
  await call(1, { type: "accept", id: third }, 400);
  now += 9_000;
  assert.equal((await call(0)).invite, null);
  await call(1, { type: "accept", id: third }, 400);
  const retry = await pair(1, 0);
  assert.equal(retry.battle.turn, 1);
});

test("V2 · les duels V1 en cours continuent et les onglets V1 ne voient pas les nouveaux portraits", async () => {
  fresh(0, 1, 11, 4);
  const v2 = (i, cmd, code) => call(i, cmd, code, "first", true);
  const { id, battle, players } = await pair(0, 1);
  for (const u of battle.units) delete u.damage;
  sql.prepare("UPDATE duels SET state=? WHERE id=?").run(JSON.stringify({ players, battle }), id);
  const resumed = await v2(0);
  assert.deepEqual(resumed.match.battle, battle);
  const next = await v2(0, { type: "action", id, rev: 0, action: ai(battle) });
  assert.equal(next.match.rev, 1);
  assert.deepEqual((await call(1)).match.battle, next.match.battle);
  const old = (await call(1)).id;
  const newcomer = (await v2(2)).id;
  assert.equal(
    (await call(1)).players.some((p) => p.id === newcomer),
    false,
  );
  assert.equal(
    (await v2(2)).players.some((p) => p.id === old),
    false,
  );
  assert.ok((await v2(3)).players.some((p) => p.id === old));
  assert.ok((await v2(3)).players.some((p) => p.id === newcomer));
  await call(1, { type: "leave", id });
  await call(1, { type: "challenge", target: newcomer }, 400);
  const duel = await v2(3, { type: "challenge", target: newcomer });
  assert.equal(duel.invite.to.cls, 11);
  assert.ok(!("v2" in duel.invite.to));
});

// Le vrai client TypeScript envoie ses requêtes au gestionnaire POST ci-dessus.
// Chaque import possède sa propre mémoire. Seul sessionStorage survit au rechargement.
const clientSource = stripTypeScriptTypes(readFileSync(join(root, "lib/online.ts"), "utf8"));
globalThis.solvaneTestTabs = [];
async function tab(type, storage = new Map()) {
  const calls = [];
  const index =
    globalThis.solvaneTestTabs.push({
      sessionStorage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
      },
      performance: { getEntriesByType: () => [{ type }] },
      fetch: async (url, opts) => {
        assert.equal(url, "/api/game");
        assert.equal(opts.headers["X-Solvane-Version"], "2");
        calls.push(JSON.parse(opts.body).command.type);
        return POST(new Request("https://example.org" + url, opts));
      },
    }) - 1;
  const code =
    "const {sessionStorage,performance,fetch}=globalThis.solvaneTestTabs[" + index + "];\n" + clientSource;
  const client = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
  return { storage, ...client, calls };
}

test("Émotes · six gestes, trois onglets, mouvements et réception unique sur le poll existant", async () => {
  fresh(12, 10, 4);
  const [a, b, c] = await Promise.all([tab("navigate"), tab("navigate"), tab("navigate")]);
  const sender = (await a.sync(heroes[0])).id;
  const receive = async (client, i) => (await client.sync(heroes[i])).players.find((p) => p.id === sender);
  let last;
  for (const id of [0, 1, 2, 3, 4, 5, 5]) {
    const calls = a.calls.length;
    a.queueEmote(id);
    assert.equal(a.calls.length, calls);
    const frame = a.sync(heroes[0]);
    assert.equal(frame, a.sync(heroes[0]));
    assert.equal(
      (await frame).players.some((p) => p.id === sender),
      false,
    );
    assert.equal(a.calls.length, calls + 1);
    const peer = await receive(b, 1);
    assert.equal(b.takeEmote(peer).id, id);
    assert.notEqual(peer.emote.nonce, last);
    last = peer.emote.nonce;
    assert.equal(b.takeEmote(peer), undefined);
    now += 1650;
    const seen = sql.prepare("SELECT seen FROM presence WHERE id=?").get(sender).seen;
    await a.sync(heroes[0]);
    assert.equal(sql.prepare("SELECT seen FROM presence WHERE id=?").get(sender).seen, seen);
    heroes[0].x += 0.01;
    await a.sync(heroes[0]);
    const moved = await receive(b, 1);
    assert.deepEqual(moved.emote, peer.emote);
    assert.equal(b.takeEmote(moved), undefined);
    assert.equal(c.takeEmote(await receive(c, 2)).id, id);
  }
  now += 2600;
  assert.equal((await receive(b, 1)).emote, undefined);
  a.queueEmote(4);
  now += 4000;
  await a.sync(heroes[0]);
  assert.equal((await receive(c, 2)).emote, undefined);
  a.queueEmote(1);
  await a.sync({ ...heroes[0], busy: true });
  await a.sync(heroes[0]);
  assert.equal((await receive(b, 1)).emote, undefined);
});

test("Émotes · validation stricte, échéance serveur et isolation des défis", async () => {
  fresh(0, 1, 2);
  const event = { id: 0, nonce: crypto.randomUUID() };
  const emit = (value, status = 200) => call(0, undefined, status, "first", true, value);
  const read = async () => (await call(1, undefined, 200, "first", true)).players[0].emote;
  for (const bad of [
    null,
    [],
    0,
    {},
    { ...event, nonce: "faux" },
    { ...event, expires: now + 8000 },
    ...[-1, 6, 2.5, "1", false, null].map((id) => ({ ...event, id })),
  ])
    await emit(bad, 400);
  await call(0, undefined, 400, "first", false, event);
  heroes[0].busy = true;
  await emit(event, 400);
  heroes[0].busy = false;
  const target = (await emit(event)).id;
  const first = await read();
  assert.equal(first.expires, now + 4200);
  now += 2000;
  await emit(event);
  assert.deepEqual(await read(), first);
  assert.equal((await call(1)).players[0].emote, undefined);
  now += 2200;
  assert.equal(await read(), undefined);
  await emit({ ...event, nonce: crypto.randomUUID() });
  const challenge = { type: "challenge", target };
  await call(1, challenge, 400, "first", true, event);
  const invitation = (await call(1, challenge, 200, "first", true)).invite;
  assert.equal(invitation.to.emote, undefined);
  assert.ok(!sql.prepare("SELECT state FROM duels").get().state.includes("emote"));
  const others = (await call(2, undefined, 200, "first", true)).players;
  assert.ok(others.every((p) => p.busy && !p.emote));
});

test("V2 · deux onglets du même navigateur, rechargement, reprise, refus des tours périmés et forfait", async () => {
  fresh(11, 12);
  const a = await tab("navigate");
  const playerA = await a.sync(heroes[0]);
  const b = await tab("navigate", new Map(a.storage));
  const playerB = await b.sync(heroes[1]);
  assert.notEqual(playerA.id, playerB.id);
  const { invite } = await a.sync(heroes[0], { type: "challenge", target: playerB.id });
  assert.equal((await b.sync(heroes[1])).invite.id, invite.id);
  const { match } = await b.sync(heroes[1], { type: "accept", id: invite.id });
  const reloaded = await tab("reload", a.storage);
  const resume = await reloaded.sync(heroes[0]);
  assert.equal(resume.id, playerA.id);
  assert.deepEqual(resume.match.battle, match.battle);
  assert.equal(resume.match.side, 0);
  assert.equal(resume.match.deadline, match.deadline);
  const action = { type: "action", id: match.id, rev: 0, action: { type: "end" } };
  const advanced = await reloaded.sync(heroes[0], action);
  await assert.rejects(reloaded.sync(heroes[0], action), /déjà changé/);
  const back = await tab("back_forward", b.storage);
  assert.deepEqual((await back.sync(heroes[1])).match.battle, advanced.match.battle);
  now = advanced.match.deadline;
  const [timeoutA, timeoutB] = await Promise.all([reloaded.sync(heroes[0]), back.sync(heroes[1])]);
  assert.equal(timeoutA.match.battle.winner, 0);
  assert.equal(timeoutA.match.rev, 2);
  assert.deepEqual(timeoutA.match.battle, timeoutB.match.battle);
  assert.match(timeoutB.match.battle.log.at(-1), /épuisé/);
  now += 180_001;
  assert.equal((await reloaded.sync(heroes[0])).match, null);
  const corrupt = await tab("reload", new Map([["solvane-tab", "ancienne-valeur-invalide"]]));
  assert.notEqual((await corrupt.sync(heroes[0])).id, playerA.id);
});

test("V2 · deux lectures simultanées sont regroupées mais l’entrée en donjon est publiée à part", async () => {
  fresh(12, 10);
  const a = await tab("navigate");
  const b = await tab("navigate");
  const me = { ...heroes[0] };
  const p = a.sync(me);
  const duplicate = a.sync(me);
  assert.equal(p, duplicate);
  me.busy = true;
  const off = a.sync(me);
  assert.notEqual(p, off);
  const [{ id }] = await Promise.all([p, off]);
  assert.deepEqual(a.calls, ["poll", "poll"]);
  assert.equal((await b.sync(heroes[1])).players.find((u) => u.id === id).busy, true);
  await assert.rejects(b.sync(heroes[1], { type: "challenge", target: id }), /indisponible/);
  await a.sync(heroes[0]);
  assert.equal((await b.sync(heroes[1])).players.find((u) => u.id === id).busy, false);
  assert.ok((await b.sync(heroes[1], { type: "challenge", target: id })).invite);
});

test("V2 · deux défis croisés et une annulation simultanée à l’acceptation ne réservent jamais deux combats", async () => {
  fresh(11, 12);
  const a = (await call(0)).id,
    b = (await call(1)).id;
  const requests = await Promise.allSettled([
    call(0, { type: "challenge", target: b }),
    call(1, { type: "challenge", target: a }),
  ]);
  assert.equal(requests.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(requests.find((r) => r.status === "rejected").reason.actual, 400);
  const src = requests[0].status === "fulfilled" ? 0 : 1;
  const dst = 1 - src;
  const { id } = (await call(src)).invite;
  assert.equal((await call(dst)).invite.id, id);
  const replies = await Promise.allSettled([
    call(dst, { type: "accept", id }),
    call(src, { type: "decline", id }),
  ]);
  assert.equal(replies.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(replies.find((r) => r.status === "rejected").reason.actual, 400);
  const one = await call(src);
  const two = await call(dst);
  assert.equal(one.invite, null);
  assert.equal(two.invite, null);
  if (replies[0].status === "fulfilled") {
    assert.equal(one.match.id, id);
    assert.deepEqual(one.match.battle, two.match.battle);
  } else {
    assert.equal(one.match, null);
    assert.equal(two.match, null);
  }
  assert.ok(sql.prepare("SELECT COUNT(*) AS n FROM duels").get().n <= 1);
});
