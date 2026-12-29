import { uid, type DeadSpot, type Step, type ViewMode } from "./types";

export type SavedGuide = {
  id: string;
  title: string;
  steps: Step[];
  deadSpots: DeadSpot[];
  /** The public link id, once the guide has been shared. */
  shareId?: string;
  /** The viewing mode the link opens in. */
  shareMode?: ViewMode;
  createdAt: number;
  /** Time of the last change. */
  savedAt: number;
};

/** Short copy of a guide for the My guides list. */
export type GuideSummary = {
  id: string;
  title: string;
  stepCount: number;
  updatedAt: number;
  shareId?: string;
  cover?: string;
};

const DB_NAME = "snapstep";
const STORE = "guide";
/** Older builds saved one guide under this key. It is moved to its own id on first load. */
const LEGACY_KEY = "current";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser has no local storage."));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open storage."));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Storage request failed."));
      tx.onabort = () => reject(tx.error ?? new Error("Storage write failed."));
    });
  } finally {
    db.close();
  }
}

/** Fill in missing fields, so older saved guides still load. */
function normalize(raw: unknown): SavedGuide | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Partial<SavedGuide>;
  if (!Array.isArray(d.steps)) return null;
  const savedAt = typeof d.savedAt === "number" ? d.savedAt : Date.now();
  const shareMode =
    d.shareMode === "scroll" || d.shareMode === "video" || d.shareMode === "slides"
      ? d.shareMode
      : undefined;
  return {
    id: typeof d.id === "string" ? d.id : "",
    title: typeof d.title === "string" ? d.title : "",
    steps: d.steps.map((s) => ({
      ...s,
      image: typeof s.image === "string" ? s.image : "",
      width: typeof s.width === "number" ? s.width : 0,
      height: typeof s.height === "number" ? s.height : 0,
      title: typeof s.title === "string" ? s.title : "",
      note: typeof s.note === "string" ? s.note : "",
      marks: Array.isArray(s.marks) ? s.marks : [],
    })),
    deadSpots: Array.isArray(d.deadSpots) ? d.deadSpots : [],
    shareId: typeof d.shareId === "string" && d.shareId ? d.shareId : undefined,
    shareMode,
    createdAt: typeof d.createdAt === "number" ? d.createdAt : savedAt,
    savedAt,
  };
}

/** Id of the built-in sample guide (see DEMO_ID in App.tsx). */
const DEMO_ID = "demo-guide";

let legacyChecked = false;

/** Move a guide from the old single-guide key ("current") into the library. */
async function migrateLegacy(): Promise<void> {
  if (legacyChecked) return;
  legacyChecked = true;
  try {
    const raw = await withStore<unknown>("readonly", (s) => s.get(LEGACY_KEY));
    if (!raw) return;
    const g = normalize(raw);
    if (g) {
      const id = g.id && g.id !== LEGACY_KEY ? g.id : uid();
      await withStore("readwrite", (s) => s.put({ ...g, id }, id));
    }
    await withStore("readwrite", (s) => s.delete(LEGACY_KEY));
  } catch {
    legacyChecked = false;
  }
}

/** Every guide saved in this browser, newest first. */
export async function listGuides(): Promise<GuideSummary[]> {
  await migrateLegacy();
  const rows = await withStore<unknown[]>("readonly", (s) => s.getAll() as IDBRequest<unknown[]>);
  const out: GuideSummary[] = [];
  for (const row of rows) {
    const g = normalize(row);
    if (!g || !g.id) continue;
    // The sample guide opens from its own button. Keep it out of My guides.
    if (g.id === DEMO_ID) continue;
    const cover = g.steps.find((s) => s.image && s.width > 0 && s.height > 0);
    out.push({
      id: g.id,
      title: g.title.trim() || "Untitled guide",
      stepCount: g.steps.filter((s) => (s.kind ?? "step") === "step").length,
      updatedAt: g.savedAt,
      shareId: g.shareId,
      cover: cover?.image,
    });
  }
  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out;
}

/** Read one saved guide. Returns null when it is not in this browser. */
export async function loadGuide(id: string): Promise<SavedGuide | null> {
  await migrateLegacy();
  if (!id || id === LEGACY_KEY) return null;
  try {
    const raw = await withStore<unknown>("readonly", (s) => s.get(id));
    const g = normalize(raw);
    if (!g) return null;
    g.id = id;
    return g;
  } catch {
    return null;
  }
}

/** Write the guide to this browser. Returns false when the browser refuses. */
export async function saveGuide(guide: SavedGuide): Promise<boolean> {
  try {
    await withStore("readwrite", (s) => s.put(guide, guide.id));
    return true;
  } catch {
    return false;
  }
}

/** Remove a guide from this browser. A shared link stays online. */
export async function deleteGuide(id: string): Promise<void> {
  try {
    await withStore("readwrite", (s) => s.delete(id));
  } catch {
    // Nothing to delete, or storage is blocked.
  }
}
