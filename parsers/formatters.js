export function timestamp(seconds, separator = '.') {
  const ms = Math.max(0, Math.round(seconds * 1000));
  return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}${separator}${String(ms % 1000).padStart(3, '0')}`;
}
export function toTxt(segments, timestamps = false) {
  return segments.map(s => `${timestamps ? '[' + timestamp(s.start) + '] ' : ''}${s.text}`).join('\n');
}
export function toSrt(segments) {
  return segments.map((s, i) => `${i + 1}\n${timestamp(s.start, ',')} --> ${timestamp(s.end, ',')}\n${s.text}`).join('\n\n') + '\n';
}
export function toVtt(segments) {
  return 'WEBVTT\n\n' + segments.map(s => `${timestamp(s.start)} --> ${timestamp(s.end)}\n${s.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}`).join('\n\n') + '\n';
}
