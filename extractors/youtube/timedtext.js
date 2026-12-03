import { parseJson3 } from '../../parsers/json3.js';
import { parseVtt } from '../../parsers/vtt.js';

export async function extract(context) {
  const data = await context.page('SNAPSHOT', { mode: 'capture' });
  return { ok: !!data.tracks?.length, tracks: data.tracks || [], error: data.error || 'No signed caption URL.' };
}

export async function fetchTrack(context, track, target = '') {
  const url = new URL(track.url);
  url.searchParams.set('fmt', 'json3');
  if (target) url.searchParams.set('tlang', target);
  const text = await context.text(url.href);
  const segments = text.trimStart().startsWith('WEBVTT') ? parseVtt(text) : parseJson3(text);
  if (!segments.length) throw new Error('The caption response was empty.');
  return segments;
}
