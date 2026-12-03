import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJson3 } from '../parsers/json3.js';
import { parseVtt } from '../parsers/vtt.js';
import { parseSrt } from '../parsers/srt.js';
import { cleanup } from '../parsers/cleanup.js';
import { toSrt, toVtt, toTxt, timestamp } from '../parsers/formatters.js';

test('json3 joins word fragments and rejects non-cues', () => {
  assert.deepEqual(parseJson3({ events: [{ tStartMs: 1200, dDurationMs: 2300, segs: [{ utf8: 'Hello ' }, { utf8: '&amp; 世界' }] }, { tStartMs: 0 }, { tStartMs: -10, dDurationMs: 5, segs: [{ utf8: 'bad' }] }] }), [{ start: 1.2, end: 3.5, text: 'Hello & 世界' }]);
});
test('VTT handles BOM, CRLF, cue IDs, settings, tags, notes, and Unicode', () => {
  const source = '\uFEFFWEBVTT\r\n\r\nNOTE ignore\r\n00:00.000 --> 00:01.000\r\nnot a cue\r\n\r\ncue-1\r\n00:01.000 --> 00:03.250 align:start\r\n<v Speaker><b>你好</b> &amp; hello\r\nworld\r\n';
  assert.deepEqual(parseVtt(source), [{ start: 1, end: 3.25, text: '你好 & hello world' }]);
});
test('SRT handles multiline text and hours', () => {
  assert.deepEqual(parseSrt('1\n01:02:03,004 --> 01:02:04,500\nOne\ntwo\n\n2\ninvalid\nNo'), [{ start: 3723.004, end: 3724.5, text: 'One two' }]);
});
test('cleanup removes rolling duplication but preserves later repeated speech', () => {
  const raw = [{ start: 0, end: 2, text: 'Hello world' }, { start: 1, end: 3, text: 'Hello world again.' }, { start: 2, end: 4, text: 'again.' }, { start: 8, end: 9, text: 'again.' }];
  const before = JSON.stringify(raw);
  assert.deepEqual(cleanup(raw), [{ start: 0, end: 4, text: 'Hello world again.' }, { start: 8, end: 9, text: 'again.' }]);
  assert.equal(JSON.stringify(raw), before);
});
test('cleanup repairs timing overlap between complete sentences', () => {
  const output = cleanup([{ start: 0, end: 4, text: 'First.' }, { start: 2, end: 5, text: 'Second.' }]);
  assert.equal(output[0].end, output[1].start);
});
test('formatters round-trip timing and escaped caption text', () => {
  const segments = [{ start: 0.9996, end: 62.123, text: 'Hello & <world>' }];
  assert.equal(timestamp(0.9996), '00:00:01.000');
  assert.equal(parseSrt(toSrt([{ ...segments[0], text: 'Hello' }]))[0].start, 1);
  assert.equal(parseVtt(toVtt(segments))[0].text, segments[0].text);
  assert.match(toTxt(segments, true), /^\[00:00:01.000\]/);
});
