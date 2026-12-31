import type { Mix } from "@/lib/music";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { KINDS, isHero, spellInfo, type Spell } from "@/lib/battle";
import { X } from "lucide-react";
import type { Profile } from "@/lib/adventure";
export type { Profile } from "@/lib/adventure";
export { lv, WILD_XP as reward } from "@/lib/adventure";
export type Look = Pick<Profile, "cls" | "hue" | "name">;
export type Settings = Mix & { tags: boolean; fx: boolean; noise: boolean };
export const people = [
  "Elfe des bois",
  "Humain des cimes",
  "Ondine",
  "Félin de la nuit",
  "Nain des crêtes",
  "Dryade",
  "",
  "",
  "",
  "",
  "Gnomide",
  "Drakéide",
  "Ailée",
];
export const glyphs = [
  [0, 2, 3, 4, 1],
  [5, 6, 8, 9, 12],
  [11, 10, 7, 12, 2],
  [5, 11, 4, 12, 9],
  [8, 6, 7, 9, 5],
  [0, 13, 3, 8, 14],
  [],
  [],
  [],
  [],
  [15, 16, 17, 18, 19],
  [20, 21, 22, 23, 24],
  [25, 26, 27, 28, 29],
];
export const levels = [1, 3, 5, 8];

export const vars = (o: Record<string, string | number>) => o as CSSProperties;
export const img = (k: number) => "/c" + k + ".webp";
// Palette calculée une seule fois par costume. Conserve les tons chair et la valeur des ombres.
const dyed = new Map<string, Promise<string>>();
function dye(k: number, h: number) {
  const key = k + "-" + h;
  if (!dyed.has(key)) {
    const job = new Promise<string>((done) => {
      const sprite = new Image();
      sprite.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = sprite.width;
        canvas.height = sprite.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return done(img(k));
        ctx.drawImage(sprite, 0, 0);
        const bitmap = ctx.getImageData(0, 0, sprite.width, sprite.height),
          d = bitmap.data;
        const hue = [0, 105, 173, 222, 273, 334][Math.round(h / 60) % 6] / 60;
        const x = 1 - Math.abs((hue % 2) - 1);
        const v = [
          [1, x, 0],
          [x, 1, 0],
          [0, 1, x],
          [0, x, 1],
          [x, 0, 1],
          [1, 0, x],
        ][Math.floor(hue)];
        for (let i = 0; i < d.length; i += 4) {
          if (!d[i + 3]) continue;
          const r = d[i],
            g = d[i + 1],
            b = d[i + 2],
            hi = Math.max(r, g, b),
            lo = Math.min(r, g, b),
            sat = hi - lo;
          if (sat < 16 || hi < 44) continue;
          const a =
            (((hi === r ? (g - b) / sat : hi === g ? (b - r) / sat + 2 : (r - g) / sat + 4) + 6) % 6) * 60;
          const cloth = [
            a > 57 && a < 165,
            a > 320 || a < 12,
            a > 155 && a < 266,
            a > 198 && a < 317,
            a > 14 && a < 41 && sat > hi * 0.53,
            a > 300 || a < 5,
            false,
            false,
            false,
            false,
            a > 235 && a < 305,
            a > 324 || a < 14,
            a > 160 && a < 248,
          ][k];
          if (!cloth) continue;
          // Conserver les broderies et les reflets colorés proches du blanc.
          const t = Math.min(1, sat / 60) * 0.93;
          for (let j = 0; j < 3; j++) d[i + j] = d[i + j] * (1 - t) + (lo + sat * v[j]) * t;
        }
        ctx.putImageData(bitmap, 0, 0);
        done(canvas.toDataURL("image/webp", 0.94));
      };
      sprite.onerror = () => done(img(k));
      sprite.src = img(k);
    });
    if (dyed.size >= 36) dyed.delete(dyed.keys().next().value!);
    dyed.set(key, job);
  }
  return dyed.get(key)!;
}
export function Figure({ k, h = 0 }: { k: number; h?: number }) {
  const [costume, set] = useState({ k: -1, h: 0, url: "" });
  useEffect(() => {
    let mounted = true;
    if (h && isHero(k))
      dye(k, h).then((url) => {
        if (mounted) set({ k, h, url });
      });
    return () => {
      mounted = false;
    };
  }, [k, h]);
  return (
    <img
      draggable="false"
      alt=""
      className={"sprite sp" + k}
      src={costume.k === k && costume.h === h ? costume.url : img(k)}
    />
  );
}
export function Face({ k, h = 0 }: { k: number; h?: number }) {
  return (
    <span className={"face face" + k}>
      <Figure k={k} h={h} />
    </span>
  );
}
export function SymbolArt({ k, i }: { k: number; i: number }) {
  return <img alt="" draggable="false" className="glyph" src={"/s" + glyphs[k][i] + ".webp"} />;
}
export function Info({ s }: { s: Spell }) {
  return (
    <>
      <b>{s.name}</b>
      <div className="stats">
        {s.cost} PA <em>◆</em>{" "}
        {s.max
          ? s.min === s.max
            ? s.max === 1
              ? "1 case"
              : s.max + " cases"
            : s.min + " à " + s.max + " cases"
          : "Sur soi"}
        {s.cooldown > 0 && (
          <>
            {" "}
            <em>◆</em> Recharge {s.cooldown} t.
          </>
        )}
      </div>
      <p>{s.desc}</p>
    </>
  );
}
export function Sheet({
  title,
  close,
  children,
  style = "",
  fixed = false,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  style?: string;
  fixed?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={"sheet " + style}
      onCancel={(e) => {
        e.preventDefault();
        if (!fixed) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !fixed) close();
      }}
    >
      <div className="inner">
        <header>
          <h2>{title}</h2>
          {!fixed && (
            <button className="circle close" aria-label="Fermer" onClick={close}>
              <X size={21} />
            </button>
          )}
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Countdown({ deadline, now }: { deadline: number; now: number }) {
  const [seconds, update] = useState(Math.max(0, Math.ceil((deadline - now) / 1000)));
  useEffect(() => {
    const d = Date.now() + deadline - now;
    const step = () => update(Math.max(0, Math.ceil((d - Date.now()) / 1000)));
    step();
    const timer = setInterval(step, 300);
    return () => clearInterval(timer);
  }, [deadline, now]);
  return <span className={seconds <= 10 ? "urgent" : ""}>{seconds} s</span>;
}
export function SpellBar({
  k,
  chosen,
  select,
  cd = [],
  ap = 6,
  blocked = false,
  damage = 0,
}: {
  k: number;
  chosen: number;
  select: (i: number) => void;
  cd?: number[];
  ap?: number;
  blocked?: boolean;
  damage?: number;
}) {
  const [tip, hover] = useState(-1);
  return (
    <div className="spells" onPointerLeave={() => hover(-1)}>
      {KINDS[k].spells.map((s, i) => (
        <button
          type="button"
          className={
            "spell " + (chosen === i ? "on " : "") + (cd[i] || ap < s.cost || blocked ? "dim" : "")
          }
          aria-label={s.name}
          key={i}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") hover(i);
          }}
          onClick={() => {
            hover(-1);
            select(i);
          }}
        >
          <SymbolArt k={k} i={i} />
          <small>{i + 1}</small>
          {!!cd[i] && <strong>{cd[i]}</strong>}
        </button>
      ))}
      {tip >= 0 && KINDS[k].spells[tip] && (
        <aside className="tip">
          <Info s={spellInfo(KINDS[k].spells[tip], damage)} />
        </aside>
      )}
    </div>
  );
}
let audio: AudioContext | undefined;
export function chime(kind: "move" | "cast" | "hit" | "win" | "tap") {
  if (!window.AudioContext) return;
  try {
    const ac = (audio ??= new AudioContext());
    if (ac.state === "suspended") void ac.resume();
    const t = ac.currentTime,
      o = ac.createOscillator(),
      gain = ac.createGain();
    o.type = kind === "hit" ? "triangle" : "sine";
    const a = { move: 340, cast: 280, hit: 170, win: 510, tap: 620 }[kind];
    const duration = { move: 0.11, cast: 0.24, hit: 0.18, win: 0.42, tap: 0.09 }[kind];
    o.frequency.setValueAtTime(a, t);
    o.frequency.exponentialRampToValueAtTime(
      a * (kind === "cast" || kind === "win" ? 2.2 : 0.32),
      t + duration,
    );
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(kind === "hit" ? 0.1 : 0.035, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(gain);
    gain.connect(ac.destination);
    o.start();
    o.stop(t + duration + 0.01);
  } catch {}
}
