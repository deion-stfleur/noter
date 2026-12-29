import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** Time each demo step stays on screen. Keep in sync with --hd-step in site.css. */
const STEP_MS = 2800;
const TOTAL = 10;

type ScreenName = "overview" | "list" | "form" | "saved" | "sent";

type DemoStep = {
  screen: ScreenName;
  target: string;
  title: string;
  detail: string;
};

const STEPS: DemoStep[] = [
  {
    screen: "overview",
    target: "navinvoices",
    title: "Open Invoices",
    detail: "In Acme, open Invoices to see every open bill.",
  },
  {
    screen: "list",
    target: "newbtn",
    title: "Click “New invoice”",
    detail: "It sits at the top right of the list.",
  },
  {
    screen: "form",
    target: "clientopt",
    title: "Pick a client",
    detail: "Choose Northwind Co. from the list.",
  },
  {
    screen: "form",
    target: "amount",
    title: "Type the amount",
    detail: "Set it to $4,200.00.",
  },
  {
    screen: "form",
    target: "card",
    title: "Blur the card number",
    detail: "Noter hides it in the picture, for good.",
  },
  {
    screen: "form",
    target: "due",
    title: "Set the due date",
    detail: "Choose 30 Jan 2027.",
  },
  {
    screen: "form",
    target: "save",
    title: "Click “Save invoice”",
    detail: "Acme saves the invoice and adds it to the list.",
  },
  {
    screen: "saved",
    target: "rownew",
    title: "Find the new invoice",
    detail: "INV-2049 is now at the top of the list.",
  },
  {
    screen: "saved",
    target: "send",
    title: "Click “Send”",
    detail: "It sends the invoice to Northwind Co.",
  },
  {
    screen: "sent",
    target: "toast",
    title: "Guide ready — share it",
    detail: "Noter saved all 10 steps with notes and circles.",
  },
];

const NAV = ["Overview", "Invoices", "Clients", "Payments", "Settings"];

function Sidebar({ active }: { active: string }) {
  return (
    <aside className="hd-side">
      <span className="hd-logo">
        Acme<i />
      </span>
      {NAV.map((n) => (
        <span
          key={n}
          className={`hd-nav${n === active ? " is-on" : ""}`}
          data-hd={n === "Invoices" ? "navinvoices" : undefined}
        >
          {n}
        </span>
      ))}
    </aside>
  );
}

function Overview() {
  return (
    <div className="hd-screen">
      <div className="hd-head">
        <div>
          <h4>Overview</h4>
          <p>Tuesday, 29 December</p>
        </div>
      </div>
      <div className="hd-stats">
        <div className="hd-stat">
          <span>Paid this month</span>
          <strong>$18,420</strong>
        </div>
        <div className="hd-stat">
          <span>Open invoices</span>
          <strong>8</strong>
        </div>
        <div className="hd-stat">
          <span>Overdue</span>
          <strong>1</strong>
        </div>
      </div>
      <div className="hd-panel">
        <span>Recent activity</span>
        <div className="hd-act">
          <i />
          <div>
            <b>INV-2048</b>
            <em>Northwind Co. paid $4,200.00</em>
          </div>
        </div>
        <div className="hd-act">
          <i />
          <div>
            <b>INV-2047</b>
            <em>Reminder sent to Blue Harbor Ltd.</em>
          </div>
        </div>
        <div className="hd-act">
          <i />
          <div>
            <b>INV-2046</b>
            <em>Overdue by 4 days</em>
          </div>
        </div>
      </div>
    </div>
  );
}

type Row = [string, string, string, string, string];

const PLAIN_ROWS: Row[] = [
  ["INV-2048", "Northwind Co.", "$4,200.00", "Paid", "ok"],
  ["INV-2047", "Blue Harbor Ltd.", "$1,850.00", "Due soon", "warn"],
  ["INV-2046", "Kestrel Studio", "$3,120.00", "Overdue", "bad"],
  ["INV-2045", "Oakline Group", "$2,400.00", "Due soon", "warn"],
  ["INV-2044", "Field & Fern", "$5,610.00", "Paid", "ok"],
];

function ListScreen({ mode }: { mode: "plain" | "saved" | "sent" }) {
  const rows: Row[] =
    mode === "plain"
      ? PLAIN_ROWS
      : [[
          "INV-2049",
          "Northwind Co.",
          "$4,200.00",
          mode === "sent" ? "Sent" : "Due soon",
          mode === "sent" ? "ok" : "warn",
        ], ...PLAIN_ROWS.slice(0, 4)];
  const sub =
    mode === "plain"
      ? "8 open · $24,180 due this month"
      : mode === "saved"
        ? "9 open · $28,380 due this month"
        : "9 open · $24,180 due this month";

  return (
    <div className="hd-screen">
      <div className="hd-head">
        <div>
          <h4>Invoices</h4>
          <p>{sub}</p>
        </div>
        <span className="hd-btn" data-hd="newbtn">
          + New invoice
        </span>
      </div>
      <div className="hd-table">
        <div className="hd-tr hd-th">
          <span>INVOICE</span>
          <span>CLIENT</span>
          <span>AMOUNT</span>
          <span>STATUS</span>
        </div>
        {rows.map((r, i) => {
          const fresh = mode !== "plain" && i === 0;
          return (
            <div
              className={`hd-tr${fresh ? " is-new" : ""}`}
              key={r[0]}
              data-hd={fresh ? "rownew" : undefined}
            >
              <b>{r[0]}</b>
              <span>{r[1]}</span>
              <span>{r[2]}</span>
              <span className="hd-cellend">
                {fresh && mode === "saved" ? (
                  <span className="hd-send" data-hd="send">
                    Send
                  </span>
                ) : (
                  <em className={`hd-pill hd-${r[4]}`}>{r[3]}</em>
                )}
              </span>
            </div>
          );
        })}
      </div>
      {mode !== "plain" && (
        <div
          className={`hd-toast${mode === "sent" ? " is-sent" : ""}`}
          data-hd={mode === "sent" ? "toast" : undefined}
        >
          <i>✓</i>
          {mode === "sent" ? "Invoice sent to Northwind Co." : "Invoice INV-2049 saved"}
        </div>
      )}
    </div>
  );
}

function FormScreen({ idx }: { idx: number }) {
  const client = idx >= 3;
  const amount = idx >= 3;
  const card = idx >= 4;
  const due = idx >= 5;
  return (
    <div className="hd-screen">
      <div className="hd-dim" />
      <div className="hd-modal">
        <h4>New invoice</h4>
        <p>Send it to a client and set a due date.</p>

        <div className={`hd-field${idx === 2 ? " is-focus" : ""}`}>
          <span>CLIENT</span>
          <div className="hd-input" data-hd="client">
            {client ? "Northwind Co." : <em>Choose a client…</em>}
          </div>
          {idx === 2 && (
            <div className="hd-menu">
              <b data-hd="clientopt">Northwind Co.</b>
              <span>Blue Harbor Ltd.</span>
              <span>Kestrel Studio</span>
            </div>
          )}
        </div>

        <div className={`hd-field${idx === 3 ? " is-focus" : ""}`}>
          <span>AMOUNT</span>
          <div className="hd-input" data-hd="amount">
            {amount ? "$4,200.00" : <em>$0.00</em>}
          </div>
        </div>

        <div className={`hd-field${idx === 4 ? " is-focus" : ""}`}>
          <span>CARD NUMBER</span>
          <div className={`hd-input${card ? " is-blur" : ""}`} data-hd="card">
            {card ? <span className="hd-private">4242 4242 4242 4242</span> : <em>Card number</em>}
          </div>
        </div>

        <div className={`hd-field${idx === 5 ? " is-focus" : ""}`}>
          <span>DUE DATE</span>
          <div className="hd-input" data-hd="due">
            {due ? "30 Jan 2027" : <em>Pick a date</em>}
          </div>
        </div>

        <div className="hd-modal-foot">
          <span className="hd-cancel">Cancel</span>
          <span className="hd-save" data-hd="save">
            Save invoice
          </span>
        </div>
      </div>
    </div>
  );
}

function Cursor() {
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
 * The hero demo: a 10-step loop. The cursor moves and clicks, a teal ring
 * circles each changed spot, the screen changes, and the step note slides in.
 * Click the window to start it again. With reduced motion it shows one still step.
 */
export function HeroDemo() {
  const [still, setStill] = useState(false);
  const [step, setStep] = useState(0);
  const [replay, setReplay] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    x: number;
    y: number;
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

  // The still view shows the blurred card step.
  const idx = still ? 4 : step;
  const cur = STEPS[idx];

  useEffect(() => {
    if (still) return;
    const t = window.setTimeout(() => setStep((s) => (s + 1) % TOTAL), STEP_MS);
    return () => window.clearTimeout(t);
  }, [step, replay, still]);

  const again = useCallback(() => {
    setStep(0);
    setReplay((n) => n + 1);
  }, []);

  // Find where the click target is and put the cursor and ring on it.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      const el = stage.querySelector<HTMLElement>(`[data-hd="${cur.target}"]`);
      if (!el) return;
      const s = stage.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const pad = Math.max(5, Math.min(10, r.height * 0.22));
      setPos({
        x: r.left - s.left + r.width / 2,
        y: r.top - s.top + r.height * 0.6,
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

  const animKey = `${replay}-${idx}`;
  const activeNav = cur.screen === "overview" ? "Overview" : "Invoices";

  return (
    <div className={`hero-art${still ? " is-still" : ""}`}>
      <div
        className="art-window is-clickable"
        onClick={again}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            again();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Replay the demo guide"
        title="Click to replay the demo"
      >
        <div className="hd" ref={stageRef}>
          <div className="hd-chrome" aria-hidden="true">
            <span className="hd-dots">
              <i />
              <i />
              <i />
            </span>
            <span className="hd-url">
              <i />
              acme.test/{cur.screen === "overview" ? "overview" : "invoices"}
            </span>
          </div>

          <div className="hd-body" aria-hidden="true">
            <Sidebar active={activeNav} />
            <div className="hd-view">
              {cur.screen === "overview" && <Overview />}
              {cur.screen === "list" && <ListScreen mode="plain" />}
              {cur.screen === "form" && <FormScreen idx={idx} />}
              {cur.screen === "saved" && <ListScreen mode="saved" />}
              {cur.screen === "sent" && <ListScreen mode="sent" />}
            </div>
          </div>

          <div className="hd-layer" aria-hidden="true">
            {pos && (
              <>
                <span
                  key={`ring-${animKey}`}
                  className="hd-ring"
                  style={{
                    left: pos.r.x,
                    top: pos.r.y,
                    width: pos.r.w,
                    height: pos.r.h,
                    borderRadius: Math.min(pos.r.h / 2, 16),
                  }}
                />
                {!still && (
                  <span
                    key={`ripple-${animKey}`}
                    className="hd-ripple"
                    style={{ left: pos.x, top: pos.y }}
                  />
                )}
                {!still && (
                  <span
                    className="hd-cursor"
                    style={{ transform: `translate(${pos.x - 4}px, ${pos.y - 3}px)` }}
                  >
                    <Cursor />
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="art-note" key={`note-${still ? "still" : animKey}`}>
        <span className="art-num">{idx + 1}</span>
        <div className="hd-note-body">
          <strong>{cur.title}</strong>
          <p>{cur.detail}</p>
          <div className="hd-progress" aria-hidden="true">
            {STEPS.map((_, i) => (
              <i
                key={i}
                className={i < idx ? "is-done" : i === idx ? "is-now" : ""}
              />
            ))}
          </div>
          <span className="hd-count">
            Step {idx + 1} of {TOTAL}
          </span>
        </div>
      </div>
    </div>
  );
}
