"use client";
import { useEffect, useRef, useState } from "react";
import {
  Swords,
  Maximize,
  Minimize,
  Users,
  Heart,
  Pencil,
  Volume2,
  VolumeX,
  Settings,
  BookOpenText,
  PawPrint,
} from "lucide-react";
import { KINDS, act, ai, createBattle, type Action, type Battle } from "@/lib/battle";
import { sync, type World, type Player, type Command } from "@/lib/online";
import {
  chime,
  Sheet,
  Face,
  Figure,
  SpellBar,
  Countdown,
  lv,
  reward,
  type Profile,
  type Look,
  type Settings as Prefs,
} from "./art";
import { Creator, Options, Help, Duel, Monsters, Grimoire } from "./windows";
import { Glade, origin } from "./world";
import { Arena } from "./arena";
const base: Profile = { cls: 1, hue: 0, name: "Kaël", xp: 0, wins: [0, 0, 0, 0] };
const initial: Prefs = { noise: false, fx: true, tags: true };
const guest: Look = { cls: 0, hue: 0, name: "Lyria" };
const localKey = "solvane-hero-v1";
function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, data: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {}
}
export default function Game() {
  const [profile, setProfile] = useState(base),
    [prefs, settings] = useState(initial);
  const [panel, show] = useState(""),
    [choice, choose] = useState(6),
    [book, readAt] = useState(0),
    [full, zoom] = useState(false);
  const [ready, load] = useState(false),
    [world, update] = useState<World | null>(null),
    [connected, status] = useState(false);
  const [busy, lock] = useState(false),
    [offline, fight] = useState<Battle | null>(null),
    [second, guestLook] = useState(guest);
  const [notice, announce] = useState(""),
    [result, display] = useState(false);
  const timer = useRef(0),
    position = useRef(origin),
    waiting = useRef(false),
    lastReward = useRef("");
  const match = world?.match,
    invite = world?.invite,
    peers = world?.players ?? [];
  const b = match?.battle ?? offline;
  const sameScreen = !!(offline && offline.units[1].kind < 6 && !match);
  const side = match ? match.side : sameScreen ? offline!.active : 0;
  const looks = match?.players ?? [profile, second];
  const mode = world?.match?.id ?? (offline ? "local" : "map");
  const win = b?.winner,
    won = win === side;
  const info = KINDS[profile.cls];
  const xp = offline && !sameScreen ? reward[offline.units[1].kind - 6] : 65;
  function toast(text: string) {
    window.clearTimeout(timer.current);
    announce(text);
    timer.current = window.setTimeout(() => announce(""), 2600);
  }
  const close = () => show("");
  function open(id: string) {
    show(id);
    if (prefs.noise) chime("tap");
  }
  function assign(p: Profile) {
    setProfile(p);
    write(localKey, p);
  }
  function configure(next: Prefs) {
    settings(next);
    write("solvane-prefs", next);
    if (next.noise) chime("tap");
  }
  useEffect(() => {
    const p = read(localKey, base);
    if (KINDS[p.cls] && p.cls < 6 && p.name && Array.isArray(p.wins)) setProfile(p);
    settings(
      read("solvane-prefs", { ...initial, fx: !matchMedia("(prefers-reduced-motion: reduce)").matches }),
    );
    load(true);
    const fs = () => zoom(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", fs);
    return () => document.removeEventListener("fullscreenchange", fs);
  }, []);
  const current = useRef({ profile, offline, world });
  current.current = { profile, offline, world };
  async function send(command: Command = { type: "poll" }) {
    const poll = command.type === "poll";
    if (waiting.current) return;
    if (!poll) {
      lock(true);
      waiting.current = true;
    }
    const { profile: p, offline: off, world: old } = current.current;
    try {
      const next = await sync(
        { name: p.name, cls: p.cls, hue: p.hue, level: lv(p.xp), ...position.current, busy: !!off },
        command,
      );
      update(next);
      status(true);
      if ((next.match && !old?.match) || (next.invite && !old?.invite)) {
        close();
        if (prefs.noise) chime("tap");
      }
      if (old?.invite && !next.invite && !next.match && poll && !off)
        toast("Défi refusé, annulé ou expiré.");
    } catch (e) {
      if (poll) status(false);
      else toast((e as Error).message);
    } finally {
      if (!poll) {
        waiting.current = false;
        lock(false);
      }
    }
  }
  useEffect(() => {
    if (!ready) return;
    let stopped = false,
      wait = 0;
    async function run() {
      if (!document.hidden || current.current.world?.match || current.current.world?.invite) await send();
      if (!stopped) wait = window.setTimeout(run, match ? 1050 : offline ? 5500 : 1650);
    }
    function refresh() {
      if (!document.hidden) void send();
    }
    void run();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      clearTimeout(wait);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [ready, mode, profile, prefs.noise]);
  function start(other: Look) {
    if (invite || match || busy) return;
    close();
    guestLook(other);
    lastReward.current = "";
    display(false);
    fight(createBattle({ name: profile.name, kind: profile.cls }, { name: other.name, kind: other.cls }));
  }
  function submit(a: Action) {
    if (!b || busy) return;
    if (match) void send({ type: "action", id: match.id, rev: match.rev, action: a });
    else
      try {
        fight(act(b, side, a));
      } catch (e) {
        toast((e as Error).message);
      }
  }
  useEffect(() => {
    if (match || !offline || offline.active === 0 || offline.winner !== null || sameScreen || panel) return;
    const timeout = setTimeout(() => {
      fight(act(offline, 1, ai(offline)));
    }, 810);
    return () => clearTimeout(timeout);
  }, [offline, sameScreen, match, panel]);
  useEffect(() => {
    if (!b || win == null) {
      display(false);
      return;
    }
    close();
    if (!sameScreen && won && lastReward.current !== mode) {
      lastReward.current = mode;
      const history = read<string[]>("solvane-results", []);
      if (!match || !history.includes(mode)) {
        assign({
          ...profile,
          xp: profile.xp + xp,
          wins: profile.wins.map((n, i) => n + Number(!match && b.units[1].kind === i + 6)),
        });
        if (match) write("solvane-results", [mode, ...history.slice(0, 20)]);
      }
    }
    const t = setTimeout(() => {
      display(true);
      if (prefs.noise) chime(won || sameScreen ? "win" : "hit");
    }, 620);
    return () => clearTimeout(t);
  }, [win, mode]);
  useEffect(() => {
    if (panel || b || invite) return;
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      if (/^Digit[1-5]$/.test(e.code)) {
        readAt(+e.code.slice(-1) - 1);
        open("book");
      }
      if (e.key.toLowerCase() === "p") open("edit");
      if (e.key.toLowerCase() === "g") open("book");
      if (e.key.toLowerCase() === "b") open("monsters");
      if (e.key === "?") open("help");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function monster(k: number) {
    choose(k);
    open("monsters");
  }
  function challenge(p: Player) {
    if (p.busy) {
      toast("Ce joueur est déjà occupé.");
      return;
    }
    if (!connected) {
      toast("Connexion en cours…");
      return;
    }
    close();
    void send({ type: "challenge", target: p.id });
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast("Plein écran non pris en charge dans cette fenêtre.");
    }
  }
  return (
    <main className={prefs.fx ? "" : "reduced"} onContextMenu={(e) => e.preventDefault()}>
      {!b ? (
        <>
          <Glade
            profile={profile}
            settings={prefs}
            paused={!!panel || !!invite}
            players={connected ? peers : []}
            position={position}
            open={open}
            choose={monster}
            invite={challenge}
          />
          <button
            className="identity plate"
            onClick={() => open("edit")}
            aria-label="Créer mon personnage"
            title="Créer mon personnage (P)"
          >
            <Face k={profile.cls} h={profile.hue} />
            <div className="lines">
              <div className="name">
                <b>{profile.name}</b>
                <span>Niv. {lv(profile.xp)}</span>
                <Pencil size={14} />
              </div>
              <div className="health">
                <i />
                <span>
                  <Heart size={12} fill="currentColor" />
                  {info.hp} / {info.hp}
                </span>
              </div>
              <div className="exp" title={(profile.xp % 100) + " / 100 XP"}>
                <i style={{ width: (profile.xp % 100) + "%" }} />
              </div>
            </div>
          </button>
          <div className="place">
            <span>Clairière d’Ambre</span>
            <i />
          </div>
          <nav className="toptools">
            <button
              className="circle people"
              title="Joueurs en ligne"
              aria-label="Joueurs en ligne"
              onClick={() => open("duel")}
            >
              <Users />
              <b>{connected ? peers.length + 1 : "–"}</b>
            </button>
            <button
              className="circle sound"
              title={prefs.noise ? "Couper le son" : "Activer le son"}
              aria-label={prefs.noise ? "Couper le son" : "Activer le son"}
              onClick={() => configure({ ...prefs, noise: !prefs.noise })}
            >
              {prefs.noise ? <Volume2 /> : <VolumeX />}
            </button>
            <button
              className="circle expand"
              title="Plein écran"
              aria-label="Plein écran"
              onClick={fullscreen}
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
            <button
              className="circle"
              title="Réglages"
              aria-label="Réglages"
              onClick={() => open("options")}
            >
              <Settings />
            </button>
          </nav>
          <div className="dock plate">
            <button
              className="util"
              title="Grimoire (G)"
              aria-label="Grimoire"
              onClick={() => open("book")}
            >
              <BookOpenText />
            </button>
            <SpellBar
              k={profile.cls}
              chosen={-1}
              select={(i) => {
                readAt(i);
                open("book");
              }}
            />
            <button
              className="util"
              title="Bestiaire (B)"
              aria-label="Bestiaire"
              onClick={() => open("monsters")}
            >
              <PawPrint />
            </button>
          </div>
          <button className="duel" onClick={() => open("duel")}>
            <Swords />
            Défier
          </button>
        </>
      ) : (
        <Arena
          key={mode}
          b={b}
          side={side}
          local={sameScreen}
          looks={looks}
          send={submit}
          open={open}
          paused={!!panel}
          pending={busy}
          deadline={match?.deadline}
          now={world?.now ?? 0}
          noise={prefs.noise}
          toast={toast}
        />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {!invite && !b && (panel === "edit" || panel === "guest") && (
        <Creator
          base={panel === "guest" ? (second.cls < 6 ? second : guest) : profile}
          guest={panel === "guest"}
          close={close}
          save={(a) => {
            if (panel === "guest") {
              start(a);
              return;
            }
            assign({ ...profile, ...a });
            close();
          }}
        />
      )}
      {!invite && !b && panel === "duel" && (
        <Duel
          world={world}
          online={connected}
          close={close}
          challenge={challenge}
          local={() => show("guest")}
        />
      )}
      {!invite && !b && panel === "monsters" && (
        <Monsters
          profile={profile}
          choice={choice}
          choose={choose}
          close={close}
          play={(k) => start({ name: KINDS[k].name, cls: k, hue: 0 })}
        />
      )}
      {!invite && !b && panel === "book" && (
        <Grimoire p={profile} index={book} pick={readAt} close={close} />
      )}
      {panel === "options" && (
        <Options prefs={prefs} close={close} change={configure} help={() => open("help")} />
      )}
      {panel === "help" && <Help close={close} />}
      {invite && !b && (
        <Sheet title={invite.from.id === world?.id ? "Défi envoyé" : "Défi reçu"} close={close} fixed>
          <div className="versus">
            {[invite.from, invite.to].map((p) => (
              <div key={p.id}>
                <Figure k={p.cls} h={p.hue} />
                <b>{p.name}</b>
              </div>
            ))}
          </div>
          <p className="center">
            {invite.from.id === world?.id
              ? "En attente de ton adversaire…"
              : "Accepter ce duel de 60 s par tour ?"}{" "}
            <Countdown deadline={invite.deadline} now={world!.now} />
          </p>
          <footer>
            <button
              disabled={busy}
              className="secondary"
              onClick={() => send({ type: "decline", id: invite.id })}
            >
              {invite.from.id === world?.id ? "Annuler" : "Refuser"}
            </button>
            {invite.to.id === world?.id && (
              <button
                disabled={busy}
                className="primary"
                onClick={() => send({ type: "accept", id: invite.id })}
              >
                Accepter
              </button>
            )}
          </footer>
        </Sheet>
      )}
      {b && panel === "log" && (
        <Sheet title="Journal du combat" close={close}>
          <ol>
            {b.log
              .slice()
              .reverse()
              .map((l, i) => (
                <li key={i}>{l}</li>
              ))}
          </ol>
        </Sheet>
      )}
      {b && panel === "quit" && (
        <Sheet title="Abandonner le combat ?" close={close}>
          <p>Ton adversaire remportera la victoire.</p>
          <footer>
            <button className="secondary" onClick={close}>
              Continuer
            </button>
            <button
              className="primary"
              onClick={() => {
                close();
                submit({ type: "quit" });
              }}
            >
              Abandonner
            </button>
          </footer>
        </Sheet>
      )}
      {b && result && win != null && (
        <Sheet
          title={sameScreen ? b.units[win].name + " remporte le duel" : won ? "Victoire !" : "Défaite"}
          fixed
          close={close}
          style="outcome"
        >
          <Figure k={b.units[win].kind} h={looks[win].hue} />
          <h3>{b.units[win].name}</h3>
          <p>
            {b.log[b.log.length - 1]} · {b.turn} tour{b.turn > 1 ? "s" : ""}
          </p>
          {!sameScreen && won && (
            <strong>
              +{xp} XP · Niveau {lv(profile.xp)}
            </strong>
          )}
          <footer>
            {!match && (
              <button className="secondary" onClick={() => start(second)}>
                Rejouer
              </button>
            )}
            <button
              disabled={busy}
              className="primary"
              onClick={() => {
                if (match) void send({ type: "leave", id: match.id });
                else fight(null);
              }}
            >
              Retour à la carte
            </button>
          </footer>
        </Sheet>
      )}
    </main>
  );
}
