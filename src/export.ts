import { loadImage, paintStep } from "./render";
import { hasPicture, kindOf, type Step } from "./types";

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESC[c] ?? c);
}

function slug(s: string): string {
  const clean = s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return clean || "noter";
}

const LOGO_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5.5 3.2v15.4l4-3.4 2.7 5.6 2.6-1.2-2.6-5.5h5.1L5.5 3.2Z" fill="#ffffff"/><circle cx="18.6" cy="5" r="2.3" fill="#0e8c84"/></svg>';

const INFO_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.6" stroke="currentColor" stroke-width="1.9"/><path d="M12 11v5M12 7.8v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

const WARN_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4 2.8 19.5h18.4L12 4Z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M12 10v4.2M12 17.2v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

const GUIDE_CSS = `
:root{--paper:#f7faf9;--card:#ffffff;--ink:#10201e;--ink2:#46534f;--ink3:#7a8783;--accent:#0e8c84;--line:rgba(16,32,30,.12)}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font-family:"Instrument Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.55}
.top{max-width:900px;margin:0 auto;padding:26px 28px 0;display:flex;align-items:center;justify-content:space-between;gap:16px}
.brand{display:flex;align-items:center;gap:9px;font-weight:700;font-size:15px;letter-spacing:.01em}
.mark{width:30px;height:30px;border-radius:9px;background:var(--ink);display:grid;place-items:center}
.print{font:inherit;font-size:13px;font-weight:600;border:1.5px solid var(--line);background:var(--card);color:var(--ink);padding:9px 15px;border-radius:999px;cursor:pointer}
.print:hover{background:#f0f6f5}
main{max-width:900px;margin:0 auto;padding:26px 28px 40px}
h1{font-family:"Instrument Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-weight:700;font-size:clamp(34px,5.6vw,52px);line-height:1.08;margin:18px 0 10px;letter-spacing:-.03em}
.meta{color:var(--ink3);font-size:14px;margin:0 0 34px}
.step{background:var(--card);border:1.5px solid var(--line);border-radius:20px;padding:22px;margin:0 0 18px;box-shadow:0 20px 40px -34px rgba(10,24,22,.4);break-inside:avoid}
.head{display:flex;align-items:center;gap:12px;margin-bottom:14px}
.num{flex:none;width:32px;height:32px;border-radius:50%;background:var(--accent);color:#fff;font-weight:700;font-size:14px;display:grid;place-items:center}
h2{font-family:"Instrument Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-weight:700;font-size:26px;line-height:1.2;margin:0;letter-spacing:-.02em}
.step img{display:block;width:100%;height:auto;border-radius:12px;border:1.5px solid var(--line);background:#fff}
.note{margin:14px 2px 0;color:#3a4644;font-size:16px;white-space:pre-wrap}
.capture{padding:14px}
.capture .caption{font-size:14px;color:var(--ink2)}
.callout{border-radius:20px;padding:20px 22px;margin:0 0 18px;border:1.5px solid;break-inside:avoid}
.callout.tip{background:#edf5ee;border-color:#cfe4d3}
.callout.alert{background:#fbede8;border-color:#efc9bc}
.callout-head{display:flex;align-items:center;gap:12px;margin-bottom:8px}
.callout-ic{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center}
.callout.tip .callout-ic{background:#d8ecdc;color:#225c39}
.callout.alert .callout-ic{background:#f8d9cf;color:#b23c15}
.callout.tip h2{color:#225c39}
.callout.alert h2{color:#8f2f10}
.callout .note{margin:0 2px;color:#3a3529}
.header{padding:18px 4px 6px;margin:0 0 12px;break-inside:avoid}
.header h2{font-size:36px}
.header p{margin:6px 2px 0;color:var(--ink2);font-size:16px}
footer{max-width:900px;margin:0 auto;padding:0 28px 44px;color:var(--ink3);font-size:13px}
@media print{body{background:#fff}.print{display:none}h1{font-size:34px}.step,.callout{border-color:#ddd;box-shadow:none;padding:16px}.step img{max-height:80vh;object-fit:contain}header.top{padding-top:0}main{padding-top:10px}}
`;

export async function buildGuideHtml(title: string, steps: Step[]): Promise<string> {
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const parts: string[] = [];
  let stepNumber = 0;
  let stepCount = 0;
  for (const s of steps) if (kindOf(s) === "step") stepCount++;

  for (const step of steps) {
    const kind = kindOf(step);
    const heading = step.title.trim();
    const note = step.note.trim();
    let src = "";
    if (hasPicture(step)) {
      try {
        const img = await loadImage(step.image);
        const canvas = document.createElement("canvas");
        paintStep(canvas, img, step.marks);
        src = canvas.toDataURL("image/jpeg", 0.9);
      } catch {
        src = "";
      }
    }

    if (kind === "step") {
      stepNumber += 1;
      const title = heading || `Step ${stepNumber}`;
      parts.push(
        `<section class="step">\n  <div class="head"><span class="num">${stepNumber}</span><h2>${esc(title)}</h2></div>\n${src ? `  <img src="${src}" alt="Step ${stepNumber}: ${esc(title)}">\n` : ""}${note ? `  <p class="note">${esc(note)}</p>\n` : ""}</section>`,
      );
    } else if (kind === "capture") {
      if (!src && !note) continue;
      parts.push(
        `<section class="step capture">\n${src ? `  <img src="${src}" alt="${esc(heading || "Picture")}">\n` : ""}${note ? `  <p class="note caption">${esc(note)}</p>\n` : ""}</section>`,
      );
    } else if (kind === "tip" || kind === "alert") {
      if (!heading && !note) continue;
      const label = heading || (kind === "tip" ? "Tip!" : "Alert!");
      const icon = kind === "tip" ? INFO_SVG : WARN_SVG;
      parts.push(
        `<section class="callout ${kind}">\n  <div class="callout-head"><span class="callout-ic">${icon}</span><h2>${esc(label)}</h2></div>\n${note ? `  <p class="note">${esc(note)}</p>\n` : ""}</section>`,
      );
    } else if (kind === "header") {
      if (!heading && !note) continue;
      parts.push(
        `<section class="header">\n${heading ? `  <h2>${esc(heading)}</h2>\n` : ""}${note ? `  <p>${esc(note)}</p>\n` : ""}</section>`,
      );
    }
  }

  const safeTitle = esc(title.trim() || "Untitled guide");
  const count = stepCount === 1 ? "1 step" : `${stepCount} steps`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle} — Noter guide</title>
<style>${GUIDE_CSS}</style>
</head>
<body>
<header class="top">
  <div class="brand"><span class="mark">${LOGO_SVG}</span> Noter guide</div>
  <button class="print" onclick="window.print()">Print or save as PDF</button>
</header>
<main>
  <h1>${safeTitle}</h1>
  <p class="meta">${count} · Made ${esc(date)}</p>
  ${parts.join("\n  ")}
</main>
<footer>Made with Noter. Blur in these pictures is permanent. Check each step before you share it.</footer>
</body>
</html>`;
}

export function downloadGuide(title: string, html: string) {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug(title || "noter-guide")}-guide.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
