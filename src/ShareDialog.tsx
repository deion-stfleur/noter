import { useCallback, useEffect, useRef, useState } from "react";
import {
  IconCheck,
  IconCode,
  IconCopy,
  IconDownload,
  IconGlobe,
  IconLink,
  IconX,
} from "./icons";
import { copyText, guideUrl, preparePublished, publishGuide } from "./publish";
import type { Step, ViewMode } from "./types";

type Props = {
  title: string;
  steps: Step[];
  shareId: string | null;
  viewMode: ViewMode;
  onShared: (id: string, mode: ViewMode) => void;
  onClose: () => void;
  onExport: () => void;
  exporting: boolean;
};

type Tab = "share" | "embed" | "export";
type Status = "working" | "ready" | "error";

const MODES: { id: ViewMode; label: string; hint: string }[] = [
  { id: "scroll", label: "Scroll", hint: "All steps on one page" },
  { id: "video", label: "Video", hint: "Steps play by themselves" },
  { id: "slides", label: "Slides", hint: "One step at a time" },
];

const TABS: { id: Tab; label: string }[] = [
  { id: "share", label: "Share" },
  { id: "embed", label: "Embed" },
  { id: "export", label: "Export" },
];

export function ShareDialog({
  title,
  steps,
  shareId,
  viewMode,
  onShared,
  onClose,
  onExport,
  exporting,
}: Props) {
  const [tab, setTab] = useState<Tab>("share");
  const [status, setStatus] = useState<Status>("working");
  const [error, setError] = useState("");
  const [link, setLink] = useState(shareId ? guideUrl(shareId) : "");
  const [mode, setMode] = useState<ViewMode>(viewMode);
  const [copied, setCopied] = useState<"link" | "embed" | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const runRef = useRef(0);
  const idRef = useRef<string | null>(shareId);
  const aliveRef = useRef(true);
  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  const publish = useCallback(
    async (nextMode: ViewMode) => {
      const run = ++runRef.current;
      setStatus("working");
      setError("");
      try {
        const payload = await preparePublished(title, steps, nextMode);
        if (!aliveRef.current || run !== runRef.current) return;
        const res = await publishGuide(payload, idRef.current);
        if (!aliveRef.current || run !== runRef.current) return;
        if (!res.ok) {
          setStatus("error");
          setError(res.message);
          return;
        }
        idRef.current = res.id;
        setLink(guideUrl(res.id));
        onShared(res.id, nextMode);
        setStatus("ready");
      } catch {
        if (!aliveRef.current || run !== runRef.current) return;
        setStatus("error");
        setError("The link could not be made. Please try again.");
      }
    },
    [title, steps, onShared],
  );

  // Make or refresh the link as soon as the dialog opens.
  useEffect(() => {
    void publish(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close on Escape, and stop the page behind from scrolling.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const pickMode = (m: ViewMode) => {
    if (m === mode && status !== "error") return;
    setMode(m);
    void publish(m);
  };

  const copy = async (text: string, which: "link" | "embed") => {
    const ok = await copyText(text);
    if (!ok) {
      setError("Your browser blocked the copy. Select the link and copy it yourself.");
      return;
    }
    setCopied(which);
    if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(null), 1800);
  };

  const safeTitle = title.trim() || "Noter guide";
  const embedCode = link
    ? `<iframe src="${link}?embed=1" title="${safeTitle}" width="100%" height="720" style="border:0;border-radius:16px" loading="lazy"></iframe>`
    : "";
  const activeMode = MODES.find((m) => m.id === mode) ?? MODES[0];

  return (
    <div
      className="share-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="share-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Share guide"
        tabIndex={-1}
        ref={dialogRef}
      >
        <header className="share-head">
          <div className="share-tabs" role="tablist" aria-label="Share options">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`share-tab${tab === t.id ? " on" : ""}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button type="button" className="share-close" onClick={onClose} aria-label="Close">
            <IconX />
          </button>
        </header>

        <div className="share-body" key={tab}>
          {tab === "share" && (
            <>
              <p className="share-lead">
                Send this link by chat or email. Anyone who opens it can read the guide and its notes.
              </p>
              {status === "error" ? (
                <div className="share-error" role="alert">
                  <strong>Could not make the link.</strong>
                  <p>{error}</p>
                  <button type="button" className="share-btn ghost" onClick={() => void publish(mode)}>
                    Try again
                  </button>
                </div>
              ) : (
                <>
                  <div className="share-link-row">
                    <span className="share-link-ic" aria-hidden="true">
                      <IconLink />
                    </span>
                    <input
                      className="share-link-input"
                      readOnly
                      value={status === "ready" ? link : "Making your link…"}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label="Guide link"
                    />
                    <button
                      type="button"
                      className="share-btn primary"
                      disabled={status !== "ready"}
                      onClick={() => void copy(link, "link")}
                    >
                      {copied === "link" ? (
                        <>
                          <IconCheck /> Copied
                        </>
                      ) : (
                        <>
                          <IconCopy /> Copy link
                        </>
                      )}
                    </button>
                  </div>
                  <div className="share-status">
                    <span className={`share-state${status === "ready" ? " on" : ""}`}>
                      <span className="share-dot" aria-hidden="true" />
                      {status === "ready" ? "Shared" : "Not shared yet"}
                    </span>
                    {status === "ready" && (
                      <a className="share-open" href={link} target="_blank" rel="noreferrer">
                        Open link ↗
                      </a>
                    )}
                    <span className="share-update">The link always shows the latest version you share.</span>
                  </div>
                  <div className="share-mode">
                    <span className="share-label">Viewing Mode</span>
                    <div className="share-mode-grid" role="group" aria-label="Viewing mode">
                      {MODES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className={`share-mode-btn${mode === m.id ? " on" : ""}`}
                          aria-pressed={mode === m.id}
                          title={m.hint}
                          onClick={() => pickMode(m.id)}
                        >
                          {mode === m.id && <IconCheck size={15} />} {m.label}
                        </button>
                      ))}
                    </div>
                    <p className="share-mode-hint">
                      {activeMode.hint}. People who open the link can still switch the view.
                    </p>
                  </div>
                </>
              )}
            </>
          )}

          {tab === "embed" && (
            <>
              <p className="share-lead">Put this guide inside your own page or help centre.</p>
              {status === "error" ? (
                <div className="share-error" role="alert">
                  <strong>Could not make the link.</strong>
                  <p>{error}</p>
                  <button type="button" className="share-btn ghost" onClick={() => void publish(mode)}>
                    Try again
                  </button>
                </div>
              ) : (
                <>
                  <textarea
                    className="share-embed"
                    readOnly
                    rows={4}
                    value={status === "ready" ? embedCode : "Making your link…"}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label="Embed code"
                  />
                  <div className="share-embed-row">
                    <span className="share-embed-hint">
                      <IconCode size={15} /> Paste this code into your page.
                    </span>
                    <button
                      type="button"
                      className="share-btn primary"
                      disabled={status !== "ready"}
                      onClick={() => void copy(embedCode, "embed")}
                    >
                      {copied === "embed" ? (
                        <>
                          <IconCheck /> Copied
                        </>
                      ) : (
                        <>
                          <IconCopy /> Copy code
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </>
          )}

          {tab === "export" && (
            <>
              <p className="share-lead">
                Keep a copy of the guide as one page. It works offline and can be printed or saved as a PDF.
              </p>
              <div className="share-export-grid">
                <button type="button" className="share-export-card" onClick={onExport} disabled={exporting}>
                  <span className="share-export-ic">
                    <IconDownload size={20} />
                  </span>
                  <span>
                    <strong>{exporting ? "Making the page…" : "Download HTML page"}</strong>
                    <small>One file with every picture and note. Blur stays locked in.</small>
                  </span>
                </button>
                <button
                  type="button"
                  className="share-export-card"
                  disabled={status !== "ready"}
                  onClick={() => window.open(link, "_blank", "noreferrer")}
                >
                  <span className="share-export-ic">
                    <IconGlobe size={20} />
                  </span>
                  <span>
                    <strong>Open the shared guide</strong>
                    <small>Open the link, then print it from your browser to make a PDF.</small>
                  </span>
                </button>
              </div>
              <p className="share-embed-hint">
                <IconGlobe size={15} /> The shared link stays online while this site is up.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
