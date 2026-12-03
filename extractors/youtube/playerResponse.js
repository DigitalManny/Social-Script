export async function extract(context) {
  const data = await context.page('SNAPSHOT');
  if (data.live) return { ok: false, tracks: [], error: 'Live streams are not supported.', code: 'LIVE' };
  if (data.unavailable) return { ok: false, tracks: [], error: 'Video not found or unavailable.', code: 'NOT_FOUND' };
  return { ok: !!data.tracks?.length, tracks: data.tracks || [], error: data.error || 'No player caption tracks.' };
}
