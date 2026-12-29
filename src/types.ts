export type ArrowMark = {
  id: string;
  kind: "arrow";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type BlurMark = {
  id: string;
  kind: "blur";
  x: number;
  y: number;
  w: number;
  h: number;
};

export type RingMark = {
  id: string;
  kind: "ring";
  /** Centre and radii as fractions of the picture width and height. */
  x: number;
  y: number;
  rx: number;
  ry: number;
};

export type Mark = ArrowMark | BlurMark | RingMark;

export type SectionKind = "step" | "tip" | "alert" | "capture" | "header";

export type ViewMode = "scroll" | "video" | "slides";

export type Step = {
  id: string;
  /** Missing means "step", so older saved guides still load. */
  kind?: SectionKind;
  /** Empty when the section has no picture. */
  image: string;
  width: number;
  height: number;
  title: string;
  note: string;
  marks: Mark[];
  /** True while the title and note are an AI draft that the user has not accepted or edited. */
  aiDraft?: boolean;
  /** Milliseconds from the start of the recording. */
  at?: number;
};

/** A saved picture that had no real action: idle time, a flicker, or a look-alike frame. */
export type DeadSpot = {
  id: string;
  image: string;
  width: number;
  height: number;
  at?: number;
  reason?: "same" | "flash";
};

export type Tool = "arrow" | "blur";

/** A friendly message shown in an error card on the Home or My guides page. */
export type Notice = {
  title: string;
  text: string;
  tip?: string;
};

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export function kindOf(step: Step): SectionKind {
  return step.kind ?? "step";
}

export function isPictureKind(kind: SectionKind): boolean {
  return kind === "step" || kind === "capture";
}

export function hasPicture(step: Step): boolean {
  return isPictureKind(kindOf(step)) && !!step.image && step.width > 0 && step.height > 0;
}

/** A new, empty section of the given kind. */
export function makeSection(kind: SectionKind): Step {
  return {
    id: uid(),
    kind,
    image: "",
    width: 0,
    height: 0,
    title: kind === "tip" ? "Tip!" : kind === "alert" ? "Alert!" : "",
    note: "",
    marks: [],
  };
}
