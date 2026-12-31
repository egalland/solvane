import { clips, type Cue } from "@/lib/samples";
import { gestures, spells, voices } from "@/lib/soundset";
let ctx: AudioContext | undefined,
  bus: GainNode | undefined,
  bank: AudioBuffer | undefined,
  loading: AbortController | undefined;
let enabled = false,
  volume = 0.55,
  visible = true;
let generation = 0,
  failed = false;
const pending = new Set<AudioBufferSourceNode>();
export function configureEffects(on: boolean, level: number) {
  if (on && !enabled) failed = false;
  enabled = on;
  volume = Math.max(0, Math.min(1, level / 100));
  if (ctx && bus) bus.gain.setTargetAtTime(on && visible ? volume : 0, ctx.currentTime, 0.015);
  if (!on) clearQueue();
}
function clearQueue() {
  generation++;
  for (const s of pending) s.stop();
  pending.clear();
}
export function showEffects(value: boolean) {
  visible = value;
  if (!visible) {
    clearQueue();
    void ctx?.suspend().catch(() => {});
  } else if (enabled && ctx) {
    bus!.gain.value = volume;
    void ctx.resume().catch(() => {});
  }
}
export function unlockEffects() {
  if (!enabled || !visible || !window.AudioContext || document.hidden) return;
  try {
    if (!ctx) {
      const ac = (ctx = new AudioContext()),
        comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 9;
      comp.ratio.value = 5;
      comp.attack.value = 0.002;
      comp.release.value = 0.15;
      bus = ac.createGain();
      bus.gain.value = volume;
      bus.connect(comp);
      comp.connect(ac.destination);
    }
    const ac = ctx;
    if (ac.state !== "running") void ac.resume().catch(() => {});
    if (!bank && !loading && !failed) {
      const controller = (loading = new AbortController());
      fetch("/foley.mp3", { signal: controller.signal })
        .then((r) => {
          if (!r.ok) throw Error();
          return r.arrayBuffer();
        })
        .then((b) => ac.decodeAudioData(b))
        .then((data) => {
          if (ctx === ac) {
            bank = data;
            for (const f of queue.splice(0)) f();
          }
        })
        .catch(() => {
          if (ctx === ac) {
            failed = true;
            queue.length = 0;
          }
        })
        .finally(() => {
          if (controller === loading) loading = undefined;
        });
    }
  } catch {
    failed = true;
  }
}
const queue: Array<() => void> = [];
export function closeEffects() {
  clearQueue();
  queue.length = 0;
  loading?.abort();
  loading = undefined;
  void ctx?.close().catch(() => {});
  ctx = undefined;
  bus = undefined;
  bank = undefined;
  failed = false;
}
function play(name: Cue, gain: number, rate = 1, delay = 0, max = 2, filter = 16000) {
  if (!enabled || !visible || !volume || document.hidden) return;
  if (!ctx || ctx.state !== "running") unlockEffects();
  if (!ctx || !bus) return;
  const ac = ctx;
  if (!bank) {
    const before = generation,
      time = performance.now();
    if (loading && queue.length < 10)
      queue.push(() => {
        const elapsed = (performance.now() - time) / 1000;
        if (generation === before && elapsed < delay + 0.4)
          play(name, gain, rate, Math.max(0, delay - elapsed), max, filter);
      });
    return;
  }
  if (pending.size > 28) return;
  const [start, len] = clips[name],
    t = ac.currentTime + delay,
    d = Math.min(len / rate, max),
    s = ac.createBufferSource(),
    g = ac.createGain();
  s.buffer = bank;
  s.playbackRate.value = rate;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.004);
  g.gain.setValueAtTime(gain, t + d * 0.65);
  g.gain.linearRampToValueAtTime(0, t + d);
  s.connect(g);
  if (filter < 16000) {
    const f = ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = filter;
    g.connect(f);
    f.connect(bus);
  } else g.connect(bus);
  pending.add(s);
  s.onended = () => {
    pending.delete(s);
    s.disconnect();
    g.disconnect();
  };
  s.start(t, start, Math.min(len, d * rate));
}
export function chime(kind: "tap" | "win" | "hit") {
  if (kind === "tap") play("tick", 0.17, 1.22);
  if (kind === "hit") play("thump", 0.46, 0.82);
  if (kind === "win") {
    play("glass", 0.25, 0.84);
    play("spark", 0.17, 1.11, 0.07);
  }
}
export function soundEmote(id: number) {
  if (!gestures[id]) return;
  play(gestures[id], 0.33, [1.15, 1, 1.18, 1.48, 1.06, 1][id], 0, id === 3 ? 0.55 : 1.2);
  if (id === 5) play("spark", 0.16, 1.26, 0.14, 0.56);
}
export function soundMob(kind: number, mode: "start" | "hit" | "end" = "start", delay = 0) {
  const v = voices[kind];
  if (!v) return;
  const [name, pitch] = v;
  play(
    name,
    mode === "hit" ? 0.24 : 0.36,
    pitch * (mode === "end" ? 0.73 : mode === "hit" ? 1.24 : 1),
    delay,
    mode === "hit" ? 0.33 : 1.28,
  );
  if (kind === 9 || kind === 18) play("stone", 0.27, 0.72, delay + 0.04, 0.44);
  if (kind === 17) play("glass", 0.15, 0.85, delay + 0.08, 0.45);
}
export function soundSpell(kind: number, index: number, target: number, impactMs: number, killed: boolean) {
  const pair = spells[kind]?.[index];
  if (!pair) return;
  const t = impactMs / 1000,
    pitch =
      [
        1, 1.06, 0.92, 1.17, 0.73, 1.15, 0.97, 1.3, 0.86, 0.72, 1.18, 0.88, 1.24, 0.82, 1.11, 0.68, 1.09,
        0.92, 0.78,
      ][kind] *
      (1.09 - index * 0.065);
  const wet = kind === 2 || kind === 13;
  if (voices[kind]) soundMob(kind, "hit");
  play(pair[0], 0.25, pitch, 0, t + 0.09, wet ? 2400 : 12500);
  play(pair[1], 0.34, pitch * 0.97, t, 0.63, wet ? 3900 : 14000);
  if (wet) for (let i = 0; i < 4; i++) play("pip", 0.16, 0.33 + i * 0.1, t + 0.048 * i, 0.085, 1800);
  if (kind === 10) play("tick", 0.21, 0.86, t + 0.105);
  if (kind === 11 || kind === 15 || kind === 18) play("crack", 0.18, 0.63, t + 0.028, 0.59);
  if (kind !== target) {
    play("thump", 0.27, index === 4 ? 0.72 : 1.1, t, 0.31);
    soundMob(target, killed ? "end" : "hit", t + 0.052);
  }
}
let foot = false;
export function soundFoot(region: number, delay = 0, heavy = false) {
  foot = !foot;
  const pitch = (heavy ? 0.78 : 1) * (foot ? 1.08 : 0.96) * (0.97 + Math.random() * 0.06);
  play(foot ? "step" : "boot", heavy ? 0.29 : 0.16, pitch, delay, 0.21);
  if (region !== 0)
    play(
      region === 1 ? "crack" : foot ? "gravel" : "stones",
      0.087,
      pitch * (region === 2 ? 1.29 : 0.84),
      delay,
      0.18,
      region === 1 ? 1500 : 6700,
    );
}
export function soundSteps(count: number, durationMs: number, kind: number) {
  for (let i = 0; i < count; i++)
    soundFoot(0, ((i + 0.2) * durationMs) / 1000 / count, !!voices[kind] || kind === 4);
}
