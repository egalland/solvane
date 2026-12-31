"use client";
import { useEffect, useRef, useState } from "react";
import {
  Swords,
  Maximize,
  Minimize,
  Users,
  Heart,
  Pencil,
  Settings,
  BookOpenText,
  PawPrint,
  Castle,
  Backpack,
} from "lucide-react";
import { KINDS, isHero, act, ai, createBattle, type Action, type Battle } from "@/lib/battle";
import { sync, type World, type Player, type Command } from "@/lib/online";
import {
  chime,
  Sheet,
  Face,
  Figure,
  SpellBar,
  Countdown,
  lv,
  type Profile,
  type Look,
  type Settings as Prefs,
} from "./art";
import { Creator, Options, Help, Duel, Monsters, Grimoire } from "./windows";
import { Glade, origin, Atlas, type Guide } from "./world";
import { Journal, Dialogue, Stock } from "./quests";
import { land, zone, xy, beasts, change, spend, drop, flora, type Spot, type Change } from "@/lib/vale";
import type { Pos } from "@/lib/battle";
import { Arena } from "./arena";
import { Bag, Dungeons, VictoryLoot, type RoomId } from "./voyage";
import {
  DUNGEONS,
  bonuses,
  dungeonBattle,
  equip,
  loadProfile,
  resolveFight,
  unlocked,
  type Reward,
  type Encounter,
} from "@/lib/adventure";
import "./v2.css";
import "./val.css";
import "./score.css";
import { configureEffects, soundMob } from "./effects";
import { readMix, toggleMix, combatTrack } from "@/lib/music";
import { useScore, MusicButton } from "./score";
const base: Profile = loadProfile(null);
const initial: Prefs = { noise: true, effectsVolume: 55, fx: true, tags: true, ...readMix({}) };
const guest: Look = { cls: 0, hue: 0, name: "Lyria" };
const localKey = "solvane-hero-v3";
const where = "solvane-val-position";
function saved(): Profile {
  const old = read("solvane-hero-v1", base);
  const v2 = read("solvane-hero-v2", old);
  const v3 = read(localKey, v2);
  return loadProfile(v3 && typeof v3 === "object" && typeof v3.name === "string" ? v3 : v2);
}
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
  const guide: Guide = useRef(null);
  const [npc, meet] = useState(0);
  const [chapter, bookAt] = useState(0),
    [room, setRoom] = useState<RoomId | null>(null);
  const [prize, give] = useState<Reward | null>(null),
    [fromCave, back] = useState(false);
  const [round, newRound] = useState(0);
  const resumed = useRef(false),
    dismissed = useRef(""),
    lastSync = useRef(0);
  const timer = useRef(0),
    position = useRef(origin),
    waiting = useRef(false),
    lastReward = useRef("");
  const match = world?.match,
    invite = world?.invite,
    peers = world?.players ?? [];
  const b = match?.battle ?? offline;
  const [region, visitRegion] = useState(0);
  const track = b ? combatTrack : region;
  const sound = useScore(prefs, track, ready);
  const toggleMusic = () => configure(toggleMix(prefs));
  const sameScreen = !!(offline && isHero(offline.units[1].kind) && !match);
  const side = match ? match.side : sameScreen ? offline!.active : 0;
  const looks = match?.players ?? [profile, second];
  const mode = world?.match?.id ?? (offline ? "local" : "map");
  const win = b?.winner,
    won = win === side;
  const info = KINDS[profile.cls];
  const stats = bonuses(profile);
  const maxHp = info.hp + stats.hp;
  const stage = !match && room ? { ...room, name: DUNGEONS[room.id].rooms[room.room].name } : undefined;
  function latest() {
    const local = read<Profile | null>(localKey, null);
    return local
      ? { ...loadProfile(local), cls: profile.cls, hue: profile.hue, name: profile.name }
      : profile;
  }
  function wear(id: number) {
    assign(equip(latest(), id));
    if (prefs.noise) chime("tap");
  }
  function apply(action: Change) {
    const p = latest(),
      next = change(p, action);
    if (next === p) return;
    assign(next);
    if (prefs.noise) chime(next.xp !== p.xp ? "win" : "tap");
    if (action.type === "gather") toast("+1 " + flora[Math.floor(action.id / 3)] + " · Provisions");
  }
  function travel(s: Pos | Spot) {
    close();
    guide.current?.(s);
  }
  function visit(s: Spot) {
    if (s.type === "folk") {
      meet(s.i);
      open("talk");
    } else if (s.type === "gate") explore(s.i);
    else if (s.type === "node") apply({ type: "gather", id: s.i });
    else monster(beasts[s.i]);
  }
  function explore(id: number) {
    bookAt(id);
    open("dungeons");
  }
  function toast(text: string) {
    window.clearTimeout(timer.current);
    announce(text);
    timer.current = window.setTimeout(() => announce(""), 2600);
  }
  const close = () => show("");
  function open(id: string) {
    if (id === "bag") back(false);
    show(id);
    if (prefs.noise) chime("tap");
  }
  function assign(p: Profile, appearance = false) {
    setProfile(p);
    // Chaque onglet garde son héros. Seul le créateur remplace l’apparence enregistrée.
    const look = appearance ? p : saved();
    write(localKey, { ...p, cls: look.cls, name: look.name, hue: look.hue });
  }
  function configure(next: Prefs) {
    settings(next);
    configureEffects(next.noise, next.effectsVolume);
    write("solvane-prefs", next);
    if (next.noise && !prefs.noise) chime("tap");
  }
  useEffect(() => {
    const p = saved();
    const loc = read(where, origin);
    if (loc && Number.isFinite(loc.x) && Number.isFinite(loc.y) && land(loc))
      position.current = { x: loc.x, y: loc.y };
    visitRegion(zone(position.current));
    setProfile(p);
    if (!read(localKey, null)) write(localKey, p);
    bookAt(p.clears[1] > 0 ? 2 : p.clears[0] > 0 ? 1 : 0);
    const reconcile = (e: StorageEvent) => {
      if (e.key !== localKey || !e.newValue) return;
      const other = loadProfile(e.newValue);
      setProfile((prev) => ({ ...other, name: prev.name, hue: prev.hue, cls: prev.cls }));
    };
    window.addEventListener("storage", reconcile);
    const stored = read<Partial<Prefs>>("solvane-prefs", {});
    settings({
      ...initial,
      fx: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      ...stored,
      ...readMix(stored),
      effectsVolume:
        typeof stored.effectsVolume === "number" ? Math.max(0, Math.min(100, stored.effectsVolume)) : 55,
    });
    load(true);
    const fs = () => zoom(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", fs);
    return () => {
      document.removeEventListener("fullscreenchange", fs);
      window.removeEventListener("storage", reconcile);
    };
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
      const avatar = {
        name: p.name,
        cls: p.cls,
        hue: p.hue,
        level: lv(p.xp),
        ...xy(position.current),
        busy: !!off,
      };
      let next = await sync(avatar, command);
      if (poll && dismissed.current) {
        if (next.match?.id === dismissed.current && next.match.battle.winner !== null)
          next = await sync(avatar, { type: "leave", id: dismissed.current });
        dismissed.current = "";
      }
      if (next.match && current.current.offline) {
        fight(null);
        setRoom(null);
        display(false);
        give(null);
      }
      if (next.invite && current.current.offline) return;
      lastSync.current = performance.now();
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
      else if (
        command.type === "leave" &&
        old?.match?.id === command.id &&
        old.match.battle.winner !== null
      ) {
        dismissed.current = command.id;
        update({ ...old, match: null });
        status(false);
        toast("Retour sur la carte. Synchronisation à la reconnexion.");
      } else toast((e as Error).message);
    } finally {
      resumed.current = true;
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
  useEffect(() => {
    if (!invite || !world || connected) return;
    const id = invite.id;
    const timer = window.setTimeout(
      () => {
        update((cur) => (cur?.invite?.id === id ? { ...cur, invite: null } : cur));
        toast("Défi expiré. Connexion interrompue.");
      },
      Math.max(0, invite.deadline - world.now - (performance.now() - lastSync.current)),
    );
    return () => window.clearTimeout(timer);
  }, [invite, world, connected]);
  function venture(id: number) {
    if (!resumed.current) return toast("Vérification du dernier duel…");
    if (invite || match || busy) return;
    const p = latest();
    if (!unlocked(p, id)) return;
    const battle = dungeonBattle(p, id);
    if (p.journal.drink >= 0) assign(spend(p));
    close();
    bookAt(id);
    setRoom({ id, room: p.rooms[id] });
    lastReward.current = "";
    display(false);
    give(null);
    guestLook({ name: battle.units[1].name, cls: battle.units[1].kind, hue: 0 });
    newRound((i) => i + 1);
    fight(battle);
    soundMob(battle.units[1].kind);
  }
  function start(other: Look) {
    if (!resumed.current) return toast("Vérification du dernier duel…");
    if (invite || match || busy) return;
    close();
    guestLook(other);
    soundMob(other.cls);
    const p = latest();
    if (!isHero(other.cls) && p.journal.drink >= 0) assign(spend(p));
    setRoom(null);
    give(null);
    lastReward.current = "";
    display(false);
    newRound((i) => i + 1);
    fight(
      createBattle(
        { name: profile.name, kind: profile.cls, bonus: isHero(other.cls) ? undefined : bonuses(p) },
        { name: other.name, kind: other.cls },
      ),
    );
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
    if (!sameScreen && lastReward.current !== mode) {
      lastReward.current = mode;
      const history = read<string[]>("solvane-results", []);
      const receipt = match ? mode + ":" + match.side : mode;
      const already =
        match && Array.isArray(history) && (history.includes(receipt) || (won && history.includes(mode)));
      if (!already) {
        const encounter: Encounter = match
          ? { type: "pvp" }
          : room
            ? { type: "dungeon", ...room }
            : { type: "wild", kind: b.units[1].kind };
        const p = latest();
        if (encounter.type === "dungeon" && encounter.room !== p.rooms[encounter.id]) {
          toast("Salle déjà validée dans un autre onglet.");
        } else {
          const reward = resolveFight(p, encounter, won);
          assign(reward.profile);
          give(reward);
          if (match)
            write("solvane-results", [receipt, ...(Array.isArray(history) ? history.slice(0, 20) : [])]);
        }
      } else give(null);
    }
    const t = setTimeout(
      () => {
        display(true);
        if (prefs.noise) chime(won || sameScreen ? "win" : "hit");
      },
      prefs.fx ? 940 : 480,
    );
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
      if (e.key.toLowerCase() === "m") open("atlas");
      if (e.key.toLowerCase() === "l") open("journal");
      if (e.key.toLowerCase() === "r") open("stock");
      if (e.key.toLowerCase() === "i") open("bag");
      if (e.key.toLowerCase() === "j") open("dungeons");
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
          {ready && (
            <Glade
              onRegion={visitRegion}
              profile={profile}
              settings={prefs}
              paused={!!panel || !!invite}
              players={connected ? peers : []}
              position={position}
              open={open}
              guide={guide}
              visit={visit}
              savePos={(p) => write(where, p)}
              invite={challenge}
            />
          )}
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
                  {maxHp} / {maxHp}
                </span>
              </div>
              <div className="exp" title={(profile.xp % 100) + " / 100 XP"}>
                <i style={{ width: (profile.xp % 100) + "%" }} />
              </div>
            </div>
          </button>
          <button
            className="bagTrigger circle"
            title="Équipement (I)"
            aria-label="Équipement"
            onClick={() => open("bag")}
          >
            <Backpack />
          </button>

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
            <MusicButton enabled={prefs.music} state={sound} toggle={toggleMusic} track={track} />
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
              damage={stats.damage}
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
          <button
            className="duel explore"
            title="Donjons (J)"
            aria-label="Donjons"
            onClick={() => open("dungeons")}
          >
            <Castle />
            Donjons
          </button>
          <button className="duel" onClick={() => open("duel")}>
            <Swords />
            Défier
          </button>
        </>
      ) : (
        <Arena
          key={match ? mode : round}
          b={b}
          dungeon={stage}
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
      {b && <MusicButton enabled={prefs.music} state={sound} toggle={toggleMusic} track={track} combat />}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {!invite && !b && panel === "journal" && (
        <Journal p={profile} go={travel} close={close} apply={apply} />
      )}
      {!invite && !b && panel === "talk" && (
        <Dialogue p={profile} n={npc} go={travel} close={close} apply={apply} />
      )}
      {!invite && !b && panel === "stock" && (
        <Stock p={profile} bag={() => show("bag")} close={close} apply={apply} />
      )}
      {!invite && !b && panel === "atlas" && (
        <Atlas p={profile} pos={position.current} go={travel} close={close} />
      )}
      {!invite && !b && panel === "bag" && (
        <Bag
          stock={() => open("stock")}
          close={() => (fromCave ? show("dungeons") : close())}
          p={profile}
          wear={wear}
          explore={explore}
        />
      )}
      {!invite && !b && panel === "dungeons" && (
        <Dungeons
          p={profile}
          close={close}
          id={chapter}
          select={bookAt}
          play={venture}
          bag={() => {
            back(true);
            show("bag");
          }}
        />
      )}
      {!invite && !b && (panel === "edit" || panel === "guest") && (
        <Creator
          base={panel === "guest" ? (isHero(second.cls) ? second : guest) : profile}
          guest={panel === "guest"}
          close={close}
          save={(a) => {
            if (panel === "guest") {
              start(a);
              return;
            }
            assign({ ...latest(), name: a.name, cls: a.cls, hue: a.hue }, true);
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
        <Options
          track={track}
          audio={sound}
          prefs={prefs}
          close={close}
          change={configure}
          help={() => open("help")}
        />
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
          title={
            sameScreen
              ? b.units[win].name + " remporte le duel"
              : won
                ? prize?.completed
                  ? "Donjon conquis !"
                  : stage
                    ? "Salle franchie !"
                    : "Victoire !"
                : "Défaite"
          }
          fixed
          close={close}
          style="outcome"
        >
          <Figure k={b.units[win].kind} h={looks[win].hue} />
          <h3>{b.units[win].name}</h3>
          <p>
            {b.log[b.log.length - 1]} · {b.turn} tour{b.turn > 1 ? "s" : ""}
          </p>
          {!sameScreen && won && prize && (
            <strong>
              +{prize.xp} XP · {prize.levelUp ? "Niveau atteint" : "Niveau"} {lv(profile.xp)}
            </strong>
          )}
          {stage && (
            <p className="fine">
              {DUNGEONS[stage.id].name} · {stage.name}
              {!won ? " · Progression conservée" : ""}
            </p>
          )}
          {!stage && !match && !sameScreen && won && prize && (
            <p className="fine">+1 {flora[drop(b.units[1].kind)]} · Provisions</p>
          )}
          {prize && <VictoryLoot prize={prize} wear={wear} profile={profile} />}
          {stage && prize?.completed && stage.id < 2 && prize.profile.clears[stage.id] === 1 && (
            <p className="fine">Débloqué · {DUNGEONS[stage.id + 1].name}</p>
          )}
          <footer>
            {!match && !stage && (
              <button className="secondary" onClick={() => start(second)}>
                Rejouer
              </button>
            )}
            {stage &&
              (prize?.completed ? (
                <button
                  className="primary"
                  onClick={() => {
                    fight(null);
                    setRoom(null);
                    explore(Math.min(2, stage.id + 1));
                  }}
                >
                  Donjons
                </button>
              ) : (
                <button className="primary" onClick={() => venture(stage.id)}>
                  {won ? "Salle suivante" : "Réessayer"}
                </button>
              ))}
            <button
              disabled={busy}
              className={stage ? "secondary" : "primary"}
              onClick={() => {
                if (match) void send({ type: "leave", id: match.id });
                else {
                  if (stage && prize?.completed) bookAt(Math.min(2, stage.id + 1));
                  fight(null);
                  setRoom(null);
                  give(null);
                }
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
