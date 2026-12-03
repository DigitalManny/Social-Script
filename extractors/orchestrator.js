import { extract as player } from './youtube/playerResponse.js';
import { extract as innertube } from './youtube/innertube.js';
import { extract as signed, fetchTrack } from './youtube/timedtext.js';
import { extract as dom } from './youtube/domScrape.js';
import { extract as pageJson } from './tiktok/pageJson.js';
import { extract as subtitles } from './tiktok/subtitleFetch.js';
import { validTracks } from '../shared/validation.js';
import { cleanup } from '../parsers/cleanup.js';

export function chooseTrack(tracks, language = '') {
  const preferred = language || tracks.find(t => /^en(?:-|$)/i.test(t.lang))?.lang || tracks[0]?.lang;
  const candidates = tracks.filter(t => t.lang === preferred);
  return [...candidates].sort((a, b) => {
    // English first; within a language prefer human captions. Otherwise retain original order.
    const score = t => t.kind === 'auto' ? 1 : 0;
    return score(a) - score(b);
  })[0];
}

export async function runMethod(context, name, extractor) {
  const start = performance.now();
  try {
    await context.assertCurrent();
    const result = await extractor(context);
    if (!validTracks(result.tracks, context.platform)) throw new Error('Invalid caption track data.');
    await context.log(name, result.ok, performance.now() - start, result.error);
    return result;
  } catch (error) {
    await context.log(name, false, performance.now() - start, error.message);
    return { ok: false, tracks: [], error: error.message, code: error.code || 'NETWORK' };
  }
}

export async function extractTranscript(context, language = '', target = '') {
  const methods = context.platform === 'youtube' ? [['youtube/playerResponse', player], ['youtube/innertube', innertube], ['youtube/timedtext', signed], ['youtube/domScrape', dom]] : [['tiktok/pageJson', pageJson]];
  let last = { ok: false, tracks: [], error: 'No transcript available.', code: 'NO_CAPTIONS' };
  let knownTracks = [];
  let networkFailure = false;
  for (const [name, method] of methods) {
    const result = await runMethod(context, name, method);
    if (['LIVE', 'NOT_FOUND', 'STALE'].includes(result.code)) return result;
    if (!result.ok) { last = result; networkFailure ||= result.code === 'NETWORK'; continue; }
    if (result.segments) {
      if (language || target) continue; // DOM cannot promise a requested language.
      return { ...result, method: name, lang: 'und', selectedLanguage: 'und' };
    }
    if (!knownTracks.length) knownTracks = result.tracks;
    const track = chooseTrack(result.tracks, language);
    if (!track || (target && !track.isTranslatable)) continue;
    try {
      let segments;
      if (context.platform === 'youtube') {
        segments = await fetchTrack(context, track, target);
      } else {
        const subtitleResult = await runMethod({ ...context, tracks: [track] }, 'tiktok/subtitleFetch', subtitles);
        if (!subtitleResult.ok) throw new Error(subtitleResult.error);
        segments = subtitleResult.segments;
      }
      await context.assertCurrent();
      return { ok: true, tracks: knownTracks, segments: track.kind === 'auto' ? cleanup(segments) : segments,
        lang: target || track.lang, selectedLanguage: track.lang, target, method: name, kind: track.kind };
    } catch (error) {
      await context.log(name + '/download', false, 0, error.message);
      last = { ok: false, tracks: knownTracks, error: error.message, code: error.code || 'NETWORK' };
      networkFailure = true;
    }
  }
  return { ...last, tracks: knownTracks, code: networkFailure ? 'NETWORK' : 'NO_CAPTIONS',
    error: networkFailure ? (context.platform === 'youtube' ? 'Caption download failed. Retry, or open YouTube’s transcript panel as a fallback.' : 'Caption download failed. Refresh the TikTok video and retry.') : language || target ? 'The requested caption language is not available.' : last.error };
}
