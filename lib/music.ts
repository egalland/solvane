export const tracks = [
  { file: "/moulin.mp3", title: "Le Moulin d’Ambre" },
  { file: "/marais.mp3", title: "Le Bal des lentilles d’eau" },
  { file: "/givre.mp3", title: "Les Cloches du col" },
  { file: "/braise.mp3", title: "Sous la cendre" },
  { file: "/combat.mp3", title: "Le Choc des lames" },
] as const;
export const combatTrack = 4;
export const defaultVolume = 50;
export type Mix = { music: boolean; volume: number };
export type Playback = "idle" | "loading" | "playing" | "paused" | "error";

export function readMix(p: Partial<Mix>): Mix {
  const volume =
    typeof p.volume === "number" && Number.isFinite(p.volume)
      ? Math.max(0, Math.min(100, Math.round(p.volume)))
      : defaultVolume;
  return { music: p.music !== false && volume > 0, volume };
}
export function toggleMix<T extends Mix>(p: T) {
  return { ...p, music: !p.music, volume: p.volume || defaultVolume };
}

type Voice = { id: number; source: AudioBufferSourceNode; bus: GainNode; started: number; until?: number };
// Cache de deux boucles décodées pour revenir immédiatement du combat.
// Chaque fondu commence quand la nouvelle piste est vraiment disponible.
export class MusicPlayer {
  private context?: AudioContext;
  private gain?: GainNode;
  private live?: Voice;
  private voices = new Set<Voice>();
  private cache = new Map<number, AudioBuffer>();
  private offsets = new Map<number, number>();
  private request?: AbortController;
  private wanted = 0;
  private visible = true;
  private activated = false;
  private closed = false;
  private failed = false;
  private mix: Mix = { music: false, volume: defaultVolume };
  private publish: (state: Playback) => void;
  constructor(publish: (state: Playback) => void) {
    this.publish = publish;
  }
  update(mix: Mix, id: number) {
    if (id !== this.wanted) {
      this.request?.abort();
      this.request = undefined;
      this.wanted = tracks[id] ? id : 0;
      this.failed = false;
    }
    if (!this.mix.music && mix.music) this.failed = false;
    this.mix = readMix(mix);
    this.refresh();
  }
  interact() {
    this.activated = true;
    if (this.audible && (!this.live || this.context?.state !== "running")) this.refresh();
  }
  show(visible: boolean) {
    this.visible = visible;
    this.refresh();
  }
  private get audible() {
    return !this.closed && this.visible && this.mix.music && this.activated;
  }
  private fail() {
    if (!this.closed) {
      this.failed = true;
      this.publish("error");
    }
  }
  private refresh() {
    if (this.closed) return;
    if (!this.audible) {
      if (this.context) void this.context.suspend().catch(() => {});
      this.publish(this.activated ? "paused" : "idle");
      return;
    }
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.gain = this.context.createGain();
        this.gain.gain.value = 0;
        this.gain.connect(this.context.destination);
      }
      const ctx = this.context;
      if (ctx.state !== "running")
        void ctx.resume().catch(() => {
          if (this.audible) this.fail();
        });
      this.gain!.gain.setTargetAtTime(this.mix.volume / 100, ctx.currentTime, 0.07);
      if (this.failed) {
        this.publish("error");
        return;
      }
      if (this.live?.id === this.wanted) {
        this.publish("playing");
        return;
      }
      const ready = this.cache.get(this.wanted);
      if (ready) this.start(ctx, ready);
      else if (!this.request) void this.load(ctx, this.wanted);
    } catch {
      this.fail();
    }
  }
  private async load(ctx: AudioContext, id: number) {
    const req = (this.request = new AbortController());
    this.publish("loading");
    try {
      const response = await fetch(tracks[id].file, { signal: req.signal });
      if (!response.ok) throw Error();
      const clip = await ctx.decodeAudioData(await response.arrayBuffer());
      if (this.closed || req.signal.aborted) return;
      this.cache.set(id, clip);
      while (this.cache.size > 2) this.cache.delete(this.cache.keys().next().value!);
      if (this.audible) this.start(ctx, clip);
    } catch {
      if (!req.signal.aborted) this.fail();
    } finally {
      if (this.request === req) this.request = undefined;
    }
  }
  private start(ctx: AudioContext, clip: AudioBuffer) {
    const id = this.wanted,
      prev = this.live,
      t = ctx.currentTime;
    this.cache.delete(id);
    this.cache.set(id, clip);
    const dt = !prev?.source ? 0.65 : id === combatTrack ? 0.78 : prev.id === combatTrack ? 1.32 : 2.1;
    const source = ctx.createBufferSource(),
      bus = ctx.createGain();
    const offset = id === combatTrack ? 0 : (this.offsets.get(id) ?? 0) % clip.duration;
    const voice = { id, source, bus, started: t - offset };
    source.loop = true;
    source.buffer = clip;
    source.connect(bus);
    bus.connect(this.gain!);
    bus.gain.setValueAtTime(0, t);
    source.onended = () => {
      this.voices.delete(voice);
      source.disconnect();
      bus.disconnect();
    };
    source.start(t, offset);
    // Figer la valeur courante si le joueur change de direction en plein fondu.
    const tails = [...this.voices].map((v) => {
      const { source, bus } = v;
      const g = bus.gain,
        start = g.value;
      g.cancelScheduledValues(t);
      g.setValueAtTime(start, t);
      // Une nouvelle frontière ne prolonge jamais une boucle déjà en sortie.
      v.until = Math.min(v.until ?? Infinity, t + dt);
      const duration = Math.max(0.001, v.until - t);
      source.stop(t + duration + 0.02);
      return { g, start, duration };
    });
    if (prev) this.offsets.set(prev.id, t - prev.started);
    for (let i = 1; i <= 24; i++) {
      const angle = (Math.PI * i) / 48,
        at = t + (dt * i) / 24;
      bus.gain.linearRampToValueAtTime(Math.sin(angle) * (id === combatTrack ? 0.82 : 1), at);
      for (const { g, start, duration } of tails)
        g.linearRampToValueAtTime(start * Math.cos(angle), t + (duration * i) / 24);
    }
    this.live = voice;
    this.voices.add(voice);
    this.publish("playing");
  }
  dispose() {
    this.closed = true;
    this.request?.abort();
    for (const { source, bus } of this.voices) {
      source.stop();
      source.disconnect();
      bus.disconnect();
    }
    this.voices.clear();
    this.cache.clear();
    this.gain?.disconnect();
    if (this.context) void this.context.close().catch(() => {});
  }
}
