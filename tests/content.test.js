import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { videoFromUrl, captionUrl } from '../shared/video.js';
import { validBridge } from '../shared/validation.js';

test('manifest content script starts as a classic script without module loading', async () => {
  const manifest = JSON.parse(await readFile('manifest.json', 'utf8'));
  assert.equal(manifest.content_scripts[0].world, 'ISOLATED');
  let listener;
  const messages = [];
  const sandbox = {
    URL, crypto: { randomUUID: () => 'navigation-token' },
    location: { href: 'https://www.youtube.com/watch?v=l2SUlYSvThg&list=LL&index=7' },
    chrome: { runtime: { id: 'test', onMessage: { addListener(fn) { listener = fn; } }, async sendMessage(value) { messages.push(value); } } },
    document: { addEventListener() {} }, window: { addEventListener() {} }, setInterval() {}
  };
  vm.createContext(sandbox);
  for (const file of manifest.content_scripts[0].js) {
    const source = await readFile(file, 'utf8');
    assert.doesNotMatch(source, /\bimport\s*\(/);
    new vm.Script(source).runInContext(sandbox);
  }
  assert.equal(messages[0].type, 'NAVIGATE');
  const result = await new Promise(resolve => listener({ type: 'CONTEXT' }, { id: 'test' }, resolve));
  assert.equal(result.videoId, 'l2SUlYSvThg');
  assert.equal(result.platform, 'youtube');
});

test('classic content helpers remain identical to shared module behavior', async () => {
  const source = await readFile('content/index.js', 'utf8');
  const prefix = source.slice(0, source.indexOf('let current = null;'));
  const sandbox = { URL };
  vm.createContext(sandbox);
  new vm.Script(prefix + 'globalThis.helpers = {videoFromUrl, captionUrl, validBridge}; })();').runInContext(sandbox);
  for (const url of ['https://www.youtube.com/watch?v=l2SUlYSvThg', 'https://www.youtube.com/shorts/l2SUlYSvThg', 'https://www.tiktok.com/@user/video/123456789123', 'https://www.youtube.com.evil.test/', 'invalid']) {
    assert.equal(JSON.stringify(sandbox.helpers.videoFromUrl(url)), JSON.stringify(videoFromUrl(url)));
  }
  for (const url of ['https://www.youtube.com/api/timedtext?v=l2SUlYSvThg', 'https://a.tiktokcdn.com/captions.vtt', 'https://evil-tiktokcdn.com/file', 'http://www.youtube.com/api/timedtext']) {
    for (const platform of ['youtube', 'tiktok']) assert.equal(sandbox.helpers.captionUrl(url, platform), captionUrl(url, platform));
  }
  const video = { platform: 'youtube', videoId: 'l2SUlYSvThg' };
  const data = { ...video, source: 'social-script', type: 'MAIN_RESULT', requestId: 'one', tracks: [] };
  for (const id of ['one', 'wrong']) assert.equal(sandbox.helpers.validBridge(data, video, id), validBridge(data, video, id));
});
