import type { Action, Battle } from "@/lib/battle";

export type Me = {
  name: string;
  cls: number;
  hue: number;
  level: number;
  x: number;
  y: number;
  busy: boolean;
};
export type Emote = { id: number; nonce: string; expires: number };
export type Player = Me & { id: string; emote?: Emote };
export type Match = {
  id: string;
  side: 0 | 1;
  players: [Player, Player];
  battle: Battle;
  rev: number;
  deadline: number;
};
export type World = {
  id: string;
  players: Player[];
  invite: { id: string; from: Player; to: Player; deadline: number } | null;
  match: Match | null;
  now: number;
};
export type Command =
  | { type: "poll" }
  | { type: "challenge"; target: string }
  | { type: "accept" | "decline"; id: string }
  | { type: "action"; id: string; rev: number; action: Action }
  | { type: "leave"; id: string };

// Un nouvel onglet hérite parfois du sessionStorage de son parent.
// Un rechargement ou un retour dans l'historique reprend la session du même onglet.
let token = "";
function key() {
  if (token) return token;
  token = crypto.randomUUID();
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    if (nav?.type === "reload" || nav?.type === "back_forward") {
      const saved = sessionStorage.getItem("solvane-tab");
      if (saved && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(saved)) token = saved;
    }
    sessionStorage.setItem("solvane-tab", token);
  } catch {
    /* Stockage bloqué, la session dure jusqu’à la fermeture de la page. */
  }
  return token;
}

let pending = Promise.resolve();
let queuedPoll: Promise<World> | null = null;
let queuedAvatar = "";
let queuedEmote: Emote | null = null;
// Une seule réaction par relève de la carte. Pas de rattrapage après une coupure.
export function queueEmote(id: number) {
  if (!Number.isInteger(id) || id < 0 || id > 5) return;
  if (!globalThis.crypto?.randomUUID) return;
  queuedEmote = { id, nonce: crypto.randomUUID(), expires: Date.now() + 3200 };
}
// Garder les identifiants quelques secondes même si la carte a été démontée.
const seen = new Map<string, number>();
export function takeEmote(player: Player) {
  const event = player.emote;
  if (!event || player.busy || !Number.isInteger(event.id) || event.id < 0 || event.id > 5) return;
  const now = Date.now();
  for (const [k, end] of seen) if (end <= now) seen.delete(k);
  const k = player.id + ":" + event.nonce;
  if (event.expires <= now || seen.has(k)) return;
  seen.set(k, event.expires + 9000);
  return event;
}
export function sync(me: Me, command: Command = { type: "poll" }): Promise<World> {
  // En entrant en donjon, signaler immédiatement l'indisponibilité même si une
  // lecture de la clairière est encore en cours. Seuls les doublons sont fusionnés.
  const avatar = JSON.stringify(me);
  if (command.type === "poll" && queuedPoll && queuedAvatar === avatar) return queuedPoll;
  const request = { token: key(), me: { ...me }, command };
  if (me.busy || command.type !== "poll") queuedEmote = null;
  const task = pending.then(async (): Promise<World> => {
    let emote;
    if (command.type === "poll" && !request.me.busy && queuedEmote) {
      const { id, nonce, expires } = queuedEmote;
      if (expires > Date.now()) emote = { id, nonce };
      queuedEmote = null;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch("/api/game", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Solvane-Version": "2" },
        body: JSON.stringify({ ...request, emote }),
        cache: "no-store",
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => null)) as (World & { error?: string }) | null;
      if (!response.ok || !data?.id) throw new Error(data?.error || "Serveur indisponible.");
      // L’horloge du navigateur peut différer de celle du serveur.
      for (const p of data.players) {
        if (p.emote) p.emote.expires += Date.now() - data.now;
      }
      return data as World;
    } catch (error) {
      if (error instanceof Error && error.name === "Error") throw error;
      throw new Error("Connexion interrompue.");
    } finally {
      clearTimeout(timer);
    }
  });
  queuedPoll = command.type === "poll" ? task : null;
  queuedAvatar = avatar;
  const done = () => {
    if (queuedPoll === task) queuedPoll = null;
  };
  pending = task.then(done, done);
  return task;
}
