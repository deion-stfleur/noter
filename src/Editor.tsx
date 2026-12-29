import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { buildGuideHtml, downloadGuide } from "./export";
import {
  IconArrowTool,
  IconBlur,
  IconBulb,
  IconCamera,
  IconChevronRight,
  IconDownload,
  IconGrip,
  IconHeading,
  IconLogo,
  IconPlus,
  IconShare,
  IconSpark,
  IconStepAdd,
  IconTrash,
  IconUndo,
  IconUpload,
  IconWarn,
  IconX,
} from "./icons";
import { checkNotes, fetchNotes, shrinkForNotes } from "./notes";
import { SectionCard, kindIcon, type CardActions } from "./SectionCard";
import { ShareDialog } from "./ShareDialog";
import { ThemeToggle } from "./theme";
import { imageFromFile } from "./upload";
import { useFlip } from "./useFlip";
import {
  hasPicture,
  kindOf,
  makeSection,
  uid,
  type DeadSpot,
  type Mark,
  type SectionKind,
  type Step,
  type Tool,
  type ViewMode,
} from "./types";

type AiStatus = "idle" | "working" | "done" | "not_configured" | "error";
type AiState = { status: AiStatus; done: number; total: number; message?: string };

type Props = {
  steps: Step[];
  setSteps: React.Dispatch<React.SetStateAction<Step[]>>;
  title: string;
  setTitle: (t: string) => void;
  deadSpots: DeadSpot[];
  setDeadSpots: React.Dispatch<React.SetStateAction<DeadSpot[]>>;
  autoNotes: boolean;
  onAutoNotesDone: () => void;
  onHome: () => void;
  onLibrary: () => void;
  onRecordAgain: () => void;
  canRecord: boolean;
  onAddPictures: () => void;
  shareId: string | null;
  shareMode: ViewMode;
  onShared: (id: string, mode: ViewMode) => void;
};

const AI_BATCH = 3;

const ADD_OPTIONS: { kind: SectionKind; label: string; hint: string; icon: React.ReactNode }[] = [
  { kind: "step", label: "Step", hint: "Numbered step with a picture and notes", icon: <IconStepAdd /> },
  { kind: "tip", label: "Tip", hint: "Green tip box", icon: <IconBulb /> },
  { kind: "alert", label: "Alert", hint: "Red warning box", icon: <IconWarn /> },
  { kind: "capture", label: "Capture", hint: "Add a picture from a file", icon: <IconCamera /> },
  { kind: "header", label: "Header", hint: "Big heading to split the guide", icon: <IconHeading /> },
];

function AddMenu({ onPick }: { onPick: (kind: SectionKind) => void }) {
  return (
    <div className="add-menu" role="menu" aria-label="Add a section">
      {ADD_OPTIONS.map((o) => (
        <button
          key={o.kind}
          type="button"
          role="menuitem"
          className="add-opt"
          onClick={() => onPick(o.kind)}
          title={o.hint}
        >
          <span className="add-opt-ic">{o.icon}</span>
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

function fmtAt(ms?: number): string {
  if (typeof ms !== "number") return "";
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function rowLabel(s: Step, number: number): string {
  const kind = kindOf(s);
  const title = s.title.trim();
  if (kind === "step") return title || `Step ${number}`;
  if (kind === "tip") return title || "Tip";
  if (kind === "alert") return title || "Alert";
  if (kind === "header") return title || "Header";
  return s.note.trim() || "Picture";
}

function pickFile(onPick: (file: File) => void) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/webp,image/*";
  input.style.display = "none";
  input.onchange = () => {
    const file = input.files?.[0];
    input.remove();
    if (file) onPick(file);
  };
  document.body.appendChild(input);
  input.click();
}

export function Editor({
  steps,
  setSteps,
  title,
  setTitle,
  deadSpots,
  setDeadSpots,
  autoNotes,
  onAutoNotesDone,
  onHome,
  onLibrary,
  onRecordAgain,
  canRecord,
  onAddPictures,
  shareId,
  shareMode,
  onShared,
}: Props) {
  const [activeId, setActiveId] = useState<string | null>(steps[0]?.id ?? null);
  const [tool, setTool] = useState<Tool>("arrow");
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [ai, setAi] = useState<AiState>({ status: "idle", done: 0, total: 0 });
  const [deadOpen, setDeadOpen] = useState(false);
  const [addIndex, setAddIndex] = useState<number | null>(null);
  const [moreId, setMoreId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [scrollTarget, setScrollTarget] = useState<string | null>(null);

  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  const aiRunningRef = useRef(false);
  const mountedRef = useRef(true);
  const notesCheckedRef = useRef(false);
  const listRef = useRef<HTMLOListElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  const active = steps.find((s) => s.id === activeId) ?? steps[0] ?? null;
  const activeIndex = active ? steps.findIndex((s) => s.id === active.id) : -1;

  const numbers = useMemo(() => {
    const map = new Map<string, number>();
    let n = 0;
    for (const s of steps) if (kindOf(s) === "step") map.set(s.id, ++n);
    return map;
  }, [steps]);
  const stepCount = numbers.size;

  const drafts = steps.filter((s) => s.aiDraft).length;
  const blanks = steps.filter(
    (s) => kindOf(s) === "step" && hasPicture(s) && !s.title.trim() && !s.note.trim() && !s.aiDraft,
  ).length;
  const aiWorking = ai.status === "working";
  const showReview =
    !!active &&
    (aiWorking || ai.status === "not_configured" || ai.status === "error" || drafts > 0 || blanks > 0);

  const orderKey = steps.map((s) => s.id).join("|");
  useFlip(listRef, orderKey);
  useFlip(cardsRef, orderKey);

  function scrollToSection(id: string) {
    const root = cardsRef.current;
    if (!root) return;
    const el = root.querySelector<HTMLElement>(`[data-sec-id="${id}"]`);
    if (!el) return;
    const reduce =
      typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  // Scroll a card into view after it is added, duplicated or put back.
  useEffect(() => {
    if (!scrollTarget) return;
    scrollToSection(scrollTarget);
    setScrollTarget(null);
  }, [scrollTarget, steps]);

  // Tell the user right away when AI notes are off, instead of waiting for a click.
  useEffect(() => {
    if (notesCheckedRef.current || autoNotes || ai.status !== "idle" || blanks === 0) return;
    notesCheckedRef.current = true;
    let alive = true;
    void checkNotes().then((health) => {
      if (!alive || !health || health.configured) return;
      setAi((prev) => (prev.status === "idle" ? { status: "not_configured", done: 0, total: 0 } : prev));
    });
    return () => {
      alive = false;
    };
  }, [autoNotes, ai.status, blanks]);

  useEffect(() => {
    if (steps.length > 0 && !steps.some((s) => s.id === activeId)) {
      setActiveId(steps[0].id);
    }
  }, [steps, activeId]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Put the cursor in a section title right after it is added.
  useEffect(() => {
    if (!focusId) return;
    scrollToSection(focusId);
    const el = document.getElementById(`sec-title-${focusId}`) as HTMLInputElement | null;
    if (el) {
      el.focus({ preventScroll: true });
      el.select();
    }
    setFocusId(null);
  }, [focusId, steps]);

  // Close the add menu and the more menu on a click outside or on Escape.
  useEffect(() => {
    if (addIndex === null && moreId === null) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t && typeof t.closest === "function" && (t.closest(".add-wrap") || t.closest(".more-wrap"))) return;
      setAddIndex(null);
      setMoreId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAddIndex(null);
        setMoreId(null);
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [addIndex, moreId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowLeft" && activeIndex > 0) {
        const id = steps[activeIndex - 1].id;
        setActiveId(id);
        scrollToSection(id);
      }
      if (e.key === "ArrowRight" && activeIndex >= 0 && activeIndex < steps.length - 1) {
        const id = steps[activeIndex + 1].id;
        setActiveId(id);
        scrollToSection(id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [steps, activeIndex]);

  // Ask AI to write notes for steps that have none yet.
  const writeAiNotes = async () => {
    if (aiRunningRef.current) return;
    const targets = stepsRef.current.filter(
      (s) => kindOf(s) === "step" && hasPicture(s) && !s.title.trim() && !s.note.trim(),
    );
    if (targets.length === 0) return;
    aiRunningRef.current = true;
    setAi({ status: "working", done: 0, total: targets.length });
    let done = 0;
    let wrote = 0;
    let failed: { code: "not_configured" | "error"; message: string } | null = null;

    for (let i = 0; i < targets.length; i += AI_BATCH) {
      const batch = targets.slice(i, i + AI_BATCH);
      const images = await Promise.all(batch.map((s) => shrinkForNotes(s.image)));
      if (!mountedRef.current) {
        aiRunningRef.current = false;
        return;
      }
      const res = await fetchNotes(images);
      if (!mountedRef.current) {
        aiRunningRef.current = false;
        return;
      }
      if (!res.ok) {
        failed = { code: res.code, message: res.message };
        break;
      }
      const byId = new Map<string, { title: string; note: string }>();
      batch.forEach((s, j) => byId.set(s.id, res.notes[j] ?? { title: "", note: "" }));
      for (const n of byId.values()) {
        if (n.title.trim() || n.note.trim()) wrote += 1;
      }
      setSteps((prev) =>
        prev.map((s) => {
          const n = byId.get(s.id);
          if (!n || s.title.trim() || s.note.trim()) return s;
          const t = n.title.trim();
          const b = n.note.trim();
          if (!t && !b) return s;
          return { ...s, title: t, note: b, aiDraft: true };
        }),
      );
      done += batch.length;
      setAi({ status: "working", done, total: targets.length });
    }

    aiRunningRef.current = false;
    if (!mountedRef.current) return;
    if (failed) {
      setAi({
        status: failed.code === "not_configured" ? "not_configured" : "error",
        done,
        total: targets.length,
        message: failed.message,
      });
      return;
    }
    setAi({ status: "done", done, total: targets.length });
    if (wrote > 0) {
      setToast(`AI drafted notes for ${wrote} ${wrote === 1 ? "step" : "steps"}. Check them, then accept or edit.`);
    }
  };

  // Write notes for a fresh recording as soon as the editor opens.
  useEffect(() => {
    if (!autoNotes) return;
    onAutoNotesDone();
    void writeAiNotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoNotes]);

  const acceptStep = (id: string) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, aiDraft: false } : s)));
  };

  const acceptAll = () => {
    setSteps((prev) => prev.map((s) => (s.aiDraft ? { ...s, aiDraft: false } : s)));
    setToast("Guide accepted. You can still edit any section.");
  };

  const patchSection = (id: string, patch: Partial<Step>) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const addMark = (id: string, mark: Mark) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, marks: [...s.marks, mark] } : s)));
  };

  const undo = () => {
    if (!active || active.marks.length === 0) return;
    setSteps((prev) =>
      prev.map((s) => (s.id === active.id ? { ...s, marks: s.marks.slice(0, -1) } : s)),
    );
  };

  const insertSection = (section: Step, at: number) => {
    setSteps((prev) => {
      const next = [...prev];
      const pos = Math.max(0, Math.min(next.length, at));
      next.splice(pos, 0, section);
      return next;
    });
    setActiveId(section.id);
    setScrollTarget(section.id);
    setAddIndex(null);
  };

  const addSection = (kind: SectionKind, at: number) => {
    const section = makeSection(kind);
    insertSection(section, at);
    if (kind !== "capture") setFocusId(section.id);
  };

  const chooseAdd = (kind: SectionKind, at: number) => {
    if (kind !== "capture") {
      addSection(kind, at);
      return;
    }
    setAddIndex(null);
    pickFile(async (file) => {
      try {
        const pic = await imageFromFile(file);
        insertSection({ ...makeSection("capture"), ...pic }, at);
      } catch (err) {
        setToast((err as Error).message || "That picture could not be used.");
      }
    });
  };

  const pickPicture = (id: string) => {
    pickFile(async (file) => {
      try {
        const pic = await imageFromFile(file);
        patchSection(id, pic);
        setFocusId(id);
      } catch (err) {
        setToast((err as Error).message || "That picture could not be used.");
      }
    });
  };

  const removeSection = (id: string) => {
    const i = steps.findIndex((s) => s.id === id);
    if (i < 0) return;
    const next = steps[i + 1] ?? steps[i - 1] ?? null;
    if (id === active?.id) setActiveId(next ? next.id : null);
    setSteps((prev) => prev.filter((s) => s.id !== id));
    setMoreId(null);
  };

  const moveSection = (id: string, beforeIndex: number) => {
    setSteps((prev) => {
      const from = prev.findIndex((s) => s.id === id);
      if (from < 0) return prev;
      const next = [...prev];
      const [item] = next.splice(from, 1);
      let to = beforeIndex;
      if (from < to) to -= 1;
      to = Math.max(0, Math.min(next.length, to));
      if (to === from) return prev;
      next.splice(to, 0, item);
      return next;
    });
  };

  const duplicateSection = (id: string) => {
    const i = steps.findIndex((s) => s.id === id);
    if (i < 0) return;
    const src = steps[i];
    const copy: Step = {
      ...src,
      id: uid(),
      aiDraft: false,
      at: undefined,
      marks: src.marks.map((m) => ({ ...m, id: uid() })),
    };
    setSteps((prev) => {
      const next = [...prev];
      next.splice(i + 1, 0, copy);
      return next;
    });
    setActiveId(copy.id);
    setFocusId(copy.id);
  };

  const startDrag = (e: React.DragEvent, id: string) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
    setDragId(id);
    setMoreId(null);
    setAddIndex(null);
  };

  const endDrag = () => {
    setDragId(null);
    setDropIndex(null);
  };

  const overList = (e: React.DragEvent<HTMLElement>) => {
    if (!dragId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-sec-id]"));
    let idx = items.length;
    for (let i = 0; i < items.length; i++) {
      const r = items[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        idx = i;
        break;
      }
    }
    setDropIndex(idx);
  };

  const dropList = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    if (dragId && dropIndex !== null) moveSection(dragId, dropIndex);
    endDrag();
  };

  const restoreDeadSpot = (id: string) => {
    const spot = deadSpots.find((d) => d.id === id);
    if (!spot) return;
    const step: Step = {
      ...makeSection("step"),
      image: spot.image,
      width: spot.width,
      height: spot.height,
      at: spot.at,
    };
    setSteps((prev) => {
      const next = [...prev, step];
      next.sort((a, b) => (a.at ?? Number.MAX_SAFE_INTEGER) - (b.at ?? Number.MAX_SAFE_INTEGER));
      return next;
    });
    setDeadSpots((prev) => prev.filter((d) => d.id !== id));
    setActiveId(step.id);
    setScrollTarget(step.id);
    setToast("Dead spot put back as a step. Write a note for it, or let AI draft one.");
  };

  const deleteDeadSpots = () => {
    setDeadSpots([]);
    setDeadOpen(false);
    setToast("Dead spots deleted.");
  };

  const leave = () => {
    // The guide stays saved in My guides.
    onHome();
  };

  const exportGuide = async () => {
    if (!steps.length || exporting) return;
    setExporting(true);
    try {
      const finalTitle = title.trim() || "Untitled guide";
      const html = await buildGuideHtml(finalTitle, steps);
      downloadGuide(finalTitle, html);
      setToast("Guide downloaded. Open it to read, print or share.");
    } catch {
      setToast("Could not make the guide. Please try again.");
    }
    setExporting(false);
  };

  const cardActions: CardActions = {
    onSelect: setActiveId,
    onPatch: patchSection,
    onAddMark: addMark,
    onAcceptAi: acceptStep,
    onRemove: removeSection,
    onDuplicate: duplicateSection,
    onMove: moveSection,
    onToggleMore: setMoreId,
    onStartDrag: startDrag,
    onEndDrag: endDrag,
    onPickPicture: pickPicture,
  };

  const selectStep = (id: string) => {
    setActiveId(id);
    scrollToSection(id);
  };

  const activeHasPicture = !!active && hasPicture(active);

  return (
    <div className="editor">
      <header className="ed-top">
        <button className="brand brand-btn" onClick={leave} title="Back to Noter home">
          <span className="mark">
            <IconLogo />
          </span>
          Noter
        </button>
        <input
          className="ed-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Untitled guide"
          aria-label="Guide title"
          maxLength={90}
        />
        <div className="ed-actions">
          <button className="btn ghost sm ed-guides-btn" onClick={onLibrary}>
            My guides
          </button>
          <button
            className="btn ghost sm ed-share-btn"
            onClick={() => setShareOpen(true)}
            disabled={steps.length === 0}
          >
            <IconShare size={15} /> Share
          </button>
          <button className="btn ghost sm ed-again" onClick={canRecord ? onRecordAgain : onAddPictures}>
            {canRecord ? "Record again" : "Add pictures"}
          </button>
          <button className="btn primary sm" onClick={exportGuide} disabled={exporting || steps.length === 0}>
            <IconDownload size={15} /> {exporting ? "Making guide…" : "Download guide"}
          </button>
          <ThemeToggle />
        </div>
      </header>

      <div className="ed-body">
        <aside className="ed-steps" aria-label="Guide sections">
          <div className="panel-head">
            <h2>Steps</h2>
            <span className="count-pill">{stepCount}</span>
          </div>

          {steps.length > 0 && (
            <ol className="step-list" ref={listRef} onDragOver={overList} onDrop={dropList}>
              {steps.map((s, i) => {
                const kind = kindOf(s);
                const activeRow = active?.id === s.id;
                const label = rowLabel(s, numbers.get(s.id) ?? 0);
                return (
                  <li
                    key={s.id}
                    data-sec-id={s.id}
                    data-flip-id={s.id}
                    className={`step-row kind-${kind}${activeRow ? " active" : ""}${
                      dragId === s.id ? " dragging" : ""
                    }${dragId && dropIndex === i ? " drop-before" : ""}${
                      dragId && dropIndex === steps.length && i === steps.length - 1 ? " drop-after" : ""
                    }`}
                  >
                    <button
                      type="button"
                      className="row-grip"
                      draggable
                      onDragStart={(e) => startDrag(e, s.id)}
                      onDragEnd={endDrag}
                      title="Drag to move"
                      aria-label={`Drag ${label}`}
                    >
                      <IconGrip size={14} />
                    </button>
                    <button
                      type="button"
                      className="step-item"
                      onClick={() => selectStep(s.id)}
                      aria-current={activeRow ? "true" : undefined}
                    >
                      <span className={`step-badge badge-${kind}`}>
                        {kind === "step" ? numbers.get(s.id) : kindIcon(kind, 14)}
                      </span>
                      {hasPicture(s) ? (
                        <img className="step-thumb" src={s.image} alt="" />
                      ) : (
                        <span className="step-thumb step-thumb-empty">{kindIcon(kind, 20)}</span>
                      )}
                      <span className="step-name">{label}</span>
                    </button>
                    <button
                      type="button"
                      className="step-del"
                      onClick={() => removeSection(s.id)}
                      title="Delete section"
                      aria-label={`Delete ${label}`}
                    >
                      <IconTrash size={15} />
                    </button>
                  </li>
                );
              })}
            </ol>
          )}

          {steps.length === 0 && (
            <p className="panel-empty">
              No sections yet. Add a step in the guide, or {canRecord ? "record your screen again" : "add pictures"}.
            </p>
          )}

          {deadSpots.length > 0 && (
            <div className="deadspots">
              <button
                className="deadspots-head"
                onClick={() => setDeadOpen((v) => !v)}
                aria-expanded={deadOpen}
              >
                <span>Dead spots removed</span>
                <span className="count-pill soft">{deadSpots.length}</span>
                <span className={`chev${deadOpen ? " open" : ""}`} aria-hidden="true">
                  <IconChevronRight size={16} />
                </span>
              </button>
              {deadOpen && (
                <>
                  <p className="deadspots-hint">
                    These moments had no real action: the screen looked the same, or changed and
                    went straight back. They are not in the guide. Put one back if you want it, or
                    delete them all.
                  </p>
                  <div className="deadspots-grid">
                    {deadSpots.map((d) => (
                      <div className="deadspot" key={d.id}>
                        <img src={d.image} alt="" />
                        <span
                          className="deadspot-time"
                          title={d.reason === "flash" ? "Changed and went back" : "No real change"}
                        >
                          {fmtAt(d.at) || "idle"}
                        </span>
                        <button
                          className="deadspot-btn"
                          onClick={() => restoreDeadSpot(d.id)}
                          title="Put this picture back as a step"
                        >
                          Restore
                        </button>
                      </div>
                    ))}
                  </div>
                  <button className="btn ghost sm deadspots-del" onClick={deleteDeadSpots}>
                    <IconTrash size={14} /> Delete dead spots
                  </button>
                </>
              )}
            </div>
          )}

          <p className="ed-aside-note">
            Your guide is saved in this browser. Open it any time from My guides. A shared link
            keeps a copy on this site's server. AI notes send small copies of step pictures to
            the site's AI service.
          </p>
        </aside>

        <main className="ed-main">
          {showReview && (
            <div
              className={`review-bar${ai.status === "not_configured" || ai.status === "error" ? " warn" : ""}`}
              role="status"
            >
              <div className="review-text">
                {aiWorking ? (
                  <>
                    <span className="spinner" aria-hidden="true" /> AI is reading the pictures and
                    writing notes… {ai.done} of {ai.total} done
                  </>
                ) : ai.status === "not_configured" ? (
                  <>
                                        <strong>AI notes are off.</strong> This site has no AI key yet, so it cannot write notes. Write your own notes below. To switch AI on, add a free key (for example GEMINI_API_KEY from Google AI Studio) in Sites → Secrets, then reload.
                  </>
                ) : ai.status === "error" ? (
                  <>
                    <strong>AI notes did not finish.</strong> {ai.message || "The notes service did not answer."}{" "}
                    Try again, or write notes yourself.
                  </>
                ) : drafts > 0 ? (
                  <>
                    <strong>
                      AI drafted notes for {drafts} {drafts === 1 ? "step" : "steps"}.
                    </strong>{" "}
                    Check them. Edit anything you like, or accept them all. You have the final say.
                  </>
                ) : (
                  <>
                    <strong>
                      {blanks} {blanks === 1 ? "step has" : "steps have"} no notes yet.
                    </strong>{" "}
                    Write them yourself, or let AI draft them.
                  </>
                )}
              </div>
              <div className="review-actions">
                {ai.status === "error" && !aiWorking && (
                  <button className="btn ghost sm" onClick={() => void writeAiNotes()}>
                    Try again
                  </button>
                )}
                {!aiWorking && ai.status !== "not_configured" && blanks > 0 && (
                  <button className="btn ghost sm" onClick={() => void writeAiNotes()}>
                    <IconSpark size={15} /> Write AI notes
                  </button>
                )}
                {drafts > 0 && !aiWorking && (
                  <button className="btn primary sm" onClick={acceptAll}>
                    Accept all notes
                  </button>
                )}
              </div>
            </div>
          )}

          {steps.length > 0 && (
            <div className="stage-toolbar">
              <div className="seg" role="group" aria-label="Mark tool">
                <button
                  className={tool === "arrow" ? "on" : ""}
                  onClick={() => setTool("arrow")}
                  aria-pressed={tool === "arrow"}
                >
                  <IconArrowTool /> Arrow
                </button>
                <button
                  className={tool === "blur" ? "on" : ""}
                  onClick={() => setTool("blur")}
                  aria-pressed={tool === "blur"}
                >
                  <IconBlur /> Blur
                </button>
              </div>
              <button
                className="btn ghost sm"
                onClick={undo}
                disabled={!active || active.marks.length === 0}
              >
                <IconUndo /> Undo
              </button>
              <span className="tool-hint">
                {activeHasPicture
                  ? tool === "arrow"
                    ? "Drag from the tail to what the arrow should point at. A single click also works."
                    : "Drag a box over private text. Blur is locked into the picture."
                  : "Add a picture to a step to draw arrows and blur boxes."}
              </span>
            </div>
          )}

          {steps.length > 0 ? (
            <div className="sec-list" ref={cardsRef} onDragOver={overList} onDrop={dropList}>
              {steps.map((s, i) => (
                <Fragment key={s.id}>
                  <SectionCard
                    step={s}
                    number={numbers.get(s.id) ?? null}
                    index={i}
                    count={steps.length}
                    active={active?.id === s.id}
                    tool={tool}
                    dragging={dragId === s.id}
                    dropBefore={!!dragId && dropIndex === i}
                    dropAfter={!!dragId && dropIndex === steps.length && i === steps.length - 1}
                    moreOpen={moreId === s.id}
                    actions={cardActions}
                  />
                  <div className={`add-slot${addIndex === i + 1 ? " open" : ""}`}>
                    <span className="add-line" aria-hidden="true" />
                    <div className="add-wrap">
                      <button
                        type="button"
                        className={`add-btn${addIndex === i + 1 ? " open" : ""}`}
                        onClick={() => setAddIndex(addIndex === i + 1 ? null : i + 1)}
                        title="Add a section here"
                        aria-label="Add a section here"
                        aria-expanded={addIndex === i + 1}
                      >
                        {addIndex === i + 1 ? <IconX size={16} /> : <IconPlus size={16} />}
                      </button>
                      {addIndex === i + 1 && <AddMenu onPick={(kind) => chooseAdd(kind, i + 1)} />}
                    </div>
                    <span className="add-line" aria-hidden="true" />
                  </div>
                </Fragment>
              ))}
            </div>
          ) : (
            <div className="empty">
              <h2>No sections in this guide</h2>
              <p>
                {canRecord
                  ? "Record your screen again to catch each action, or add a section by hand."
                  : "Add pictures from your phone to catch each action, or add a section by hand."}{" "}
                Idle time is removed for you, and AI can draft a note for each step.
              </p>
              <div className="empty-actions">
                {canRecord ? (
                  <>
                    <button className="btn primary" onClick={() => addSection("step", 0)}>
                      <IconStepAdd /> Add a step
                    </button>
                    <button className="btn ghost" onClick={onRecordAgain}>
                      Record again
                    </button>
                  </>
                ) : (
                  <>
                    <button className="btn primary" onClick={onAddPictures}>
                      <IconUpload size={16} /> Add pictures
                    </button>
                    <button className="btn ghost" onClick={() => addSection("step", 0)}>
                      <IconStepAdd /> Add a step
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {shareOpen && (
        <ShareDialog
          title={title}
          steps={steps}
          shareId={shareId}
          viewMode={shareMode}
          onShared={onShared}
          onClose={() => setShareOpen(false)}
          onExport={exportGuide}
          exporting={exporting}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
