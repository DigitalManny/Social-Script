import test from 'node:test';
import assert from 'node:assert/strict';
import { videoFromUrl, captionUrl } from '../shared/video.js';
import { validBridge } from '../shared/validation.js';
import { tracksFromBlobs } from '../extractors/tiktok/pageJson.js';
import { chooseTrack, extractTranscript } from '../extractors/orchestrator.js';

const track = { lang: 'en', name: 'English', kind: 'manual', url: 'https://www.youtube.com/api/timedtext?v=abcdefghijk&lang=en', isTranslatable: true };
const context = extra => ({ platform: 'youtube', videoId: 'abcdefghijk', assertCurrent: async () => {}, log: async () => {}, page: async () => ({ tracks: [track] }), json: async () => ({}), text: async () => JSON.stringify({ events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: 'hello' }] }] }), ...extra });
test('supports watch, Shorts, TikTok; rejects deceptive URLs', () => {
  assert.equal(videoFromUrl('https://www.youtube.com/watch?v=abcdefghijk').videoId, 'abcdefghijk');
  assert.equal(videoFromUrl('https://www.youtube.com/shorts/abcdefghijk?x=1').platform, 'youtube');
  assert.equal(videoFromUrl('https://www.tiktok.com/@a/video/123456789123').platform, 'tiktok');
  assert.equal(videoFromUrl('https://www.youtube.com.evil.test/watch?v=abcdefghijk'), null);
  assert.equal(captionUrl('https://www.youtube.com/anything', 'youtube'), false);
  assert.equal(captionUrl('https://evil-tiktokcdn.com/a.vtt', 'tiktok'), false);
  assert.equal(captionUrl('https://a.tiktokcdn.com/a.vtt', 'tiktok'), true);
});
test('bridge validates namespace, request identity, and track URLs', () => {
  const video = { videoId: 'abcdefghijk', platform: 'youtube' };
  const data = { ...video, source: 'social-script', type: 'MAIN_RESULT', requestId: 'one', tracks: [track] };
  assert.equal(validBridge(data, video, 'one'), true);
  assert.equal(validBridge(data, video, 'two'), false);
  assert.equal(validBridge({ ...data, tracks: [{ ...track, url: 'https://evil.test/' }] }, video, 'one'), false);
});
test('language preference keeps original fallback and prefers human tracks', () => {
  const tracks = [{ ...track, lang: 'ja', kind: 'auto' }, { ...track, lang: 'fr' }, { ...track, kind: 'auto' }, track];
  assert.equal(chooseTrack(tracks), track);
  assert.equal(chooseTrack(tracks.slice(0, 2)).lang, 'ja');
  assert.equal(chooseTrack(tracks, 'de'), undefined);
});
test('TikTok hydration scopes captions to the current video', () => {
  const url = 'https://a.tiktokcdn.com/a.vtt';
  const blobs = [{ ItemModule: { '123456789123': { id: '123456789123', video: { subtitleInfos: [{ LanguageCodeName: 'en', Url: url }] } }, '987654321987': { id: '987654321987', video: { subtitleInfos: [{ LanguageCodeName: 'fr', Url: 'https://a.tiktokcdn.com/b.vtt' }] } } } }];
  assert.deepEqual(tracksFromBlobs(blobs, '123456789123').map(t => t.url), [url]);
  assert.deepEqual(tracksFromBlobs(blobs, '000000000000'), []);
});
test('player success stops the fallback chain', async () => {
  let calls = 0;
  const result = await extractTranscript(context({ json: async () => { calls++; throw new Error('Should not run'); } }));
  assert.equal(result.ok, true); assert.equal(calls, 0); assert.equal(result.method, 'youtube/playerResponse');
});
test('stale player and broken InnerTube fall through to signed URL', async () => {
  const result = await extractTranscript(context({ page: async (type, options) => options?.mode === 'capture' ? { tracks: [track] } : { tracks: [], error: 'stale' }, json: async () => { throw new Error('changed API'); } }));
  assert.equal(result.ok, true); assert.equal(result.method, 'youtube/timedtext');
});
test('download failure falls through to open transcript DOM', async () => {
  const result = await extractTranscript(context({ text: async () => { throw new Error('403'); }, page: async type => type === 'DOM' ? { rows: [{ time: '0:01', text: 'Fallback' }] } : { tracks: [track] } }));
  assert.equal(result.ok, true); assert.equal(result.method, 'youtube/domScrape');
});
test('live streams stop without toggling captions', async () => {
  const result = await extractTranscript(context({ page: async () => ({ live: true }), json: async () => { throw new Error('Should not run'); } }));
  assert.equal(result.code, 'LIVE');
});
test('translation sets tlang and no captions returns a clear error', async () => {
  let requested;
  const result = await extractTranscript(context({ text: async url => { requested = new URL(url); return '{"events":[{"tStartMs":0,"dDurationMs":1000,"segs":[{"utf8":"hola"}]}]}'; } }), 'en', 'es');
  assert.equal(result.lang, 'es'); assert.equal(requested.searchParams.get('tlang'), 'es');
  const empty = await extractTranscript(context({ page: async () => ({ tracks: [] }) }));
  assert.equal(empty.ok, false); assert.equal(empty.code, 'NO_CAPTIONS');
});
