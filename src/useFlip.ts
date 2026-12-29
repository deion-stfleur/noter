import { useLayoutEffect, useRef } from "react";

/**
 * Slide list items to their new places when the order changes.
 * Items need a `data-flip-id` attribute. Typing or height changes do not animate.
 */
export function useFlip(ref: React.RefObject<HTMLElement | null>, orderKey: string) {
  const prevTops = useRef<Map<string, number>>(new Map());
  const prevOrder = useRef<string>("");

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-flip-id]"));
    const order = nodes.map((n) => n.dataset.flipId ?? "").join("|");
    const nextTops = new Map<string, number>();
    for (const node of nodes) nextTops.set(node.dataset.flipId ?? "", node.getBoundingClientRect().top);

    const reordered = prevOrder.current !== "" && prevOrder.current !== order;
    const reduce =
      typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reordered && !reduce) {
      for (const node of nodes) {
        const id = node.dataset.flipId ?? "";
        const oldTop = prevTops.current.get(id);
        const newTop = nextTops.get(id);
        if (oldTop === undefined || newTop === undefined) continue;
        const dy = oldTop - newTop;
        if (Math.abs(dy) < 1) continue;
        node.style.transition = "none";
        node.style.transform = `translateY(${dy}px)`;
        void node.offsetHeight;
        node.style.transition = "transform 340ms cubic-bezier(.2,.8,.2,1)";
        node.style.transform = "";
        window.setTimeout(() => {
          if (node.style.transform === "") node.style.transition = "";
        }, 380);
      }
    }

    prevTops.current = nextTops;
    prevOrder.current = order;
  }, [orderKey, ref]);
}
