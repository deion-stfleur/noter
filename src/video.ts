import { captureFrame, changedRatio, frameFingerprint, sampleScreen } from "./capture";
import { changeBox, ringFromBox, SAMPLE_W, type Ring } from "./focus";
import { scrubCandidates, type Candidate } from "./scrub";
import { uid, type Mark, type Step } from "./types";

const CHANGE_THRESHOLD = 0.0035;
const MAX_SAMPLES = 150;
const MAX_STEPS = 40;
const MIN_GAP = 0.4;

function seek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener("seeked", finish);
      resolve();
    };
    video.addEventListener("seeked", finish);
    video.currentTime = Math.max(0, time);
    window.setTimeout(finish, 2500);
  });
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(() => resolve());
    } else {
      window.setTimeout(resolve, 30);
    }
  });
}

/**
 * Turn an uploaded screen recording into steps.
 * Noter looks at the video every moment or so and keeps a picture each time the screen changes.
 */
export async function stepsFromVideo(
  file: File,
  onProgress?: (ratio: number) => void,
): Promise<Step[]> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      const ok = () => resolve();
      const bad = () => reject(new Error("This video could not be read. Try an MP4, MOV or WebM video."));
      video.addEventListener("loadeddata", ok, { once: true });
      video.addEventListener("error", bad, { once: true });
      window.setTimeout(() => {
        if (video.readyState >= 2) resolve();
        else reject(new Error("This video took too long to open."));
      }, 15000);
      video.load();
    });
    if (!video.videoWidth || !video.videoHeight) {
      throw new Error("This video has no picture. Pick a screen recording.");
    }

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const sampleCanvas = document.createElement("canvas");
    const fpCanvas = document.createElement("canvas");
    const cands: Candidate[] = [];
    let baseline: Uint8ClampedArray | null = null;

    const addStep = (ring: Ring | null) => {
      const frame = captureFrame(video);
      if (!frame) return;
      const fp = frameFingerprint(video, fpCanvas);
      if (!fp) return;
      const marks: Mark[] = ring ? [{ id: uid(), kind: "ring", ...ring }] : [];
      cands.push({
        step: {
          id: uid(),
          image: frame.image,
          width: frame.width,
          height: frame.height,
          title: "",
          note: "",
          marks,
          at: Math.round((video.currentTime || 0) * 1000),
        },
        fp,
      });
    };

    const gap = duration > 0 ? Math.max(MIN_GAP, duration / MAX_SAMPLES) : MIN_GAP;
    let t = 0;
    let first = true;
    for (let i = 0; i < MAX_SAMPLES; i++) {
      await seek(video, duration > 0 ? Math.min(t, Math.max(0, duration - 0.05)) : 0);
      await nextFrame();
      if (video.readyState < 2) break;
      const data = sampleScreen(sampleCanvas, video);
      if (!data) break;
      if (first || !baseline) {
        baseline = data;
        addStep(null);
        first = false;
      } else if (changedRatio(baseline, data) > CHANGE_THRESHOLD) {
        if (cands.length < MAX_STEPS) {
          const box = changeBox(baseline, data, SAMPLE_W, data.length / 4 / SAMPLE_W);
          addStep(box ? ringFromBox(box) : null);
        }
        baseline = data;
      }
      onProgress?.(duration > 0 ? Math.min(1, t / duration) : 1);
      if (duration <= 0) break;
      t += gap;
      if (t > duration) break;
    }

    if (cands.length === 0) {
      throw new Error("Noter could not find any steps in this video. Try a longer recording.");
    }
    // Drop frames that look the same or flicker back to the last picture.
    return scrubCandidates(cands).steps.slice(0, MAX_STEPS);
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
