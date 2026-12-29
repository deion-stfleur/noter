import type { ArrowMark, BlurMark, Mark, RingMark } from "./types";

export const ACCENT = "#0e8c84";

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image could not be loaded."));
    img.src = src;
  });
}

/** Replace the pixels under a blur box with large mosaic blocks. Irreversible. */
function pixelate(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  mark: BlurMark,
  W: number,
  H: number,
) {
  const x = Math.max(0, Math.round(mark.x * W));
  const y = Math.max(0, Math.round(mark.y * H));
  const w = Math.min(W - x, Math.round(mark.w * W));
  const h = Math.min(H - y, Math.round(mark.h * H));
  if (w < 2 || h < 2) return;

  const crop = document.createElement("canvas");
  crop.width = w;
  crop.height = h;
  crop.getContext("2d")!.drawImage(img, x, y, w, h, 0, 0, w, h);

  const block = Math.max(12, Math.round(W * 0.014));
  const sw = Math.max(1, Math.round(w / block));
  const sh = Math.max(1, Math.round(h / block));

  const small = document.createElement("canvas");
  small.width = sw;
  small.height = sh;
  const sctx = small.getContext("2d")!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(crop, 0, 0, sw, sh);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, sw, sh, x, y, w, h);
  ctx.restore();
}

function drawArrow(ctx: CanvasRenderingContext2D, a: ArrowMark, W: number, H: number) {
  const x1 = a.x1 * W;
  const y1 = a.y1 * H;
  const x2 = a.x2 * W;
  const y2 = a.y2 * H;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;

  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const stroke = Math.max(5, W * 0.0078);
  const headLen = Math.min(len * 0.55, stroke * 5.2);
  const headW = headLen * 0.66;
  const lineEnd = Math.max(0, len - headLen * 0.72);
  const lx = x1 + ux * lineEnd;
  const ly = y1 + uy * lineEnd;

  const head = (hl: number, hw: number) => {
    const bx = x2 - ux * hl;
    const by = y2 - uy * hl;
    ctx.beginPath();
    ctx.moveTo(x2 + ux * hl * 0.06, y2 + uy * hl * 0.06);
    ctx.lineTo(bx + px * (hw / 2), by + py * (hw / 2));
    ctx.lineTo(bx - px * (hw / 2), by - py * (hw / 2));
    ctx.closePath();
  };

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // White casing so the arrow reads on light and dark screens.
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = stroke + Math.max(5, stroke * 0.95);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(lx, ly);
  ctx.stroke();
  ctx.lineWidth = Math.max(3, stroke * 0.55);
  head(headLen * 1.12, headW * 1.18);
  ctx.fill();
  ctx.stroke();

  // Coloured arrow.
  ctx.strokeStyle = ACCENT;
  ctx.fillStyle = ACCENT;
  ctx.lineWidth = stroke;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(lx, ly);
  ctx.stroke();
  head(headLen, headW);
  ctx.fill();
}

/** Draw the click highlight: a white-cased orange ring with a soft tint inside. */
function drawRing(ctx: CanvasRenderingContext2D, r: RingMark, W: number, H: number) {
  const cx = r.x * W;
  const cy = r.y * H;
  const rx = Math.max(2, r.rx * W);
  const ry = Math.max(2, r.ry * H);
  const stroke = Math.max(5, W * 0.0078);

  ctx.save();
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(14,140,132,0.10)";
  ctx.fill();
  // White casing so the ring reads on light and dark screens.
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = stroke + Math.max(5, stroke * 0.95);
  ctx.stroke();
  // Orange ring.
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = stroke;
  ctx.stroke();
  ctx.restore();
}

/** Draw image, then blur boxes, then click rings, then arrows onto a canvas at full image size. */
export function paintStep(canvas: HTMLCanvasElement, img: HTMLImageElement, marks: Mark[]) {
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  if (!W || !H) return;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);
  for (const m of marks) {
    if (m.kind === "blur") pixelate(ctx, img, m, W, H);
  }
  for (const m of marks) {
    if (m.kind === "ring") drawRing(ctx, m, W, H);
  }
  for (const m of marks) {
    if (m.kind === "arrow") drawArrow(ctx, m, W, H);
  }
}
