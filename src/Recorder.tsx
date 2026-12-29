import { useEffect, useRef, useState } from "react";
import { captureFrame, changedRatio, frameFingerprint, sampleScreen } from "./capture";
import { changeBox, ringFromBox, SAMPLE_W, type Ring } from "./focus";
import { scrubCandidates, type Candidate } from "./scrub";
import { uid, type DeadSpot, type Mark, type Step } from "./types";
import { IconChevronRight, IconLogo, IconPlus } from "./icons";

const WORKER_SRC =
  'let id=null;self.onmessage=function(e){if(e.data==="start"){clearInterval(id);id=setInterval(function(){self.postMessage(1)},380);}else{clearInterval(id);id=null;}};';

const CHANGE_THRESHOLD = 0.0035; // share of pixels that must change
const SETTLE_MS = 520; // wait for the screen to stop moving
const MAX_PENDING_MS = 6000; // save anyway if the screen keeps moving

function fmt(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

type Props = {
  stream: MediaStream;
  onDone: (steps: Step[], deadSpots: DeadSpot[]) => void;
  onCancel: () => void;
};

export function Recorder({ stream, onDone, onCancel }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const candsRef = useRef<Candidate[]>([]);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  const finishedRef = useRef(false);
  const startRef = useRef(Date.now());
  const baselineRef = useRef<Uint8ClampedArray | null>(null);
  const prevRef = useRef<Uint8ClampedArray | null>(null);
  const pendingRef = useRef(false);
  const pendingSinceRef = useRef(0);
  const lastChangeRef = useRef(0);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fpCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [steps, setSteps] = useState<Step[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [flashKey, setFlashKey] = useState(0);
  const [status, setStatus] = useState("Starting screen share…");

  const captureStep = (ring: Ring | null = null) => {
    const video = videoRef.current;
    if (!video) return;
    const frame = captureFrame(video);
    if (!frame) return;
    if (!fpCanvasRef.current) fpCanvasRef.current = document.createElement("canvas");
    const fp = frameFingerprint(video, fpCanvasRef.current);
    if (!fp) return;
    const marks: Mark[] = ring ? [{ id: uid(), kind: "ring", ...ring }] : [];
    const step: Step = {
      id: uid(),
      image: frame.image,
      width: frame.width,
      height: frame.height,
      title: "",
      note: "",
      marks,
      at: Date.now() - startRef.current,
    };
    candsRef.current = [...candsRef.current, { step, fp }];
    pendingRef.current = false;
    setSteps(candsRef.current.map((c) => c.step));
    setFlashKey((k) => k + 1);
  };

  const resetBaseline = () => {
    const video = videoRef.current;
    if (!video) return;
    if (!sampleCanvasRef.current) sampleCanvasRef.current = document.createElement("canvas");
    const fresh = sampleScreen(sampleCanvasRef.current, video);
    baselineRef.current = fresh;
    prevRef.current = fresh;
    pendingRef.current = false;
  };

  const tick = () => {
    if (finishedRef.current) return;
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    if (!sampleCanvasRef.current) sampleCanvasRef.current = document.createElement("canvas");
    const data = sampleScreen(sampleCanvasRef.current, video);
    if (!data) return;
    const now = performance.now();
    if (!baselineRef.current || candsRef.current.length === 0) {
      // First usable frame: save it as step one and start comparing from here.
      baselineRef.current = data;
      prevRef.current = data;
      if (candsRef.current.length === 0) captureStep();
      pendingRef.current = false;
      return;
    }

    // Does this frame still differ from the last saved step?
    const fromSaved = changedRatio(baselineRef.current, data);
    // Did the screen move since the last check? Used to wait for motion to stop.
    const fromPrev = prevRef.current ? changedRatio(prevRef.current, data) : 0;
    prevRef.current = data;

    if (fromSaved <= CHANGE_THRESHOLD) {
      pendingRef.current = false;
      return;
    }
    if (!pendingRef.current) {
      pendingRef.current = true;
      pendingSinceRef.current = now;
      lastChangeRef.current = now;
      return;
    }
    if (fromPrev > CHANGE_THRESHOLD) lastChangeRef.current = now;
    const settled = now - lastChangeRef.current > SETTLE_MS;
    const tooLong = now - pendingSinceRef.current > MAX_PENDING_MS;
    if (settled || tooLong) {
      // Circle the area that changed, like a click highlight.
      const box = changeBox(baselineRef.current, data, SAMPLE_W, data.length / 4 / SAMPLE_W);
      captureStep(box ? ringFromBox(box) : null);
      baselineRef.current = data;
    }
  };
  const tickRef = useRef(tick);
  tickRef.current = tick;

  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (candsRef.current.length === 0) captureStep();
    // Analyze the frames: keep real actions only, and set idle or flickering frames aside.
    const { steps: kept, deadSpots } = scrubCandidates(candsRef.current);
    onDoneRef.current(kept, deadSpots);
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const addNow = () => {
    captureStep();
    resetBaseline();
  };

  const cancel = () => {
    if (
      candsRef.current.length > 0 &&
      !window.confirm("Stop recording and leave? Your steps will be lost.")
    ) {
      return;
    }
    onCancelRef.current();
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    finishedRef.current = false;
    candsRef.current = [];
    baselineRef.current = null;
    prevRef.current = null;
    pendingRef.current = false;
    startRef.current = Date.now();

    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    const play = video.play();
    if (play && typeof play.catch === "function") play.catch(() => {});
    setStatus("Watching for changes");

    const track = stream.getVideoTracks()[0];
    const onEnded = () => finishRef.current();
    track?.addEventListener("ended", onEnded);

    const timerId = window.setInterval(() => setElapsed(Date.now() - startRef.current), 250);

    let worker: Worker | null = null;
    let intervalId: number | null = null;
    try {
      worker = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" })));
      worker.onmessage = () => tickRef.current();
      worker.postMessage("start");
    } catch {
      intervalId = window.setInterval(() => tickRef.current(), 420);
    }

    return () => {
      finishedRef.current = true;
      window.clearInterval(timerId);
      if (intervalId !== null) window.clearInterval(intervalId);
      if (worker) {
        worker.postMessage("stop");
        worker.terminate();
      }
      track?.removeEventListener("ended", onEnded);
      stream.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream]);

  useEffect(() => {
    if (steps.length === 0) return;
    setStatus("Step saved");
    const t = window.setTimeout(() => setStatus("Watching for changes"), 1600);
    return () => window.clearTimeout(t);
  }, [steps.length]);

  return (
    <div className="rec">
      <header className="topbar">
        <div className="brand">
          <span className="mark">
            <IconLogo />
          </span>
          Noter
        </div>
        <button className="btn ghost sm" onClick={cancel}>
          Cancel recording
        </button>
      </header>

      <main className="rec-grid">
        <section>
          <div className="rec-head">
            <span className="live-dot" aria-hidden="true" />
            <h1>Recording</h1>
            <span className="timer" aria-label={`Time recording: ${fmt(elapsed)}`}>
              {fmt(elapsed)}
            </span>
            <span className="status-pill">
              <span className="status-dot" aria-hidden="true" />
              {status}
            </span>
          </div>

          <div className="video-card">
            <video
              ref={videoRef}
              className="video-preview"
              autoPlay
              muted
              playsInline
            />
            {flashKey > 0 && <div key={flashKey} className="flash-layer" aria-hidden="true" />}
            <div className="video-hint">
              Go do your task in the window or tab you picked. Each time the screen changes,
              Noter saves a step and circles the change. Idle time and flickers are removed
              when you stop.
            </div>
          </div>

          <div className="rec-actions">
            <button className="btn ghost" onClick={addNow}>
              <IconPlus /> Add step now
            </button>
            <button className="btn primary" onClick={finish}>
              Stop and edit <IconChevronRight />
            </button>
          </div>
        </section>

        <aside className="steps-panel" aria-label="Saved steps">
          <div className="panel-head">
            <h2>Steps</h2>
            <span className="count-pill">{steps.length}</span>
          </div>
          {steps.length === 0 ? (
            <p className="panel-empty">
              No steps yet. The first picture is saved once the screen share starts. Then
              every screen change adds a step. Idle time is removed when you stop.
            </p>
          ) : (
            <div className="thumb-grid">
              {steps.map((s, i) => (
                <figure className="thumb" key={s.id}>
                  <img src={s.image} alt={`Step ${i + 1}`} />
                  <figcaption>{i + 1}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}
