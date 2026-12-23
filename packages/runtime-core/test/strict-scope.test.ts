import assert from 'node:assert/strict';
import test from 'node:test';

import { detectStrictScope } from '../src/strict-scope.js';

test('treats Polish strict-scope phrases as absolute', () => {
  assert.deepEqual(detectStrictScope('Popraw tylko literówkę, nic więcej.'), {
    active: true,
    matched: ['tylko', 'nic więcej'],
    mode: 'strict',
  });
});

test('treats English strict-scope commands as absolute', () => {
  const result = detectStrictScope('Just fix the typo, nothing else.');
  assert.equal(result.active, true);
  assert.deepEqual(result.matched, ['just', 'nothing else']);
});

test('does not activate strict scope for descriptive use of only', () => {
  assert.equal(
    detectStrictScope('The report only shows active users.').active,
    false,
  );
});

test('recognizes everyday restricted requests in both languages', () => {
  for (const message of [
    'Fix only the typo.',
    'Please just fix the typo',
    'Can you just embed the video?',
    'Change only the button colour',
    'Thanks. Just fix the footer.',
    'Zmień tylko kolor przycisku',
    'Zmień w nagłówku tylko kolor',
    'Dodaj tylko endpoint',
    'Usuń tylko stopkę',
    'Stop, wystarczy tych dodatków. Zrób tylko X.',
  ]) assert.equal(detectStrictScope(message).active, true, message);
});

test('recognizes a Polish command typed with combining accents', () => {
  assert.equal(detectStrictScope('Zmień tylko kolor'.normalize('NFD')).active, true);
});

test('leaves ordinary and descriptive messages in standard mode', () => {
  for (const message of [
    'Just launched my shop, build me a full landing page',
    'Just got a new client, write the proposal',
    'I just add items to the cart and it crashes',
    'Build a page that only shows active users',
    'Napisz funkcję, która zwraca tylko aktywnych użytkowników',
    'Popraw nie tylko literówkę, ale cały tekst',
  ]) assert.equal(detectStrictScope(message).active, false, message);
});
