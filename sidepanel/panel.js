import { timestamp, toTxt, toSrt, toVtt } from '../parsers/formatters.js';
import { FEEDBACK_MS, flashButton, withFeedback } from '../ui/feedback.js';
import { getGreeting } from '../i18n/greetings.js';

const $ = id => document.getElementById(id);
let tabId;
let windowId;
let view = null;
let generation = 0;
let renderId = 0;

async function message(value) {
  const result = await chrome.runtime.sendMessage(value);
  if (!result?.ok) throw new Error(result?.error || 'The extension did not respond. Retry.');
  return result;
}
function feedback(text) { $('feedback').textContent = text; }
function clear() {
  renderId++;
  view = null;
  $('transcript').replaceChildren();
  $('controls').hidden = true;
  $('copy').disabled = $('download').disabled = true;
  $('video').textContent = 'YouTube & TikTok';
  feedback('');
}
async function render(value) {
  const id = ++renderId;
  view = value;
  const ready = value.status === 'ready' && value.segments?.length > 0;
  $('status').className = value.status === 'loading' ? 'loading' : value.status === 'error' ? 'error' : '';
  $('status').textContent = ready ? `${value.segments.length} segments · ${value.lang}${value.kind === 'auto' ? ' · Auto-generated' : ''}` : value.status === 'loading' ? 'Finding captions…' : value.error || 'Open a YouTube or TikTok video to get started.';
  $('video').textContent = value.videoId ? `${value.platform === 'youtube' ? 'YouTube' : 'TikTok'} / ${value.videoId}` : 'YouTube & TikTok';
  $('transcript').setAttribute('aria-busy', String(value.status === 'loading'));
  $('copy').disabled = $('download').disabled = !ready;
  $('controls').hidden = !value.tracks?.length;
  const languages = [...new Map((value.tracks || []).map(t => [t.lang, t])).values()];
  $('language').replaceChildren(...languages.map(track => {
    const option = document.createElement('option');
    option.value = track.lang; option.textContent = track.name;
    return option;
  }));
  $('language').value = value.selectedLanguage || '';
  $('language').disabled = value.status === 'loading';
  $('translate-form').hidden = value.platform !== 'youtube' || !value.tracks?.some(t => t.lang === value.selectedLanguage && t.isTranslatable);
  if (document.activeElement !== $('target')) $('target').value = value.target || '';
  $('transcript').replaceChildren();
  if (!ready) return;
  for (let i = 0; i < value.segments.length; i += 100) {
    if (id !== renderId) return;
    const fragment = document.createDocumentFragment();
    for (const segment of value.segments.slice(i, i + 100)) {
      const article = document.createElement('article');
      const time = document.createElement('time');
      time.textContent = timestamp(segment.start).split('.')[0];
      const text = document.createElement('p'); text.textContent = segment.text;
      article.append(time, text); fragment.append(article);
    }
    $('transcript').append(fragment);
    await new Promise(resolve => requestAnimationFrame(resolve));
  }
}
async function extract(force = false, language = '', target = '') {
  if (!view?.videoId) return;
  const ticket = ++generation;
  const token = view.token;
  const requestTab = tabId;
  await render({ ...view, status: 'loading', segments: [], error: '' });
  try {
    const result = await message({ type: 'EXTRACT', tabId: requestTab, token, language, target, force });
    if (generation === ticket && tabId === requestTab && result.state?.token === token) {
      await render(result.state);
      return result.state.status === 'ready';
    }
  } catch (error) {
    if (generation === ticket) await render({ ...view, status: 'error', error: error.message, segments: [] });
  }
}
async function refresh() {
  const ticket = ++generation;
  clear();
  $('status').textContent = 'Checking this tab…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, windowId });
    if (ticket !== generation) return;
    tabId = tab?.id;
    if (!Number.isInteger(tabId)) throw new Error('Open a video tab to get started.');
    const result = await message({ type: 'STATE', tabId });
    if (ticket !== generation) return;
    await render(result.state);
    // A worker interrupted mid-request leaves loading state: reopening resumes it.
    if (['idle', 'loading'].includes(result.state.status)) await extract(false, result.state.selectedLanguage || '', result.state.target || '');
  } catch (error) { if (ticket === generation) await render({ status: 'error', error: error.message }); }
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'session') return;
  const change = changes[`tab:${tabId}`];
  if (!change) return;
  if (!change.newValue || change.newValue.token !== view?.token) { void refresh(); return; }
  void render(change.newValue);
});
chrome.tabs.onActivated.addListener(info => { if (info.windowId === windowId) void refresh(); });
chrome.tabs.onUpdated.addListener((id, info) => {
  if (id !== tabId) return;
  if (info.status === 'loading') { generation++; clear(); $('status').textContent = 'Loading video…'; }
  if (info.status === 'complete') void refresh();
});
$('retry').addEventListener('click', () => { if (view?.videoId) void extract(true); else void refresh(); });
$('language').addEventListener('change', () => { void extract(false, $('language').value); });
$('translate-form').addEventListener('submit', async event => {
  event.preventDefault();
  const language = $('language').value;
  const target = $('target').value.trim();
  const button = event.currentTarget.querySelector('button');
  if (await extract(false, language, target)) {
    const greeting = document.createElement('span');
    greeting.dir = 'auto'; greeting.textContent = getGreeting(target || language) || '✓';
    flashButton(button, { content: greeting, ms: FEEDBACK_MS.translate, state: 'success' });
  }
});
$('timestamps').addEventListener('change', async () => {
  $('transcript').classList.toggle('no-times', !$('timestamps').checked);
  try { await chrome.storage.local.set({ timestamps: $('timestamps').checked }); } catch { feedback('Could not save the setting.'); }
});
$('debug').addEventListener('change', async () => {
  try { await chrome.storage.local.set({ debug: $('debug').checked }); } catch { feedback('Could not save the setting.'); }
});
$('copy').addEventListener('click', async () => {
  try { await withFeedback($('copy'), () => navigator.clipboard.writeText(toTxt(view.segments, $('timestamps').checked)), { success: { content: 'Copied', ms: FEEDBACK_MS.copy, state: 'success' }, error: { content: 'Copy failed', ms: FEEDBACK_MS.copy, state: 'error' } }); feedback('Transcript copied.'); }
  catch { feedback('Clipboard access failed. Try downloading the transcript.'); }
});
$('download').addEventListener('click', async () => {
  try {
    await withFeedback($('download'), async () => {
    const format = $('format').value;
    if (format === 'pdf') {
      const key = `print:${crypto.randomUUID()}`;
      await chrome.storage.session.set({ [key]: { segments: view.segments, timestamps: $('timestamps').checked } });
      try { await chrome.tabs.create({ url: chrome.runtime.getURL(`print.html?request=${encodeURIComponent(key)}`) }); }
      catch (error) { await chrome.storage.session.remove(key); throw error; }
      return;
    }
    const text = format === 'srt' ? toSrt(view.segments) : format === 'vtt' ? toVtt(view.segments) : toTxt(view.segments, $('timestamps').checked);
    const url = URL.createObjectURL(new Blob([text], { type: format === 'vtt' ? 'text/vtt;charset=utf-8' : 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url;
    anchor.download = `social-script-${view.videoId}-${view.lang.replace(/[^\w-]/g, '_')}.${format}`;
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    }, { success: { content: '✓', label: 'Downloaded', ms: FEEDBACK_MS.download, state: 'success' }, error: { content: '✕', label: 'Download failed', ms: FEEDBACK_MS.download, state: 'error' } });
    feedback('Download started.');
  } catch { feedback('Download failed. Try copying the transcript.'); }
});
$('link-form').addEventListener('submit', async event => {
  event.preventDefault();
  feedback('Resolving TikTok link…');
  try {
    const result = await message({ type: 'RESOLVE', url: $('short-link').value.trim() });
    await chrome.tabs.create({ url: result.url, windowId });
    feedback('Opened the video.');
  } catch (error) { feedback(error.message); }
});
async function start() {
  try {
    windowId = (await chrome.windows.getCurrent()).id;
    const settings = await chrome.storage.local.get({ debug: false, timestamps: true });
    $('debug').checked = settings.debug;
    $('timestamps').checked = settings.timestamps;
    $('transcript').classList.toggle('no-times', !settings.timestamps);
    await refresh();
  } catch (error) { feedback(error.message); }
}
void start();
