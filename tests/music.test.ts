import test from "node:test";
import assert from "node:assert/strict";
import { readMix, toggleMix, MusicPlayer, tracks, type Playback } from "../lib/music.ts";

test("Les préférences antérieures conservent leurs effets et la musique possède son propre volume", () => {
  const old = { noise: false, tags: true };
  const prefs = { ...old, ...readMix({}) };
  assert.equal(prefs.volume, 50);
  assert.deepEqual(toggleMix(toggleMix(prefs)), prefs);
  assert.deepEqual(readMix({ volume: 999, music: false }), { music: false, volume: 100 });
  assert.deepEqual(toggleMix(readMix({ volume: 0 })), { music: true, volume: 50 });
  assert.deepEqual(readMix({ volume: NaN }), { music: true, volume: 50 });
});

const tick = () => new Promise<void>((r) => setImmediate(r));
async function audioTest(
  run: (session: {
    p: MusicPlayer;
    log: Playback[];
    stats: { fetch: number; starts: number; level: number; loop: boolean; state: string };
    fail: () => void;
  }) => Promise<void>,
) {
  const log: Playback[] = [],
    stats = { fetch: 0, starts: 0, level: 0, loop: false, state: "suspended" };
  const ctx = Object.getOwnPropertyDescriptor(globalThis, "AudioContext"),
    fetch = globalThis.fetch;
  let broken = false;
  class Clock {
    currentTime = 2;
    get state() {
      return stats.state;
    }
    async resume() {
      stats.state = "running";
    }
    async suspend() {
      stats.state = "suspended";
    }
    async close() {
      stats.state = "closed";
    }
    createGain() {
      return {
        connect() {},
        disconnect() {},
        gain: {
          value: 0,
          cancelScheduledValues() {},
          setValueAtTime(v: number) {
            this.value = v;
          },
          linearRampToValueAtTime(v: number) {
            this.value = v;
          },
          setTargetAtTime(v: number) {
            stats.level = v;
          },
        },
      };
    }
    async decodeAudioData() {
      return { duration: 60 };
    }
    createBufferSource() {
      return {
        loop: false,
        start() {
          stats.starts++;
          stats.loop = this.loop;
        },
        connect() {},
        disconnect() {},
        stop() {},
      };
    }
  }
  const p = new MusicPlayer((x) => log.push(x));
  try {
    Object.defineProperty(globalThis, "AudioContext", { configurable: true, value: Clock });
    globalThis.fetch = async (url) => {
      assert.ok(tracks.some((t) => t.file === url));
      stats.fetch++;
      if (broken) {
        broken = false;
        return new Response(null, { status: 503 });
      }
      return new Response(new Uint8Array([0]));
    };
    await run({
      p,
      log,
      stats,
      fail: () => {
        broken = true;
      },
    });
  } finally {
    p.dispose();
    globalThis.fetch = fetch;
    if (ctx) Object.defineProperty(globalThis, "AudioContext", ctx);
    else Reflect.deleteProperty(globalThis, "AudioContext");
  }
}

test("Le duel possède sa propre piste et reprend le thème précédent en cache", () =>
  audioTest(async ({ p, stats }) => {
    const mix = { music: true, volume: 40 };
    p.update(mix, 0);
    assert.equal(stats.fetch, 0);
    p.interact();
    p.interact();
    p.interact();
    await tick();
    assert.equal(stats.starts, 1);
    assert.equal(stats.loop, true);
    assert.equal(stats.level, 0.4);
    p.update(mix, 4);
    await tick();
    assert.equal(stats.starts, 2);
    p.show(false);
    assert.equal(stats.state, "suspended");
    p.show(true);
    p.update(mix, 0);
    assert.equal(stats.level, 0.4);
    assert.equal(stats.state, "running");
    p.update(toggleMix(mix), 0);
    p.interact();
    assert.equal(stats.state, "suspended");
    p.update(mix, 0);
    assert.equal(stats.starts, 3);
    assert.equal(stats.fetch, 2);
  }));

test("Couper la musique avant la fin du chargement ne provoque aucune lecture audible", () =>
  audioTest(async ({ p, stats, log }) => {
    const mix = { music: true, volume: 30 };
    p.update(toggleMix(mix), 0);
    p.interact();
    assert.equal(stats.fetch, 0);
    p.update(mix, 0);
    p.update(toggleMix(mix), 0);
    await tick();
    assert.equal(log.at(-1), "paused");
    assert.equal(stats.state, "suspended");
    assert.equal(stats.starts, 0);
    p.update(mix, 0);
    assert.equal(stats.level, 0.3);
  }));

test("La musique échouée peut être relancée depuis les réglages sans boucle de tentatives", () =>
  audioTest(async ({ p, stats, log, fail }) => {
    const mix = { music: true, volume: 45 };
    fail();
    p.update(mix, 0);
    p.interact();
    await tick();
    assert.equal(log.at(-1), "error");
    p.interact();
    p.show(false);
    p.show(true);
    await tick();
    assert.equal(stats.fetch, 1);
    p.update(toggleMix(mix), 0);
    p.update(mix, 0);
    await tick();
    assert.equal(stats.fetch, 2);
    assert.equal(stats.starts, 1);
    assert.equal(log.at(-1), "playing");
  }));
test("Annulation d’une traversée trop rapide et absence de doublons", () =>
  audioTest(async ({ p, stats, log }) => {
    const mix = { music: true, volume: 57 };
    p.update(mix, 1);
    p.interact();
    await tick();
    p.update(mix, 2);
    p.update(mix, 3);
    p.update(mix, 3);
    await tick();
    assert.equal(stats.starts, 2);
    assert.equal(stats.fetch, 3);
    p.show(false);
    p.update(mix, 4);
    await tick();
    assert.equal(stats.starts, 2);
    p.show(true);
    await tick();
    assert.equal(stats.starts, 3);
    p.update(mix, 3);
    await tick();
    assert.equal(stats.starts, 4);
    assert.equal(stats.fetch, 4);
    assert.equal(log.at(-1), "playing");
  }));
test("Le thème sortant reste audible si le nouveau fichier est indisponible", () =>
  audioTest(async ({ p, stats, log, fail }) => {
    const mix = { music: true, volume: 41 };
    p.update(mix, 0);
    p.interact();
    await tick();
    fail();
    p.update(mix, 3);
    await tick();
    assert.equal(log.at(-1), "error");
    assert.equal(stats.starts, 1);
    assert.equal(stats.state, "running");
    p.update(mix, 0);
    await tick();
    assert.equal(log.at(-1), "playing");
    assert.equal(stats.fetch, 2);
  }));
