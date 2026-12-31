export const soundtrack = "/moulin.mp3";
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

// Une seule horloge audio pour toute la partie. Suspendre cette horloge préserve
// la position de lecture pendant les changements d’onglet et les pauses.
export class MusicPlayer {
  private context?: AudioContext;
  private gain?: GainNode;
  private source?: AudioBufferSourceNode;
  private request?: AbortController;
  private visible = true;
  private activated = false;
  private closed = false;
  private failed = false;
  private mix: Mix = { music: false, volume: defaultVolume };
  private combat = false;
  private publish: (state: Playback) => void;
  constructor(publish: (state: Playback) => void) {
    this.publish = publish;
  }
  update(mix: Mix, combat: boolean) {
    if (!this.mix.music && mix.music) this.failed = false;
    this.mix = readMix(mix);
    this.combat = combat;
    this.refresh();
  }
  interact() {
    this.activated = true;
    if (this.audible && (!this.source || this.context?.state !== "running")) this.refresh();
  }
  show(visible: boolean) {
    this.visible = visible;
    this.refresh();
  }
  private get audible() {
    return !this.closed && this.visible && this.mix.music && this.activated;
  }
  private fail() {
    if (this.closed) return;
    this.failed = true;
    this.publish("error");
    if (this.context?.state === "running") void this.context.suspend().catch(() => {});
  }
  private refresh() {
    if (this.closed) return;
    if (!this.audible) {
      const ctx = this.context;
      if (ctx) void ctx.suspend().catch(() => {});
      this.publish(this.activated ? "paused" : "idle");
      return;
    }
    if (this.failed) {
      this.publish("error");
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
      if (!this.source) {
        if (!this.request) void this.load(ctx);
        return;
      }
      const level = (this.mix.volume / 100) * (this.combat ? 0.48 : 1);
      this.gain!.gain.setTargetAtTime(level, ctx.currentTime, 0.12);
      this.publish("playing");
    } catch {
      this.fail();
    }
  }
  private async load(ctx: AudioContext) {
    this.publish("loading");
    this.request = new AbortController();
    try {
      const response = await fetch(soundtrack, { signal: this.request.signal });
      if (!response.ok) throw Error();
      const clip = await ctx.decodeAudioData(await response.arrayBuffer());
      if (this.closed) return;
      const player = ctx.createBufferSource();
      player.buffer = clip;
      player.loop = true;
      player.connect(this.gain!);
      player.start();
      this.source = player;
      this.refresh();
    } catch {
      this.fail();
    } finally {
      this.request = undefined;
    }
  }
  dispose() {
    this.closed = true;
    this.request?.abort();
    this.source?.stop();
    this.source?.disconnect();
    this.gain?.disconnect();
    if (this.context) void this.context.close().catch(() => {});
  }
}
