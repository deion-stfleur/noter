/** Width of the small screen sample used to compare frames (see capture.ts). */
export const SAMPLE_W = 160;

export type ChangeBox = {
  /** Changed area as fractions of the picture (0..1). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Share of the whole screen that changed. */
  ratio: number;
};

/** Bounding box of the pixels that changed between two screen samples. */
export function changeBox(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  w: number,
  h: number,
): ChangeBox | null {
  if (w <= 0 || h <= 0 || a.length !== b.length) return null;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const d =
        Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      if (d > 70) {
        xs.push(x);
        ys.push(y);
      }
    }
  }
  const n = xs.length;
  // A cursor or a blinking caret: too small to circle.
  if (n < 8) return null;
  xs.sort((p, q) => p - q);
  ys.sort((p, q) => p - q);
  // Cut off 2% at each end so a moving clock or cursor does not stretch the box.
  const lo = Math.floor(n * 0.02);
  const hi = Math.max(lo, Math.ceil(n * 0.98) - 1);
  const x0 = xs[lo];
  const x1 = xs[hi];
  const y0 = ys[lo];
  const y1 = ys[hi];
  return {
    x: x0 / w,
    y: y0 / h,
    w: (x1 - x0 + 1) / w,
    h: (y1 - y0 + 1) / h,
    ratio: n / (w * h),
  };
}

export type Ring = { x: number; y: number; rx: number; ry: number };

/**
 * Circle or oval around the changed area.
 * Returns null when the change is a new page (too big) or a tiny speck.
 */
export function ringFromBox(box: ChangeBox): Ring | null {
  // A new page, a scroll or a large dialog: a ring would cover the whole picture.
  if (box.ratio > 0.32 || box.w * box.h > 0.4) return null;
  if (box.w < 0.012 || box.h < 0.02) return null;
  const padX = 0.02 + box.w * 0.1;
  const padY = 0.025 + box.h * 0.1;
  const rx = Math.min(0.45, Math.max(0.035, box.w / 2 + padX));
  const ry = Math.min(0.45, Math.max(0.05, box.h / 2 + padY));
  // Keep the ring inside the picture.
  const x = Math.min(1 - rx, Math.max(rx, box.x + box.w / 2));
  const y = Math.min(1 - ry, Math.max(ry, box.y + box.h / 2));
  return { x, y, rx, ry };
}
