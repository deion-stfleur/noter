import { useEffect, useRef, useState } from "react";
import { Dashboard } from "./Dashboard";
import { makeDemoSteps } from "./demo";
import { canRecordScreen, isPhoneOrTablet } from "./device";
import { Editor } from "./Editor";
import { Home } from "./Home";
import { IconLogo } from "./icons";
import { Library } from "./Library";
import { Published } from "./Published";
import { Recorder } from "./Recorder";
import { loadGuide, saveGuide, type SavedGuide } from "./storage";
import { makeSection, uid, type DeadSpot, type Notice, type Step, type ViewMode } from "./types";
import { UploadSheet } from "./UploadSheet";
import { imageFromFile } from "./upload";
import { stepsFromVideo } from "./video";

type Route =
  | { name: "home" }
  | { name: "library" }
  | { name: "edit"; id: string }
  | { name: "published"; id: string }
  | { name: "dash" };

const DEMO_ID = "demo-guide";
const CAN_RECORD = canRecordScreen();
const PHONE = isPhoneOrTablet();
const PREVIEW_TIP =
  "If you are looking at the preview panel, it can block screen capture. Open Noter in its own browser tab, then try again. Screen recording needs a computer.";

function parseRoute(path: string): Route {
  if (path === "/dash" || path === "/dash/") return { name: "dash" };
  if (path === "/g" || path.startsWith("/g/")) {
    const m = /^\/g\/([a-z0-9-]{6,40})\/?$/i.exec(path);
    return { name: "published", id: m ? m[1] : "" };
  }
  if (path === "/guides" || path === "/guides/") return { name: "library" };
  const m = /^\/guide\/([a-z0-9-]{4,40})\/?$/i.exec(path);
  if (m) return { name: "edit", id: m[1] };
  return { name: "home" };
}

export default function App() {
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const route = parseRoute(path);
  if (route.name === "dash") return <Dashboard />;
  if (route.name === "published") return <Published id={route.id} />;
  return <Studio route={route} setPath={setPath} />;
}

type Screen = "home" | "library" | "edit" | "record";

type StudioProps = {
  route: Route;
  setPath: (p: string) => void;
};

function Studio({ route, setPath }: StudioProps) {
  const [screen, setScreen] = useState<Screen>(route.name === "library" ? "library" : "home");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [deadSpots, setDeadSpots] = useState<DeadSpot[]>([]);
  const [title, setTitle] = useState("");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<Notice | null>(null);
  const [loadingGuide, setLoadingGuide] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [readingVideo, setReadingVideo] = useState(false);
  const [autoNotes, setAutoNotes] = useState(false);
  const [shareId, setShareId] = useState<string | null>(null);
  const [shareMode, setShareMode] = useState<ViewMode>("scroll");
  const [guideId, setGuideId] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState(0);

  const guideIdRef = useRef<string | null>(null);
  guideIdRef.current = guideId;
  const stepsRef = useRef<Step[]>(steps);
  stepsRef.current = steps;
  const recordingRef = useRef(false);

  // A guide waiting to be written to the browser.
  const pendingRef = useRef<SavedGuide | null>(null);
  const flush = async () => {
    const g = pendingRef.current;
    if (!g) return;
    pendingRef.current = null;
    await saveGuide(g);
  };

  // Write the open guide to this browser shortly after each change.
  useEffect(() => {
    if (screen !== "edit" || !guideId) return;
    const snapshot: SavedGuide = {
      id: guideId,
      title,
      steps,
      deadSpots,
      shareId: shareId ?? undefined,
      shareMode,
      createdAt: createdAt || Date.now(),
      savedAt: Date.now(),
    };
    pendingRef.current = snapshot;
    const t = window.setTimeout(() => {
      void flush();
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, guideId, title, steps, deadSpots, shareId, shareMode, createdAt]);

  // Keep the latest edit if the tab closes or reloads right away.
  useEffect(() => {
    const onHide = () => {
      void flush();
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      void flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyGuide = (g: SavedGuide) => {
    guideIdRef.current = g.id;
    setGuideId(g.id);
    setTitle(g.title);
    setSteps(g.steps);
    setDeadSpots(g.deadSpots);
    setShareId(g.shareId ?? null);
    setShareMode(g.shareMode ?? "scroll");
    setCreatedAt(g.createdAt);
    setAutoNotes(false);
    setError(null);
  };

  /** Go to another page. Saves the open guide first. */
  const go = (to: string) => {
    void (async () => {
      await flush();
      if (to !== window.location.pathname) window.history.pushState({}, "", to);
      setPath(to);
      window.scrollTo(0, 0);
    })();
  };

  // Follow the address bar: home, My guides, or one saved guide.
  useEffect(() => {
    if (recordingRef.current) return;
    let alive = true;
    if (route.name === "home") {
      void flush().then(() => {
        if (alive) {
          setScreen("home");
          setError(null);
        }
      });
    } else if (route.name === "library") {
      void flush().then(() => {
        if (alive) {
          setScreen("library");
          setError(null);
        }
      });
    } else if (route.name === "edit") {
      if (guideIdRef.current === route.id) {
        setScreen("edit");
        return;
      }
      setLoadingGuide(true);
      void loadGuide(route.id).then((g) => {
        if (!alive) return;
        setLoadingGuide(false);
        if (!g) {
          // The guide is not in this browser. Show the library instead.
          window.history.replaceState({}, "", "/guides");
          setPath("/guides");
          return;
        }
        applyGuide(g);
        setScreen("edit");
      });
    }
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  const startRecording = async () => {
    setError(null);
    if (!CAN_RECORD) {
      if (PHONE) {
        setSheetOpen(true);
        return;
      }
      setError({
        title: "Screen recording is not available here.",
        text: "This browser cannot record the screen. Use a recent version of Chrome, Edge, Firefox or Safari.",
      });
      return;
    }
    setStarting(true);
    try {
      const media = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 12, max: 30 },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        } as MediaTrackConstraints,
        audio: false,
      });
      setStream(media);
      setSteps([]);
      setDeadSpots([]);
      setAutoNotes(false);
      setTitle("");
      setShareId(null);
      setShareMode("scroll");
      setStarting(false);
      recordingRef.current = true;
      setScreen("record");
    } catch (err) {
      setStarting(false);
      const name = (err as DOMException | undefined)?.name;
      let text = "Screen sharing could not start. " + ((err as Error | undefined)?.message ?? "Please try again.");
      if (name === "NotAllowedError") {
        text =
          "Screen sharing was cancelled or blocked. Click Start recording again and pick a screen, window or tab to share.";
      } else if (name === "SecurityError") {
        text =
          "This page is not allowed to share your screen from inside the preview panel. Open Noter in its own tab, then try again.";
      } else if (name === "NotFoundError" || name === "NotReadableError" || name === "AbortError") {
        text = "No screen could be shared. Check that your browser can see your screen and try again.";
      }
      setError({ title: "Screen sharing did not start.", text, tip: PREVIEW_TIP });
    }
  };

  /** Ask for one or more files from this device. */
  const pickFiles = (accept: string, multiple: boolean): Promise<File[]> =>
    new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = accept;
      input.multiple = multiple;
      input.style.display = "none";
      input.onchange = () => {
        const files = Array.from(input.files ?? []);
        input.remove();
        resolve(files);
      };
      document.body.appendChild(input);
      input.click();
    });

  const picturesToSteps = async (files: File[]): Promise<{ made: Step[]; failed: number }> => {
    const made: Step[] = [];
    let failed = 0;
    for (const file of files) {
      try {
        const pic = await imageFromFile(file);
        made.push({ ...makeSection("step"), ...pic });
      } catch {
        failed += 1;
      }
    }
    return { made, failed };
  };

  /** Save a new guide with these steps and open it in the editor. */
  const openGuideWithSteps = async (steps: Step[]) => {
    const id = uid();
    const now = Date.now();
    const g: SavedGuide = {
      id,
      title: "",
      steps,
      deadSpots: [],
      createdAt: now,
      savedAt: now,
    };
    await saveGuide(g);
    void flush();
    applyGuide(g);
    guideIdRef.current = id;
    window.history.pushState({}, "", `/guide/${id}`);
    setPath(`/guide/${id}`);
    setScreen("edit");
    window.scrollTo(0, 0);
    setAutoNotes(true);
  };

  /** Make a new guide from pictures on this device. Each picture becomes a step. */
  const startPictureGuide = async () => {
    setSheetOpen(false);
    setError(null);
    const files = await pickFiles("image/*", true);
    if (files.length === 0) return;
    const { made, failed } = await picturesToSteps(files);
    if (made.length === 0) {
      setError({
        title: "Those pictures did not open.",
        text: `Noter can use PNG, JPEG or WebP pictures. ${failed} ${failed === 1 ? "picture" : "pictures"} could not be read. Pick screenshots or photos and try again.`,
      });
      return;
    }
    await openGuideWithSteps(made);
  };

  /** Make a new guide from a screen recording video on this device. */
  const startVideoGuide = async () => {
    setSheetOpen(false);
    setError(null);
    const files = await pickFiles("video/*", false);
    const file = files[0];
    if (!file) return;
    setReadingVideo(true);
    try {
      const steps = await stepsFromVideo(file);
      setReadingVideo(false);
      await openGuideWithSteps(steps);
    } catch (err) {
      setReadingVideo(false);
      setError({
        title: "That video did not open.",
        text: (err as Error | undefined)?.message || "Pick a screen recording and try again.",
      });
    }
  };

  /** Add pictures to the open guide. Each one becomes a new step. */
  const addPicturesToGuide = async () => {
    const files = await pickFiles("image/*", true);
    if (files.length === 0) return;
    const { made } = await picturesToSteps(files);
    if (made.length > 0) setSteps((prev) => [...prev, ...made]);
  };

  const loadDemo = async () => {
    setError(null);
    try {
      const existing = await loadGuide(DEMO_ID);
      if (existing) {
        void flush();
        applyGuide(existing);
        guideIdRef.current = existing.id;
        if (window.location.pathname !== `/guide/${DEMO_ID}`) {
          window.history.pushState({}, "", `/guide/${DEMO_ID}`);
        }
        setPath(`/guide/${DEMO_ID}`);
        setScreen("edit");
        window.scrollTo(0, 0);
        return;
      }
      const demo = makeDemoSteps();
      const now = Date.now();
      const g: SavedGuide = {
        id: DEMO_ID,
        title: demo.title,
        steps: demo.steps,
        deadSpots: [],
        createdAt: now,
        savedAt: now,
      };
      await saveGuide(g);
      void flush();
      applyGuide(g);
      guideIdRef.current = g.id;
      if (window.location.pathname !== `/guide/${DEMO_ID}`) {
        window.history.pushState({}, "", `/guide/${DEMO_ID}`);
      }
      setPath(`/guide/${DEMO_ID}`);
      setScreen("edit");
      window.scrollTo(0, 0);
    } catch {
      setError({ title: "The sample guide did not open.", text: "Reload the page and try again." });
    }
  };

  const finishRecording = (captured: Step[], removed: DeadSpot[]) => {
    recordingRef.current = false;
    const id = uid();
    guideIdRef.current = id;
    pendingRef.current = null;
    setGuideId(id);
    setCreatedAt(Date.now());
    setSteps(captured);
    setDeadSpots(removed);
    setShareId(null);
    setShareMode("scroll");
    setTitle("");
    setAutoNotes(true);
    setStream(null);
    setScreen("edit");
    window.history.pushState({}, "", `/guide/${id}`);
    setPath(`/guide/${id}`);
    window.scrollTo(0, 0);
  };

  const cancelRecording = () => {
    recordingRef.current = false;
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
    setScreen(parseRoute(window.location.pathname).name === "library" ? "library" : "home");
  };

  const recordAgain = () => {
    void (async () => {
      await flush();
      if (window.location.pathname !== "/") window.history.pushState({}, "", "/");
      setPath("/");
      window.scrollTo(0, 0);
      await startRecording();
    })();
  };

  if (loadingGuide && screen !== "edit") {
    return (
      <div className="boot" role="status" aria-label="Opening guide">
        <span className="mark">
          <IconLogo />
        </span>
        <span>Opening guide</span>
      </div>
    );
  }

  if (screen === "record" && stream) {
    return <Recorder stream={stream} onDone={finishRecording} onCancel={cancelRecording} />;
  }

  // Phone menu: upload screenshots or a video, or use a computer.
  const overlays = (
    <>
      {readingVideo && (
        <div className="sheet-backdrop" role="status" aria-live="polite">
          <div className="sheet is-busy">
            <span className="spinner" aria-hidden="true" />
            <strong>Reading the video</strong>
            <p>Noter is picking the steps from your video. This can take a moment.</p>
          </div>
        </div>
      )}
      {sheetOpen && !readingVideo && (
        <UploadSheet
          onPictures={() => void startPictureGuide()}
          onVideo={() => void startVideoGuide()}
          onClose={() => setSheetOpen(false)}
        />
      )}
    </>
  );

  if (screen === "edit" && guideId) {
    return (
      <Editor
        steps={steps}
        setSteps={setSteps}
        title={title}
        setTitle={setTitle}
        deadSpots={deadSpots}
        setDeadSpots={setDeadSpots}
        autoNotes={autoNotes}
        onAutoNotesDone={() => setAutoNotes(false)}
        onHome={() => go("/")}
        onLibrary={() => go("/guides")}
        onRecordAgain={recordAgain}
        canRecord={CAN_RECORD}
        onAddPictures={() => void addPicturesToGuide()}
        shareId={shareId}
        shareMode={shareMode}
        onShared={(id, mode) => {
          setShareId(id);
          setShareMode(mode);
        }}
      />
    );
  }

  if (screen === "library") {
    return (
      <>
        <Library
          navigate={go}
          onStart={() => void startRecording()}
          onDemo={() => void loadDemo()}
          starting={starting}
          error={error}
          canRecord={CAN_RECORD}
        />
        {overlays}
      </>
    );
  }

  return (
    <>
      <Home
        onStart={() => void startRecording()}
        onDemo={() => void loadDemo()}
        navigate={go}
        starting={starting}
        error={error}
        canRecord={CAN_RECORD}
        phone={PHONE}
      />
      {overlays}
    </>
  );
}
