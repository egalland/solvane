import { useLayoutEffect, useRef } from "react";
import { KINDS, path, type Battle, type Pos, type Spell } from "@/lib/battle";
import { soundSpell, soundSteps } from "./effects";
import "./spellfx.css";
import { latestSpell, repertoire } from "@/lib/visuals";

const iso = ({ x, y }: Pos): Pos => ({ x: 450 + 50 * (x - y), y: 27.5 * (1 + x + y) });
const same = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
const facing = (a: Pos, b: Pos) => Math.sign(iso(b).x - iso(a).x);
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, k: number) => a + k * (b - a);
const point = (a: Pos, b: Pos, k: number) => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) });
const length = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.y - b.y);
const arc = (s: Spell, a: Pos, b: Pos) => Math.min(s.arc ? 87 : 22, length(a, b) * (s.arc ? 0.4 : 0.09));

/** Indique le point d'impact initial, avant toute poussée de la cible. */
export function Aim({ from, to, spell }: { from: Pos; to: Pos; spell: Spell }) {
  const a = iso(from),
    b = iso(to);
  const mid = point(a, b, 0.5);
  const d =
    "M" +
    a.x +
    " " +
    (a.y - 36) +
    " Q" +
    mid.x +
    " " +
    (mid.y - 36 - 2 * arc(spell, a, b)) +
    " " +
    b.x +
    " " +
    (b.y - 36);
  return (
    <svg className="spellAim" viewBox="0 0 900 495" fill="none" stroke={spell.color} aria-hidden="true">
      {!same(a, b) && (
        <g opacity={0.88}>
          <path d={d} stroke="#12212f" strokeWidth="5" opacity=".58" />
          <path d={d} strokeWidth="3.5" />
          <path d={d} className="bearing" stroke="white" strokeWidth="2" />
        </g>
      )}
      <g transform={"translate(" + b.x + " " + b.y + ")"}>
        <g className="aimHalo" strokeLinejoin="round">
          <path
            d="M-31 -11L-48 0L-31 11 M31 -11L48 0L31 11 M-15 17L0 25L15 17"
            stroke="#132235"
            strokeWidth="6"
          />
          <path d="M-31 -11L-48 0L-31 11 M31 -11L48 0L31 11 M-15 17L0 25L15 17" strokeWidth="3.5" />
          {spell.target === "empty" && <path d="M-15 0H15M0 -9V9" stroke="white" strokeWidth="3" />}
        </g>
      </g>
    </svg>
  );
}

export type Cue = {
  id: number;
  gains: number[];
  from: Pos;
  to: Pos;
  caster: Pos;
  spell: Spell;
  ms: number;
  type: string;
  kind: number;
  index: number;
  killed: boolean;
};

function at(p: Pos, resting: Pos, lift = 0) {
  const a = iso(p),
    b = iso(resting);
  return { translate: (a.x - b.x) / 9 + "cqw " + (a.y - b.y - lift) / 9 + "cqw" };
}

type Pawn = HTMLDivElement;
function reset(pawn: Pawn) {
  pawn
    .getAnimations()
    .filter((a) => a.id === "step" || a.id === "action")
    .forEach((a) => a.cancel());
  const face = pawn.querySelector(".actorFacing");
  face
    ?.getAnimations()
    .filter((a) => a.id === "orient")
    .forEach((a) => a.cancel());
  pawn.classList.remove("striding", "casting");
}
function pose(pawn: Pawn, name: "striding" | "casting", animation: Animation) {
  pawn.classList.add(name);
  animation.onfinish = () => pawn.classList.remove(name);
}

function stride(pawn: Pawn, from: Pos, stops: Pos[], duration: number) {
  const route = [from, ...stops],
    dest = stops[stops.length - 1];
  const directions = stops.map((p, i) => ({
    transform: "scaleX(" + facing(route[i], p) + ")",
    easing: "steps(1,end)",
  }));
  pawn.style.setProperty("--step-ms", duration / stops.length + "ms");
  pawn.style.setProperty("--facing", String(facing(route[stops.length - 1], dest)));
  pawn
    .querySelector(".actorFacing")
    ?.animate([...directions, directions[directions.length - 1]], { id: "orient", duration });
  const frames = route.map((p) => ({
    ...at(p, dest),
    zIndex: 5 + p.x + p.y,
    easing: "cubic-bezier(.36,.22,.52,.9)",
  }));
  pose(pawn, "striding", pawn.animate(frames, { id: "step", duration }));
}

function gesture(cue: Cue, actor: Pawn, target: Pawn, landing: Pos) {
  const { spell: s, ms, from, to, caster } = cue;
  const dir = facing(from, to) || 1;
  actor.style.setProperty("--impact-ms", ms + "ms");
  if (facing(from, to)) actor.style.setProperty("--facing", String(dir));
  const move = !same(from, caster);
  const blink = s.target === "empty" || s.swap;
  const middle = point(from, caster, 0.5);
  const motion = actor.animate(
    [
      { ...at(from, caster), opacity: 1, offset: 0 },
      { ...at(from, caster, 3), opacity: 1, offset: 0.29 },
      { ...at(middle, caster, move ? 22 : 6), opacity: blink ? 0.06 : 1, offset: 0.67 },
      { ...at(caster, caster), opacity: 1, offset: 1 },
    ],
    { id: "action", duration: ms },
  );
  pose(actor, "casting", motion);
  if (s.target !== "enemy") return;
  const pushed = !same(to, landing);
  const fallback = s.swap ? point(to, landing, 0.5) : to;
  const recoil = point(landing, from, -0.12);
  const kick = pushed
    ? point(to, landing, 0.63)
    : point(landing, recoil, Math.min(1, 13 / (length(iso(recoil), iso(landing)) || 1)));
  const total = ms + 205;
  target.animate(
    [
      { ...at(to, landing), opacity: 1, offset: 0 },
      { ...at(to, landing), opacity: 1, offset: s.swap ? (0.29 * ms) / total : ms / total },
      ...(s.swap ? [{ ...at(fallback, landing), opacity: 0.08, offset: (0.67 * ms) / total }] : []),
      {
        ...at(s.swap ? landing : kick, landing, s.swap ? 0 : 7),
        opacity: 1,
        offset: (ms + (s.swap ? 0 : 72)) / total,
      },
      { ...at(landing, landing), opacity: cue.killed ? 0.2 : 1, offset: 1 },
    ],
    { id: "action", duration: total },
  );
}

/** Rien ne bloque l'action suivante. Les animations sont purement visuelles. */
export function playAction(old: Battle, b: Battle, units: (Pawn | null)[], noise: boolean): Cue | null {
  const i = old.active,
    j = 1 - i;
  const pawn = units[i],
    other = units[j];
  if (!pawn || !other || b.rev <= old.rev) return null;
  const from = old.units[i],
    caster = b.units[i],
    kind = from.kind;
  const reduced =
    !!pawn.closest(".reduced") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gains = b.units.map((u, k) => u.hp - old.units[k].hp);
  const index = latestSpell(old, b);
  if (caster.ap < from.ap && index >= 0) {
    const spell = KINDS[kind].spells[index];
    const enemy = spell.target === "enemy";
    const to = enemy ? old.units[j] : caster;
    const killed = enemy && !b.units[j].hp;
    const ms = reduced
      ? 0
      : Math.round(Math.min(490, 255 + length(iso(from), iso(to)) * 0.62 + (spell.arc ? 62 : 0)));
    const cue = {
      id: b.rev,
      from,
      to,
      caster,
      gains,
      kind,
      index,
      spell,
      ms,
      killed,
      type: repertoire[kind]?.[index] ?? "ember",
    };
    reset(pawn);
    if (enemy) reset(other);
    if (!reduced) gesture(cue, pawn, other, b.units[j]);
    if (noise) soundSpell(kind, index, to.kind, ms, killed);
    return reduced ? null : cue;
  }
  if (
    !same(from, caster) &&
    caster.ap === from.ap &&
    (b.rev === old.rev + 1 || (b.rev === old.rev + 2 && b.active !== i))
  ) {
    const route = path(old, caster);
    if (route.length) {
      reset(pawn);
      const duration = Math.min(660, route.length * 156);
      if (!reduced) stride(pawn, from, route, duration);
      if (noise) soundSteps(route.length, duration, kind);
    }
  }
  if (from.lave && !caster.lave) {
    if (noise) soundSpell(18, 1, kind, reduced ? 0 : 98, !caster.hp);
    if (reduced) return null;
    const spell = KINDS[18].spells[1];
    return {
      id: b.rev,
      from: from.lave,
      to: from.lave,
      caster: from.lave,
      gains,
      kind: 18,
      index: 1,
      spell,
      ms: 98,
      killed: !caster.hp,
      type: "eruption",
    };
  }
  return null;
}

// Les tracés sont créés une seule fois par lancer, jamais à chaque image.
const marks = {
  star: "M0 -10 L2 -2 L8 0 L2 2 L0 10 L-2 2 L-8 0 L-2 -2Z",
  leaf: "M-14 3 Q-8 -13 14 0 Q7 10 -10 5 L7 0Z",
  spike: "M-15 0 L-4 -5 L16 0 L-4 5Z",
  arrow: "M-26 -1 L5 -1 L0 -6 L20 0 L0 6 L5 1 L-26 1 L-32 6 L-36 6 L-30 0 L-36 -6 L-32 -6Z",
  blade: "M-36 29 Q-50 -47 47 -38 Q-29 -32 -36 29Z",
  rock: "M-12 -7 L-4 -13 L9 -9 L14 1 L6 11 L-7 12 L-13 3Z",
  drop: "M-18 0 Q-3 -8 3 -8 A8 8 0 1 1 3 8 Q-3 8 -18 0Z",
  fire: "M-25 -9 Q-11 -7 -12 -14 C-3 -8 15 -14 14 0 Q10 18 -25 6 L-13 4Z",
  tooth: "M-5 -13 L6 -12 Q9 4 -4 16 Q1 1 -5 -13Z",
  guard: "M0 -34 L29 -24 L26 2 Q24 17 0 33 Q-24 17 -26 2 L-29 -24Z",
  plus: "M-3 -9 H3 V-3 H9 V3 H3 V9 H-3 V3 H-9 V-3 H-3Z",
  crack: "M0 0 L11 4 L16 -3 L37 1 L48 -7 L38 5 L19 2 L16 10Z",
  sprig: "M-9 0 C-39 -15 -10 -38 -34 -63 Q-19 -58 -16 -42 L-7 -50 L-14 -34 Q-4 -9 11 0Z",
};
const tau = Math.PI * 2;
export function ImpactFx({ cue }: { cue: Cue }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext("2d");
    if (!canvas || !c) return;
    const w = Math.min(1600, Math.ceil(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1)));
    if (!w) return;
    canvas.width = w;
    canvas.height = Math.round((w * 745) / 900);
    c.scale(w / 900, w / 900);
    c.translate(0, 160);
    c.lineCap = c.lineJoin = "round";
    const ctx = c;
    const glyphs = new Map<string, Path2D>();
    const { type: t, spell, ms, kind, index, killed } = cue;
    const tone = spell.color,
      white = "#fffce7",
      dark = "#251832";
    const a = iso(cue.from),
      b = iso(cue.to),
      home = iso(cue.caster);
    a.y -= 36;
    b.y -= 36;
    home.y -= 36;
    const hi = 1 + (spell.cost - 2) * 0.13 + (killed ? 0.24 : 0);
    const lift = arc(spell, a, b);
    const f = (k: number) => {
      const p = point(a, b, k);
      p.y -= 4 * k * (1 - k) * lift;
      return p;
    };
    function atAngle(center: Pos, r: number, d: number, squash = 1) {
      return { x: center.x + Math.cos(d) * r, y: center.y + Math.sin(d) * r * squash };
    }
    function draw(mark: keyof typeof marks, p: Pos, color: string, scale = 1, angle = 0, border = "") {
      let glyph = glyphs.get(mark);
      if (!glyph) {
        glyph = new Path2D(marks[mark]);
        glyphs.set(mark, glyph);
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      ctx.fillStyle = color;
      ctx.fill(glyph);
      if (border) {
        ctx.strokeStyle = border;
        ctx.lineWidth = 1.6;
        ctx.stroke(glyph);
      }
      ctx.restore();
    }
    function ring(p: Pos, r: number, color: string, width: number, squash = 1, angle = 0, sweep = tau) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * squash, 0, angle, angle + sweep);
      if (width) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
    function glow(p: Pos, r: number) {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, white);
      g.addColorStop(0.24, tone + "b8");
      g.addColorStop(1, tone + "00");
      ctx.fillStyle = g;
      ctx.fillRect(p.x - r, p.y - r, 2 * r, 2 * r);
    }
    function line(points: Pos[], color: string, width: number) {
      ctx.beginPath();
      for (const p of points) ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    function clock(p: Pos, d: number, r: number) {
      ring(p, r, tone, 4);
      ring(p, r - 4, white, 1);
      for (let i = 0; i < 12; i++)
        line(
          [atAngle(p, r - 3, (i * tau) / 12), atAngle(p, r - (i % 3 ? 6 : 10), (i * tau) / 12)],
          white,
          i % 3 ? 1 : 3,
        );
      line([atAngle(p, r * 0.58, d), p, atAngle(p, r * 0.77, d * 3)], white, 3);
      ring(p, 4, tone, 0);
    }
    const hot = ["ember", "flame", "blood", "meteor", "eruption"].includes(t);
    const air = ["tornado", "mist", "wind", "tide", "wings", "gate"].includes(t);
    const plant = ["leaf", "rose", "vine", "bloom"].includes(t);
    const earth = ["stone", "crush", "rift", "eruption"].includes(t);
    const shape =
      t === "arrow" || t === "lance"
        ? "arrow"
        : t === "stone"
          ? "rock"
          : hot
            ? "fire"
            : plant
              ? "leaf"
              : t === "spores" || t === "drain" || kind === 2
                ? "drop"
                : "spike";
    const phase = kind * 0.67 + index * 1.7;
    const start = performance.now();
    const fade = killed ? 520 : 390;
    let frame = 0;
    function render(time: number) {
      const age = Math.max(0, time - start);
      ctx.clearRect(0, -160, 900, 745);
      const q = clamp(age / ms),
        u = clamp((age - ms) / fade);
      const pop = 1 - (1 - u) ** 3;
      const progress = clamp((q - 0.26) / 0.74);
      const p = f(progress);
      const floor = { x: b.x, y: b.y + 36 };
      ctx.globalAlpha = Math.min(1, q * 5) * (1 - u);
      if (q < 1) {
        // Sceau au départ, puis fil tendu ou vol en cloche.
        const palm = point(a, b, Math.min(0.4, 22 / (length(a, b) || 1)));
        glow(palm, (28 + 12 * Math.sin(q * Math.PI)) * hi);
        for (let n = 0; n < 3; n++) ring(palm, 14 + q * 7, tone, 2, 1, q * 3 + (n * tau) / 3, 1.42);
        draw("star", palm, white, 1.4, q * 2);
        if (!same(a, b) && progress > 0) {
          const rope = t === "rope" || t === "web";
          const train = t === "flame" || t === "lance" || t === "gate" || rope;
          const tail = Array.from({ length: 14 }, (_, n) =>
            f(Math.max(0, progress * (train ? n / 13 : 1 - 0.47 * (1 - n / 13)))),
          );
          if (t === "rain") {
            for (let n = -2; n <= 2; n++) {
              const head = { x: b.x + n * 16, y: b.y - (1 - progress) * (130 + 22 * (n % 2)) };
              line([head, { x: head.x + 9, y: head.y - 41 }], tone, 6);
              draw(shape, head, white, 0.68, 1.8);
            }
          } else {
            const angle = Math.atan2(p.y - tail[11].y, p.x - tail[11].x);
            line(tail, tone + "66", t === "flame" ? 33 : 15);
            line(tail, tone, rope ? 9 : 6);
            line(tail, white, 2);
            if (rope) for (let n = 1; n < 14; n += 2) ring(tail[n], 5, white, 1.5);
            if (air) for (let n = 0; n < 3; n++) ring(p, 12 + n * 6, white, 2, 0.77, q * 5 + n, 2.4);
            glow(p, 29 * hi);
            draw(shape, p, tone, hi, t === "stone" ? q * 8 : angle, white);
            draw(shape, p, white, hi * 0.5, angle);
            if (hot || t === "spores" || plant)
              for (let n = 0; n < 9; n++)
                draw(
                  shape,
                  atAngle(tail[n], 8 + n, q * 4 + n * 2.4),
                  n % 2 ? white : tone,
                  0.32,
                  angle + n,
                );
          }
        }
      } else {
        const r = (15 + pop * 37) * hi;
        ctx.globalAlpha = 1 - u;
        ring(floor, r, tone, 4 * (1 - u), 0.43);
        ring(floor, r * 0.84, white, 1.2, 0.43);
        glow(b, (61 - 35 * u) * hi);
        if (t === "cross" || t === "cut" || t === "rush") {
          draw("blade", b, tone, hi, phase + pop * 1.8, white);
          if (t !== "cut") draw("blade", b, white, hi * 0.9, phase - pop * 1.8);
        }
        if (t === "fang") {
          for (let n = 0; n < 6; n++) {
            const angle = (n * tau) / 6;
            draw("tooth", atAngle(b, 37 - pop * 21, angle), white, 1, angle + Math.PI / 2, tone);
          }
        }
        if (t === "hour" || t === "midnight" || t === "rewind" || kind === 10)
          clock(b, (t === "rewind" ? -1 : 1) * pop * tau, 24 + pop * 14);
        if (spell.shield || spell.power || t === "heal") {
          const center = home;
          if (spell.shield) draw("guard", center, tone + "74", 0.8 + pop * 0.44, 0, white);
          for (let n = 0; n < 8; n++)
            draw(
              t === "heal" ? "plus" : "star",
              atAngle(center, 21 + pop * 23, (n * tau) / 8 + pop),
              white,
              0.8,
            );
        }
        if (t === "web" || t === "frost" || t === "crystal") {
          for (let n = 0; n < 8; n++) {
            const angle = (n * tau) / 8;
            line([b, atAngle(b, r, angle)], white, 2);
            if (t === "web")
              for (let k = 1; k <= 3; k++)
                line([atAngle(b, (r * k) / 3, angle), atAngle(b, (r * k) / 3, angle + tau / 8)], tone, 2);
            else draw("spike", atAngle(b, r * 0.78, angle), tone, 1, angle, white);
          }
        }
        if (earth)
          for (let n = 0; n < 6; n++)
            draw(
              "crack",
              floor,
              t === "eruption" ? white : dark,
              0.44 + pop * 0.86,
              (n * tau) / 6 + phase,
              tone,
            );
        if (air || t === "drain") {
          for (let n = 0; n < 4; n++) {
            const center = { x: b.x, y: floor.y - 9 - n * 15 - pop * 13 };
            ring(center, 18 + pop * 21 + n * 3, n % 2 ? white : tone, 4, 0.37, pop * 6 + n, 4.2);
          }
          if (spell.swap || spell.target === "empty") ring(a, r, tone, 3, 0.94, pop * 4, 5.4);
        }
        if (plant) {
          for (let n = -1; n <= 1; n++) draw("sprig", floor, tone, 0.52 + pop * 0.61, n * 0.64, white);
          if (t === "rose" || t === "bloom")
            for (let n = 0; n < 7; n++)
              draw("leaf", atAngle(b, 20, (n * tau) / 7 + pop), tone, 1.3, (n * tau) / 7 + pop, white);
        }
        if (t === "rope" && u < 0.55) line([a, point(b, a, u * 1.8)], tone, 5);
        if (spell.heal && !same(a, b)) {
          for (let n = 0; n < 4; n++) {
            const k = clamp(pop * 1.25 - n * 0.09),
              drop = point(b, home, k);
            drop.y -= Math.sin(k * Math.PI) * 42;
            draw("plus", drop, "#a1ffd2", 0.8);
          }
        }
        // Éclats balistiques, avec gravité pour la pierre et ascendance pour les braises.
        const count = killed ? 28 : 15;
        for (let n = 0; n < count; n++) {
          const angle = n * 2.4 + phase;
          const distance = pop * (30 + ((n * 37) % 57)) * hi;
          const spark = atAngle(b, distance, angle, 0.77);
          spark.y += earth ? 52 * u * u : hot || t === "spores" ? -51 * u : 8 * u * u;
          const color = n % 3 ? tone : white;
          if (t === "spores") ring(spark, (3 + (n % 6)) * (1 - u), color, 2);
          else
            draw(
              earth ? "rock" : plant ? "leaf" : hot ? "fire" : n % 3 ? "spike" : "star",
              spark,
              color,
              (0.33 + (n % 4) * 0.12) * (1 - u),
              hot ? -1.57 : angle + u * (earth ? 4 : 0),
            );
        }
        draw("star", b, white, (1 - pop) * 3.2 * hi, phase);
      }
      if (u < 1) frame = requestAnimationFrame(render);
      else {
        canvas!.width = 1;
        canvas!.height = 1;
      }
    }
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [cue]);
  return <canvas className="spellCanvas" aria-hidden="true" ref={ref} />;
}
