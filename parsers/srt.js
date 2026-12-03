import { cleanText, seconds, normalize } from './text.js';
export function parseSrt(input) {
  return normalize(input.replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n\s*\n/).flatMap(block => {
    const lines = block.trim().split('\n');
    const i = lines.findIndex(line => line.includes('-->'));
    const match = lines[i]?.match(/^\s*([\d:,\.]+)\s+-->\s+([\d:,\.]+)/);
    return match ? [{ start: seconds(match[1]), end: seconds(match[2]), text: cleanText(lines.slice(i + 1).join(' ')) }] : [];
  }));
}
