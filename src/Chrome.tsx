import { IconLogo, IconRecord } from "./icons";
import { ThemeToggle } from "./theme";

type NavProps = {
  navigate: (to: string) => void;
  active: "home" | "guides";
  onStart: () => void;
  onDemo: () => void;
  starting: boolean;
};

/** Top bar for the home page and the My guides page. */
export function SiteNav({ navigate, active, onStart, onDemo, starting }: NavProps) {
  return (
    <header className="site-nav">
      <a
        className="brand"
        href="/"
        onClick={(e) => {
          e.preventDefault();
          navigate("/");
        }}
      >
        <span className="mark">
          <IconLogo />
        </span>
        Noter
      </a>
      <nav className="site-links" aria-label="Main">
        {active === "home" && (
          <a
            className="site-link hide-sm"
            href="#how"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById("how")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            How it works
          </a>
        )}
        <a
          className={`site-link${active === "guides" ? " is-on" : ""}`}
          href="/guides"
          aria-current={active === "guides" ? "page" : undefined}
          onClick={(e) => {
            e.preventDefault();
            navigate("/guides");
          }}
        >
          My guides
        </a>
        <button type="button" className="site-link hide-sm" onClick={onDemo}>
          Sample guide
        </button>
        <button type="button" className="btn record sm site-start" onClick={onStart} disabled={starting}>
          <IconRecord size={15} /> {starting ? "Pick a screen…" : "Start recording"}
        </button>
        <ThemeToggle />
      </nav>
    </header>
  );
}

type FootProps = {
  navigate: (to: string) => void;
  onStart: () => void;
  onDemo: () => void;
  starting: boolean;
};

/** Shared footer for the home page and the My guides page. */
export function SiteFooter({ navigate, onStart, onDemo, starting }: FootProps) {
  return (
    <footer className="site-foot">
      <div className="site-foot-in">
        <div className="foot-brand">
          <span className="brand">
            <span className="mark">
              <IconLogo size={18} />
            </span>
            Noter
          </span>
          <p>A free screen recorder that turns any task into a step-by-step guide.</p>
        </div>
        <nav className="foot-col" aria-label="Footer">
          <span className="foot-head">Use Noter</span>
          <button type="button" className="foot-link" onClick={onStart} disabled={starting}>
            Start recording
          </button>
          <button type="button" className="foot-link" onClick={onDemo}>
            Sample guide
          </button>
          <button type="button" className="foot-link" onClick={() => navigate("/guides")}>
            My guides
          </button>
        </nav>
        <div className="foot-col">
          <span className="foot-head">Good to know</span>
          <span className="foot-text">Free. No account, no sign-up.</span>
          <span className="foot-text">Guides are saved in this browser.</span>
          <span className="foot-text">
            AI notes send small copies of step pictures to the site's AI service to write the
            text.
          </span>
        </div>
      </div>
      <div className="site-foot-base">
        <span>© 2026 Noter</span>
        <span>Show it once. Share a guide.</span>
      </div>
    </footer>
  );
}
