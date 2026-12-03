// Serialized by executeScript. Keep all dependencies inside this function.
export async function readPlayer(requestId, videoId, mode) {
  const currentId = () => location.pathname.startsWith('/shorts/') ? location.pathname.split('/')[2] : new URL(location.href).searchParams.get('v');
  const send = data => window.postMessage({ source: 'social-script', type: 'MAIN_RESULT', requestId, videoId, platform: 'youtube', tracks: [], ...data }, location.origin);
  if (currentId() !== videoId) return send({ error: 'Navigation changed.' });
  const player = document.getElementById('movie_player') || document.querySelector('#shorts-player');
  const response = window.ytInitialPlayerResponse;
  const responseForVideo = response?.videoDetails?.videoId === videoId ? response : null;
  const mapTrack = t => ({ lang: t.languageCode || 'und', name: t.name?.simpleText || t.name?.runs?.map(r => r.text).join('') || t.languageCode || 'Unknown', kind: t.kind === 'asr' ? 'auto' : 'manual', url: t.baseUrl, isTranslatable: !!t.isTranslatable });
  if (mode === 'player') {
    if (!responseForVideo) return send({ error: 'Player response is stale or unavailable.' });
    return send({ tracks: (responseForVideo.captions?.playerCaptionsTracklistRenderer?.captionTracks || []).map(mapTrack), live: !!responseForVideo.videoDetails?.isLive, unavailable: responseForVideo.playabilityStatus?.status === 'ERROR' });
  }
  const button = player?.querySelector('.ytp-subtitles-button');
  if (!button || button.getAttribute('aria-disabled') === 'true') return send({ error: 'No captions control is available.' });
  const original = button.getAttribute('aria-pressed') === 'true';
  let observer;
  let timer;
  try {
    const url = await new Promise(resolve => {
      const match = name => {
        try {
          const u = new URL(name);
          return u.hostname === 'www.youtube.com' && u.pathname === '/api/timedtext' && u.searchParams.get('v') === videoId;
        } catch { return false; }
      };
      observer = new PerformanceObserver(list => {
        const entry = list.getEntries().find(e => match(e.name));
        if (entry) resolve(entry.name);
      });
      observer.observe({ type: 'resource', buffered: false });
      timer = setTimeout(() => resolve(null), 4000);
      if (original) button.click();
      button.click();
    });
    if (!url || currentId() !== videoId) return send({ error: 'No signed caption URL was observed.' });
    const u = new URL(url);
    send({ tracks: [{ lang: u.searchParams.get('lang') || 'und', name: u.searchParams.get('lang') || 'Player captions', kind: u.searchParams.get('kind') === 'asr' ? 'auto' : 'manual', url, isTranslatable: true }] });
  } catch { send({ error: 'Caption URL capture failed.' }); }
  finally {
    observer?.disconnect();
    clearTimeout(timer);
    if (currentId() === videoId && button.isConnected && (button.getAttribute('aria-pressed') === 'true') !== original) button.click();
  }
}
