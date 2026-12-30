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
export type Player = Me & { id: string };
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
// Seul un rechargement volontaire reprend la session de jeu précédente.
let token = "";
function key() {
  if (token) return token;
  token = crypto.randomUUID();
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    if (nav?.type === "reload") token = sessionStorage.getItem("solvane-tab") || token;
    sessionStorage.setItem("solvane-tab", token);
  } catch {
    /* Stockage bloqué, la session dure jusqu’à la fermeture de la page. */
  }
  return token;
}

let pending = Promise.resolve();
let queuedPoll: Promise<World> | null = null;
export function sync(me: Me, command: Command = { type: "poll" }): Promise<World> {
  if (command.type === "poll" && queuedPoll) return queuedPoll;
  const task = pending.then(async (): Promise<World> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch("/api/game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: key(), me, command }),
        cache: "no-store",
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => null)) as (World & { error?: string }) | null;
      if (!response.ok || !data?.id) throw new Error(data?.error || "Serveur indisponible.");
      return data as World;
    } catch (error) {
      if (error instanceof Error && error.name === "Error") throw error;
      throw new Error("Connexion interrompue.");
    } finally {
      clearTimeout(timer);
    }
  });
  queuedPoll = command.type === "poll" ? task : null;
  const done = () => {
    if (queuedPoll === task) queuedPoll = null;
  };
  pending = task.then(done, done);
  return task;
}
