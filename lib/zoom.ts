export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

export interface ViewportRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return MIN_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes the clipped framebuffer viewport for a zoom level while keeping
 * `sourceX/sourceY` under the surface point `focalX/focalY`.
 */
export function anchoredViewport(
  sourceX: number,
  sourceY: number,
  focalX: number,
  focalY: number,
  zoom: number,
  surfaceWidth: number,
  surfaceHeight: number,
  framebufferWidth: number,
  framebufferHeight: number,
): ViewportRect {
  const z = clampZoom(zoom);
  const w = clamp(Math.floor(surfaceWidth / z), 1, Math.max(1, framebufferWidth));
  const h = clamp(Math.floor(surfaceHeight / z), 1, Math.max(1, framebufferHeight));
  const x = clamp(Math.round(sourceX - focalX / z), 0, Math.max(0, framebufferWidth - w));
  const y = clamp(Math.round(sourceY - focalY / z), 0, Math.max(0, framebufferHeight - h));
  return { x, y, w, h };
}
