import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutFor } from '../lib/layout.ts';

test('auto layout adapts to count and orientation without hiding panes', () => {
  assert.deepEqual(layoutFor(1, 'auto', true), { cols: 1, rows: 1 });
  assert.deepEqual(layoutFor(2, 'auto', true), { cols: 2, rows: 1 });
  assert.deepEqual(layoutFor(3, 'auto', false), { cols: 2, rows: 2 });
  assert.deepEqual(layoutFor(4, 'auto', true), { cols: 2, rows: 2 });
  assert.deepEqual(layoutFor(6, 'auto', false), { cols: 2, rows: 3 });
  assert.deepEqual(layoutFor(9, 'auto', true), { cols: 3, rows: 3 });
});

test('explicit preferences stay stable', () => {
  assert.deepEqual(layoutFor(3, 'row', false), { cols: 3, rows: 1 });
  assert.deepEqual(layoutFor(3, 'column', true), { cols: 1, rows: 3 });
  assert.deepEqual(layoutFor(3, 'grid', true), { cols: 2, rows: 2 });
  assert.deepEqual(layoutFor(99, 'grid', true), { cols: 3, rows: 3 });
});
