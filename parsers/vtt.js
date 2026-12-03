import { cleanText, seconds, normalize } from './text.js';
export function parseVtt(input) {
  const result = [];
  for (const block of input.replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.trim().split('\n');
    if (/^(NOTE|STYLE|REGION)(\s|$)/.test(lines[0])) continue;
    const i = lines.findIndex(line => line.includes('-->'));
    if (i < 0) continue;
    const timing = lines[i].match(/^\s*([\d:.]+)\s+-->\s+([\d:.]+)/);
    if (timing) result.push({ start: seconds(timing[1]), end: seconds(timing[2]), text: cleanText(lines.slice(i + 1).join(' ')) });
  }
  return normalize(result);
}
