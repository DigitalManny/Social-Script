import { parseVtt } from '../../parsers/vtt.js';
import { parseSrt } from '../../parsers/srt.js';
export async function extract(context) {
  const tracks = context.tracks || [];
  for (const track of tracks) {
    try {
      const text = await context.text(track.url);
      const segments = /^\uFEFF?WEBVTT/.test(text.trimStart()) || text.trimStart().startsWith('WEBVTT') ? parseVtt(text) : parseSrt(text);
      if (segments.length) return { ok: true, tracks: [track], segments };
    } catch (error) { await context.log('tiktok/subtitleFetch', false, 0, error.message); }
  }
  return { ok: false, tracks: [], error: 'Caption file could not be downloaded or parsed. Please retry.', code: 'NETWORK' };
}
