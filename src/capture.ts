import { SAMPLE_W } from "./focus";

/** Largest width kept for a step picture. Screenshots stay sharp, files stay small. */
export const MAX_CAPTURE_WIDTH = 1600;

export type Frame = { image: string; width: number; height: number };

/** Grab the current video frame as a JPEG data URL. */
export function captureFrame(video: HTMLVideoElement): Frame | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const scale = Math.min(1, MAX_CAPTURE_WIDTH / vw);
  const w = Math.round(vw * scale);
  const h = Math.round(vh * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(video, 0, 0, w, h);
  return { image: canvas.toDataURL("image/jpeg", 0.88), width: w, height: h };
}

/** Draw a small copy of the video frame and return its pixels, to compare frames. */
export function sampleScreen(canvas: HTMLCanvasElement, video: HTMLVideoElement): Uint8ClampedArray | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const w = SAMPLE_W;
  const h = Math.max(1, Math.round((w * vh) / vw));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(video, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

/** Width and height of the small grayscale copy used to compare whole frames. */
export const FP_W = 64;
export const FP_H = 40;

/** Small grayscale copy of the current video frame, used to spot idle and look-alike frames. */
export function frameFingerprint(video: HTMLVideoElement, canvas: HTMLCanvasElement): Uint8Array | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  if (canvas.width !== FP_W) canvas.width = FP_W;
  if (canvas.height !== FP_H) canvas.height = FP_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, FP_W, FP_H);
  const data = ctx.getImageData(0, 0, FP_W, FP_H).data;
  const out = new Uint8Array(FP_W * FP_H);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    out[j] = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0;
  }
  return out;
}

/** Share of pixels that changed enough to count as a real screen change. */
export function changedRatio(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  const n = Math.min(a.length, b.length) / 4;
  if (n === 0) return 0;
  let changed = 0;
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    if (d > 70) changed++;
  }
  return changed / n;
}
