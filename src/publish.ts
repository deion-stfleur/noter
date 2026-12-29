import { loadImage, paintStep } from "./render";
import { hasPicture, kindOf, type SectionKind, type Step, type ViewMode } from "./types";

export type PublishedSection = {
  kind: SectionKind;
  title: string;
  note: string;
  image?: string;
  width?: number;
  height?: number;
};

export type PublishedGuide = {
  title: string;
  view: ViewMode;
  updatedAt: number;
  sections: PublishedSection[];
};

export type PublishResult =
  | { ok: true; id: string }
  | { ok: false; code: string; message: string };

export type FetchResult =
  | { ok: true; guide: PublishedGuide }
  | { ok: false; message: string };

const MAX_SHARE_WIDTH = 1280;

/** Draw arrows and blur into the picture, then shrink it, so the shared copy is safe and small. */
async function bakeForShare(step: Step): Promise<{ image: string; width: number; height: number }> {
  const img = await loadImage(step.image);
  const canvas = document.createElement("canvas");
  paintStep(canvas, img, step.marks);
  const scale = Math.min(1, MAX_SHARE_WIDTH / canvas.width);
  if (scale < 1) {
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(canvas.width * scale));
    out.height = Math.max(1, Math.round(canvas.height * scale));
    const ctx = out.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, out.width, out.height);
    return { image: out.toDataURL("image/jpeg", 0.84), width: out.width, height: out.height };
  }
  return { image: canvas.toDataURL("image/jpeg", 0.84), width: canvas.width, height: canvas.height };
}

/** Build the guide that the public link will show. */
export async function preparePublished(title: string, steps: Step[], view: ViewMode): Promise<PublishedGuide> {
  const sections: PublishedSection[] = [];
  for (const step of steps) {
    const base: PublishedSection = {
      kind: kindOf(step),
      title: step.title.trim().slice(0, 160),
      note: step.note.trim().slice(0, 1000),
    };
    if (hasPicture(step)) {
      try {
        const baked = await bakeForShare(step);
        base.image = baked.image;
        base.width = baked.width;
        base.height = baked.height;
      } catch {
        // A picture that cannot be loaded is left out of the shared copy.
      }
    }
    sections.push(base);
  }
  return {
    title: title.trim().slice(0, 90) || "Untitled guide",
    view,
    updatedAt: Date.now(),
    sections,
  };
}

/** Create or update the shared guide on the site's server. */
export async function publishGuide(guide: PublishedGuide, id?: string | null): Promise<PublishResult> {
  try {
    const res = await fetch("/api/guides", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(id ? { id, guide } : { guide }),
    });
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("application/json")) {
      return {
        ok: false,
        code: "error",
        message: "Sharing works on the published site. Open Noter there and try again.",
      };
    }
    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; id?: string; code?: string; message?: string }
      | null;
    if (res.ok && data?.ok && typeof data.id === "string") return { ok: true, id: data.id };
    return {
      ok: false,
      code: data?.code ?? "error",
      message: data?.message ?? "The link could not be made. Please try again.",
    };
  } catch {
    return { ok: false, code: "error", message: "No connection. Check your internet and try again." };
  }
}

/** Read a shared guide by the id in its link. */
export async function loadPublished(id: string): Promise<FetchResult> {
  try {
    const res = await fetch(`/api/guides/${encodeURIComponent(id)}`, { cache: "no-store" });
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("application/json")) {
      return { ok: false, message: "The guide service is not reachable here. Open the link on the published site." };
    }
    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; guide?: PublishedGuide; message?: string }
      | null;
    if (res.ok && data?.ok && data.guide && Array.isArray(data.guide.sections)) {
      return { ok: true, guide: data.guide };
    }
    return {
      ok: false,
      message: data?.message ?? "This guide is not here. The link may be wrong, or the guide was removed.",
    };
  } catch {
    return { ok: false, message: "No connection. Check your internet and try again." };
  }
}

/** Send a "Did this help?" vote for a shared guide. */
export async function sendFeedback(id: string, helpful: boolean): Promise<boolean> {
  try {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, helpful }),
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    return !!data?.ok;
  } catch {
    return false;
  }
}

/** The public address of a shared guide. */
export function guideUrl(id: string): string {
  return `${window.location.origin}/g/${id}`;
}

/** Copy text to the clipboard. Returns false when the browser blocks it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Use the older copy method below.
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.readOnly = true;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.top = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
