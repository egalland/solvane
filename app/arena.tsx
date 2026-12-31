import { useEffect, useRef, useState } from "react";
import {
  KINDS,
  spellInfo,
  moves,
  targets,
  path,
  range,
  type Fighter,
  type Battle,
  type Pos,
  type Action,
} from "@/lib/battle";
import { Countdown, SpellBar, Info, Face, Figure, vars, chime, type Look } from "./art";
import { Flag, Shield, ScrollText, Footprints, Zap, Hourglass, Heart } from "lucide-react";
const points = Array.from({ length: 81 }, (_, i) => ({ x: i % 9, y: Math.floor(i / 9) }));
const coords = (p: Pos) => [450 + 50 * (p.x - p.y), 27.5 * (1 + p.x + p.y)];
const place = (p: Pos) => ({ left: coords(p)[0] / 9 + "%", top: coords(p)[1] / 4.95 + "%" });
const eq = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
const tile = "0,-27.5 50,0 0,27.5 -50,0";
function Status({ actor, a, right, on }: { actor: Fighter; a: Look; right: boolean; on: boolean }) {
  return (
    <div className={"fighter plate " + (right ? "right " : "") + (on ? "lit" : "")}>
      <Face k={actor.kind} h={a.hue} />
      <div className="lines">
        <b>{actor.name}</b>
        <div className="health">
          <i style={{ width: (actor.hp / actor.maxHp) * 100 + "%" }} />
          <span>
            <Heart size={12} fill="currentColor" />
            {actor.hp} / {actor.maxHp}
          </span>
        </div>
        <div className="conditions">
          {!!actor.spores && <span> Spores · {actor.spores} PV/PA</span>}
          {!!actor.givre && <span>Givre · {actor.givre}</span>}
          {actor.lave && <span className="molten">Lave · −{actor.lave.damage} PV</span>}
          {!!actor.damage && <span title="Dégâts supplémentaires par frappe">+{actor.damage} DGT</span>}
          {actor.shield > 0 && (
            <span>
              <Shield size={14} />
              {actor.shield}
            </span>
          )}
          {actor.power > 0 && <span>+{actor.power} ATQ</span>}
          {actor.slow > 0 && <span>−{actor.slow} PM</span>}
        </div>
      </div>
    </div>
  );
}
type Props = {
  b: Battle;
  dungeon?: { id: number; room: number; name: string };
  side: number;
  local: boolean;
  looks: Look[];
  send: (a: Action) => void;
  open: (id: string) => void;
  paused: boolean;
  pending: boolean;
  deadline?: number;
  now: number;
  noise: boolean;
  toast: (msg: string) => void;
};
type Effect = { id: number; from: Pos; dest: Pos; color: string; gains: number[]; spell: string };
export function Arena({
  b,
  dungeon,
  side,
  local,
  looks,
  send,
  open,
  paused,
  pending,
  deadline,
  now,
  noise,
  toast,
}: Props) {
  const [chosen, pick] = useState(-1),
    [hover, enter] = useState<Pos | null>(null);
  const [effect, setEffect] = useState<Effect | null>(null);
  const last = useRef(b),
    active = b.units[b.active],
    self = b.units[side],
    program = KINDS[self.kind],
    s = program.spells[chosen];
  const units = useRef<Array<HTMLDivElement | null>>([]);
  const lava = b.units[0].lave;
  const can = b.winner === null && side === b.active && !pending;
  const legal = can ? (s ? targets(b, chosen) : moves(b)) : [];
  const reach = s && can ? range(b, chosen) : [];
  const route = hover && !s && can ? path(b, hover) : [];
  const cost = route.length;
  function select(i: number) {
    if (!can) return;
    if (chosen === i) {
      pick(-1);
      return;
    }
    if (self.cd[i]) {
      toast("Recharge en cours · " + self.cd[i] + " t.");
      return;
    }
    if (program.spells[i].cost > self.ap) {
      toast("Pas assez de points d’action.");
      return;
    }
    pick(i);
  }
  function submit(a: Action) {
    pick(-1);
    enter(null);
    send(a);
  }
  function click(p: Pos) {
    if (!can) return;
    if (!legal.some((q) => eq(p, q))) {
      if (s)
        toast(
          s.target === "self"
            ? "Cible ton personnage."
            : s.target === "empty"
              ? "Choisis une case bleue libre."
              : "Hors de portée ou ligne de vue bloquée.",
        );
      else if (b.units.some((u) => eq(p, u))) toast("Sélectionne un sort avant de viser.");
      else toast("Choisis une case verte accessible.");
      return;
    }
    submit(s ? { type: "cast", spell: chosen, x: p.x, y: p.y } : { type: "move", x: p.x, y: p.y });
  }
  useEffect(() => {
    if (!can || paused) return;
    function key(e: KeyboardEvent) {
      if (e.repeat) return;
      if (e.key === "Escape") pick(-1);
      if (e.code === "Space") {
        e.preventDefault();
        submit({ type: "end" });
      }
      if (/^Digit[1-5]$/.test(e.code)) select(+e.code.slice(-1) - 1);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    const old = last.current;
    if (old.rev === b.rev) return;
    last.current = b;
    pick(-1);
    const from = old.units[old.active],
      now = b.units[old.active];
    const cast = KINDS[from.kind].spells.find((x) =>
      b.log[b.log.length - (b.winner === null ? 1 : 2)]?.startsWith(from.name + " lance " + x.name),
    );
    if (now.ap === from.ap && !eq(from, now) && b.rev === old.rev + 1) {
      const stops = path(old, now);
      const pawn = units.current[old.active];
      if (pawn && stops.length > 0 && !pawn.closest(".reduced")) {
        pawn.animate([from, ...stops].map(place), {
          duration: Math.min(450, stops.length * 125),
          easing: "ease-in-out",
        });
      }
    }
    if (now.ap < from.ap && cast) {
      const dest = b.units[cast.target === "enemy" ? 1 - old.active : old.active];
      setEffect({
        id: b.rev,
        from,
        dest,
        color: cast.color,
        spell: cast.name,
        gains: b.units.map((u, i) => u.hp - old.units[i].hp),
      });
      if (noise) chime(old.active === side ? "cast" : "hit");
    } else if (!eq(from, now) && noise) chime("move");
  }, [b, noise, side]);
  const msg = s
    ? !legal.length
      ? "Hors de portée · reclique sur le sort pour te déplacer"
      : s.target === "self"
        ? "Cible ton personnage"
        : s.target === "enemy"
          ? "Vise l’adversaire en surbrillance"
          : "Choisis une case bleue"
    : !can
      ? ""
      : cost
        ? "Déplacement · " + cost + " PM"
        : self.ap < 2
          ? "Termine ton tour pour récupérer tes PA."
          : "Cases vertes pour avancer · Sélectionne un sort pour viser";
  return (
    <section
      className={"arena " + (dungeon ? "underground cave" + dungeon.id : "")}
      onContextMenu={(e) => {
        e.preventDefault();
        pick(-1);
      }}
    >
      <div
        className="landscape"
        style={
          dungeon
            ? { backgroundImage: "url(/d" + dungeon.id + ".webp)" }
            : b.units[1].kind >= 16
              ? { backgroundImage: "url(/d" + (b.units[1].kind - 16) + ".webp)", backgroundSize: "cover" }
              : undefined
        }
      />
      <div className="battleTint" />
      <Status actor={b.units[0]} a={looks[0]} right={false} on={b.active === 0} />
      <Status actor={b.units[1]} a={looks[1]} right on={b.active === 1} />
      <div className="turnbanner plate">
        {dungeon && (
          <span className="roomName">
            {dungeon.room + 1}/3 · {dungeon.name}
          </span>
        )}
        <small>
          Tour {b.turn}
          {deadline && (
            <>
              {" "}
              · <Countdown deadline={deadline} now={now} />
            </>
          )}
        </small>
        <b>{local ? active.name : side === b.active ? "À toi de jouer" : active.name + " joue"}</b>
      </div>
      <div className="board">
        <svg className="grid" viewBox="0 0 900 495" aria-label="Plateau de combat">
          <defs>
            <clipPath id="turf">
              <polygon points="450,0 900,247.5 450,495 0,247.5" />
            </clipPath>
            <linearGradient id="edge">
              <stop stopColor="#89703b" />
              <stop offset=".5" stopColor="#ae8344" />
              <stop offset=".501" stopColor="#554531" />
              <stop offset="1" stopColor="#514b37" />
            </linearGradient>
            <radialGradient id="sun">
              <stop stopColor="#fff4b1" stopOpacity=".16" />
              <stop offset=".68" stopColor="#718245" stopOpacity=".04" />
              <stop offset="1" stopColor="#1c5745" stopOpacity=".42" />
            </radialGradient>
            <g id="rock">
              <ellipse cy="6" cx="4" rx="33" ry="15" fill="#192520" opacity=".45" />
              <image
                href="/boulder.webp"
                x="-30"
                y="-35"
                width="60"
                height="51"
                preserveAspectRatio="none"
              />
            </g>
          </defs>
          <path
            d="M450 0 900 248 900 266 450 514 0 266 0 248Z"
            fill="url(#edge)"
            stroke="#362f28"
            strokeWidth="2"
          />
          <path d="M0 253L450 500.5L900 253" fill="none" stroke="#596b32" strokeWidth="8" />
          <g clipPath="url(#turf)" pointerEvents="none">
            <image
              className="stoneFloor"
              href="/grass.webp"
              width="900"
              height="495"
              preserveAspectRatio="xMidYMid slice"
            />
            <rect width="900" height="495" fill="url(#sun)" />
          </g>
          {points.map((p, i) => {
            const hot = lava && Math.abs(lava.x - p.x) + Math.abs(lava.y - p.y) <= 1;
            const [x, y] = coords(p),
              ok = legal.some((q) => eq(q, p)),
              wall = b.blocks.some((q) => eq(q, p)),
              focus = hover && eq(hover, p),
              area = reach.some((q) => eq(q, p)),
              way = route.some((q) => eq(q, p)),
              fighter = b.units.findIndex((u) => eq(u, p));
            const fill = wall
              ? "#5c6948"
              : ok && focus
                ? "#ffe9a1"
                : way
                  ? "#e4f881"
                  : ok
                    ? s
                      ? s.target === "enemy"
                        ? "#ff7850"
                        : "#64dcff"
                      : "#36b951"
                    : area
                      ? "#228fcd"
                      : fighter >= 0
                        ? fighter === 0
                          ? "#62bccc"
                          : "#e88965"
                        : (p.x + p.y) % 2
                          ? "#233b35"
                          : "#caad6c";
            return (
              <g
                transform={"translate(" + x + " " + y + ")"}
                key={i}
                className={"cell " + (ok ? "legal" : "")}
                onPointerEnter={() => enter(p)}
                onPointerLeave={() => enter(null)}
                onClick={() => click(p)}
              >
                <polygon
                  points={tile}
                  fill={fill}
                  fillOpacity={ok ? 0.79 : wall ? 0.5 : area ? 0.73 : 0.28}
                  stroke={focus && ok ? "white" : ok ? "#e7ffcf" : "#f9efc8"}
                  strokeOpacity={ok ? 1 : 0.72}
                  strokeWidth={ok ? 1.8 : 1.2}
                />
                {hot && (
                  <polygon
                    className="eruption"
                    points={tile}
                    fill="#fb491aac"
                    pointerEvents="none"
                    stroke="#ffd98b"
                    strokeWidth={3}
                  />
                )}
                {wall && <use className="terrainRock" href="#rock" pointerEvents="none" />}
                {way && !focus && <circle r="4" fill="#5f8129" />}
              </g>
            );
          })}
        </svg>
        {b.units.map((u, i) => (
          <div
            ref={(el) => {
              units.current[i] = el;
            }}
            className={
              "piece " +
              (i ? "red " : "") +
              (u.hp === 0 ? "fallen " : "") +
              (legal.some((q) => eq(q, u)) ? "targeted" : "")
            }
            key={i}
            style={{ ...place(u), zIndex: 5 + u.x + u.y }}
          >
            <div className="disc" />
            <button
              className={"combatant " + (s && legal.some((p) => eq(u, p)) ? "aim" : "")}
              onClick={() => click(u)}
              aria-label={"Cibler " + u.name}
            >
              <Figure k={u.kind} h={looks[i].hue} />
              <span className="life">
                <i style={{ width: (u.hp / u.maxHp) * 100 + "%" }} />
              </span>
            </button>
            {effect && effect.gains[i] !== 0 && (
              <strong key={effect.id} className={"damage " + (effect.gains[i] > 0 ? "heal" : "")}>
                {effect.gains[i] > 0 ? "+" : ""}
                {effect.gains[i]}
              </strong>
            )}
          </div>
        ))}
        {effect && (
          <div className="magic" style={vars({ "--spell": effect.color })} key={effect.id}>
            <i
              className="orb"
              style={{
                ...place(effect.dest),
                ...vars({
                  "--srcX": (coords(effect.from)[0] - coords(effect.dest)[0]) / 9 + "cqw",
                  "--srcY": (coords(effect.from)[1] - coords(effect.dest)[1]) / 9 + "cqw",
                }),
              }}
            />
            <i className="splash" style={place(effect.dest)} />
          </div>
        )}
      </div>
      <div className="battle-actions">
        <button
          className="circle"
          title="Journal du combat"
          aria-label="Journal du combat"
          onClick={() => open("log")}
        >
          <ScrollText />
        </button>
        <button className="circle" aria-label="Abandonner" title="Abandonner" onClick={() => open("quit")}>
          <Flag />
        </button>
      </div>
      <div className="bottomfight">
        <div role="status" className="log">
          {b.log[b.log.length - 1]}
        </div>
        <div className="combatbar plate">
          <div className="points">
            <span title="Points d’action">
              <Zap fill="currentColor" size={16} /> {self.ap} PA
            </span>
            <span title="Points de mouvement">
              <Footprints size={17} /> {self.mp} PM
            </span>
          </div>
          <SpellBar
            k={self.kind}
            damage={self.damage ?? 0}
            chosen={chosen}
            cd={self.cd}
            ap={self.ap}
            blocked={!can}
            select={select}
          />
          <button className="primary pass" onClick={() => submit({ type: "end" })} disabled={!can}>
            {can ? (
              "Fin du tour"
            ) : (
              <>
                <Hourglass size={17} /> Attente
              </>
            )}
          </button>
        </div>
        <span className="battlehint">
          {lava && can && !s
            ? "Lave · quitte les cases rouges avant la fin du tour"
            : msg || "Tour de " + active.name}
        </span>
        {s && (
          <div className="chosen" onClick={() => pick(-1)}>
            <Info s={spellInfo(s, self.damage ?? 0)} />
          </div>
        )}
      </div>
    </section>
  );
}
