import { Stage } from "./Stage";
import {
  IconBulb,
  IconCamera,
  IconChevronDown,
  IconChevronUp,
  IconDuplicate,
  IconGrip,
  IconHeading,
  IconImage,
  IconMore,
  IconSpark,
  IconTrash,
  IconUpload,
  IconWarn,
} from "./icons";
import { hasPicture, kindOf, type Mark, type SectionKind, type Step, type Tool } from "./types";

export type CardActions = {
  onSelect: (id: string) => void;
  onPatch: (id: string, patch: Partial<Step>) => void;
  onAddMark: (id: string, mark: Mark) => void;
  onAcceptAi: (id: string) => void;
  onRemove: (id: string) => void;
  onDuplicate: (id: string) => void;
  onMove: (id: string, to: number) => void;
  onToggleMore: (id: string | null) => void;
  onStartDrag: (e: React.DragEvent, id: string) => void;
  onEndDrag: () => void;
  onPickPicture: (id: string) => void;
};

type Props = {
  step: Step;
  number: number | null;
  index: number;
  count: number;
  active: boolean;
  tool: Tool;
  dragging: boolean;
  dropBefore: boolean;
  dropAfter: boolean;
  moreOpen: boolean;
  actions: CardActions;
};

export function kindIcon(kind: SectionKind, size = 14) {
  if (kind === "tip") return <IconBulb size={size} />;
  if (kind === "alert") return <IconWarn size={size} />;
  if (kind === "header") return <IconHeading size={size} />;
  if (kind === "capture") return <IconCamera size={size} />;
  return null;
}

export function SectionCard({
  step,
  number,
  index,
  count,
  active,
  tool,
  dragging,
  dropBefore,
  dropAfter,
  moreOpen,
  actions,
}: Props) {
  const kind = kindOf(step);
  const picture = hasPicture(step);
  const cls = [
    "sec-card",
    `kind-${kind}`,
    active ? "is-active" : "",
    dragging ? "is-dragging" : "",
    dropBefore ? "drop-before" : "",
    dropAfter ? "drop-after" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const titlePlaceholder =
    kind === "step"
      ? "Describe the action. For example: Click “New invoice”"
      : kind === "tip"
        ? "Tip heading"
        : kind === "alert"
          ? "Alert heading"
          : "Section heading";

  return (
    <article
      className={cls}
      data-sec-id={step.id}
      data-flip-id={step.id}
      onMouseDown={(e) => {
        const t = e.target as HTMLElement;
        if (t.closest("button, input, textarea, a, .stage-canvas")) return;
        actions.onSelect(step.id);
      }}
      onFocusCapture={() => actions.onSelect(step.id)}
    >
      <header className="sec-head">
        <button
          type="button"
          className="sec-grip"
          draggable
          onDragStart={(e) => actions.onStartDrag(e, step.id)}
          onDragEnd={actions.onEndDrag}
          title="Drag to move"
          aria-label="Drag to move this section"
        >
          <IconGrip />
        </button>
        <span className={`sec-badge badge-${kind}`} aria-hidden="true">
          {kind === "step" ? number : kindIcon(kind, 15)}
        </span>
        {kind === "capture" ? (
          <span className="sec-capture-label">Picture</span>
        ) : (
          <input
            id={`sec-title-${step.id}`}
            className={`sec-title-input${kind === "header" ? " is-header" : ""}`}
            value={step.title}
            onChange={(e) => actions.onPatch(step.id, { title: e.target.value, aiDraft: false })}
            placeholder={titlePlaceholder}
            aria-label={kind === "step" ? "Step title" : kind === "header" ? "Section heading" : "Box heading"}
            maxLength={kind === "header" ? 90 : 120}
          />
        )}
        <div className="sec-actions">
          <button
            type="button"
            className="sec-icon-btn danger"
            onClick={() => actions.onRemove(step.id)}
            title="Delete section"
            aria-label="Delete section"
          >
            <IconTrash size={16} />
          </button>
          <div className="more-wrap">
            <button
              type="button"
              className={`sec-icon-btn${moreOpen ? " on" : ""}`}
              onClick={() => actions.onToggleMore(moreOpen ? null : step.id)}
              title="More actions"
              aria-label="More actions"
              aria-expanded={moreOpen}
            >
              <IconMore />
            </button>
            {moreOpen && (
              <div className="more-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  disabled={index === 0}
                  onClick={() => {
                    actions.onMove(step.id, index - 1);
                    actions.onToggleMore(null);
                  }}
                >
                  <IconChevronUp size={15} /> Move up
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={index === count - 1}
                  onClick={() => {
                    actions.onMove(step.id, index + 2);
                    actions.onToggleMore(null);
                  }}
                >
                  <IconChevronDown size={15} /> Move down
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    actions.onDuplicate(step.id);
                    actions.onToggleMore(null);
                  }}
                >
                  <IconDuplicate size={15} /> Duplicate
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="danger"
                  onClick={() => {
                    actions.onRemove(step.id);
                    actions.onToggleMore(null);
                  }}
                >
                  <IconTrash size={15} /> Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {step.aiDraft && (
        <div className="ai-row">
          <span className="ai-chip">
            <IconSpark size={13} /> AI draft
          </span>
          <span className="ai-row-hint">Check the picture. Edit the text if it is wrong.</span>
          <button type="button" className="chip-btn" onClick={() => actions.onAcceptAi(step.id)}>
            Accept this note
          </button>
        </div>
      )}

      {(kind === "step" || kind === "capture") &&
        (picture ? (
          <div
            className="sec-shot"
            onClick={() => {
              if (!active) actions.onSelect(step.id);
            }}
          >
            <Stage
              step={step}
              tool={tool}
              interactive={active}
              onAddMark={(m) => actions.onAddMark(step.id, m)}
            />
          </div>
        ) : (
          <div className="sec-nophoto">
            <span className="sec-nophoto-ic">
              <IconImage size={22} />
            </span>
            <p>{kind === "capture" ? "Add a picture for this section." : "This step has no picture yet."}</p>
            <button type="button" className="btn ghost sm" onClick={() => actions.onPickPicture(step.id)}>
              <IconUpload size={14} /> Choose a picture
            </button>
          </div>
        ))}

      {kind === "step" && (
        <textarea
          className="sec-note"
          rows={2}
          value={step.note}
          onChange={(e) => actions.onPatch(step.id, { note: e.target.value, aiDraft: false })}
          placeholder="Add a note under the picture. Keep it short and clear."
          aria-label="Step note"
          maxLength={600}
        />
      )}
      {(kind === "tip" || kind === "alert") && (
        <textarea
          className="sec-note"
          rows={2}
          value={step.note}
          onChange={(e) => actions.onPatch(step.id, { note: e.target.value })}
          placeholder={kind === "tip" ? "Write the tip here." : "Write the warning here."}
          aria-label={kind === "tip" ? "Tip text" : "Alert text"}
          maxLength={600}
        />
      )}
      {kind === "header" && (
        <input
          className="sec-sub"
          value={step.note}
          onChange={(e) => actions.onPatch(step.id, { note: e.target.value })}
          placeholder="Add a short line under the heading (optional)"
          aria-label="Section subtext"
          maxLength={300}
        />
      )}
      {kind === "capture" && (
        <input
          className="sec-sub"
          value={step.note}
          onChange={(e) => actions.onPatch(step.id, { note: e.target.value })}
          placeholder="Add a caption (optional)"
          aria-label="Picture caption"
          maxLength={300}
        />
      )}
    </article>
  );
}
