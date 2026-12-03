import { toTxt } from '../parsers/formatters.js';
const key = new URL(location.href).searchParams.get('request');
const status = document.getElementById('status');
try {
  if (!/^print:[\da-f-]{36}$/i.test(key || '')) throw new Error('Invalid print request.');
  const data = (await chrome.storage.session.get(key))[key];
  if (!data || !Array.isArray(data.segments)) throw new Error('This print request has expired.');
  await chrome.storage.session.remove(key);
  const paragraph = document.createElement('p');
  paragraph.textContent = toTxt(data.segments, data.timestamps);
  document.getElementById('content').append(paragraph);
  status.textContent = 'Choose Save as PDF in the print dialog.';
  window.print();
} catch (error) { status.textContent = error.message; }
