import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  IconBlur,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconLogo,
  IconShare,
  IconSpark,
  IconStepAdd,
} from "./icons";

type Props = { onDemo: () => void };

/** Time each step holds on screen. Keep in sync with sc-* CSS timings. */
const STEP_MS = 4600;

type ShowStep = {
  key: "invoices" | "new" | "form" | "share";
  title: string;
  note: string;
  target: string;
  arrow?: boolean;
};

const STEPS: ShowStep[] = [
  {
    key: "invoices",
    title: "Open the invoices page",
    note: "Open Invoices in the left menu. Every open bill shows here.",
    target: "nav",
  },
  {
    key: "new",
    title: "Click “New invoice”",
    note: "The button is at the top right. It opens a blank invoice form.",
    target: "newbtn",
    arrow: true,
  },
  {
    key: "form",
    title: "Fill in the form, then save",
    note: "Type the client and amount. Blur the card, then click Save.",
    target: "save",
  },
  {
    key: "share",
    title: "Share the guide",
    note: "Noter makes one link. Send it, print it, or download the guide.",
    target: "copy",
  },
];

const NAV = ["Overview", "Invoices", "Clients", "Payments", "Settings"];

/** Watch a section. `inView` pauses or runs the demo; `seen` stays true after the first look. */
function useInView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          setInView(e.isIntersecting);
          if (e.isIntersecting) setSeen(true);
        }
      },
      { threshold: 0.08 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return { ref, inView, seen };
}

function ShotOverview() {
  return (
    <>
      <div className="sc-app-head">
        <div>
          <h4>Overview</h4>
          <p>Tuesday, 29 December</p>
        </div>
      </div>
      <div className="sc-app-stats">
        <div className="sc-app-stat">
          <span>Paid this month</span>
          <strong>$18,420</strong>
        </div>
        <div className="sc-app-stat">
          <span>Open invoices</span>
          <strong>8</strong>
        </div>
        <div className="sc-app-stat">
          <span>Overdue</span>
          <strong>1</strong>
        </div>
      </div>
    </>
  );
}

const ROWS: Array<[string, string, string, string, string]> = [
  ["INV-2048", "Northwind Co.", "$4,200.00", "Paid", ""],
  ["INV-2047", "Blue Harbor Ltd.", "$1,850.00", "Due soon", " warn"],
  ["INV-2046", "Kestrel Studio", "$3,120.00", "Overdue", " bad"],
  ["INV-2045", "Oakline Group", "$2,400.00", "Due soon", " warn"],
];

function ShotList({ live }: { live: boolean }) {
  return (
    <>
      <div className="sc-app-head">
        <div>
          <h4>Invoices</h4>
          <p>8 open · $24,180 due this month</p>
        </div>
        <span className="sc-app-btn" data-sc={live ? "newbtn" : undefined}>
          + New invoice
        </span>
      </div>
      <div className="sc-app-table">
        <div className="sc-tr">
          <span>INVOICE</span>
          <span>CLIENT</span>
          <span>AMOUNT</span>
          <span>STATUS</span>
        </div>
        {ROWS.map((r) => (
          <div className="sc-tr" key={r[0]}>
            <b>{r[0]}</b>
            <span>{r[1]}</span>
            <span>{r[2]}</span>
            <span>
              <em className={`sc-pill${r[4]}`}>{r[3]}</em>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

function CursorGlyph() {
  return (
    <svg width="30" height="34" viewBox="0 0 30 34" aria-hidden="true">
      <path
        d="M5 3.5 22.5 13l-7.4 1.9L19 26l-4.6 2-4-10.7-5.4 5z"
        fill="#10201e"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * "Say it with Noter" section: a browser window with the notes panel, plus two
 * small feature cards. All three slide up when they scroll into view. The
 * browser demo loops through four steps: the picture changes, AI notes type in
 * and the notes get accepted.
 */
export function Showcase({ onDemo }: Props) {
  const { ref: secRef, inView, seen } = useInView<HTMLElement>();
  const [still, setStill] = useState(false);
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState({ step: 0, count: 0 });
  const stageRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    sw: number;
    sh: number;
    r: { x: number; y: number; w: number; h: number };
  } | null>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  // The still view shows the last step, with every note accepted.
  const idx = still ? STEPS.length - 1 : step;
  const cur = STEPS[idx];

  useEffect(() => {
    if (still || !inView) return;
    const t = window.setTimeout(() => setStep((s) => (s + 1) % STEPS.length), STEP_MS);
    return () => window.clearTimeout(t);
  }, [step, inView, still]);

  // Type the active note, two letters at a time.
  useEffect(() => {
    if (still || !inView) return;
    const full = STEPS[step].note.length;
    let n = 0;
    setTyped({ step, count: 0 });
    const id = window.setInterval(() => {
      n += 2;
      if (n >= full) {
        setTyped({ step, count: full });
        window.clearInterval(id);
      } else {
        setTyped({ step, count: n });
      }
    }, 30);
    return () => window.clearInterval(id);
  }, [step, inView, still]);

  const shownChars = still ? cur.note.length : typed.step === idx ? typed.count : 0;
  const done = shownChars >= cur.note.length;
  const accepted = idx + (done ? 1 : 0);

  // Find the target on the step picture and mark it with the ring.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      const el = stage.querySelector<HTMLElement>(`[data-sc="${cur.target}"]`);
      if (!el) return;
      const s = stage.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const pad = Math.max(3, Math.min(9, r.height * 0.2));
      setPos({
        sw: s.width,
        sh: s.height,
        r: {
          x: r.left - s.left - pad,
          y: r.top - s.top - pad,
          w: r.width + pad * 2,
          h: r.height + pad * 2,
        },
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [cur.target]);

  let arrow: { line: string; head: string } | null = null;
  if (cur.arrow && pos) {
    const x1 = pos.r.x - 12;
    const y1 = pos.r.y + pos.r.h + Math.min(56, pos.sw * 0.1);
    const x2 = pos.r.x + 8;
    const y2 = pos.r.y + pos.r.h - 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const bx = x2 - ux * 17;
    const by = y2 - uy * 17;
    const px = -uy * 8;
    const py = ux * 8;
    arrow = {
      line: `M ${x1} ${y1} L ${bx} ${by}`,
      head: `${x2},${y2} ${bx + px},${by + py} ${bx - px},${by - py}`,
    };
  }

  const railOn = idx <= 1 ? "steps" : idx === 2 ? "blur" : "share";
  const cardDelay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

  return (
    <section
      ref={secRef}
      id="showcase"
      className={`showcase${seen ? " is-in" : ""}${still ? " is-still" : ""}`}
      aria-label="Noter for business and teams"
    >
      <div className="sc-head reveal">
        <h2 className="sc-title">
          Noter is the simplest way to create and share SOPs{" "}
          <span>for business and teams.</span>
        </h2>
        <button type="button" className="btn record sc-cta" onClick={onDemo}>
          Open a sample guide <span aria-hidden="true">→</span>
        </button>
      </div>

      <div className="sc-browser reveal" aria-hidden="true" style={cardDelay(120)}>
        <div className="sc-chrome">
          <span className="sc-dots">
            <i />
            <i />
            <i />
          </span>
          <span className="sc-nav">
            <IconChevronLeft size={16} />
            <IconChevronRight size={16} />
          </span>
          <span className="sc-url">
            <i />
            noter.app/guide/acme-invoices
          </span>
          <span className="sc-chrome-tag">
            <IconShare size={13} /> Share
          </span>
        </div>

        <div className="sc-body">
          <div className="sc-rail">
            <span className="sc-rail-logo">
              <IconLogo size={18} />
            </span>
            <span className={`sc-rail-ic${railOn === "steps" ? " is-on" : ""}`}>
              <IconStepAdd size={18} />
            </span>
            <span className={`sc-rail-ic${railOn === "blur" ? " is-on" : ""}`}>
              <IconBlur size={18} />
            </span>
            <span className={`sc-rail-ic${railOn === "share" ? " is-on" : ""}`}>
              <IconShare size={18} />
            </span>
          </div>

          <div className="sc-workspace">
            <div className="sc-preview">
              <div className="sc-pane-head">
                <span>Step picture</span>
                <span className="sc-chip">
                  Step {idx + 1} of {STEPS.length}
                </span>
              </div>

              <div className="sc-stage" ref={stageRef}>
                <div className="sc-shot-bar">
                  <span className="sc-shot-dots">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="sc-shot-url">
                    <i />
                    {idx === 3 ? "noter.app/g/acme-invoices" : "acme.test/invoices"}
                  </span>
                </div>

                <div className="sc-shot-main">
                  <aside className="sc-app-side">
                    <span className="sc-app-logo">
                      Acme<i />
                    </span>
                    {NAV.map((n) => (
                      <span
                        key={n}
                        className={`sc-app-nav${
                          n === (idx === 0 ? "Overview" : "Invoices") ? " is-on" : ""
                        }`}
                        data-sc={n === "Invoices" ? "nav" : undefined}
                      >
                        {n}
                      </span>
                    ))}
                  </aside>

                  <div className="sc-app-view">
                    {idx === 0 ? <ShotOverview /> : <ShotList live={idx === 1} />}

                    {idx === 2 && (
                      <>
                        <div className="sc-dim" />
                        <div className="sc-modal">
                          <h5>New invoice</h5>
                          <p>Send it to a client and set a due date.</p>
                          <div className="sc-field">
                            <span>CLIENT</span>
                            <div className="sc-input">Northwind Co.</div>
                          </div>
                          <div className="sc-field">
                            <span>AMOUNT</span>
                            <div className="sc-input">$4,200.00</div>
                          </div>
                          <div className="sc-field">
                            <span>CARD NUMBER</span>
                            <div className="sc-input is-blur">
                              <span className="sc-private">4242 4242 4242 4242</span>
                            </div>
                          </div>
                          <div className="sc-field">
                            <span>DUE DATE</span>
                            <div className="sc-input">30 Jan 2027</div>
                          </div>
                          <div className="sc-modal-foot">
                            <span className="sc-cancel">Cancel</span>
                            <span className="sc-save" data-sc="save">
                              Save invoice
                            </span>
                          </div>
                        </div>
                      </>
                    )}

                    {idx === 3 && (
                      <>
                        <div className="sc-dim" />
                        <div className="sc-share">
                          <h5>Share this guide</h5>
                          <p>One link shows every step.</p>
                          <div className="sc-share-row">
                            <span className="sc-share-link">noter.app/g/acme-invoices</span>
                            <span className="sc-copy" data-sc="copy">
                              Copy link
                            </span>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {pos && (
                  <div className="sc-marks">
                    <span
                      key={`ring-${idx}`}
                      className="sc-ring"
                      style={{
                        left: pos.r.x,
                        top: pos.r.y,
                        width: pos.r.w,
                        height: pos.r.h,
                        borderRadius: Math.min(pos.r.h / 2, 16),
                      }}
                    />
                    {arrow && (
                      <svg
                        key={`arrow-${idx}`}
                        className="sc-arrow"
                        viewBox={`0 0 ${pos.sw} ${pos.sh}`}
                        preserveAspectRatio="none"
                      >
                        <path
                          d={arrow.line}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth="8"
                          strokeLinecap="round"
                          opacity="0.85"
                        />
                        <path
                          d={arrow.line}
                          fill="none"
                          stroke="#0e8c84"
                          strokeWidth="5"
                          strokeLinecap="round"
                        />
                        <polygon points={arrow.head} fill="#0e8c84" />
                      </svg>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="sc-notes">
              <div className="sc-notes-head">
                <span className="sc-notes-title">Notes</span>
                <span className="sc-ai-chip">
                  <IconSpark size={13} /> AI draft
                </span>
              </div>

              <div className="sc-note-list">
                {STEPS.map((s, i) => {
                  const active = i === idx;
                  const past = i < idx;
                  const complete = past || (active && done);
                  return (
                    <div
                      key={s.key}
                      className={`sc-note${active ? " is-active" : ""}${
                        i > idx ? " is-next" : ""
                      }`}
                    >
                      <span className="sc-thumb">
                        <i />
                      </span>
                      <div className="sc-note-body">
                        <span className="sc-note-k">Step {i + 1}</span>
                        <strong>{s.title}</strong>
                        {active && (
                          <p>
                            {s.note.slice(0, shownChars)}
                            {!still && <i className="sc-caret" />}
                          </p>
                        )}
                        {past && <p>{s.note}</p>}
                        {i > idx && (
                          <div className="sc-skel">
                            <i />
                            <i />
                          </div>
                        )}
                      </div>
                      {complete && (
                        <span className="sc-tick">
                          <IconCheck size={12} />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="sc-notes-foot">
                <span className="sc-progress-text">
                  {accepted} of {STEPS.length} notes accepted
                </span>
                <span className={`sc-accept${accepted === STEPS.length ? " is-all" : ""}`}>
                  {accepted === STEPS.length ? (
                    <>
                      <IconCheck size={14} /> All notes accepted
                    </>
                  ) : (
                    <>
                      <IconSpark size={14} /> Accept all notes
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="sc-cards">
        <article className="sc-card reveal" style={cardDelay(320)}>
          <div className="sc-mock" aria-hidden="true">
            <div className="sc-click-shot">
              <div className="sc-cs-top">
                <i />
                <i />
                <i />
                <span className="sc-cs-url">acme.test/invoices</span>
              </div>
              <span className="sc-cs-btn">+ New invoice</span>
              <div className="sc-cs-rows">
                <i />
                <i />
                <i />
                <i />
              </div>
              <span className="sc-cs-ring" />
              <span className="sc-cs-ripple" />
              <span className="sc-cs-cursor">
                <CursorGlyph />
              </span>
            </div>
          </div>
          <h3>Every click, circled</h3>
          <p>
            Noter finds the change on your screen and draws a teal circle around it. You do not
            need to mark it by hand.
          </p>
        </article>

        <article className="sc-card reveal" style={cardDelay(520)}>
          <div className="sc-mock" aria-hidden="true">
            <div className="sc-blur-shot">
              <div className="sc-bs-row is-plain">
                <span>CLIENT</span>
                <div className="sc-bs-field">
                  <span className="sc-bs-val">Northwind Co.</span>
                </div>
              </div>
              <div className="sc-bs-row">
                <span>CARD NUMBER</span>
                <div className="sc-bs-field">
                  <span className="sc-bs-val">4242 4242 4242 4242</span>
                  <span className="sc-bs-block" />
                </div>
              </div>
            </div>
          </div>
          <h3>Blur what is private</h3>
          <p>
            Drag over a password, card number or email. The blur is saved into the picture, so
            it stays hidden when you share.
          </p>
        </article>
      </div>
    </section>
  );
}
