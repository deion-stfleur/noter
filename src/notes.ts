import { loadImage } from "./render";

export type AiNote = { title: string; note: string };

export type NotesResult =
  | { ok: true; notes: AiNote[] }
  | { ok: false; code: "not_configured" | "error"; message: string };

const NOTE_WIDTH = 720;

/** Make a small copy of a step picture that is quick to send to the AI notes route. */
export async function shrinkForNotes(image: string): Promise<string> {
  try {
    const img = await loadImage(image);
    const scale = Math.min(1, NOTE_WIDTH / img.naturalWidth);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.62);
  } catch {
    return image;
  }
}

export type NotesHealth = { configured: boolean; provider: string | null };

/** Ask the site if AI notes are switched on. Returns null when the route cannot be reached. */
export async function checkNotes(): Promise<NotesHealth | null> {
  try {
    const res = await fetch("/api/notes", { headers: { accept: "application/json" } });
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("application/json")) return null;
    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; configured?: boolean; provider?: string | null }
      | null;
    if (!data || !data.ok) return null;
    return { configured: !!data.configured, provider: typeof data.provider === "string" ? data.provider : null };
  } catch {
    return null;
  }
}

/** Ask the site's Worker to write one title and one note for each picture. */
export async function fetchNotes(images: string[]): Promise<NotesResult> {
  try {
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ steps: images.map((image) => ({ image })) }),
    });
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("application/json")) {
      return {
        ok: false,
        code: "error",
        message: "The notes service is not reachable here. AI notes work on the published site.",
      };
    }
    const data: unknown = await res.json().catch(() => null);
    const obj = (data && typeof data === "object" ? data : {}) as {
      ok?: boolean;
      code?: string;
      message?: string;
      notes?: Array<{ title?: string; note?: string }>;
    };

    if (res.status === 503 && obj.code === "ai_not_configured") {
      return { ok: false, code: "not_configured", message: "AI notes are not switched on for this site yet." };
    }
    if (!res.ok || !obj.ok || !Array.isArray(obj.notes)) {
      return {
        ok: false,
        code: "error",
        message: typeof obj.message === "string" ? obj.message : "The notes service did not answer.",
      };
    }
    return {
      ok: true,
      notes: obj.notes.map((n) => ({
        title: typeof n?.title === "string" ? n.title.slice(0, 120) : "",
        note: typeof n?.note === "string" ? n.note.slice(0, 600) : "",
      })),
    };
  } catch {
    return { ok: false, code: "error", message: "No connection to the notes service." };
  }
}
