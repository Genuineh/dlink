import test from 'node:test';
import assert from 'node:assert/strict';
import { anchoredViewport, clampZoom, MAX_ZOOM, MIN_ZOOM } from '../lib/zoom.ts';

test('zoom is clamped to the supported range', () => {
  assert.equal(clampZoom(0.2), MIN_ZOOM);
  assert.equal(clampZoom(2.5), 2.5);
  assert.equal(clampZoom(9), MAX_ZOOM);
  assert.equal(clampZoom(Number.NaN), MIN_ZOOM);
});

test('anchored viewport keeps the focal framebuffer point under the finger', () => {
  const viewport = anchoredViewport(960, 540, 180, 285, 2, 360, 570, 1920, 1080);
  assert.deepEqual(viewport, { x: 870, y: 398, w: 180, h: 285 });
  assert.equal(viewport.x + 180 / 2, 960);
  assert.ok(Math.abs(viewport.y + 285 / 2 - 540) <= 0.5);
});

test('anchored viewport clamps at framebuffer edges', () => {
  assert.deepEqual(
    anchoredViewport(0, 0, 180, 285, 2, 360, 570, 1920, 1080),
    { x: 0, y: 0, w: 180, h: 285 },
  );
  assert.deepEqual(
    anchoredViewport(1920, 1080, 180, 285, 2, 360, 570, 1920, 1080),
    { x: 1740, y: 795, w: 180, h: 285 },
  );
});

test('anchored viewport never exceeds the framebuffer', () => {
  const viewport = anchoredViewport(100, 100, 180, 285, 1, 360, 570, 240, 200);
  assert.deepEqual(viewport, { x: 0, y: 0, w: 240, h: 200 });
});
