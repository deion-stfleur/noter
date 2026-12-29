import type { DeadSpot, Step } from "./types";

export type Candidate = {
  step: Step;
  fp: Uint8Array;
};

export type ScrubResult = {
  steps: Step[];
  deadSpots: DeadSpot[];
};

/**
 * Mean absolute grayscale difference (0..255) below which two frames look the same.
 * Timer ticks, blinking carets, cursor moves and small hover tints fall below this.
 * A menu or dialog opening, a new page, or a filled field sits well above it.
 */
const DUP_THRESHOLD = 1.1;

function diff(a: Uint8Array, b: Uint8Array): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Math.abs(a[i] - b[i]);
  return sum / n;
}

function toDead(step: Step, reason: DeadSpot["reason"]): DeadSpot {
  return {
    id: step.id,
    image: step.image,
    width: step.width,
    height: step.height,
    at: step.at,
    reason,
  };
}

/**
 * Analyze the captured frames and keep only real actions.
 * A frame is removed when the screen looks the same as the last kept step (idle time),
 * or when it is a quick change that goes straight back to the last kept step (a flicker).
 */
export function scrubCandidates(cands: Candidate[]): ScrubResult {
  if (cands.length === 0) return { steps: [], deadSpots: [] };

  const steps: Step[] = [cands[0].step];
  const deadSpots: DeadSpot[] = [];
  let lastFp = cands[0].fp;

  for (let i = 1; i < cands.length; i++) {
    const cand = cands[i];
    if (diff(lastFp, cand.fp) < DUP_THRESHOLD) {
      // Same picture as the last kept step: nothing happened here.
      deadSpots.push(toDead(cand.step, "same"));
      continue;
    }
    // A quick change that returns to the last kept picture is a flicker, not an action.
    if (i + 1 < cands.length && diff(lastFp, cands[i + 1].fp) < DUP_THRESHOLD) {
      deadSpots.push(toDead(cand.step, "flash"));
      continue;
    }
    steps.push(cand.step);
    lastFp = cand.fp;
  }

  return { steps, deadSpots };
}
