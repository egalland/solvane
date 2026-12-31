import { useEffect, useId, useRef, useState } from "react";
import { Smile } from "lucide-react";
import { queueEmote, takeEmote, type Player } from "@/lib/online";
import { soundEmote } from "./effects";
import "./emotes.css";

const names = ["Salut", "Rire", "Bravo", "Colère", "Surprise", "Cœur"];
const duration = 2400;
type Reaction = { id: number; nonce: string; end: number };
type Reactions = Record<string, Reaction>;

export function useEmotes(players: Player[], paused: boolean) {
  const [reactions, set] = useState<Reactions>({});
  const serial = useRef(0);
  useEffect(() => {
    const fresh: Reactions = {};
    for (const player of players) {
      const event = takeEmote(player);
      if (!event || paused || document.hidden) continue;
      fresh[player.id] = { id: event.id, nonce: event.nonce, end: Date.now() + duration };
      soundEmote(event.id);
    }
    if (Object.keys(fresh).length) set((old) => ({ ...old, ...fresh }));
  }, [players, paused]);
  useEffect(() => {
    const end = Math.min(...Object.values(reactions).map((e) => e.end));
    if (!Number.isFinite(end)) return;
    const timer = window.setTimeout(
      () => {
        const now = Date.now();
        set((old) => Object.fromEntries(Object.entries(old).filter(([, e]) => e.end > now)));
      },
      Math.max(0, end - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [reactions]);
  function react(id: number) {
    const self = { id, nonce: String(++serial.current), end: Date.now() + duration };
    set((old) => ({ ...old, self }));
    soundEmote(id);
    queueEmote(id);
  }
  return { reactions, react };
}

// Petits pictogrammes vectoriels pour une silhouette identique sur tous les appareils.
function Palm() {
  return (
    <path
      fill="#ffce69"
      d="M12 37 4 25Q2 19 8 21L13 26V9Q16 4 19 9V20 5Q22 1 25 5V19 8Q28 4 31 8V21 13Q34 10 36 14V30C36 46 20 48 12 37Z"
    />
  );
}
function Glyph({ id }: { id: number }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      fill="none"
      stroke="#572e25"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {id === 0 ? (
        <g transform="rotate(-18 24 24) translate(3 0)">
          <Palm />
          <path d="M13 26Q21 27 21 34" />
          <path d="M39 7Q44 10 44 17M4 13Q3 7 9 4" stroke="#fff1aa" />
        </g>
      ) : id === 2 ? (
        <>
          <g transform="translate(39 13) rotate(24) scale(-.71 .75)">
            <Palm />
          </g>
          <g transform="translate(-2 11) rotate(-17 24 22) scale(.8 .78)">
            <Palm />
          </g>
          <path d="M26 8 27 3M32 10 36 6M37 15 43 14" stroke="#fff5a8" strokeWidth="3.5" />
        </>
      ) : id === 5 ? (
        <>
          <path
            d="M24 43C19 39 3 28 3 16 3 4 18 2 24 13 30 2 45 4 45 16 45 28 29 39 24 43Z"
            fill="#ff617a"
          />
          <path d="M10 17Q10 12 15 12" stroke="#fff0d9" strokeWidth="4" />
        </>
      ) : (
        <>
          <circle cx="24" cy="24" r="20" fill={id === 3 ? "#ff8653" : "#ffd260"} />
          <path d="M10 19Q12 11 20 10" stroke="#fff2b6" strokeWidth="3.5" />
          {id === 1 ? (
            <>
              <path d="M11 21 20 18 14 14M37 21 28 18 34 14" />
              <path d="M12 26Q24 29 36 26C35 44 13 44 12 26Z" fill="#7e3030" />
              <path d="M19 36Q24 33 29 36" stroke="#ff9b89" />
              <path
                d="M8 22Q-3 27 5 31 10 32 8 22M40 22Q51 27 43 31 38 32 40 22"
                fill="#75deff"
                stroke="#278eae"
                strokeWidth="1.5"
              />
            </>
          ) : (
            <>
              <path d="M16 21V24M32 21V24" strokeWidth="5" />
              {id === 3 ? (
                <path d="M11 15 20 20M37 15 28 20M17 35Q24 27 31 35" strokeWidth="3.5" />
              ) : (
                <>
                  <path d="M11 16Q15 11 19 14M37 16Q33 11 29 14" />
                  <ellipse cx="24" cy="33" rx="4" ry="5" fill="#713636" />
                </>
              )}
            </>
          )}
        </>
      )}
    </svg>
  );
}

export function EmoteBubble({ event, name }: { event?: Reaction; name: string }) {
  if (!event) return null;
  return (
    <span
      key={event.nonce}
      className={"emoteBubble mood" + event.id}
      role="img"
      aria-label={name + " · " + names[event.id]}
    >
      <Glyph id={event.id} />
    </span>
  );
}

export function EmoteButton({ paused, react }: { paused: boolean; react: (id: number) => void }) {
  const [open, show] = useState(false);
  const menu = useId();
  const bar = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  function close() {
    show(false);
    trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (paused) {
      show(false);
      return;
    }
    if (open)
      bar.current?.querySelector<HTMLButtonElement>(".emoteMenu button")?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      if (e.target instanceof HTMLElement && e.target.closest("input,textarea,select,[contenteditable]"))
        return;
      if (e.key.toLowerCase() === "e") {
        e.preventDefault();
        if (open) close();
        else show(true);
      } else if (open && e.key === "Escape") close();
    };
    const outside = (e: Event) => {
      if (open && !bar.current?.contains(e.target as Node)) show(false);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", outside);
    window.addEventListener("focusin", outside);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("focusin", outside);
    };
  }, [paused, open]);
  return (
    <div className="emoteBar" ref={bar}>
      <button
        className="circle"
        aria-label="Émotes"
        aria-keyshortcuts="E"
        title="Émotes (E)"
        aria-expanded={open}
        aria-controls={open ? menu : undefined}
        ref={trigger}
        disabled={paused}
        onClick={() => show(!open)}
      >
        <Smile aria-hidden="true" />
      </button>
      {open && !paused && (
        <div className="emoteMenu plate" id={menu} role="group" aria-label="Choisir une émote">
          {names.map((name, id) => (
            <button
              key={id}
              onClick={() => {
                react(id);
                close();
              }}
            >
              <Glyph id={id} />
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
