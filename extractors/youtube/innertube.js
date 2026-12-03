// This unofficial client can change independently of the other extraction methods.
export async function extract(context) {
  const data = await context.json('https://www.youtube.com/youtubei/v1/player', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ videoId: context.videoId, context: { client: { clientName: 'ANDROID', clientVersion: '19.09.37', androidSdkVersion: 30, hl: 'en' } } })
  });
  if (data.videoDetails?.videoId && data.videoDetails.videoId !== context.videoId) return { ok: false, tracks: [], error: 'Wrong video in player response.' };
  if (data.videoDetails?.isLive) return { ok: false, tracks: [], error: 'Live streams are not supported.', code: 'LIVE' };
  const tracks = (data.captions?.playerCaptionsTracklistRenderer?.captionTracks || []).map(t => ({
    lang: t.languageCode || 'und', name: t.name?.simpleText || t.name?.runs?.map(r => r.text).join('') || t.languageCode || 'Unknown',
    kind: t.kind === 'asr' ? 'auto' : 'manual', url: t.baseUrl, isTranslatable: !!t.isTranslatable
  }));
  return { ok: tracks.length > 0, tracks, error: data.playabilityStatus?.reason || 'No Android caption tracks.' };
}
