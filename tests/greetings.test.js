import test from 'node:test';
import assert from 'node:assert/strict';
import { getGreeting, GREETINGS } from '../i18n/greetings.js';
test('normalizes language tags and aliases', () => {
  for (const [code, expected] of [['es', 'Hola'], ['pt-BR', 'Olá'], ['zh-TW', '你好'], ['iw', 'שלום'], ['ES ', 'Hola'], ['a.es', 'Hola'], ['xx', null]]) assert.equal(getGreeting(code), expected);
  for (const greeting of Object.values(GREETINGS)) assert.ok(typeof greeting === 'string' && greeting.length);
});
