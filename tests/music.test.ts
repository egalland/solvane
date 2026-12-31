import test from "node:test";
import assert from "node:assert/strict";
import { readMix, toggleMix, MusicPlayer, type Playback } from "../lib/music.ts";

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
          setTargetAtTime(v: number) {
            stats.level = v;
          },
        },
      };
    }
    async decodeAudioData() {
      return {};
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
      assert.equal(url, "/moulin.mp3");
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

test("Un seul décodage et une seule boucle, niveau atténué en combat et reprise au retour", () =>
  audioTest(async ({ p, stats }) => {
    const mix = { music: true, volume: 40 };
    p.update(mix, false);
    assert.equal(stats.fetch, 0);
    p.interact();
    p.interact();
    p.interact();
    await tick();
    assert.equal(stats.starts, 1);
    assert.equal(stats.loop, true);
    assert.equal(stats.level, 0.4);
    p.update(mix, true);
    assert.equal(stats.level, 0.4 * 0.48);
    p.show(false);
    assert.equal(stats.state, "suspended");
    p.show(true);
    p.update(mix, false);
    assert.equal(stats.level, 0.4);
    assert.equal(stats.state, "running");
    p.update(toggleMix(mix), false);
    p.interact();
    assert.equal(stats.state, "suspended");
    p.update(mix, false);
    assert.equal(stats.starts, 1);
    assert.equal(stats.fetch, 1);
  }));

test("Couper la musique avant la fin du chargement ne provoque aucune lecture audible", () =>
  audioTest(async ({ p, stats, log }) => {
    const mix = { music: true, volume: 30 };
    p.update(toggleMix(mix), false);
    p.interact();
    assert.equal(stats.fetch, 0);
    p.update(mix, false);
    p.update(toggleMix(mix), false);
    await tick();
    assert.equal(log.at(-1), "paused");
    assert.equal(stats.state, "suspended");
    assert.equal(stats.level, 0);
    p.update(mix, false);
    assert.equal(stats.level, 0.3);
  }));

test("La musique échouée peut être relancée depuis les réglages sans boucle de tentatives", () =>
  audioTest(async ({ p, stats, log, fail }) => {
    const mix = { music: true, volume: 45 };
    fail();
    p.update(mix, false);
    p.interact();
    await tick();
    assert.equal(log.at(-1), "error");
    p.interact();
    p.show(false);
    p.show(true);
    await tick();
    assert.equal(stats.fetch, 1);
    p.update(toggleMix(mix), false);
    p.update(mix, false);
    await tick();
    assert.equal(stats.fetch, 2);
    assert.equal(stats.starts, 1);
    assert.equal(log.at(-1), "playing");
  }));
