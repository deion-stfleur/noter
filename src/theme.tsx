import { useEffect, useState } from "react";
import { IconMoon, IconSun } from "./icons";

export type Theme = "light" | "dark";

const KEY = "stepnote:theme";
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    return window.localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function apply(t: Theme) {
  document.documentElement.dataset.theme = t;
  document.documentElement.style.colorScheme = t;
}

function setTheme(t: Theme) {
  try {
    window.localStorage.setItem(KEY, t);
  } catch {
    // The choice still applies to this page.
  }
  apply(t);
  listeners.forEach((f) => f());
}

/** Current day or night mode, plus a switch. Shared by every toggle on the page. */
export function useTheme(): [Theme, () => void] {
  const [theme, setLocal] = useState<Theme>(read);
  useEffect(() => {
    const sync = () => setLocal(read());
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  const toggle = () => setTheme(read() === "dark" ? "light" : "dark");
  return [theme, toggle];
}

/** Round button with a moon (night mode) or a sun (day mode). */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, toggle] = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className={`theme-toggle${className ? " " + className : ""}`}
      onClick={toggle}
      aria-label={dark ? "Switch to day mode" : "Switch to night mode"}
      aria-pressed={dark}
      title={dark ? "Day mode" : "Night mode"}
    >
      {dark ? <IconSun size={17} /> : <IconMoon size={17} />}
    </button>
  );
}
