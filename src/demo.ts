import { loadImage, paintStep } from "./render";
import type { ArrowMark, Mark, Step } from "./types";

const W = 1280;
const H = 800;
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawInvoices(ctx: CanvasRenderingContext2D) {
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // Page
  ctx.fillStyle = "#f7faf9";
  ctx.fillRect(0, 0, W, H);

  // Browser chrome
  ctx.fillStyle = "#e8f0ef";
  ctx.fillRect(0, 0, W, 54);
  const dots = ["#ff5f57", "#febc2e", "#28c840"];
  dots.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(28 + i * 24, 27, 7, 0, Math.PI * 2);
    ctx.fill();
  });
  rr(ctx, 420, 13, 440, 28, 14);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.fillStyle = "#3f8a5c";
  ctx.beginPath();
  ctx.arc(444, 27, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#5f7572";
  ctx.font = `500 14px ${SANS}`;
  ctx.fillText("acme.test/invoices", 458, 32);

  // Sidebar
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 54, 240, H - 54);
  ctx.fillStyle = "rgba(16,32,30,.10)";
  ctx.fillRect(240, 54, 1.5, H - 54);

  ctx.fillStyle = "#10201e";
  ctx.font = `700 32px ${SANS}`;
  ctx.fillText("Acme", 28, 112);
  ctx.fillStyle = "#0e8c84";
  ctx.beginPath();
  ctx.arc(112, 99, 5, 0, Math.PI * 2);
  ctx.fill();

  const nav = ["Overview", "Invoices", "Clients", "Payments", "Settings"];
  nav.forEach((n, i) => {
    const y = 168 + i * 52;
    if (i === 1) {
      rr(ctx, 16, y - 25, 208, 42, 11);
      ctx.fillStyle = "#d9f1ee";
      ctx.fill();
    }
    ctx.fillStyle = i === 1 ? "#0a6b65" : "#46534f";
    ctx.font = `${i === 1 ? 600 : 500} 17px ${SANS}`;
    ctx.fillText(n, 34, y + 2);
  });

  // Page header
  ctx.fillStyle = "#10201e";
  ctx.font = `700 42px ${SANS}`;
  ctx.fillText("Invoices", 292, 134);
  ctx.fillStyle = "#7a8783";
  ctx.font = `500 16px ${SANS}`;
  ctx.fillText("8 open · $24,180 due this month", 294, 166);

  // Primary button
  rr(ctx, 1022, 100, 182, 46, 23);
  ctx.fillStyle = "#0e8c84";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 17px ${SANS}`;
  ctx.textAlign = "center";
  ctx.fillText("+  New invoice", 1113, 129);
  ctx.textAlign = "left";

  // Table card
  rr(ctx, 292, 210, 930, 432, 18);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "rgba(16,32,30,.12)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const cols = [322, 562, 784, 986];
  const heads = ["INVOICE", "CLIENT", "AMOUNT", "STATUS"];
  ctx.fillStyle = "#7a8783";
  ctx.font = `600 12px ${SANS}`;
  heads.forEach((h, i) => ctx.fillText(h, cols[i], 250));
  ctx.fillStyle = "rgba(16,32,30,.08)";
  ctx.fillRect(312, 268, 890, 1.5);

  const rows: Array<[string, string, string, string, string, string]> = [
    ["INV-2048", "Northwind Co.", "$4,200.00", "Paid", "#e2f3ea", "#1f7a5a"],
    ["INV-2047", "Blue Harbor Ltd.", "$1,850.00", "Due soon", "#fbf0d7", "#8a6110"],
    ["INV-2046", "Kestrel Studio", "$3,120.00", "Overdue", "#fde7e1", "#b03a1e"],
    ["INV-2045", "Oakline Group", "$2,400.00", "Due soon", "#fbf0d7", "#8a6110"],
    ["INV-2044", "Field & Fern", "$5,610.00", "Paid", "#e2f3ea", "#1f7a5a"],
  ];

  rows.forEach((r, i) => {
    const y = 308 + i * 66;
    if (i > 0) {
      ctx.fillStyle = "rgba(16,32,30,.06)";
      ctx.fillRect(312, y - 36, 890, 1.5);
    }
    ctx.fillStyle = "#10201e";
    ctx.font = `600 16px ${SANS}`;
    ctx.fillText(r[0], cols[0], y);
    ctx.fillStyle = "#3a4644";
    ctx.font = `500 16px ${SANS}`;
    ctx.fillText(r[1], cols[1], y);
    ctx.fillText(r[2], cols[2], y);

    ctx.font = `600 13.5px ${SANS}`;
    const tw = ctx.measureText(r[3]).width;
    rr(ctx, cols[3], y - 17, tw + 28, 30, 15);
    ctx.fillStyle = r[4];
    ctx.fill();
    ctx.fillStyle = r[5];
    ctx.fillText(r[3], cols[3] + 14, y + 2);
  });
}

function drawModal(ctx: CanvasRenderingContext2D) {
  // Dim the page behind the dialog.
  ctx.fillStyle = "rgba(8,20,18,.45)";
  ctx.fillRect(0, 54, W, H - 54);

  // Dialog
  rr(ctx, 430, 140, 420, 522, 22);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "rgba(16,32,30,.14)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#10201e";
  ctx.font = `700 32px ${SANS}`;
  ctx.fillText("New invoice", 462, 198);
  ctx.fillStyle = "#7a8783";
  ctx.font = `500 14px ${SANS}`;
  ctx.fillText("Send it to a client and set a due date.", 462, 226);

  const field = (label: string, value: string, y: number) => {
    ctx.fillStyle = "#46534f";
    ctx.font = `600 12px ${SANS}`;
    ctx.fillText(label.toUpperCase(), 462, y);
    rr(ctx, 462, y + 10, 356, 44, 10);
    ctx.fillStyle = "#f0f6f5";
    ctx.fill();
    ctx.strokeStyle = "rgba(16,32,30,.16)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#10201e";
    ctx.font = `500 16px ${SANS}`;
    ctx.fillText(value, 478, y + 38);
  };

  field("Client", "Northwind Co.", 262);
  field("Amount", "$4,200.00", 340);
  field("Card number", "4242 4242 4242 4242", 418);
  field("Due date", "30 Jan 2027", 496);

  // Footer actions
  ctx.fillStyle = "#7a8783";
  ctx.font = `600 15px ${SANS}`;
  ctx.fillText("Cancel", 512, 618);
  rr(ctx, 640, 590, 178, 46, 23);
  ctx.fillStyle = "#10201e";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 16px ${SANS}`;
  ctx.textAlign = "center";
  ctx.fillText("Save invoice", 729, 618);
  ctx.textAlign = "left";
}

function renderApp(variant: 0 | 1 | 2): { image: string; width: number; height: number } {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  drawInvoices(ctx);
  if (variant === 2) drawModal(ctx);
  return { image: canvas.toDataURL("image/jpeg", 0.9), width: W, height: H };
}

const newInvoiceArrow: ArrowMark = {
  id: "demo-arrow-1",
  kind: "arrow",
  x1: 0.69,
  y1: 0.315,
  x2: 0.822,
  y2: 0.158,
};

const saveArrow: ArrowMark = {
  id: "demo-arrow-2",
  kind: "arrow",
  x1: 0.458,
  y1: 0.868,
  x2: 0.548,
  y2: 0.783,
};

const cardBlur: Mark = {
  id: "demo-blur-1",
  kind: "blur",
  x: 0.364,
  y: 0.534,
  w: 0.272,
  h: 0.058,
};

export function makeDemoSteps(): { title: string; steps: Step[] } {
  const a = renderApp(0);
  const b = renderApp(1);
  const c = renderApp(2);
  const steps: Step[] = [
    {
      id: "demo-step-1",
      ...a,
      title: "Open the invoices page",
      note: "In Acme, open Billing, then Invoices. This shows every invoice that is still open.",
      marks: [],
    },
    {
      id: "demo-step-2",
      ...b,
      title: "Click “New invoice”",
      note: "The button is at the top right of the list. It opens a blank invoice form.",
      marks: [newInvoiceArrow],
    },
    {
      id: "demo-step-3",
      ...c,
      title: "Fill in the form, then save",
      note: "Type the client, amount and card number. Then click “Save invoice”. The card number is blurred here, so this guide is safe to share.",
      marks: [cardBlur, saveArrow],
    },
  ];
  return { title: "How to create an invoice", steps };
}

/** A baked hero picture for the home page: the list page with one arrow. */
export async function makeHeroImage(): Promise<string> {
  const base = renderApp(1);
  const img = await loadImage(base.image);
  const canvas = document.createElement("canvas");
  paintStep(canvas, img, [newInvoiceArrow]);
  return canvas.toDataURL("image/jpeg", 0.9);
}
