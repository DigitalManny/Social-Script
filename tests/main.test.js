import test from 'node:test';
import assert from 'node:assert/strict';
import { readPlayer } from '../content/main.js';

test('MAIN capture restores captions when initially on or off', async () => {
  const saved = Object.fromEntries(['window', 'document', 'location', 'PerformanceObserver'].map(key => [key, globalThis[key]]));
  try {
    for (const initial of [false, true]) {
      let enabled = initial;
      let callback;
      let disconnected = false;
      let result;
      const button = {
        isConnected: true,
        getAttribute(name) { return name === 'aria-pressed' ? String(enabled) : 'false'; },
        click() {
          enabled = !enabled;
          if (enabled) queueMicrotask(() => callback({ getEntries: () => [{ name: 'https://www.youtube.com/api/timedtext?v=abcdefghijk&lang=en&pot=signed' }] }));
        }
      };
      globalThis.location = { href: 'https://www.youtube.com/watch?v=abcdefghijk', pathname: '/watch', origin: 'https://www.youtube.com' };
      globalThis.window = { postMessage(value) { result = value; } };
      globalThis.document = { getElementById() { return { querySelector: () => button }; } };
      globalThis.PerformanceObserver = class { constructor(fn) { callback = fn; } observe() {} disconnect() { disconnected = true; } };
      await readPlayer('request', 'abcdefghijk', 'capture');
      assert.equal(enabled, initial);
      assert.equal(disconnected, true);
      assert.equal(result.tracks[0].lang, 'en');
      assert.match(result.tracks[0].url, /pot=signed/);
    }
  } finally {
    for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  }
});
