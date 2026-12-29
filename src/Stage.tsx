import { useEffect, useRef, useState } from "react";
import { loadImage, paintStep } from "./render";
import { clamp01, uid, type Mark, type Step, type Tool } from "./types";

type Props = {
  step: Step;
  tool: Tool;
  onAddMark: (mark: Mark) => void;
  /** False shows the picture with its marks as-is, without drawing tools. */
  interactive?: boolean;
};

type Drag = { x1: number; y1: number; x2: number; y2: number };

export function Stage({ step, tool, onAddMark, interactive = true }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  useEffect(() => {
    let alive = true;
    setImg(null);
    loadImage(step.image)
      .then((im) => {
        if (alive) setImg(im);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [step.image]);

  useEffect(() => {
    if (img && canvasRef.current) paintStep(canvasRef.current, img, step.marks);
  }, [img, step.marks]);

  const point = (e: React.PointerEvent): Drag => {
    const r = wrapRef.current!.getBoundingClientRect();
    const x = clamp01((e.clientX - r.left) / r.width);
    const y = clamp01((e.clientY - r.top) / r.height);
    return { x1: x, y1: y, x2: x, y2: y };
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore: some browsers do not allow capture here.
    }
    const d = point(e);
    dragRef.current = d;
    setDrag(d);
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const next = point(e);
    const updated = { ...d, x2: next.x2, y2: next.y2 };
    dragRef.current = updated;
    setDrag(updated);
  };

  const finishDrag = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d) return;

    if (tool === "arrow") {
      const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
      let x1 = d.x1;
      let y1 = d.y1;
      if (len < 0.025) {
        // A single click: draw the arrow in from the upper left.
        x1 = clamp01(d.x2 - 0.085);
        y1 = clamp01(d.y2 - 0.075);
        if (Math.hypot(d.x2 - x1, d.y2 - y1) < 0.03) {
          x1 = clamp01(d.x2 + 0.06);
          y1 = clamp01(d.y2 + 0.06);
        }
      }
      onAddMark({ id: uid(), kind: "arrow", x1, y1, x2: d.x2, y2: d.y2 });
    } else {
      const x = Math.min(d.x1, d.x2);
      const y = Math.min(d.y1, d.y2);
      const w = Math.abs(d.x2 - d.x1);
      const h = Math.abs(d.y2 - d.y1);
      if (w > 0.012 && h > 0.012) onAddMark({ id: uid(), kind: "blur", x, y, w, h });
    }
  };

  const cancelDrag = () => {
    dragRef.current = null;
    setDrag(null);
  };

  const blurs = step.marks.filter((m) => m.kind === "blur");
  const live = interactive
    ? { onPointerDown: onDown, onPointerMove: onMove, onPointerUp: finishDrag, onPointerCancel: cancelDrag }
    : {};

  return (
    <div
      ref={wrapRef}
      className={`stage-canvas${interactive ? "" : " is-static"}`}
      style={{ aspectRatio: `${step.width} / ${step.height}` }}
      aria-label={interactive ? "Step picture. Draw arrows and blur boxes here." : "Step picture"}
      {...live}
    >
      <canvas ref={canvasRef} />
      {blurs.map((b) => (
        <div
          key={b.id}
          className="blur-outline"
          style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }}
        />
      ))}
      {interactive && drag && tool === "arrow" && (
        <svg className="drag-svg" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          <line
            x1={drag.x1}
            y1={drag.y1}
            x2={drag.x2}
            y2={drag.y2}
            stroke="#ffffff"
            strokeWidth="7"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            opacity="0.9"
          />
          <line
            x1={drag.x1}
            y1={drag.y1}
            x2={drag.x2}
            y2={drag.y2}
            stroke="#0e8c84"
            strokeWidth="4"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      {interactive && drag && tool === "blur" && (
        <div
          className="blur-draft"
          style={{
            left: `${Math.min(drag.x1, drag.x2) * 100}%`,
            top: `${Math.min(drag.y1, drag.y2) * 100}%`,
            width: `${Math.abs(drag.x2 - drag.x1) * 100}%`,
            height: `${Math.abs(drag.y2 - drag.y1) * 100}%`,
          }}
        />
      )}
    </div>
  );
}
