import { useCallback, useEffect, useState, type FormEvent } from "react";
import { IconLogo } from "./icons";
import { ThemeToggle } from "./theme";

type DashGuide = {
  id: string;
  title: string;
  view: string;
  updatedAt: number;
  sections: number;
  yes: number;
  no: number;
};

type DashVote = {
  guideId: string;
  guideTitle: string;
  helpful: boolean;
  at: number;
};

type DashData = {
  guides: DashGuide[];
  feedback: DashVote[];
  totals: { guides: number; yes: number; no: number };
};

type State = "loading" | "setup" | "locked" | "ready";

const KEY_STORE = "noter:dash-key";

function readKey(): string {
  try {
    return window.sessionStorage.getItem(KEY_STORE) || "";
  } catch {
    return "";
  }
}

function saveKey(value: string) {
  try {
    if (value) window.sessionStorage.setItem(KEY_STORE, value);
    else window.sessionStorage.removeItem(KEY_STORE);
  } catch {}
}

function fmtDateTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

async function fetchDash(key: string): Promise<{ status: number; data: Record<string, unknown> | null }> {
  try {
    const res = await fetch("/api/dash", {
      headers: key ? { "x-dash-key": key } : {},
      cache: "no-store",
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

/** Secret owner page: every shared guide and every "Did this help?" vote. */
export function Dashboard() {
  const [state, setState] = useState<State>("loading");
  const [data, setData] = useState<DashData | null>(null);
  const [message, setMessage] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const open = useCallback(async (key: string, showError: boolean) => {
    const res = await fetchDash(key);
    const msg = typeof res.data?.message === "string" ? res.data.message : "";
    if (res.status === 200 && res.data?.ok) {
      saveKey(key);
      setData({
        guides: (res.data.guides as DashGuide[]) ?? [],
        feedback: (res.data.feedback as DashVote[]) ?? [],
        totals: (res.data.totals as DashData["totals"]) ?? { guides: 0, yes: 0, no: 0 },
      });
      setMessage("");
      setState("ready");
      return;
    }
    if (res.status === 409 && res.data?.code === "needs_setup") {
      setMessage("");
      setState("setup");
      return;
    }
    if (res.status === 401) {
      saveKey("");
      setState("locked");
      setMessage(showError || key ? msg || "That dashboard key is not correct." : "");
      return;
    }
    setState("locked");
    setMessage(
      res.status === 0
        ? "No connection. Check your internet and try again."
        : msg || "The dashboard could not open. Try again.",
    );
  }, []);

  useEffect(() => {
    document.title = "Dashboard — Noter";
    void open(readKey(), false);
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = input.trim();
    if (state === "setup") {
      if (value.length < 8) {
        setMessage("Use a password with at least 8 characters.");
        return;
      }
      setBusy(true);
      try {
        const res = await fetch("/api/dash/setup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ password: value }),
        });
        const body = (await res.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
        if (!res.ok || !body?.ok) {
          setMessage(body?.message || "The password could not be saved. Try again.");
          setBusy(false);
          return;
        }
      } catch {
        setMessage("No connection. Check your internet and try again.");
        setBusy(false);
        return;
      }
      setInput("");
      setBusy(false);
      await open(value, true);
      return;
    }
    if (!value) {
      setMessage("Enter your dashboard key.");
      return;
    }
    setBusy(true);
    await open(value, true);
    setBusy(false);
  };

  const refresh = async () => {
    setBusy(true);
    await open(readKey(), true);
    setBusy(false);
  };

  const lock = () => {
    saveKey("");
    setData(null);
    setInput("");
    setMessage("");
    setState("locked");
  };

  const yes = data?.totals.yes ?? 0;
  const no = data?.totals.no ?? 0;
  const votes = yes + no;

  return (
    <div className="dash">
      <header className="dash-top">
        <a className="dash-brand" href="/">
          <span className="dash-mark">
            <IconLogo size={18} />
          </span>
          Noter
        </a>
        <span className="dash-tag">Private dashboard</span>
        <div className="dash-top-actions">
          {state === "ready" && (
            <>
              <button type="button" className="btn ghost sm" onClick={() => void refresh()} disabled={busy}>
                {busy ? "Refreshing…" : "Refresh"}
              </button>
              <button type="button" className="btn ghost sm" onClick={lock}>
                Lock
              </button>
            </>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="dash-main">
        {state === "loading" && (
          <div className="dash-card dash-gate">
            <span className="dash-spin" aria-hidden="true" />
            <p>Opening dashboard…</p>
          </div>
        )}

        {(state === "setup" || state === "locked") && (
          <form className="dash-card dash-gate" onSubmit={(e) => void submit(e)}>
            <h1>{state === "setup" ? "Make your dashboard password" : "Secret dashboard"}</h1>
            <p>
              {state === "setup"
                ? "This page is for you only. Make a password now. Then you can see every guide you shared and all the “Did this help?” votes."
                : "Enter your dashboard key to see every guide you shared and all the “Did this help?” votes."}
            </p>
            <label className="dash-label" htmlFor="dash-key">
              {state === "setup" ? "New password (8 or more characters)" : "Dashboard key"}
            </label>
            <input
              id="dash-key"
              className="dash-input"
              type="password"
              autoComplete={state === "setup" ? "new-password" : "current-password"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={state === "setup" ? "Make a password" : "Enter your key"}
              maxLength={200}
            />
            {state === "setup" && (
              <p className="dash-hint">
                Save it somewhere safe. The site keeps only a secret code of it, not the password. To
                open the page with a key instead, set a DASH_KEY secret in Sites and enter that key here.
              </p>
            )}
            {message && (
              <p className="dash-err" role="alert">
                {message}
              </p>
            )}
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? "Please wait…" : state === "setup" ? "Create password and open" : "Open dashboard"}
            </button>
          </form>
        )}

        {state === "ready" && data && (
          <>
            <div className="dash-head">
              <p className="dash-eyebrow">Owner view</p>
              <h1>Dashboard</h1>
              <p className="dash-lede">Every guide you shared, and every vote from the people who read it.</p>
            </div>

            <div className="dash-stats">
              <div className="dash-stat">
                <span>Shared guides</span>
                <strong>{data.totals.guides}</strong>
              </div>
              <div className="dash-stat">
                <span>
                  <span aria-hidden="true">👍</span> Helped
                </span>
                <strong>{yes}</strong>
              </div>
              <div className="dash-stat">
                <span>
                  <span aria-hidden="true">👎</span> Did not help
                </span>
                <strong>{no}</strong>
              </div>
              <div className="dash-stat">
                <span>Helpful share</span>
                <strong>{votes > 0 ? `${Math.round((yes / votes) * 100)}%` : "—"}</strong>
              </div>
            </div>

            <section className="dash-section">
              <h2>Shared guides</h2>
              {data.guides.length === 0 ? (
                <p className="dash-empty">No shared guides yet. Open a guide, click Share, and make a link.</p>
              ) : (
                <ul className="dash-list">
                  {data.guides.map((g) => (
                    <li className="dash-row" key={g.id}>
                      <div className="dash-row-main">
                        <a className="dash-title" href={`/g/${g.id}`} target="_blank" rel="noreferrer">
                          {g.title}
                        </a>
                        <span className="dash-meta">
                          {g.sections} {g.sections === 1 ? "section" : "sections"} · {g.view} view · Updated{" "}
                          {fmtDateTime(g.updatedAt)}
                        </span>
                      </div>
                      <span className="dash-votes">
                        <span title="Said this helped">
                          <span aria-hidden="true">👍</span> {g.yes}
                        </span>
                        <span title="Said this did not help">
                          <span aria-hidden="true">👎</span> {g.no}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="dash-section">
              <h2>Feedback</h2>
              {data.feedback.length === 0 ? (
                <p className="dash-empty">
                  No feedback yet. People can tap <span aria-hidden="true">👍</span> or{" "}
                  <span aria-hidden="true">👎</span> at the bottom of each shared guide.
                </p>
              ) : (
                <ul className="dash-list">
                  {data.feedback.map((f, i) => (
                    <li className="dash-row" key={`${f.guideId}-${f.at}-${i}`}>
                      <span className={`dash-vote ${f.helpful ? "yes" : "no"}`} aria-hidden="true">
                        {f.helpful ? "👍" : "👎"}
                      </span>
                      <div className="dash-row-main">
                        <a className="dash-title" href={`/g/${f.guideId}`} target="_blank" rel="noreferrer">
                          {f.guideTitle}
                        </a>
                        <span className="dash-meta">
                          {f.helpful ? "Said this helped" : "Said this did not help"} · {fmtDateTime(f.at)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
