import { env } from "cloudflare:workers";
import { act, createBattle, isHero, type Action, type Battle } from "@/lib/battle";
import type { Command, Emote, Me, Player, World } from "@/lib/online";

const TURN = 60_000,
  INVITATION = 30_000,
  REMEMBER = 180_000;
const ONLINE = 20_000,
  HEARTBEAT = 6_000,
  EMOTE_TTL = 4_200,
  COOLDOWN = 3_000;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const bad = "Requête incorrecte.";
class GameError extends Error {}
function ensure(value: unknown, message = bad): asserts value {
  if (!value) throw new GameError(message);
}
function integer(n: number, max: number) {
  return Number.isInteger(n) && n >= 0 && n <= max;
}

// L’identifiant transmis aux autres joueurs ne sert jamais de clé d’accès.
async function visitor(request: Request, token: string) {
  ensure(typeof token === "string" && uuid.test(token));
  const principal = request.headers.get("oai-authenticated-user-id") || "";
  const key = new TextEncoder().encode(JSON.stringify([principal, token]));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", key));
  return Array.from(digest.slice(0, 16), (n) => n.toString(16).padStart(2, "0")).join("");
}
function avatar(me: Me): Me {
  ensure(me && typeof me.name === "string");
  const { cls, hue, level, x, y, busy } = me;
  ensure(isHero(cls) && integer(level, 99) && level > 0 && Number.isFinite(hue));
  ensure([x, y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1));
  const name =
    Array.from(
      me.name
        .normalize("NFC")
        .replace(/[^\p{L}\p{M}\p{N} ’'_-]/gu, "")
        .trim(),
    )
      .slice(0, 24)
      .join("") || "Voyageur";
  return {
    name,
    cls,
    level,
    busy: !!busy,
    hue: ((Math.round(hue) % 360) + 360) % 360,
    x: +x.toFixed(5),
    y: +y.toFixed(5),
  };
}
function parseAction(move: Action): Action {
  ensure(move);
  if (move.type === "quit" || move.type === "end") return { type: move.type };
  ensure(move.type === "move" || move.type === "cast");
  const { x, y } = move;
  ensure(integer(x, 8) && integer(y, 8));
  if (move.type === "move") return { type: "move", x, y };
  ensure(integer(move.spell, 4));
  return { type: "cast", spell: move.spell, x, y };
}

type Duel = {
  id: string;
  a: string | null;
  b: string | null;
  rev: number;
  deadline: number;
  state: string;
};
type State = { players: [Player, Player]; battle: Battle | null };
type Presence = { id: string; avatar: string; occupied: number };

async function play(
  db: D1Database,
  id: string,
  me: Me,
  cmd: Command,
  v2: boolean,
  event?: Pick<Emote, "id" | "nonce">,
): Promise<World> {
  const now = Date.now(),
    active = now - ONLINE;
  let emote: Emote | undefined;
  if (event !== undefined) {
    ensure(
      v2 &&
        cmd.type === "poll" &&
        !me.busy &&
        event &&
        typeof event === "object" &&
        !Array.isArray(event) &&
        Object.keys(event).length === 2 &&
        integer(event.id, 5) &&
        typeof event.nonce === "string" &&
        uuid.test(event.nonce),
    );
    emote = { id: event.id, nonce: event.nonce, expires: now + EMOTE_TTL };
  }
  const sql = (statement: string, ...args: (string | number)[]) => db.prepare(statement).bind(...args);
  const roster = sql(
    `
    SELECT p.id, p.avatar, (p.busy OR EXISTS (
      SELECT 1 FROM duels d WHERE (d.a=p.id OR d.b=p.id) AND d.expires>?
    )) AS occupied FROM presence p WHERE p.seen>? AND p.id<>? ORDER BY p.seen DESC LIMIT 48
  `,
    now,
    active,
    id,
  );
  const current = sql(`SELECT * FROM duels WHERE (a=? OR b=?) AND expires>? LIMIT 1`, id, id, now);
  // Conserver la réaction pendant les déplacements sans renouveler son échéance.
  // Un même nonce reçu deux fois ne relance ni l’animation ni le son.
  const queries = [
    sql(
      `INSERT INTO presence (id,avatar,busy,seen) VALUES (?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET avatar=CASE
        WHEN NOT excluded.busy AND json_extract(presence.avatar,'$.emote.expires')>?
          AND (json_type(excluded.avatar,'$.emote') IS NULL OR
            json_extract(presence.avatar,'$.emote.nonce')=json_extract(excluded.avatar,'$.emote.nonce'))
        THEN json_set(excluded.avatar,'$.emote',json_extract(presence.avatar,'$.emote'))
        ELSE excluded.avatar END,
      busy=excluded.busy,seen=excluded.seen
      WHERE presence.seen<=? OR (presence.avatar<>excluded.avatar AND
        (excluded.busy OR json_remove(presence.avatar,'$.emote')<>excluded.avatar))`,
      id,
      JSON.stringify(v2 ? { ...me, v2: true, emote } : me),
      Number(me.busy),
      now,
      now,
      now - HEARTBEAT,
    ),
    roster,
    current,
  ];
  // Nettoyage opportuniste, sans tâche planifiée ni historique nominatif.
  if (Math.random() < 0.02) {
    queries.push(sql("DELETE FROM presence WHERE seen<?", now - REMEMBER));
    queries.push(sql("DELETE FROM duels WHERE expires<=? OR (a IS NULL AND b IS NULL)", now));
  }
  const [, people, rows] = await db.batch(queries);
  // Les pages V1 ouvertes ne disposent pas des portraits ni des sorts des nouveaux héros.
  // Un ancien héros reste joignable entre les deux versions. Le drapeau reste en base.
  const players: Player[] = [];
  for (const row of people.results as Presence[]) {
    const {
      v2: otherV2 = false,
      emote,
      ...peer
    } = JSON.parse(row.avatar) as Me & {
      v2?: boolean;
      emote?: Emote;
    };
    if (v2 !== otherV2 && (me.cls > 5 || peer.cls > 5)) continue;
    const player: Player = { ...peer, id: row.id, busy: !!row.occupied };
    if (v2 && !player.busy && emote && emote.expires > now) player.emote = emote;
    players.push(player);
  }
  const result: World = { now, id, players, invite: null, match: null };
  let duel: Duel | undefined = rows.results[0] as Duel | undefined;

  if (cmd.type === "challenge") {
    ensure(!me.busy && !duel, "Tu es déjà occupé.");
    const other = players.find((p) => p.id === cmd.target);
    ensure(other && !other.busy, "Cet adversaire est indisponible.");
    delete other.emote;
    const state: State = { players: [{ id, ...me }, other], battle: null };
    const deadline = now + INVITATION;
    const uid = crypto.randomUUID();
    // L’insertion conditionnelle réserve les deux places en une seule écriture.
    const [insert] = await db.batch([
      sql(
        `INSERT INTO duels(id,a,b,state,rev,deadline,expires)
        SELECT ?,a.id,b.id,?,-1,?,? FROM presence a, presence b
        WHERE a.id=? AND b.id=? AND a.sent<=? AND b.seen>? AND NOT a.busy AND NOT b.busy
        AND NOT EXISTS (
          SELECT 1 FROM duels d WHERE d.expires>? AND
          (d.a IN (a.id,b.id) OR d.b IN (a.id,b.id))
        )`,
        uid,
        JSON.stringify(state),
        deadline,
        deadline,
        id,
        other.id,
        now - COOLDOWN,
        active,
        now,
      ),
      sql(
        "UPDATE presence SET sent=? WHERE id=? AND EXISTS (SELECT 1 FROM duels WHERE id=?)",
        now,
        id,
        uid,
      ),
    ]);
    ensure(insert.meta.changes, "Défi impossible pour le moment. Réessaie dans quelques secondes.");
    result.invite = { id: uid, from: state.players[0], to: other, deadline };
    other.busy = true;
    return result;
  }

  if (cmd.type !== "poll") ensure(duel && cmd.id === duel.id, "Ce défi n’est plus disponible.");
  if (!duel) return result;
  let { players: pair, battle } = JSON.parse(duel.state) as State;
  const side = duel.a === id ? 0 : 1;
  if (!battle) {
    if (cmd.type === "decline" || me.busy) {
      const deleted = await sql("DELETE FROM duels WHERE id=? AND rev=-1", duel.id).run();
      ensure(deleted.meta.changes, "Le défi a déjà commencé.");
      const peer = players.find((p) => p.id === pair[1 - side].id);
      const peerRow = (people.results as Presence[]).find((p) => p.id === peer?.id);
      if (peer && peerRow) peer.busy = !!JSON.parse(peerRow.avatar).busy;
      return result;
    }
    if (cmd.type === "poll") {
      result.invite = { id: duel.id, from: pair[0], to: pair[1], deadline: duel.deadline };
      return result;
    }
    ensure(cmd.type === "accept" && side === 1, "Seul le destinataire peut accepter.");
    // L'équipement et le niveau ne sont jamais injectés dans les caractéristiques du duel.
    const [a, b] = pair.map((p) => ({ name: p.name, kind: p.cls }));
    battle = createBattle(a, b);
    const deadline = now + TURN;
    const updated = await sql(
      `UPDATE duels SET state=?, rev=?, deadline=?, expires=?
      WHERE id=? AND rev=-1 AND expires>? AND
      (SELECT count(*) FROM presence p WHERE p.id IN (duels.a,duels.b) AND NOT p.busy AND p.seen>?)=2`,
      JSON.stringify({ players: pair, battle }),
      battle.rev,
      deadline,
      deadline + REMEMBER,
      duel.id,
      now,
      active,
    ).run();
    ensure(updated.meta.changes, "Défi annulé ou adversaire déconnecté.");
    duel.deadline = deadline;
  } else {
    const leave = cmd.type === "leave";
    const expired = battle.winner === null && now >= duel.deadline;
    ensure(leave || cmd.type === "poll" || cmd.type === "action", "Défi déjà accepté.");
    if (leave || expired || cmd.type === "action") {
      const old = battle;
      if (expired) {
        battle = act(old, old.active, { type: "quit" });
        battle.log.push(`${old.units[old.active].name} a épuisé son temps de jeu.`);
      } else if (leave) {
        if (old.winner === null) battle = act(old, side, { type: "quit" });
      } else if (cmd.type === "action") {
        ensure(cmd.rev === old.rev && old.winner === null, "Ce tour a déjà changé.");
        const action = parseAction(cmd.action);
        try {
          battle = act(old, side, action);
        } catch (e) {
          throw new GameError(e instanceof Error ? e.message : "Action impossible.");
        }
      }

      const deadline = old.active !== battle.active ? now + TURN : duel.deadline;
      const expires = (battle.winner === null ? deadline : now) + REMEMBER;
      // La révision évite le double lancement d’un sort et les écritures concurrentes.
      const release = leave ? (side === 0 ? ", a=NULL" : ", b=NULL") : "";
      const updated = await sql(
        `UPDATE duels SET state=?, rev=?, deadline=?, expires=?${release}
        WHERE id=? AND rev=? AND (a=? OR b=?)`,
        JSON.stringify({ players: pair, battle }),
        battle.rev,
        deadline,
        expires,
        duel.id,
        duel.rev,
        id,
        id,
      ).run();
      if (!updated.meta.changes && expired && !leave) {
        const latest = await current.first<Duel>();
        if (!latest || latest.id !== duel.id) return result;
        duel = latest;
        battle = (JSON.parse(duel.state) as State).battle;
        if (!battle) return result;
      } else {
        ensure(updated.meta.changes, "Le combat a évolué. Réessaie.");
        if (leave) return result;
        duel.deadline = deadline;
      }
    }
  }
  result.match = { id: duel.id, players: pair, side, battle, rev: battle.rev, deadline: duel.deadline };
  return result;
}

export async function POST(request: Request) {
  const reply = (data: World | { error: string }, status = 200) =>
    Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
  try {
    ensure(request.headers.get("sec-fetch-site") !== "cross-site");
    ensure(request.headers.get("content-type")?.split(";")[0] === "application/json");
    ensure(Number(request.headers.get("content-length")) <= 4096);
    const text = await request.text();
    ensure(text.length <= 4096);
    const data = JSON.parse(text);
    ensure(
      data?.command &&
        ["poll", "challenge", "accept", "decline", "action", "leave"].includes(data.command.type),
    );
    const id = await visitor(request, data.token);
    if (!env.DB) return reply({ error: "Mode en ligne indisponible." }, 503);
    const v2 = request.headers.get("x-solvane-version") === "2";
    return reply(await play(env.DB, id, avatar(data.me), data.command, v2, data.emote));
  } catch (e) {
    if (e instanceof GameError) return reply({ error: e.message }, 400);
    if (e instanceof SyntaxError) return reply({ error: bad }, 400);
    return reply({ error: "Connexion au serveur impossible." }, 503);
  }
}
