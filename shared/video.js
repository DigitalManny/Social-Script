export function videoFromUrl(value) {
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

export function captionUrl(value, platform) {
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
    if (platform === 'youtube') return u.hostname === 'www.youtube.com' && u.pathname === '/api/timedtext';
    return platform === 'tiktok' && (u.hostname === 'www.tiktok.com' || ['tiktokcdn.com', 'tiktokv.com'].some(d => u.hostname === d || u.hostname.endsWith('.' + d)));
  } catch { return false; }
}
