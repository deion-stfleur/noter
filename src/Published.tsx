import { useEffect, useMemo, useState } from "react";
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCopy,
  IconInfo,
  IconLink,
  IconLogo,
  IconPause,
  IconPlay,
  IconReplay,
  IconWarn,
} from "./icons";
import { copyText, loadPublished, sendFeedback, type PublishedGuide, type PublishedSection } from "./publish";
import type { ViewMode } from "./types";

const SLIDE_MS = 4200;

function fmtDate(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return "";
  }
}

function stepNumbers(sections: PublishedSection[]): Map<number, number> {
  const map = new Map<number, number>();
  let n = 0;
  sections.forEach((s, i) => {
    if (s.kind === "step") map.set(i, ++n);
  });
  return map;
}

function SectionView({ section, number }: { section: PublishedSection; number: number | null }) {
  const { kind, title, note, image, width, height } = section;

  if (kind === "step") {
    return (
      <article className="pub-card">
        <header className="pub-card-head">
          <span className="pub-num">{number ?? "•"}</span>
          <h2 className="pub-title">{title || `Step ${number ?? ""}`}</h2>
        </header>
        {image && (
          <img
            className="pub-shot"
            src={image}
            alt={title || `Step ${number ?? ""}`}
            width={width}
            height={height}
            loading="lazy"
          />
        )}
        {note && <p className="pub-note">{note}</p>}
      </article>
    );
  }

  if (kind === "capture") {
    if (!image && !note) return null;
    return (
      <article className="pub-card pub-capture">
        {image && (
          <img
            className="pub-shot"
            src={image}
            alt={title || "Picture"}
            width={width}
            height={height}
            loading="lazy"
          />
        )}
        {note && <p className="pub-note">{note}</p>}
      </article>
    );
  }

  if (kind === "tip" || kind === "alert") {
    return (
      <article className={`pub-callout ${kind}`}>
        <span className="pub-callout-ic">{kind === "tip" ? <IconInfo size={20} /> : <IconWarn size={20} />}</span>
        <div>
          <h2>{title || (kind === "tip" ? "Tip!" : "Alert!")}</h2>
          {note && <p>{note}</p>}
        </div>
      </article>
    );
  }

  return (
    <section className="pub-header">
      {title && <h2>{title}</h2>}
      {note && <p>{note}</p>}
    </section>
  );
}

/** "Did this help?" vote at the bottom of a shared guide. */
function HelpfulBox({ id }: { id: string }) {
  const storeKey = `noter:helpful:${id}`;
  const [vote, setVote] = useState<"yes" | "no" | null>(() => {
    try {
      const v = window.localStorage.getItem(storeKey);
      return v === "yes" || v === "no" ? v : null;
    } catch {
      return null;
    }
  });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const send = async (helpful: boolean) => {
    if (busy || vote) return;
    setBusy(true);
    setFailed(false);
    const ok = await sendFeedback(id, helpful);
    setBusy(false);
    if (!ok) {
      setFailed(true);
      return;
    }
    const next = helpful ? "yes" : "no";
    setVote(next);
    try {
      window.localStorage.setItem(storeKey, next);
    } catch {}
  };

  return (
    <section className="pub-helpful" aria-label="Did this help?">
      {vote ? (
        <p className="pub-helpful-thanks">
          <span aria-hidden="true">{vote === "yes" ? "👍" : "👎"}</span> Thanks for your feedback!
        </p>
      ) : (
        <>
          <h2>Did this help?</h2>
          <p className="pub-helpful-sub">Tap a face so the person who made this guide knows if it worked.</p>
          <div className="pub-helpful-btns">
            <button type="button" onClick={() => void send(true)} disabled={busy}>
              <span aria-hidden="true">👍</span> Yes
            </button>
            <button type="button" onClick={() => void send(false)} disabled={busy}>
              <span aria-hidden="true">👎</span> No
            </button>
          </div>
          {failed && (
            <p className="pub-helpful-err" role="alert">
              Your feedback did not send. Check your internet and try again.
            </p>
          )}
        </>
      )}
    </section>
  );
}

export function Published({ id }: { id: string }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [guide, setGuide] = useState<PublishedGuide | null>(null);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<ViewMode>("scroll");
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [copied, setCopied] = useState(false);
  const embed = useMemo(() => new URLSearchParams(window.location.search).get("embed") === "1", []);

  useEffect(() => {
    let alive = true;
    if (!id) {
      setError("That guide link is not valid.");
      setState("error");
      return;
    }
    loadPublished(id).then((res) => {
      if (!alive) return;
      if (res.ok) {
        setGuide(res.guide);
        setMode(res.guide.view === "video" || res.guide.view === "slides" ? res.guide.view : "scroll");
        setState("ready");
      } else {
        setError(res.message);
        setState("error");
      }
    });
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    document.body.classList.add("pub-mode");
    return () => {
      document.body.classList.remove("pub-mode");
    };
  }, []);

  useEffect(() => {
    if (guide) document.title = `${guide.title} — Noter`;
  }, [guide]);

  const sections = useMemo(() => guide?.sections ?? [], [guide]);
  const numbers = useMemo(() => stepNumbers(sections), [sections]);
  const stepCount = numbers.size;
  const total = sections.length;
  const isDeck = mode === "slides" || mode === "video";

  useEffect(() => {
    if (index >= total) setIndex(Math.max(0, total - 1));
  }, [total, index]);

  // Video mode: move to the next section by itself.
  useEffect(() => {
    if (mode !== "video" || !playing || total === 0) return;
    if (index >= total - 1) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setIndex((i) => Math.min(total - 1, i + 1)), SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [mode, playing, index, total]);

  // Arrow keys move between slides.
  useEffect(() => {
    if (!isDeck) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (e.key === "ArrowLeft") {
        setPlaying(false);
        setIndex((i) => Math.max(0, i - 1));
      }
      if (e.key === "ArrowRight") {
        setPlaying(false);
        setIndex((i) => Math.min(total - 1, i + 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isDeck, total]);

  const pickMode = (m: ViewMode) => {
    setMode(m);
    setIndex(0);
    setPlaying(m === "video");
  };

  const copyLink = async () => {
    const ok = await copyText(`${window.location.origin}/g/${id}`);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  if (state === "loading") {
    return (
      <div className="pub pub-state">
        <span className="pub-spinner" aria-hidden="true" />
        <p>Opening guide…</p>
      </div>
    );
  }

  if (state === "error" || !guide) {
    return (
      <div className="pub pub-state">
        <div className="pub-error">
          <span className="pub-error-ic">
            <IconLink size={22} />
          </span>
          <h1>This guide is not here</h1>
          <p>{error}</p>
          <a className="pub-btn primary" href="/">
            Open Noter
          </a>
        </div>
      </div>
    );
  }

  const safeIndex = Math.min(index, Math.max(0, total - 1));
  const current = sections[safeIndex];
  const stepWord = stepCount === 1 ? "1 step" : `${stepCount} steps`;
  const extra = total - stepCount;

  return (
    <div className={`pub${embed ? " is-embed" : ""}`}>
      {!embed && (
        <header className="pub-top">
          <a className="pub-brand" href="/" title="Open Noter">
            <span className="pub-mark">
              <IconLogo size={18} />
            </span>
            Noter
          </a>
          <span className="pub-crumb">{guide.title}</span>
          <div className="pub-top-actions">
            <div className="pub-modes" role="group" aria-label="Viewing mode">
              {(["scroll", "slides", "video"] as ViewMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={mode === m ? "on" : ""}
                  aria-pressed={mode === m}
                  onClick={() => pickMode(m)}
                >
                  {m === "scroll" ? "Scroll" : m === "slides" ? "Slides" : "Video"}
                </button>
              ))}
            </div>
            <button type="button" className="pub-copy" onClick={() => void copyLink()}>
              {copied ? (
                <>
                  <IconCheck size={15} /> Copied
                </>
              ) : (
                <>
                  <IconCopy size={15} /> Copy link
                </>
              )}
            </button>
          </div>
        </header>
      )}

      {mode === "scroll" ? (
        <main className="pub-doc">
          <header className="pub-head">
            <span className="pub-eyebrow">
              <span className="pub-eyebrow-dot" aria-hidden="true" /> Guide
            </span>
            <h1>{guide.title}</h1>
            <p className="pub-meta">
              {stepWord}
              {extra > 0 ? ` · ${extra} extra ${extra === 1 ? "section" : "sections"}` : ""} · Updated{" "}
              {fmtDate(guide.updatedAt)}
            </p>
          </header>
          <div className="pub-list">
            {sections.map((s, i) => (
              <SectionView key={i} section={s} number={numbers.get(i) ?? null} />
            ))}
          </div>
          {!embed && <HelpfulBox id={id} />}
          <footer className="pub-foot">
            Made with <a href="/">Noter</a>. Check each step before you share it.
          </footer>
        </main>
      ) : (
        <main className="pub-deck">
          {mode === "video" && (
            <div className="pub-progress" aria-hidden="true">
              <span
                key={`${safeIndex}-${playing ? "p" : "s"}`}
                className={playing ? "run" : "paused"}
                style={{ animationDuration: `${SLIDE_MS}ms` }}
              />
            </div>
          )}
          <div className="pub-deck-head">
            <h1>{guide.title}</h1>
            <span>
              {safeIndex + 1} / {Math.max(1, total)}
            </span>
          </div>
          <div className="pub-slide" key={safeIndex}>
            {current && <SectionView section={current} number={numbers.get(safeIndex) ?? null} />}
          </div>
          <div className="pub-controls">
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setIndex((i) => Math.max(0, i - 1));
              }}
              disabled={safeIndex === 0}
              aria-label="Previous section"
            >
              <IconChevronLeft size={18} />
            </button>
            {mode === "video" && (
              <button
                type="button"
                className="pub-play"
                onClick={() => {
                  if (safeIndex >= total - 1 && !playing) {
                    setIndex(0);
                    setPlaying(true);
                  } else {
                    setPlaying((p) => !p);
                  }
                }}
                aria-label={playing ? "Pause" : safeIndex >= total - 1 ? "Replay" : "Play"}
              >
                {playing ? <IconPause size={18} /> : safeIndex >= total - 1 ? <IconReplay size={18} /> : <IconPlay size={18} />}
              </button>
            )}
            <span className="pub-count">
              {safeIndex + 1} / {Math.max(1, total)}
            </span>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setIndex((i) => Math.min(total - 1, i + 1));
              }}
              disabled={safeIndex >= total - 1}
              aria-label="Next section"
            >
              <IconChevronRight size={18} />
            </button>
          </div>
          {!embed && <HelpfulBox id={id} />}
          <footer className="pub-foot">
            Made with <a href="/">Noter</a>.
          </footer>
        </main>
      )}
    </div>
  );
}
