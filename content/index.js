// Chrome injects this classic script directly into its isolated world.
// Keep the small validation helpers local: no page-origin module fetch is needed.
// Tests compare these helpers with the shared ES modules to prevent drift.
(() => {
function videoFromUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    if (url.hostname === 'www.youtube.com') {
      const id = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/shorts\/([^/]+)/)?.[1];
      return /^[\w-]{11}$/.test(id || '') ? { platform: 'youtube', videoId: id } : null;
    }
    if (url.hostname === 'www.tiktok.com') {
      const id = url.pathname.match(/^\/@[^/]+\/video\/(\d+)/)?.[1];
      return id ? { platform: 'tiktok', videoId: id } : null;
    }
  } catch { /* Unsupported URL. */ }
  return null;
}
function captionUrl(value, platform) {
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
    if (platform === 'youtube') return u.hostname === 'www.youtube.com' && u.pathname === '/api/timedtext';
    return platform === 'tiktok' && (u.hostname === 'www.tiktok.com' || ['tiktokcdn.com', 'tiktokv.com'].some(d => u.hostname === d || u.hostname.endsWith('.' + d)));
  } catch { return false; }
}
function validTracks(tracks, platform) {
  return Array.isArray(tracks) && tracks.length <= 200 && tracks.every(t => t &&
    typeof t.lang === 'string' && t.lang.length > 0 && t.lang.length <= 40 &&
    typeof t.name === 'string' && t.name.length <= 300 &&
    ['manual', 'auto'].includes(t.kind) && typeof t.isTranslatable === 'boolean' &&
    (t.url === undefined || (typeof t.url === 'string' && t.url.length <= 16000 && captionUrl(t.url, platform))));
}
function validBridge(data, video, requestId) {
  return data && data.source === 'social-script' && data.type === 'MAIN_RESULT' &&
    data.requestId === requestId && data.videoId === video.videoId && data.platform === video.platform &&
    validTracks(data.tracks, video.platform) && (data.error === undefined || typeof data.error === 'string');
}

let current = null;
let previousUrl = '';
const pending = new Map();

function context() {
  const video = videoFromUrl(location.href);
  if (!current || current.videoId !== video?.videoId || current.platform !== video?.platform) {
    for (const cancel of pending.values()) cancel();
    pending.clear();
    current = { ...(video || { videoId: '', platform: '' }), token: crypto.randomUUID(), url: location.href };
  }
  return current;
}

async function navigation() {
  if (previousUrl === location.href) return;
  previousUrl = location.href;
  const value = context();
  try { await chrome.runtime.sendMessage({ type: 'NAVIGATE', context: value }); } catch { /* Extension reloaded. */ }
}

async function mainSnapshot(mode) {
  const video = { ...context() };
  const requestId = crypto.randomUUID();
  return await new Promise(resolve => {
    const finish = data => {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      pending.delete(requestId);
      resolve(data);
    };
    const receive = event => {
      if (event.source !== window || event.origin !== location.origin || !validBridge(event.data, video, requestId)) return;
      if (context().token !== video.token) return finish({ tracks: [], error: 'Navigation changed.' });
      finish(event.data);
    };
    const timer = setTimeout(() => finish({ tracks: [], error: 'Player did not respond.' }), 7000);
    pending.set(requestId, () => finish({ tracks: [], error: 'Navigation changed.' }));
    window.addEventListener('message', receive);
    (async () => {
      try {
        const response = await chrome.runtime.sendMessage({ type: 'MAIN', mode, requestId, videoId: video.videoId });
        if (!response?.ok) finish({ tracks: [], error: response?.error || 'Player access failed.' });
      } catch { finish({ tracks: [], error: 'Player access failed.' }); }
    })();
  });
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !['CONTEXT', 'SNAPSHOT', 'PAGE_JSON', 'DOM'].includes(message?.type)) return;
  (async () => {
    try {
      const value = context();
      if (message.type === 'CONTEXT') return respond(value);
      if (message.token !== value.token) throw new Error('Navigation changed.');
      if (message.type === 'SNAPSHOT') return respond(await mainSnapshot(message.mode || 'player'));
      if (message.type === 'PAGE_JSON') {
        const blobs = [];
        for (const element of document.querySelectorAll('script#SIGI_STATE, script#__UNIVERSAL_DATA_FOR_REHYDRATION__, script#__NEXT_DATA__, script[type="application/json"]')) {
          if (blobs.length >= 12) break;
          if (element.textContent.length < 4000000) {
            try { blobs.push(JSON.parse(element.textContent)); } catch { /* Try the next independent blob. */ }
          }
        }
        return respond({ blobs });
      }
      const panel = document.querySelector('ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]');
      const rows = panel ? [...panel.querySelectorAll('ytd-transcript-segment-renderer')].slice(0, 15000).map(row => ({
        time: row.querySelector('.segment-timestamp')?.textContent?.trim(),
        text: row.querySelector('.segment-text')?.textContent?.trim()
      })) : [];
      respond({ rows });
    } catch (error) { respond({ error: error.message }); }
  })();
  return true;
});

document.addEventListener('yt-navigate-finish', navigation);
window.addEventListener('popstate', navigation);
// URL polling covers TikTok pushState/replaceState without altering the site's history API.
setInterval(navigation, 500);
void navigation();
})();
