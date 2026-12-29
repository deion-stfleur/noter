import { useEffect, useState } from "react";
import { SiteFooter, SiteNav } from "./Chrome";
import { IconCamera, IconLink, IconRecord, IconTrash } from "./icons";
import { deleteGuide, listGuides, type GuideSummary } from "./storage";
import type { Notice } from "./types";

type Props = {
  navigate: (to: string) => void;
  onStart: () => void;
  onDemo: () => void;
  starting: boolean;
  error: Notice | null;
  canRecord: boolean;
};

function fmtDate(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return "";
  }
}

/** My guides: every guide saved in this browser. */
export function Library({ navigate, onStart, onDemo, starting, error, canRecord }: Props) {
  const [guides, setGuides] = useState<GuideSummary[] | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    listGuides()
      .then((list) => {
        if (alive) setGuides(list);
      })
      .catch(() => {
        if (alive) setGuides([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  const remove = async (g: GuideSummary) => {
    if (
      !window.confirm(
        `Delete “${g.title}”? It will be removed from this browser. A shared link stays online.`,
      )
    ) {
      return;
    }
    setDeleting(g.id);
    await deleteGuide(g.id);
    setGuides((prev) => (prev ?? []).filter((x) => x.id !== g.id));
    setDeleting(null);
  };

  return (
    <div className="home library-page">
      <SiteNav navigate={navigate} active="guides" onStart={onStart} onDemo={onDemo} starting={starting} />

      <main>
        <section className="lib-head">
          <div>
            <p className="eyebrow">Your library</p>
            <h1>My guides</h1>
            <p className="lede">
              Every guide you made in this browser. Open one to edit, share, print or download it.
              Free, with no account.
            </p>
          </div>
        </section>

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

        {guides === null ? (
          <div className="lib-grid" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="lib-card is-skeleton">
                <div className="lib-skel" />
              </div>
            ))}
          </div>
        ) : guides.length === 0 ? (
          <div className="lib-empty">
            <span className="lib-empty-ic">
              <IconCamera size={26} />
            </span>
            <h2>No guides yet</h2>
            <p>
              Record your screen and Noter saves each step. Your guides show up here, in this
              browser, ready to open again.
            </p>
            <div className="cta-row">
              <button className="btn record" onClick={onStart} disabled={starting}>
                <IconRecord /> Start recording
              </button>
              <button className="btn ghost" onClick={onDemo}>
                See a sample guide
              </button>
            </div>
          </div>
        ) : (
          <div className="lib-grid">
            {guides.map((g) => (
              <article key={g.id} className={`lib-card${deleting === g.id ? " is-busy" : ""}`}>
                <button
                  type="button"
                  className="lib-cover"
                  onClick={() => navigate(`/guide/${g.id}`)}
                  aria-label={`Open ${g.title}`}
                >
                  {g.cover ? (
                    <img src={g.cover} alt="" />
                  ) : (
                    <span className="lib-cover-empty">
                      <IconCamera size={26} />
                    </span>
                  )}
                  {g.shareId && (
                    <span className="lib-shared">
                      <IconLink size={12} /> Shared link
                    </span>
                  )}
                </button>
                <div className="lib-body">
                  <h2 className="lib-title">{g.title}</h2>
                  <p className="lib-meta">
                    {g.stepCount === 0
                      ? "Empty guide"
                      : `${g.stepCount} ${g.stepCount === 1 ? "step" : "steps"}`}
                    {" · "}Updated {fmtDate(g.updatedAt)}
                  </p>
                  <div className="lib-card-actions">
                    <button className="btn primary sm" onClick={() => navigate(`/guide/${g.id}`)}>
                      Open guide
                    </button>
                    <button
                      type="button"
                      className="sec-icon-btn danger lib-del"
                      onClick={() => void remove(g)}
                      disabled={deleting === g.id}
                      title="Delete guide"
                      aria-label={`Delete ${g.title}`}
                    >
                      <IconTrash size={16} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <SiteFooter navigate={navigate} onStart={onStart} onDemo={onDemo} starting={starting} />
    </div>
  );
}
