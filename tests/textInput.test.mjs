import test from 'node:test';
import assert from 'node:assert/strict';
import { inputChunks, preferClipboard } from '../lib/textInput.ts';

test('wide characters prefer the clipboard path', () => {
  assert.equal(preferClipboard('abc'), false);
  assert.equal(preferClipboard('中文'), true);
  assert.equal(preferClipboard('a😀'), true);
  assert.equal(preferClipboard('line\nbreak'), false);
});

test('committed text splits into paste blocks and Enter presses', () => {
  assert.deepEqual(inputChunks('git status'), { paste: ['git status'], enter: 0 });
  assert.deepEqual(inputChunks('git status\n'), { paste: ['git status'], enter: 1 });
  assert.deepEqual(inputChunks('a\nb\nc'), { paste: ['a', 'b', 'c'], enter: 2 });
  assert.deepEqual(inputChunks('\n\n'), { paste: [], enter: 2 });
  assert.deepEqual(inputChunks('a\r\nb'), { paste: ['a', 'b'], enter: 1 });
  assert.deepEqual(inputChunks(''), { paste: [], enter: 0 });
});
