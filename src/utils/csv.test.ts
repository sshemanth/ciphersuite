import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCsvDocument } from './csv';

test('parseCsvDocument handles BOM, escaped quotes, commas, and quoted line breaks', () => {
  assert.deepEqual(
    parseCsvDocument('\uFEFFName,Notes\r\n"Ada Lovelace","said ""hello"", then left"\r\n"Grace","line one\nline two"\r\n'),
    [
      ['Name', 'Notes'],
      ['Ada Lovelace', 'said "hello", then left'],
      ['Grace', 'line one\nline two'],
    ],
  );
});

test('parseCsvDocument skips blank rows and rejects malformed quotes', () => {
  assert.deepEqual(parseCsvDocument('Name,Value\n\nAda,1\n'), [
    ['Name', 'Value'],
    ['Ada', '1'],
  ]);
  assert.throws(() => parseCsvDocument('Name\n"unclosed'), /unclosed quoted value/);
  assert.throws(() => parseCsvDocument('Name\nbad"quote'), /unexpected quote/);
});
