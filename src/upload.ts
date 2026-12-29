import { loadImage } from "./render";

const MAX_UPLOAD_WIDTH = 1600;

/** Read a picture file and turn it into a JPEG data URL, scaled to fit the guide. */
export async function imageFromFile(file: File): Promise<{ image: string; width: number; height: number }> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Pick a PNG, JPEG or WebP picture.");
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("That picture could not be read."));
    reader.readAsDataURL(file);
  });
  return normalizeImage(dataUrl);
}

/** Scale a picture down to the largest size kept in the guide and return its size. */
export async function normalizeImage(src: string): Promise<{ image: string; width: number; height: number }> {
  const img = await loadImage(src);
  const w0 = img.naturalWidth || 1;
  const h0 = img.naturalHeight || 1;
  const scale = Math.min(1, MAX_UPLOAD_WIDTH / w0);
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return { image: canvas.toDataURL("image/jpeg", 0.88), width: w, height: h };
}
