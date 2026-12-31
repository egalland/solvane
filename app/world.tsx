import { memo, useEffect, useRef, useState } from "react";
import {
  Crown,
  Navigation,
  Castle,
  Flower2,
  Gem,
  Flame,
  ScrollText,
  Map as MapIcon,
  Footprints,
  FlaskConical,
} from "lucide-react";
import { KINDS, type Pos } from "@/lib/battle";
import type { Player } from "@/lib/online";
import { DUNGEONS } from "@/lib/adventure";
import {
  beasts,
  critters,
  folk,
  portals,
  harvest,
  names,
  flora,
  home,
  dist,
  land,
  trail,
  zones,
  zone,
  objective,
  current,
  ready,
  quests,
  bottles,
  type Spot,
} from "@/lib/vale";
import { Figure, Sheet, vars, type Settings, type Profile } from "./art";
import { soundFoot } from "./effects";
import { EmoteButton, EmoteBubble, useEmotes } from "./emotes";
export const origin = home;
export const nodes = [Flower2, Gem, Flame];
export const ranks = [1, 3, 5, 8, 4, 8, 12];
const inside = (a: number, b: number, x: number) => Math.max(a, Math.min(x, b));
const at = (p: Pos) => ({ left: p.x / 12 + "%", top: p.y / 8 + "%" });
export const facing = (p: Spot) =>
  p.type === "node"
    ? flora[Math.floor(p.i / 3)]
    : p.type === "folk"
      ? names[p.i]
      : p.type === "gate"
        ? DUNGEONS[p.i].name
        : KINDS[beasts[p.i]].name;
const Weather = memo(function Weather({ region }: { region: number }) {
  return (
    <div className={"drift winds" + region}>
      {Array.from({ length: 28 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 37) % 100) + "%",
            animationDelay: -i * 0.91 + "s",
            animationDuration: 6 + (i % 7) + "s",
          }}
        />
      ))}
    </div>
  );
});

export type Guide = React.MutableRefObject<((to: Spot | Pos) => void) | null>;
type Props = {
  onRegion: (id: number) => void;
  profile: Profile;
  settings: Settings;
  paused: boolean;
  players: Player[];
  position: React.MutableRefObject<Pos>;
  open: (id: string) => void;
  visit: (s: Spot) => void;
  invite: (p: Player) => void;
  guide: Guide;
  savePos: (p: Pos) => void;
};
function iconOf(t: Spot) {
  if (t.type === "node") return nodes[Math.floor(t.i / 3)];
  return t.type === "gate" ? Castle : ScrollText;
}
export function Glade({
  onRegion,
  profile,
  settings,
  paused,
  players,
  position,
  open,
  invite,
  guide,
  visit,
  savePos,
}: Props) {
  const [size, resize] = useState([1366, 768]),
    [loc, set] = useState(position.current),
    [face, turn] = useState(false),
    [walking, step] = useState(false),
    [fast, run] = useState(false);
  const [goal, mark] = useState<Pos | null>(null);
  const { reactions, react } = useEmotes(players, paused);
  const path = useRef<Pos[]>([]),
    target = useRef<Spot | null>(null),
    keys = useRef(new Set<string>());
  const ref = useRef({ visit, savePos });
  ref.current = { visit, savePos };
  const w = Math.max(size[0] * 2.33, Math.min(size[0] * 3.94, size[1] * 3.35)),
    h = (w * 2) / 3,
    scale = w / 1200;
  const region = zone(loc),
    offsetX = inside(0, w - size[0], loc.x * scale - size[0] * 0.5),
    offsetY = inside(0, h - size[1], loc.y * scale - size[1] * 0.54);
  useEffect(() => {
    const timer = window.setTimeout(() => onRegion(region), 230);
    return () => clearTimeout(timer);
  }, [region, onRegion]);
  const mapPt = (x: number, y: number) => ({ x: (x + offsetX) / scale, y: (y + offsetY) / scale });
  const j = profile.journal,
    track = j.track,
    task = objective(profile, track);
  function go(dest: Pos | Spot) {
    const s = "type" in dest ? dest : null;
    path.current = trail(position.current, dest);
    target.current = s;
    mark(path.current.at(-1) ?? null);
  }
  guide.current = go;
  useEffect(() => {
    const fit = () => resize([innerWidth, innerHeight]);
    fit();
    window.addEventListener("resize", fit);
    const persist = () => ref.current.savePos(position.current);
    window.addEventListener("pagehide", persist);
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("pagehide", persist);
      persist();
    };
  }, [position]);
  useEffect(() => {
    if (paused) {
      keys.current.clear();
      path.current = [];
      target.current = null;
      mark(null);
      step(false);
      ref.current.savePos(position.current);
      return;
    }
    let last = performance.now(),
      frame = 0,
      moving = false,
      lastPersist = 0,
      lastFoot = -999;
    const stop = () => keys.current.clear();
    const down = (e: KeyboardEvent) => {
      const s = e.key.toLowerCase();
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (
        [
          "arrowleft",
          "arrowright",
          "arrowup",
          "arrowdown",
          "z",
          "q",
          "s",
          "d",
          "w",
          "a",
          "escape",
        ].includes(s)
      ) {
        e.preventDefault();
        path.current = [];
        target.current = null;
        mark(null);
        keys.current.add(s);
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    function loop(time: number) {
      frame = requestAnimationFrame(loop);
      const dt = inside(0, 55, time - last);
      last = time;
      const k = keys.current,
        prev = position.current,
        goal = path.current[0],
        spot = target.current;
      const held = (...letters: string[]) => +letters.some((x) => k.has(x));
      let dx = held("d", "arrowright") - held("q", "a", "arrowleft"),
        dy = held("s", "arrowdown") - held("z", "w", "arrowup");
      if (!goal && !dx && !dy) {
        if (moving) {
          step(false);
          moving = false;
          ref.current.savePos(prev);
        }
        return;
      }
      const speed = dt * (goal && dist(prev, goal) > 180 ? 0.265 : 0.153);
      if (goal) {
        dx = goal.x - prev.x;
        dy = goal.y - prev.y;
        if (
          path.current.length === 1 &&
          spot &&
          dist(prev, spot) < (spot.type === "node" ? 30 : Math.max(66, 102 / scale))
        ) {
          target.current = null;
          path.current = [];
          mark(null);
          step(false);
          moving = false;
          ref.current.savePos(prev);
          ref.current.visit(spot);
          return;
        }
        if (Math.hypot(dx, dy) <= speed) {
          path.current.shift();
          if (!path.current.length) mark(null);
          position.current = { x: goal.x, y: goal.y };
          set(position.current);
          return;
        }
      }
      const delta = speed / (Math.hypot(dx, dy) || 1);
      const next = { x: prev.x + delta * dx, y: prev.y + delta * dy };
      if (!land(next)) {
        if (land({ x: next.x, y: prev.y })) next.y = prev.y;
        else if (land({ y: next.y, x: prev.x })) next.x = prev.x;
        else {
          path.current = [];
          mark(null);
          step(false);
          moving = false;
          return;
        }
      }
      if (Math.abs(dx) > 0.01) turn(dx < 0);
      if (next.x === prev.x && next.y === prev.y) {
        if (moving) {
          step(false);
          moving = false;
        }
        return;
      }
      const brisk = !!goal && dist(prev, goal) > 180;
      if (!moving) step(true);
      run(brisk);
      if (time - lastFoot >= (brisk ? 155 : 216)) {
        soundFoot(zone(next));
        lastFoot = time;
      }
      moving = true;
      position.current = next;
      set(next);
      if (time - lastPersist > 850) {
        lastPersist = time;
        ref.current.savePos(next);
      }
    }
    frame = requestAnimationFrame(loop);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", stop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", stop);
    };
  }, [paused, position, scale]);
  const shown = [...folk, ...critters, ...portals, ...harvest.filter((p) => !j.found.includes(p.i))];
  const occupied: Pos[] = [loc, ...shown];
  const visible = players.map((p) => {
    const a = { x: p.x * 1200, y: p.y * 800 };
    let v = a;
    for (let r = 1; r < 22 && occupied.some((o) => dist(o, v) < 44); r++) {
      const x = a.x + Math.cos(r * 2.4) * (48 + 3 * r),
        y = a.y + Math.sin(r * 2.4) * (40 + 3 * r);
      if (land({ x, y })) v = { x, y };
    }
    occupied.push(v);
    return { ...p, ...v };
  });
  const selected = target.current ?? task.target;
  const grip = useRef<Pos | null>(null);
  return (
    <>
      <div
        className="ground valley"
        style={{ width: w, height: h, transform: "translate3d(" + -offsetX + "px," + -offsetY + "px,0)" }}
        onPointerDown={(e) => {
          if (!(e.target as HTMLElement).closest("button")) grip.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerCancel={() => (grip.current = null)}
        onPointerUp={(e) => {
          const a = grip.current;
          grip.current = null;
          if (a && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 14) go(mapPt(e.clientX, e.clientY));
        }}
      >
        <div className="valArt" />
        <div className="frost" />
        <div className="season" />
        {goal && (
          <>
            <svg viewBox="0 0 1200 800" className="thread">
              <polyline points={[loc, ...path.current].map((p) => p.x + "," + p.y).join(" ")} />
            </svg>
            <span className="mark" style={at(goal)} />
          </>
        )}
        {shown.map((p) => {
          const { type, i } = p,
            name = facing(p),
            npc = type === "folk",
            beast = type === "beast",
            Icon = iconOf(p);
          const id = npc ? current(profile, i) : 0,
            hand = npc && j.missions[id] === 1 && ready(profile, id);
          const style = { ...at(p), zIndex: Math.round(p.y / 8), ...vars({ "--delay": -i * 1.35 + "s" }) };
          return npc || beast ? (
            <button
              key={type + i}
              style={style}
              className={"pawn wild " + (npc ? "citizen" : "beast" + i)}
              aria-label={(npc ? "Parler à " : "Affronter ") + name}
              onClick={() => go(p)}
            >
              <span className="shade" />
              <span className="feet" />
              <span className="model">
                <Figure k={npc ? 19 + i : beasts[i]} />
              </span>
              <span className={"tag " + (!settings.tags && !npc ? "hide" : "")}>
                <b>{name}</b>
                {npc ? (
                  <em className={hand ? "hand" : ""}>
                    {j.missions[id] === 2 ? "✓" : hand ? "?" : j.missions[id] === 1 ? "…" : "!"}
                  </em>
                ) : (
                  <small>Niv. {ranks[i]}</small>
                )}
              </span>
            </button>
          ) : (
            <button
              key={type + i}
              style={style}
              title={name}
              onClick={() => go(p)}
              aria-label={(type === "node" ? "Cueillir " : "Entrer dans ") + name}
              className={
                "gemspot " + type + " tint" + Math.floor(i / 3) + (p === selected ? " chosen" : "")
              }
            >
              <Icon />
              {type === "gate" && <b>{name}</b>}
            </button>
          );
        })}
        {visible.map((p) => (
          <button
            key={p.id}
            className="pawn peer"
            onTransitionRun={(e) => {
              if (e.target !== e.currentTarget) return;
              const node = e.currentTarget;
              node.classList.add("walking");
              if (e.propertyName === "left") {
                const current = parseFloat(getComputedStyle(node).left);
                node.classList.toggle("flipped", current > p.x * scale);
              }
            }}
            onTransitionEnd={(e) => {
              if (e.target === e.currentTarget) e.currentTarget.classList.remove("walking");
            }}
            style={{ ...at(p), zIndex: 1 + Math.round(p.y / 8) }}
            onClick={() => invite(p)}
          >
            <span className="shade" />
            <span className="feet" />
            <span className="model">
              <Figure motion k={p.cls} h={p.hue} />
            </span>
            <span className="tag">
              {p.name}
              <small>{p.busy ? "Occupé" : "Niv. " + p.level}</small>
            </span>
            <EmoteBubble event={reactions[p.id]} name={p.name} />
          </button>
        ))}
        <div
          className={
            "pawn hero " + (walking ? (fast ? "walking brisk " : "walking ") : "") + (face ? "flipped" : "")
          }
          style={{
            ...at(loc),
            ...vars({ "--dust": ["#f8eab9", "#9ee8d0", "#f3feff", "#ffac55"][region] }),
            zIndex: Math.round(loc.y / 8),
          }}
        >
          <span className="shade" />
          <span className="aura" />
          <span className="feet" />
          <span className="model">
            <Figure motion k={profile.cls} h={profile.hue} />
          </span>
          <span className="tag">
            <Crown size={15} fill="currentColor" />
            {profile.name}
          </span>
          <EmoteBubble event={reactions.self} name={profile.name} />
        </div>
      </div>
      {settings.fx && <Weather region={region} key={region} />}
      <div className="vignette" />
      <button
        className="place region"
        aria-label="Carte du Val"
        onClick={() => open("atlas")}
        title="Carte du Val (M)"
      >
        <span key={region}>{zones[region]}</span>
        <i />
      </button>
      <div className="roadbook">
        <button
          className="journalBtn"
          aria-label="Journal de quêtes"
          onClick={() => open("journal")}
          title="Journal de quêtes (L)"
        >
          <ScrollText />
          <span>
            <b>{task.done ? "Le Val apaisé" : quests[track].title}</b>
            <small>{task.label}</small>
          </span>
        </button>
        {!task.done && (
          <button
            className="follow"
            title="Rejoindre l’objectif"
            aria-label="Rejoindre l’objectif"
            onClick={() => go(task.target)}
          >
            <Footprints />
          </button>
        )}
      </div>
      {j.drink >= 0 && (
        <button className="potBadge" onClick={() => open("stock")}>
          <FlaskConical size={17} />
          {bottles[j.drink]}
        </button>
      )}
      <button
        className="radar compass"
        title="Clique pour te déplacer"
        aria-label="Mini-carte · se déplacer"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          go({ x: ((e.clientX - r.left) / r.width) * 1200, y: ((e.clientY - r.top) / r.height) * 800 });
        }}
      >
        <span className="mini" />
        <span className="north">N</span>
        {critters.map((p, i) => (
          <i key={i} style={at(p)} />
        ))}
        {folk.map((p, i) => (
          <i key={i} className="friend" style={at(p)} />
        ))}
        {visible.map((p) => (
          <i style={at(p)} key={p.id} className="blue" />
        ))}
        <Navigation
          style={{ ...at(loc), transform: "translate(-50%,-50%) rotate(" + (face ? -106 : 10) + "deg)" }}
          fill="#fff9cd"
          size={18}
          stroke="#402818"
          strokeWidth={2.2}
        />
        <strong>
          {Math.round(loc.x / 10)}, {Math.round(loc.y / 10)}
        </strong>
      </button>
      <button className="openAtlas circle" aria-label="Ouvrir la carte" onClick={() => open("atlas")}>
        <MapIcon />
      </button>
      <EmoteButton paused={paused} react={react} />
    </>
  );
}
export function Atlas({
  p,
  pos,
  close,
  go,
}: {
  p: Profile;
  pos: Pos;
  close: () => void;
  go: (s: Spot | Pos) => void;
}) {
  const [dest, pick] = useState<Spot | Pos>(objective(p, p.journal.track).target);
  const label = "type" in dest ? facing(dest) : "Point libre";
  return (
    <Sheet title="Carte du Val" close={close} style="cartography">
      <div
        className="atlas"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const point = trail(pos, {
            x: ((e.clientX - r.left) / r.width) * 1200,
            y: ((e.clientY - r.top) / r.height) * 800,
          }).at(-1);
          if (point) pick(point);
        }}
      >
        <svg viewBox="0 0 1200 800" className="thread">
          <polyline points={[pos, ...trail(pos, dest)].map((a) => a.x + "," + a.y).join(" ")} />
        </svg>
        {[...folk, ...portals, ...critters, ...harvest.filter((a) => !p.journal.found.includes(a.i))].map(
          (s) => {
            const Icon = iconOf(s);
            return (
              <button
                key={s.type + s.i}
                aria-label={facing(s)}
                title={facing(s)}
                aria-pressed={s === dest}
                style={at(s)}
                className={"pin " + s.type}
                onClick={(e) => {
                  e.stopPropagation();
                  pick(s);
                }}
              >
                {s.type === "beast" ? (
                  <Figure k={beasts[s.i]} />
                ) : s.type === "folk" ? (
                  <Figure k={s.i + 19} />
                ) : (
                  <Icon />
                )}
              </button>
            );
          },
        )}
        <span style={at(pos)} className="here">
          <Navigation fill="white" />
        </span>
        {!("type" in dest) && <span className="mark" style={at(dest)} />}
      </div>
      <div className="legend">
        <span>Habitants</span>
        <span>Monstres</span>
        <span>Donjons</span>
        <span>Ressources</span>
      </div>
      <footer>
        <div>
          <h3>{label}</h3>
          <small>
            {zones[zone(dest)]} · {Math.ceil(dist(pos, dest) / 10)} pas
          </small>
        </div>
        <button className="primary" onClick={() => go(dest)}>
          <Footprints />
          S’y rendre
        </button>
      </footer>
    </Sheet>
  );
}
