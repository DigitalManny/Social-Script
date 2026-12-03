import { normalize } from './text.js';

// Only compare neighboring, overlapping/nearby windows: distant repetitions are speech.
export function cleanup(segments) {
  const out = [];
  let previousRaw = null;
  for (const raw of normalize(segments.map(s => ({ ...s })))) {
    const words = raw.text.split(/\s+/);
    let overlap = 0;
    if (previousRaw && raw.start <= previousRaw.end + 0.15) {
      const prior = previousRaw.text.split(/\s+/);
      for (let n = Math.min(prior.length, words.length); n > 0; n--) {
        if (prior.slice(-n).join(' ') === words.slice(0, n).join(' ')) { overlap = n; break; }
      }
    }
    previousRaw = raw;
    const text = words.slice(overlap).join(' ');
    const last = out.at(-1);
    if (!text) { if (last) last.end = Math.max(last.end, raw.end); continue; }
    if (last && raw.start <= last.end + 0.15 && !/[.!?。！？]$/.test(last.text) && last.text.length + text.length < 180) {
      last.text += ' ' + text;
      last.end = Math.max(last.end, raw.end);
    } else {
      if (last && last.end > raw.start) last.end = Math.max(last.start, raw.start);
      out.push({ ...raw, text });
    }
  }
  return normalize(out);
}
