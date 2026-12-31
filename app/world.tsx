import { memo, useEffect, useRef, useState } from "react";
import { KINDS, type Pos } from "@/lib/battle";
import type { Player } from "@/lib/online";
import { Figure, levels, vars, chime, type Settings, type Profile } from "./art";
import { Crown, Navigation } from "lucide-react";
const creatures = [
  { x: 0.294, y: 0.657 },
  { x: 0.366, y: 0.375 },
  { x: 0.717, y: 0.692 },
  { x: 0.658, y: 0.388 },
];
const clamp = (a: number, b: number, x: number) => Math.max(a, Math.min(b, x));
const at = (p: Pos) => ({ left: p.x * 100 + "%", top: p.y * 100 + "%" });
export const origin = { x: 0.49, y: 0.544 };
function walkable(x: number, y: number): Pos {
  if (x < 0.18 && y > 0.385 && y < 0.555)
    return { x: Math.max(0.052, x), y: clamp(0.431, 0.473, y) + Math.max(0, 0.15 - x) * 0.28 };
  return {
    x: clamp(0.191, 0.861, x),
    y: clamp(x > 0.76 ? 0.352 : 0.261, 0.839 - 0.58 * Math.max(0, x - 0.72), y),
  };
}
const Fireflies = memo(function Fireflies() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let frame = 0,
      tick = -100;
    const c = canvas.current!,
      g = c.getContext("2d")!;
    const dot = (x: number, y: number, r: number, light: string) => {
      const sh = g.createRadialGradient(x, y, 0, x, y, r);
      sh.addColorStop(0, light);
      sh.addColorStop(1, "transparent");
      g.fillStyle = sh;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    };
    function draw(time: number) {
      frame = requestAnimationFrame(draw);
      if (time - tick < 32 || document.hidden) return;
      tick = time;
      const t = time * 0.001;
      g.clearRect(0, 0, 1672, 941);
      g.globalCompositeOperation = "lighter";
      const mobile = c.clientWidth / c.clientHeight <= 0.8;
      g.globalAlpha = 0.27 + 0.1 * Math.sin(t * 2);
      dot(375, mobile ? 162 : 122, 107, "#41faff");
      dot(1269, 175, 54, "#ffb32f");
      dot(1532, 198, 66, "#ffab25");
      for (let i = 0; i < 60; i++) {
        const a = 1 + i * 930.42 + t * 0.37,
          b = (i * 37.24 + t * 11) % 895;
        const x = 45 + ((i * 113.17) % 1500) + 26 * Math.sin(a),
          y = 930 - b;
        g.globalAlpha = 0.5 * Math.pow(Math.sin(a * 1.6), 4);
        dot(x, y, 8, "#ffbd50");
        g.fillStyle = "#fffdba";
        g.beginPath();
        g.arc(x, y, 1.3 + (i % 6) / 5, 0, 6.29);
        g.fill();
      }
      for (let i = 0; i < 29; i++) {
        const p = i * 53.92 + t * 1.92,
          l = i % 3,
          x = (mobile ? [18, 10, 5] : [61, 30, 34])[l] + ((i * 81.3) % 73) + Math.sin(p) * 3,
          y = [280, 531, 623][l] + ((i * 157.2) % 89);
        g.globalAlpha = Math.pow(Math.abs(Math.cos(p)), 8) * 0.83;
        dot(x, y, 9, "#94ecff");
        g.fillStyle = "#fff";
        g.fillRect(x - 5, y, 10, 1.7);
        g.fillRect(x, y - 2, 1.3, 5);
      }
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <>
      <div className="rays" />
      <canvas ref={canvas} width="1672" height="941" className="fireflies" />
    </>
  );
});
type Props = {
  profile: Profile;
  settings: Settings;
  paused: boolean;
  players: Player[];
  position: React.MutableRefObject<Pos>;
  open: (id: string) => void;
  choose: (k: number) => void;
  invite: (p: Player) => void;
};
export function Glade({ profile, settings, paused, players, position, open, choose, invite }: Props) {
  const ground = useRef<HTMLDivElement>(null);
  const [size, resize] = useState([1366, 768]);
  const [loc, set] = useState(position.current),
    [goal, to] = useState<Pos | null>(null),
    [face, turn] = useState(false);
  const [walking, step] = useState(false);
  const keys = useRef(new Set<string>());
  const [pan, scroll] = useState<number | null>(null);
  // En cas d’arrivée simultanée, décaler les silhouettes sans changer les coordonnées partagées.
  const portrait = size[0] <= size[1] * 0.8;
  const w = portrait ? size[0] : Math.max(size[0], size[1] * 1.12),
    h = Math.max(size[1], size[0] / 2.17);
  const occupied = [loc, ...creatures];
  const visible = players.map((player) => {
    let p: Pos = player;
    for (
      let j = 0;
      j < 20 &&
      occupied.some(
        (q) =>
          Math.abs(p.x - q.x) * w < Math.min(122, w * 0.11 + 45) &&
          Math.abs(p.y - q.y) * h < Math.min(138, h * 0.136),
      );
      j++
    ) {
      const a = 2.4 * j,
        r = 1 + Math.floor(j / 6) * 0.6;
      p = walkable(
        player.x + Math.cos(a) * r * (portrait ? 0.28 : 0.12),
        player.y + Math.sin(a) * r * 0.18,
      );
    }
    occupied.push(p);
    return { ...player, ...p };
  });
  const grip = useRef<{ x: number; y: number; p: number } | null>(null);
  const ox = clamp(0, w - size[0], pan ?? loc.x * w - size[0] / 2);
  const oy = clamp(0, h - size[1], loc.y * h - size[1] * 0.54);
  function go(x: number, y: number) {
    scroll(null);
    to(walkable(x, y));
    if (settings.noise) chime("move");
  }
  useEffect(() => {
    const fit = () => {
      resize([window.innerWidth, window.innerHeight]);
      scroll(null);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        !paused &&
        ["arrowleft", "arrowup", "arrowright", "arrowdown", "z", "q", "s", "d", "w", "a"].includes(
          e.key.toLowerCase(),
        )
      ) {
        e.preventDefault();
        keys.current.add(e.key.toLowerCase());
        scroll(null);
        to(null);
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const stop = () => keys.current.clear();
    if (paused) {
      stop();
      to(null);
      step(false);
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", stop);
    };
  }, [paused]);
  useEffect(() => {
    if (paused) return;
    let frame = 0,
      last = performance.now(),
      moving = false;
    const loop = (t: number) => {
      frame = requestAnimationFrame(loop);
      const dt = clamp(0, 45, t - last);
      last = t;
      const k = keys.current,
        prev = position.current;
      const held = (...keys: string[]) => Number(keys.some((x) => k.has(x)));
      let dx = held("d", "arrowright") - held("q", "a", "arrowleft"),
        dy = held("s", "arrowdown") - held("z", "w", "arrowup");
      if (!goal && !dx && !dy) {
        if (moving) {
          step(false);
          moving = false;
        }
        return;
      }
      const speed = dt * 0.00024 * Math.max(w, h * 1.1);
      if (goal) {
        const target =
          (goal.x < 0.18 && prev.x > 0.194) || (prev.x < 0.18 && goal.x >= 0.18)
            ? { x: 0.19, y: 0.456 }
            : goal;
        dx = (target.x - prev.x) * w;
        dy = (target.y - prev.y) * h;
        if (target === goal && Math.hypot(dx, dy) <= speed) {
          to(null);
          step(false);
          moving = false;
          position.current = goal;
          set(goal);
          return;
        }
      }
      const f = Math.min(goal ? 1 : Infinity, speed / (Math.hypot(dx, dy) || 1));
      const next = walkable(prev.x + (dx * f) / w, prev.y + (dy * f) / h);
      if (goal && next.x === prev.x && next.y === prev.y && dt > 0) {
        to(null);
        step(false);
        return;
      }
      if (Math.abs(dx) > 0.01) turn(dx < 0);
      if (!moving) step(true);
      moving = true;
      position.current = next;
      set(next);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [goal, w, h, paused, position]);
  return (
    <>
      <div
        className="ground"
        ref={ground}
        style={{ width: w, height: h, transform: "translate3d(" + -ox + "px," + -oy + "px,0)" }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          grip.current = { x: e.clientX, y: e.clientY, p: ox };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = grip.current;
          if (d && w > size[0] && Math.abs(e.clientX - d.x) > 6)
            scroll(clamp(0, w - size[0], d.p + d.x - e.clientX));
        }}
        onPointerCancel={() => (grip.current = null)}
        onPointerUp={(e) => {
          const d = grip.current;
          grip.current = null;
          if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10)
            go((e.clientX + ox) / w, (e.clientY + oy) / h);
        }}
      >
        <div className="landscape" />
        {settings.fx && <Fireflies />}
        <button
          className="landmark arch"
          title="Portail des donjons"
          aria-label="Portail des donjons"
          onClick={() => open("dungeons")}
        />
        <button
          className="landmark lodge"
          title="Maison des héros"
          aria-label="Maison des héros"
          onClick={() => open("edit")}
        />
        {goal && <span className="mark" style={at(goal)} />}
        {creatures.map((p, i) => (
          <button
            key={i}
            style={
              { ...at(p), zIndex: Math.round(p.y * 100), "--delay": -i * 1.46 + "s" } as React.CSSProperties
            }
            className={"pawn wild beast" + i}
            onClick={() => choose(i + 6)}
            aria-label={"Affronter " + KINDS[i + 6].name}
          >
            <span className="shade" />
            <span className="feet" />
            <span className="model">
              <Figure k={i + 6} />
            </span>
            <span className={"tag " + (!settings.tags ? "hide" : "")}>
              <b>{KINDS[i + 6].name}</b>
              <small>Niv. {levels[i]}</small>
            </span>
          </button>
        ))}
        {visible.map((p) => (
          <button
            key={p.id}
            className="pawn peer"
            style={{ ...at(p), zIndex: Math.round(p.y * 100) + 1 }}
            onClick={() => invite(p)}
          >
            <span className="shade" />
            <span className="feet" />
            <span className="model">
              <Figure k={p.cls} h={p.hue} />
            </span>
            <span className="tag">
              {p.name}
              <small>{p.busy ? "Occupé" : "Niv. " + p.level}</small>
            </span>
          </button>
        ))}
        <div
          className={"pawn hero " + (walking ? "walking " : "") + (face ? "flipped" : "")}
          style={{ ...at(loc), zIndex: Math.round(loc.y * 100) }}
        >
          <span className="shade" />
          <span className="aura" />
          <span className="feet" />
          <span className="model">
            <Figure k={profile.cls} h={profile.hue} />
          </span>
          <span className="tag">
            <Crown size={15} strokeWidth={2.2} fill="currentColor" />
            {profile.name}
          </span>
        </div>
      </div>
      <div className="vignette" />
      <button
        className="radar"
        aria-label="Mini-carte · se déplacer"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          go((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
        }}
      >
        <span className="mini" />
        <span className="north">N</span>
        {creatures.map((p, i) => (
          <i style={at(p)} key={i} />
        ))}
        {visible.map((p) => (
          <i style={at(p)} key={p.id} className="blue" />
        ))}
        <Navigation
          style={{ ...at(loc), transform: "translate(-50%,-50%) rotate(" + (face ? -106 : 10) + "deg)" }}
          fill="#fff9cd"
          size={17}
          stroke="#402818"
          strokeWidth={2.2}
        />
        <strong>
          {Math.round((loc.x - 0.49) * 48)}, {Math.round((loc.y - 0.54) * 30)}
        </strong>
      </button>
    </>
  );
}
