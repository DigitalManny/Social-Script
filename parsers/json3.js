import { cleanText, normalize } from './text.js';
export function parseJson3(input) {
  const data = typeof input === 'string' ? JSON.parse(input) : input;
  return normalize((data?.events || []).filter(e => Array.isArray(e.segs)).map(e => ({
    start: Number(e.tStartMs) / 1000,
    end: (Number(e.tStartMs) + Number(e.dDurationMs || 0)) / 1000,
    text: cleanText(e.segs.map(s => s.utf8 || '').join(''))
  })));
}
