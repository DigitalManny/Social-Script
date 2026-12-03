import { captionUrl } from './video.js';

export function validTracks(tracks, platform) {
  return Array.isArray(tracks) && tracks.length <= 200 && tracks.every(t => t &&
    typeof t.lang === 'string' && t.lang.length > 0 && t.lang.length <= 40 &&
    typeof t.name === 'string' && t.name.length <= 300 &&
    ['manual', 'auto'].includes(t.kind) && typeof t.isTranslatable === 'boolean' &&
    (t.url === undefined || (typeof t.url === 'string' && t.url.length <= 16000 && captionUrl(t.url, platform))));
}

export function validBridge(data, video, requestId) {
  return data && data.source === 'social-script' && data.type === 'MAIN_RESULT' &&
    data.requestId === requestId && data.videoId === video.videoId && data.platform === video.platform &&
    validTracks(data.tracks, video.platform) && (data.error === undefined || typeof data.error === 'string');
}
