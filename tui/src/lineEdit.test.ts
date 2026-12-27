import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseKeys } from './input.ts';
import { line, lineEdit } from './lineEdit.ts';

function edit(text: string, keys: string) {
  const field = line(text);
  for (const k of parseKeys(keys)) assert.ok(lineEdit(field, k));
  return [field.chars.join(''), field.cursor];
}

test('readline moves by code point and inserts at the cursor', () => {
  assert.deepEqual(edit('a😀c', '\x01\x06\x06\x02b\x05!'), ['ab😀c!', 5]);
  assert.deepEqual(edit('abc', '\x1b[H\x1b[C\x1b[3~\x1b[F\x1b[D\x7f'), ['c', 0]);
  assert.deepEqual(edit('', '\x7f\x02\x06\x1b[3~'), ['', 0]);
});

test('kills preserve text on the opposite side of the cursor', () => {
  assert.deepEqual(edit('abcde', '\x02\x15'), ['e', 0]);
  assert.deepEqual(edit('abcde', '\x02\x0b'), ['abcd', 4]);
  assert.deepEqual(edit('one two  !', '\x02\x17'), ['one !', 4]);
});

test('Alt+B and Alt+F jump across word boundaries', () => {
  assert.deepEqual(edit('one, two', '\x1bb\x1bb\x1bf!'), ['one!, two', 4]);
  assert.deepEqual(edit('', '\x1bf\x1bb'), ['', 0]);
});

test('validation sees the proposed full line and rejected keys leave it intact', () => {
  const field = line('-2');
  field.cursor = 0;
  assert.equal(lineEdit(field, parseKeys('3')[0], next => /^-?\d+$/.test(next)), false);
  assert.equal(lineEdit(field, parseKeys('\r')[0]), false);
  assert.deepEqual(field, { chars: ['-', '2'], cursor: 0 });
});
