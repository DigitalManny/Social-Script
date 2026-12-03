import test from 'node:test';
import assert from 'node:assert/strict';

test('worker survives reload, caches captions, rejects stale results and untrusted senders', async () => {
  const session = {};
  let listener;
  let current = { platform: 'youtube', videoId: 'abcdefghijk', token: 'first', url: 'https://www.youtube.com/watch?v=abcdefghijk' };
  let fetched = 0;
  let release;
  let started;
  let hold = false;
  const event = () => ({ addListener() {} });
  const store = object => ({
    async get(key) { return key === null ? structuredClone(object) : { [key]: structuredClone(object[key]) }; },
    async set(value) { Object.assign(object, structuredClone(value)); },
    async remove(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) delete object[key]; }
  });
  globalThis.chrome = {
    runtime: { id: 'test', getURL: path => `chrome-extension://test/${path}`, onInstalled: event(), onStartup: event(), onMessage: { addListener(fn) { listener = fn; } } },
    storage: { session: store(session), local: store({ debug: false }) },
    sidePanel: { async setPanelBehavior() {} },
    tabs: { onRemoved: event(), onUpdated: event(), async sendMessage(id, message) {
      if (message.type === 'CONTEXT') return { ...current };
      if (message.type === 'SNAPSHOT') return { tracks: [{ lang: 'en', name: 'English', kind: 'manual', isTranslatable: true, url: `https://www.youtube.com/api/timedtext?v=${current.videoId}` }] };
      return {};
    } }
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    fetched++;
    if (hold) { started(); await new Promise(resolve => { release = resolve; }); }
    return new Response('{"events":[{"tStartMs":0,"dDurationMs":1000,"segs":[{"utf8":"hello"}]}]}');
  };
  const sender = { id: 'test', url: 'chrome-extension://test/sidepanel/index.html' };
  const send = (message, from = sender) => new Promise(resolve => {
    assert.equal(listener(message, from, resolve), true);
  });
  try {
    await import('../background.js?test=1');
    const first = await send({ type: 'STATE', tabId: 1 });
    assert.equal(first.state.status, 'idle');
    const result = await send({ type: 'EXTRACT', tabId: 1, token: 'first' });
    assert.equal(result.state.status, 'ready');
    assert.equal(fetched, 1);
    await import('../background.js?test=2');
    assert.equal((await send({ type: 'STATE', tabId: 1 })).state.segments[0].text, 'hello');
    await send({ type: 'EXTRACT', tabId: 1, token: 'first' });
    assert.equal(fetched, 1, 'cache avoids a second network request after worker reload');
    const began = new Promise(resolve => { started = resolve; });
    hold = true;
    const pending = send({ type: 'EXTRACT', tabId: 1, token: 'first', force: true });
    await began;
    current = { ...current, token: 'second', videoId: 'lmnopqrstuv', url: 'https://www.youtube.com/watch?v=lmnopqrstuv' };
    await send({ type: 'NAVIGATE' }, { id: 'test', tab: { id: 1 }, frameId: 0 });
    release();
    await pending;
    assert.equal(session['tab:1'].token, 'second');
    assert.equal(session['tab:1'].status, 'idle');
    assert.deepEqual(session['tab:1'].segments, []);
    const forbidden = await send({ type: 'EXTRACT', tabId: 1 }, { id: 'test', tab: { id: 1 }, url: current.url });
    assert.equal(forbidden.ok, false);
    assert.match(forbidden.error, /Invalid panel sender/);
  } finally { globalThis.fetch = originalFetch; delete globalThis.chrome; }
});
