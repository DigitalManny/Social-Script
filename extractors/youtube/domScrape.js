import { seconds, cleanText, normalize } from '../../parsers/text.js';
export async function extract(context) {
  const { rows = [] } = await context.page('DOM');
  const segments = normalize(rows.map((row, index) => ({
    start: seconds(row.time || ''), end: rows[index + 1] ? seconds(rows[index + 1].time || '') : seconds(row.time || '') + 3,
    text: cleanText(row.text || '')
  })));
  return { ok: segments.length > 0, tracks: segments.length ? [{ lang: 'und', name: 'Open transcript panel', kind: 'manual', isTranslatable: false }] : [], segments,
    error: 'No transcript available. Try opening YouTube’s transcript panel, then Retry.' };
}
