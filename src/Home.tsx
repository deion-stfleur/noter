import { useEffect, useState } from "react";
import { SiteFooter, SiteNav } from "./Chrome";
import { HeroDemo } from "./HeroDemo";
import { Showcase } from "./Showcase";
import { IconRecord } from "./icons";
import type { Notice } from "./types";

type Props = {
  onStart: () => void;
  onDemo: () => void;
  navigate: (to: string) => void;
  starting: boolean;
  error: Notice | null;
  canRecord: boolean;
  phone: boolean;
};

export function Home({ onStart, onDemo, navigate, starting, error, canRecord, phone }: Props) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!starting) {
      setSlow(false);
      return;
    }
    const t = window.setTimeout(() => setSlow(true), 3500);
    return () => window.clearTimeout(t);
  }, [starting]);

  return (
    <div className="home">
      <SiteNav navigate={navigate} active="home" onStart={onStart} onDemo={onDemo} starting={starting} />

      <main>
        <section className="hero">
          <div className="hero-copy">
            <h1>
              Show it once. <em>Share a guide</em> that walks people through it.
            </h1>
            <p className="lede">
              Noter records your screen, saves each change as a step and circles the change.
              AI writes short notes. Fix anything, add arrows and blur, then share a link, print
              or download. Every guide stays in My guides.
            </p>

            <div className="cta-row">
              <button className="btn record big" onClick={onStart} disabled={starting}>
                <IconRecord /> {starting ? "Pick a screen to share…" : "Start recording"}
              </button>
              <button className="btn ghost big" onClick={onDemo}>
                See a sample guide
              </button>
            </div>
            <p className="fine">
              {!canRecord && phone ? (
                <>
                  On a phone, tap Start recording to upload screenshots or a video. Screen
                  recording needs a computer. Free. No account.
                </>
              ) : (
                <>
                  Free. No account. Guides are saved in your browser. AI notes send small picture
                  copies to the site's AI service.
                </>
              )}
            </p>

            {starting && slow && !error && (
              <div className="hint-card" role="status">
                <p>
                  A screen picker should open now. If nothing happens, this panel may be blocking
                  screen capture. Open Noter in its own browser tab. Screen recording also
                  needs a computer.
                </p>
                <a className="btn primary sm" href={window.location.href} target="_blank" rel="noreferrer">
                  Open in a new tab
                </a>
              </div>
            )}

            {error && (
              <div className="error-card" role="alert">
                <strong>{error.title}</strong>
                <p>{error.text}</p>
                {error.tip && <p>{error.tip}</p>}
                {canRecord && (
                  <a className="btn primary sm" href={window.location.href} target="_blank" rel="noreferrer">
                    Open in a new tab
                  </a>
                )}
              </div>
            )}
          </div>

          <HeroDemo />
        </section>

        <Showcase onDemo={onDemo} />

        <section className="how" id="how" aria-label="How it works">
          <h2>From first click to finished guide</h2>
          <ol>
            <li>
              <span>1</span>
              <div>
                <strong>Record</strong>
                <p>
                  Pick the window or tab you want to show. Noter starts saving steps. Each new
                  guide lands in My guides.
                </p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>Do the task</strong>
                <p>
                  Work as normal in the other window. Each change lands in your step list, and AI
                  drafts the notes when you stop.
                </p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>Polish and share</strong>
                <p>
                  Check the AI notes. Accept them or edit each step. Add arrows and blur. Then
                  share a link, print or download the guide. Come back to it from My guides.
                </p>
              </div>
            </li>
          </ol>
        </section>
      </main>

      <SiteFooter navigate={navigate} onStart={onStart} onDemo={onDemo} starting={starting} />
    </div>
  );
}
