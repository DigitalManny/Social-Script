import { readPlayer } from './content/main.js';
import { videoFromUrl, captionUrl } from './shared/video.js';
import { extractTranscript } from './extractors/orchestrator.js';

// All listeners are registered synchronously. No mutable service-worker globals.
chrome.runtime.onInstalled.addListener(configure);
chrome.runtime.onStartup.addListener(configure);
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  (async () => {
    try { respond(await route(message, sender)); }
    catch (error) { respond({ ok: false, error: error.message, code: error.code || 'ERROR' }); }
  })();
  return true;
});
chrome.tabs.onRemoved.addListener(tabId => { void removeTab(tabId); });
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === 'loading') void removeTab(tabId);
});

async function configure() {
  try { await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }); }
  catch (error) { await debug('sidePanel', false, 0, error.message); }
}
async function removeTab(tabId) {
  try { await navigator.locks.request(`tab:${tabId}`, async () => { await chrome.storage.session.remove(`tab:${tabId}`); }); }
  catch { /* Browser shutdown. */ }
}
async function debug(method, ok, ms, error) {
  const { debug = false } = await chrome.storage.local.get('debug');
  // No page titles, URLs, signed tokens, or caption text in diagnostics.
  if (debug) console.info('[Social Script]', { method, ok, ms: Math.round(ms), failed: !!error });
}
async function state(tabId) { return (await chrome.storage.session.get(`tab:${tabId}`))[`tab:${tabId}`]; }
async function synchronize(tabId) {
  return await navigator.locks.request(`tab:${tabId}`, async () => {
    let context;
    try { context = await chrome.tabs.sendMessage(tabId, { type: 'CONTEXT' }); }
    catch { return { status: 'unsupported', error: 'Open a YouTube or TikTok video. If it is already open, refresh the page.' }; }
    const video = videoFromUrl(context?.url);
    const old = await state(tabId);
    if (old?.token === context.token) return old;
    const next = { ...video, token: context.token, status: video ? 'idle' : 'unsupported', tracks: [], segments: [], selectedLanguage: '', target: '' };
    await chrome.storage.session.set({ [`tab:${tabId}`]: next });
    return next;
  });
}
async function update(tabId, token, requestId, value) {
  return await navigator.locks.request(`tab:${tabId}`, async () => {
    const old = await state(tabId);
    if (old?.token !== token || (requestId && old.requestId !== requestId)) return false;
    await chrome.storage.session.set({ [`tab:${tabId}`]: { ...old, ...value } });
    return true;
  });
}
async function route(message, sender) {
  if (sender.id !== chrome.runtime.id || !message || typeof message.type !== 'string') throw new Error('Invalid message.');
  if (message.type === 'NAVIGATE') {
    if (!sender.tab || sender.frameId !== 0) throw new Error('Invalid content sender.');
    await synchronize(sender.tab.id);
    return { ok: true };
  }
  if (message.type === 'MAIN') {
    if (!sender.tab || sender.frameId !== 0 || !['player', 'capture'].includes(message.mode) || typeof message.requestId !== 'string') throw new Error('Invalid player request.');
    const current = await chrome.tabs.sendMessage(sender.tab.id, { type: 'CONTEXT' });
    if (current.platform !== 'youtube' || current.videoId !== message.videoId) throw new Error('Navigation changed.');
    await chrome.scripting.executeScript({ target: { tabId: sender.tab.id }, world: 'MAIN', func: readPlayer, args: [message.requestId, message.videoId, message.mode] });
    return { ok: true };
  }
  // Only the bundled panel may initiate downloads, resolution, or extraction.
  if (sender.tab || sender.url !== chrome.runtime.getURL('sidepanel/index.html')) throw new Error('Invalid panel sender.');
  if (message.type === 'RESOLVE') return await resolveShortLink(message.url);
  if (!Number.isInteger(message.tabId)) throw new Error('Invalid tab.');
  if (message.type === 'STATE') return { ok: true, state: await synchronize(message.tabId) };
  if (message.type === 'EXTRACT') return await load(message);
  throw new Error('Unknown message.');
}
async function request(url, options = {}, platform, player = false) {
  if (!(player && url === 'https://www.youtube.com/youtubei/v1/player') && !captionUrl(url, platform)) throw new Error('Caption URL is outside the allowed hosts.');
  const response = await fetch(url, { ...options, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Caption service returned HTTP ${response.status}.`);
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4000000) { await reader.cancel(); throw new Error('Caption response is too large.'); }
    chunks.push(value);
  }
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
  return new TextDecoder().decode(data);
}
async function load(message) {
  const { tabId, token, language = '', target = '', force = false } = message;
  if (typeof language !== 'string' || language.length > 40 || typeof target !== 'string' || (target && !/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(target))) throw new Error('Enter a valid language code, such as en, es, or zh-Hans.');
  const initial = await synchronize(tabId);
  if (initial.token !== token || !initial.videoId) throw new Error('Navigation changed.');
  const requestId = crypto.randomUUID();
  await update(tabId, token, null, { status: 'loading', requestId, segments: [], error: '', selectedLanguage: language, target });
  const assertCurrent = async () => {
    const saved = await state(tabId);
    if (saved?.token !== token || saved.requestId !== requestId) throw Object.assign(new Error('Navigation changed.'), { code: 'STALE' });
    const page = await chrome.tabs.sendMessage(tabId, { type: 'CONTEXT' });
    if (page.token !== token) throw Object.assign(new Error('Navigation changed.'), { code: 'STALE' });
  };
  try {
    const key = `cache:${initial.platform}:${initial.videoId}:${target || language || 'default'}`;
    const cached = (await chrome.storage.session.get(key))[key];
    let result = !force && cached && cached.sourceLanguage === language && Date.now() - cached.at < 30 * 60 * 1000 ? cached.result : null;
    if (!result) {
      const context = { ...initial, assertCurrent, log: debug,
        page: async (type, extra = {}) => { await assertCurrent(); return await chrome.tabs.sendMessage(tabId, { type, token, ...extra }); },
        text: async url => { await assertCurrent(); return await request(url, {}, initial.platform); },
        json: async (url, options) => { await assertCurrent(); return JSON.parse(await request(url, options, initial.platform, true)); }
      };
      result = await extractTranscript(context, language, target);
      if (result.ok) await cache(key, { result, sourceLanguage: language, at: Date.now() });
    }
    await assertCurrent();
    await update(tabId, token, requestId, { ...result, status: result.ok ? 'ready' : 'error', segments: result.segments || [] });
    return { ok: true, state: await state(tabId) };
  } catch (error) {
    await update(tabId, token, requestId, { status: 'error', segments: [], error: error.message, code: error.code || 'NETWORK' });
    return { ok: false, error: error.message };
  }
}
async function cache(key, value) {
  // Bound cache use below the 10 MB session quota; cache failure never loses a transcript.
  try {
    await navigator.locks.request('transcript-cache', async () => {
      const all = await chrome.storage.session.get(null);
      const entries = Object.entries(all).filter(([k]) => k.startsWith('cache:') && k !== key).sort((a, b) => b[1].at - a[1].at);
      let bytes = JSON.stringify(value).length * 2;
      if (bytes > 1500000) return;
      const remove = [];
      for (const [k, v] of entries) { bytes += JSON.stringify(v).length * 2; if (bytes > 4000000) remove.push(k); }
      await chrome.storage.session.remove(remove);
      await chrome.storage.session.set({ [key]: value });
    });
  } catch { /* Optional cache; the current result still renders. */ }
}
async function resolveShortLink(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !['vm.tiktok.com', 'vt.tiktok.com'].includes(url.hostname) || url.username || url.password || url.port) throw new Error('Enter a vm.tiktok.com or vt.tiktok.com HTTPS short link.');
  const response = await fetch(url.href, { redirect: 'follow', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) });
  const video = videoFromUrl(response.url);
  await response.body?.cancel();
  if (!response.ok || video?.platform !== 'tiktok') throw new Error('The short link did not resolve to a TikTok video.');
  return { ok: true, url: response.url };
}
