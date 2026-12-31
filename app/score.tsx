import { useEffect, useRef, useState } from "react";
import { Music2, VolumeX } from "lucide-react";
import type { Settings } from "./art";
import { configureEffects, closeEffects, showEffects, unlockEffects } from "./effects";
import { MusicPlayer, tracks, type Playback } from "@/lib/music";

export function useScore(prefs: Settings, track: number, ready: boolean) {
  const [state, publish] = useState<Playback>("idle");
  const player = useRef<MusicPlayer | null>(null);
  useEffect(() => {
    if (!ready) return;
    const p = new MusicPlayer(publish);
    player.current = p;
    function input() {
      p.interact();
      unlockEffects();
    }
    function visible() {
      p.show(!document.hidden);
      showEffects(!document.hidden);
    }
    function hide() {
      p.show(false);
      showEffects(false);
    }
    visible();
    window.addEventListener("pointerdown", input, true);
    window.addEventListener("keydown", input, true);
    window.addEventListener("click", input, true);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", visible);
    return () => {
      window.removeEventListener("pointerdown", input, true);
      window.removeEventListener("keydown", input, true);
      window.removeEventListener("click", input, true);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", visible);
      p.dispose();
      closeEffects();
      player.current = null;
    };
  }, [ready]);
  useEffect(() => {
    player.current?.update({ music: prefs.music, volume: prefs.volume }, track);
  }, [ready, prefs.music, prefs.volume, track]);
  useEffect(() => {
    if (ready) configureEffects(prefs.noise, prefs.effectsVolume);
  }, [prefs.noise, prefs.effectsVolume, ready]);
  return state;
}
export function MusicButton({
  enabled,
  state,
  toggle,
  combat = false,
  track,
}: {
  enabled: boolean;
  state: Playback;
  toggle: () => void;
  combat?: boolean;
  track: number;
}) {
  const label = enabled ? "Couper la musique" : "Activer la musique";
  return (
    <button
      className={"circle melody " + (combat ? "fightTune" : "sound")}
      title={label + " · " + tracks[track].title}
      data-track={track}
      aria-label={label}
      aria-pressed={enabled}
      data-playback={state}
      onClick={toggle}
    >
      {enabled ? <Music2 /> : <VolumeX />}
    </button>
  );
}
