const MAX_STEPS = 3;

/**
 * AI providers, in the order we pick them when more than one key is saved.
 * Free providers come first. AI_PROVIDER forces one of them.
 */
const PROVIDERS = {
  freebuff: {
    base: "https://freebuff.com/api/v1/paid",
    model: "deepseek-v4.1-flash",
    keyEnvs: ["OPENAI_API_KEY"],
    models: new Set([
      "deepseek-v4.1-flash",
      "deepseek-v4-flash",
      "deepseek-v4-flash-vision-exp",
      "gemini-2.5-flash-lite",
      "gemini-3.8-flash",
      "gpt-5-nano",
      "gemma-4-26b-a4b-it",
      "minimax-m3",
    ]),
  },
  gemini: {
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-3.8-flash",
    keyEnvs: ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
  },
  groq: {
    base: "https://api.groq.com/openai/v1",
    model: "qwen/qwen3.8-27b",
    keyEnvs: ["GROQ_API_KEY"],
  },
  openrouter: {
    base: "https://openrouter.ai/api/v1",
    model: "deepseek/deepseek-v4.1-flash-1214",
    keyEnvs: ["OPENROUTER_API_KEY"],
  },
};
const PROVIDER_ORDER = ["gemini", "groq", "openrouter", "freebuff"];

/** Pick the AI provider from the site's secrets. Returns null when no key is saved. */
function aiConfig(env) {
  if (!env) return null;
  const wanted = typeof env.AI_PROVIDER === "string" ? env.AI_PROVIDER.trim().toLowerCase() : "";
  const order = PROVIDERS[wanted] ? [wanted] : PROVIDER_ORDER;
  for (const name of order) {
    const p = PROVIDERS[name];
    let key = "";
    for (const k of p.keyEnvs) {
      const v = env[k];
      if (typeof v === "string" && v.trim()) {
        key = v.trim();
        break;
      }
    }
    if (!key) continue;
    let base = p.base;
    const baseOverride = typeof env.AI_BASE_URL === "string" ? env.AI_BASE_URL.trim() : "";
    if (baseOverride) base = baseOverride;
    const custom = typeof env.AI_MODEL === "string" ? env.AI_MODEL.trim().slice(0, 100) : "";
    let model = p.model;
    if (p.models) model = p.models.has(custom) ? custom : p.model;
    else if (custom) model = custom;
    return { provider: name, base: base.replace(/\/+$/, ""), model, key };
  }
  return null;
}
const MAX_IMAGE_CHARS = 700000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_CALLS_PER_WINDOW = 40;
const buckets = new Map();
const guideBuckets = new Map();
const MAX_GUIDE_SECTIONS = 80;
const MAX_GUIDE_IMAGE_CHARS = 2200000;
const GUIDE_KINDS = new Set(["step", "tip", "alert", "capture", "header"]);
const GUIDE_VIEWS = new Set(["scroll", "video", "slides"]);
const GUIDE_ID_RE = /^[a-z0-9]{10,32}$/;
const MAX_GUIDE_CALLS_PER_WINDOW = 80;
const MAX_FEEDBACK_CALLS_PER_WINDOW = 40;
const MAX_DASH_CALLS_PER_WINDOW = 120;
const MAX_DASH_TRIES_PER_WINDOW = 20;
const DASH_KEY_FILE = "admin/dash-key.json";
const feedbackBuckets = new Map();
const dashBuckets = new Map();
const dashTryBuckets = new Map();

const SYSTEM_PROMPT = [
  "You write short, clear steps for a how-to guide from pictures of someone's screen.",
  "For each picture, return:",
  "- title: 2 to 7 words that name the action, in the present tense. For example: \"Click New invoice\" or \"Type the card number\". No step numbers and no quotes around the whole title.",
  "- note: one or two short sentences in simple English. Say what to do and what to look at. Only describe what the picture shows. Do not guess hidden steps. Do not repeat the title word for word. Keep it under 220 characters.",
  "The pictures are in step order. Each one was kept because the screen changed. If a picture does not show a clear action, describe what is on screen and say to check it. Do not invent private data. Do not mention screenshots or AI.",
  'Return only JSON, with one item per picture, in this shape: {"notes":[{"title":"...","note":"..."}]}',
].join("\n");

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function clientIp(request) {
  const cf = request.headers.get("cf-connecting-ip");
  if (cf) return cf;
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded ? forwarded.split(",")[0].trim() : "unknown";
}

function tooMany(ip) {
  const now = Date.now();
  const bucket = buckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    if (buckets.size > 5000) buckets.clear();
    buckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > MAX_CALLS_PER_WINDOW;
}

function clean(value, max) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function cleanKeep(value, max) {
  return typeof value === "string"
    ? value.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max)
    : "";
}

function tooManyGuides(ip) {
  const now = Date.now();
  const bucket = guideBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    if (guideBuckets.size > 5000) guideBuckets.clear();
    guideBuckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > MAX_GUIDE_CALLS_PER_WINDOW;
}

function overLimit(map, ip, limit) {
  const now = Date.now();
  const bucket = map.get(ip);
  if (!bucket || now > bucket.resetAt) {
    if (map.size > 5000) map.clear();
    map.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limit;
}

/** True when the request comes from this same site. */
function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  return origin === new URL(request.url).origin;
}

function toHex(bytes) {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return toHex(new Uint8Array(buf));
}

/** Compare two strings without leaking how much of them matches. */
function sameText(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function passwordHash(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

function newGuideId() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  let id = "";
  for (const b of bytes) id += b.toString(16).padStart(2, "0");
  return id;
}

function messageText(message) {
  const content = message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""))
      .join("");
  }
  return "";
}

/** Read the notes out of the model's answer, even when it adds a code fence around the JSON. */
function parseNotes(text, count) {
  if (typeof text !== "string" || !text.trim()) return null;
  const t = text.trim().replace(/^```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  const objStart = t.indexOf("{");
  const arrStart = t.indexOf("[");
  let slice = t;
  if (arrStart !== -1 && (objStart === -1 || arrStart < objStart)) {
    const end = t.lastIndexOf("]");
    if (end > arrStart) slice = t.slice(arrStart, end + 1);
  } else if (objStart !== -1) {
    const end = t.lastIndexOf("}");
    if (end > objStart) slice = t.slice(objStart, end + 1);
  }
  let data;
  try {
    data = JSON.parse(slice);
  } catch {
    return null;
  }
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.notes)
      ? data.notes
      : Array.isArray(data?.steps)
        ? data.steps
        : null;
  if (!list) return null;

  const notes = [];
  for (let i = 0; i < count; i++) {
    const item = list[i] && typeof list[i] === "object" ? list[i] : {};
    notes.push({
      title: clean(item.title ?? item.name ?? item.heading, 90),
      note: clean(item.note ?? item.text ?? item.detail ?? item.description, 280),
    });
  }
  return notes.some((n) => n.title || n.note) ? notes : null;
}

async function handleNotes(request, env) {
  const config = aiConfig(env);

  if (request.method === "GET") {
    return json({
      ok: true,
      configured: !!config,
      provider: config ? config.provider : null,
      model: config ? config.model : null,
    });
  }
  if (request.method !== "POST") {
    return json({ ok: false, code: "method_not_allowed", message: "Use GET or POST." }, 405);
  }
  if (!config) {
    return json(
      { ok: false, code: "ai_not_configured", message: "AI notes are not switched on for this site yet." },
      503,
    );
  }

  const origin = request.headers.get("origin");
  const selfOrigin = new URL(request.url).origin;
  if (origin && origin !== selfOrigin) {
    return json({ ok: false, code: "forbidden", message: "Cross-origin requests are not allowed." }, 403);
  }
  if (tooMany(clientIp(request))) {
    return json(
      { ok: false, code: "rate_limited", message: "Too many note requests. Wait a few minutes and try again." },
      429,
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, code: "bad_request", message: "Send JSON with a steps list." }, 400);
  }
  const input = Array.isArray(body?.steps) ? body.steps.slice(0, MAX_STEPS) : [];
  if (input.length === 0) {
    return json({ ok: false, code: "bad_request", message: "Send at least one step picture." }, 400);
  }

  const images = [];
  for (const item of input) {
    const img = typeof item?.image === "string" ? item.image : "";
    const match = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(img);
    if (!match) {
      return json({ ok: false, code: "bad_image", message: "Each step needs a JPEG or PNG picture." }, 400);
    }
    if (match[1].length > MAX_IMAGE_CHARS) {
      return json({ ok: false, code: "image_too_large", message: "A step picture is too large." }, 413);
    }
    images.push(img);
  }

  const base = config.base;
  const model = config.model;
  const content = [
    {
      type: "text",
      text: `There are ${images.length} pictures, in step order. Write one title and one note for each picture. Return only the JSON.`,
    },
  ];
  images.forEach((url, i) => {
    content.push({ type: "text", text: `Picture ${i + 1} of ${images.length}:` });
    content.push({ type: "image_url", image_url: { url } });
  });

  const payload = JSON.stringify({
    model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content },
    ],
    temperature: 0.2,
    max_tokens: 900,
    stream: false,
    // OpenRouter: DeepSeek Flash thinks by default. Turn it off: notes get faster and ~10x cheaper.
    ...(config.provider === "openrouter" && /^deepseek\/deepseek-v4\.1-flash/.test(model)
      ? { reasoning: { enabled: false } }
      : {}),
  });
  let upstream = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      upstream = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${config.key}`,
          "content-type": "application/json",
        },
        body: payload,
        signal: AbortSignal.timeout(60000),
      });
    } catch {
      upstream = null;
    }
    if (upstream && upstream.ok) break;
    // A 400, 401, 402 or 404 will not change on a retry. A busy or broken provider (5xx, 429) may.
    if (upstream && upstream.status < 500 && upstream.status !== 429) break;
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 400 : 900));
  }
  if (!upstream) {
    return json({ ok: false, code: "upstream_error", message: "The AI service could not be reached. Try again." }, 502);
  }
  if (!upstream.ok) {
    let detail = "";
    try {
      detail = (await upstream.text()).replace(/\s+/g, " ").trim().slice(0, 600);
    } catch {}
    if (config.provider === "freebuff" && upstream.status === 400 && /invalid input/i.test(detail)) {
      return json(
        {
          ok: false,
          code: "ai_no_images",
          message:
            "Freebuff's Developer API cannot read pictures yet, so it cannot write notes from screenshots. Add an AI key that can see pictures: OPENROUTER_API_KEY (free vision models) or GEMINI_API_KEY (free tier).",
        },
        502,
      );
    }
    let reason = "";
    try {
      const parsed = JSON.parse(detail);
      const msg = parsed?.error?.message ?? parsed?.message ?? parsed?.error;
      if (typeof msg === "string") reason = msg.replace(/\s+/g, " ").trim().slice(0, 180);
    } catch {}
    return json(
      {
        ok: false,
        code: "upstream_error",
        message: `The AI service refused the request (${upstream.status})${reason ? ": " + reason : ""}.`,
      },
      502,
    );
  }
  let data;
  try {
    data = await upstream.json();
  } catch {
    return json(
      { ok: false, code: "upstream_error", message: "The AI service sent an answer we could not read. Try again." },
      502,
    );
  }
  const notes = parseNotes(messageText(data?.choices?.[0]?.message), images.length);
  if (!notes) {
    return json(
      { ok: false, code: "bad_ai_response", message: "The AI answer was not in the shape we asked for. Try again." },
      502,
    );
  }
  const rawUsage = data?.usage && typeof data.usage === "object" ? data.usage : null;
  const usage = rawUsage
          ? {
        prompt_tokens: Number(rawUsage.prompt_tokens) || 0,
        completion_tokens: Number(rawUsage.completion_tokens) || 0,
        total_tokens: Number(rawUsage.total_tokens) || 0,
        cost: Number(rawUsage.cost) || 0,
      }
    : null;
  return json(usage ? { ok: true, notes, usage } : { ok: true, notes });
}

async function handleGuides(request, env, id) {
  if (!env.FILES) {
    return json(
      { ok: false, code: "storage_not_configured", message: "Sharing is not switched on for this site yet." },
      503,
    );
  }

  if (request.method === "GET") {
    if (!id || !GUIDE_ID_RE.test(id)) {
      return json({ ok: false, code: "bad_id", message: "That guide link is not valid." }, 400);
    }
    const obj = await env.FILES.get(`guides/${id}.json`);
    if (!obj) {
      return json(
        { ok: false, code: "not_found", message: "This guide is not here. The link may be wrong, or the guide was removed." },
        404,
      );
    }
    let guide;
    try {
      guide = JSON.parse(await obj.text());
    } catch {
      return json({ ok: false, code: "bad_guide", message: "This guide could not be read." }, 500);
    }
    return new Response(JSON.stringify({ ok: true, guide }), {
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  }

  if (request.method !== "POST") {
    return json({ ok: false, code: "method_not_allowed", message: "Use GET or POST." }, 405);
  }
  if (id) {
    return json({ ok: false, code: "not_found", message: "Send a share update to /api/guides." }, 404);
  }

  const origin = request.headers.get("origin");
  const selfOrigin = new URL(request.url).origin;
  if (origin && origin !== selfOrigin) {
    return json({ ok: false, code: "forbidden", message: "Cross-origin requests are not allowed." }, 403);
  }
  if (tooManyGuides(clientIp(request))) {
    return json(
      { ok: false, code: "rate_limited", message: "Too many share updates. Wait a few minutes and try again." },
      429,
    );
  }
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > 25 * 1024 * 1024) {
    return json({ ok: false, code: "too_large", message: "This guide is too large to share." }, 413);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, code: "bad_request", message: "Send JSON with a guide." }, 400);
  }
  const raw = body && typeof body.guide === "object" ? body.guide : null;
  if (!raw || !Array.isArray(raw.sections)) {
    return json({ ok: false, code: "bad_request", message: "Send a guide with sections." }, 400);
  }

  const sections = [];
  for (const item of raw.sections.slice(0, MAX_GUIDE_SECTIONS)) {
    if (!item || typeof item !== "object") continue;
    const kind = GUIDE_KINDS.has(item.kind) ? item.kind : "step";
    const section = {
      kind,
      title: cleanKeep(item.title, 160),
      note: cleanKeep(item.note, 1000),
    };
    if ((kind === "step" || kind === "capture") && typeof item.image === "string") {
      const match = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(item.image);
      if (!match) {
        return json({ ok: false, code: "bad_image", message: "A section has a picture in an unknown format." }, 400);
      }
      if (match[1].length > MAX_GUIDE_IMAGE_CHARS) {
        return json({ ok: false, code: "image_too_large", message: "A section picture is too large to share." }, 413);
      }
      section.image = item.image;
      section.width = Math.max(1, Math.min(10000, Math.round(Number(item.width) || 0) || 1));
      section.height = Math.max(1, Math.min(10000, Math.round(Number(item.height) || 0) || 1));
    }
    sections.push(section);
  }
  if (sections.length === 0) {
    return json({ ok: false, code: "bad_request", message: "A guide needs at least one section." }, 400);
  }

  let guideId = typeof body.id === "string" && GUIDE_ID_RE.test(body.id) ? body.id : "";
  if (!guideId) guideId = newGuideId();
  const guide = {
    title: cleanKeep(raw.title, 90) || "Untitled guide",
    view: GUIDE_VIEWS.has(raw.view) ? raw.view : "scroll",
    updatedAt: Date.now(),
    sections,
  };
  try {
    await env.FILES.put(`guides/${guideId}.json`, JSON.stringify(guide), {
      httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" },
    });
  } catch {
    return json({ ok: false, code: "storage_error", message: "The guide could not be saved. Try again." }, 500);
  }
  // Small summary for the dashboard, so it does not need to read big guide files.
  try {
    await env.FILES.put(
      `meta/${guideId}.json`,
      JSON.stringify({ title: guide.title, view: guide.view, updatedAt: guide.updatedAt, sections: sections.length }),
      { httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" } },
    );
  } catch {}
  return json({ ok: true, id: guideId });
}

/** "Did this help?" vote from a shared guide page. */
async function handleFeedback(request, env) {
  if (request.method !== "POST") {
    return json({ ok: false, code: "method_not_allowed", message: "Use POST." }, 405);
  }
  if (!env.FILES) {
    return json(
      { ok: false, code: "storage_not_configured", message: "Feedback is not switched on for this site yet." },
      503,
    );
  }
  if (!sameOrigin(request)) {
    return json({ ok: false, code: "forbidden", message: "Cross-origin requests are not allowed." }, 403);
  }
  if (overLimit(feedbackBuckets, clientIp(request), MAX_FEEDBACK_CALLS_PER_WINDOW)) {
    return json(
      { ok: false, code: "rate_limited", message: "Too many feedback sends. Wait a few minutes and try again." },
      429,
    );
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, code: "bad_request", message: "Send JSON with id and helpful." }, 400);
  }
  const id = typeof body?.id === "string" ? body.id : "";
  if (!GUIDE_ID_RE.test(id)) {
    return json({ ok: false, code: "bad_id", message: "That guide link is not valid." }, 400);
  }
  const helpful = body?.helpful;
  if (helpful !== true && helpful !== false) {
    return json({ ok: false, code: "bad_request", message: "Say if the guide helped or not." }, 400);
  }
  let exists = null;
  try {
    exists = await env.FILES.head(`guides/${id}.json`);
  } catch {
    exists = null;
  }
  if (!exists) {
    return json({ ok: false, code: "not_found", message: "This guide is not here." }, 404);
  }
  const at = Date.now();
  const rand = newGuideId().slice(0, 6);
  try {
    await env.FILES.put(
      `feedback/${id}/${at}-${rand}.json`,
      JSON.stringify({ guideId: id, helpful: helpful === true, at }),
      { httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" } },
    );
  } catch {
    return json({ ok: false, code: "storage_error", message: "Your feedback could not be saved. Try again." }, 500);
  }
  return json({ ok: true });
}

/** Check the dashboard key: the DASH_KEY secret first, then the saved password. */
async function dashboardCheck(request, env) {
  const provided = (request.headers.get("x-dash-key") || "").trim();
  const secret = typeof env.DASH_KEY === "string" ? env.DASH_KEY.trim() : "";
  if (secret) {
    const ok = !!provided && sameText(await sha256Hex(provided), await sha256Hex(secret));
    return ok ? { ok: true, mode: "secret" } : { ok: false, code: "bad_key" };
  }
  let stored = null;
  try {
    const obj = await env.FILES.get(DASH_KEY_FILE);
    if (obj) stored = JSON.parse(await obj.text());
  } catch {
    stored = null;
  }
  if (!stored || !stored.hash || !stored.salt) return { ok: false, code: "needs_setup" };
  if (!provided) return { ok: false, code: "bad_key" };
  try {
    const salt = Uint8Array.from(atob(stored.salt), (c) => c.charCodeAt(0));
    const hash = await passwordHash(provided, salt, Number(stored.iterations) || 100000);
    return sameText(hash, stored.hash) ? { ok: true, mode: "password" } : { ok: false, code: "bad_key" };
  } catch {
    return { ok: false, code: "bad_key" };
  }
}

async function listKeys(env, prefix) {
  const keys = [];
  let cursor;
  for (let page = 0; page < 20; page++) {
    const res = await env.FILES.list({ prefix, limit: 1000, cursor });
    for (const o of res.objects || []) keys.push(o.key);
    if (!res.truncated || !res.cursor) break;
    cursor = res.cursor;
  }
  return keys;
}

/** All shared guides and all feedback, for the dashboard page. */
async function readDashboard(env) {
  const [guideKeys, metaKeys, fbKeys] = await Promise.all([
    listKeys(env, "guides/"),
    listKeys(env, "meta/"),
    listKeys(env, "feedback/"),
  ]);
  const meta = new Map();
  for (const key of metaKeys) {
    if (!key.endsWith(".json")) continue;
    const id = key.slice("meta/".length, -5);
    try {
      const obj = await env.FILES.get(key);
      if (!obj) continue;
      const m = JSON.parse(await obj.text());
      if (m && typeof m === "object") meta.set(id, m);
    } catch {}
  }
  const guides = [];
  for (const key of guideKeys) {
    if (!key.endsWith(".json")) continue;
    const id = key.slice("guides/".length, -5);
    if (!GUIDE_ID_RE.test(id)) continue;
    let m = meta.get(id) || null;
    if (!m) {
      // A guide shared before the dashboard was added: read its title from the guide.
      try {
        const obj = await env.FILES.get(key);
        const g = obj ? JSON.parse(await obj.text()) : null;
        if (!g) continue;
        m = { title: g.title, view: g.view, updatedAt: g.updatedAt, sections: Array.isArray(g.sections) ? g.sections.length : 0 };
      } catch {
        continue;
      }
    }
    guides.push({
      id,
      title: typeof m.title === "string" && m.title ? m.title : "Untitled guide",
      view: GUIDE_VIEWS.has(m.view) ? m.view : "scroll",
      updatedAt: Number(m.updatedAt) || 0,
      sections: Number(m.sections) || 0,
      yes: 0,
      no: 0,
    });
  }
  guides.sort((a, b) => b.updatedAt - a.updatedAt);
  const byId = new Map(guides.map((g) => [g.id, g]));
  const votes = [];
  for (const key of fbKeys) {
    if (!key.endsWith(".json")) continue;
    try {
      const obj = await env.FILES.get(key);
      if (!obj) continue;
      const f = JSON.parse(await obj.text());
      if (!f || typeof f !== "object") continue;
      const guideId = typeof f.guideId === "string" ? f.guideId : "";
      const helpful = f.helpful === true;
      const at = Number(f.at) || 0;
      const g = byId.get(guideId);
      if (g) {
        if (helpful) g.yes += 1;
        else g.no += 1;
      }
      votes.push({ guideId, helpful, at });
    } catch {}
  }
  votes.sort((a, b) => b.at - a.at);
  const yes = votes.filter((v) => v.helpful).length;
  const feedback = votes.slice(0, 200).map((v) => ({
    guideId: v.guideId,
    helpful: v.helpful,
    at: v.at,
    guideTitle: byId.get(v.guideId)?.title ?? "Removed guide",
  }));
  return { guides, feedback, totals: { guides: guides.length, yes, no: votes.length - yes } };
}

async function handleDashboard(request, env, action) {
  if (!env.FILES) {
    return json(
      { ok: false, code: "storage_not_configured", message: "The dashboard needs site storage. Add it to the site first." },
      503,
    );
  }

  if (action === "setup") {
    if (request.method !== "POST") {
      return json({ ok: false, code: "method_not_allowed", message: "Use POST." }, 405);
    }
    if (!sameOrigin(request)) {
      return json({ ok: false, code: "forbidden", message: "Cross-origin requests are not allowed." }, 403);
    }
    if (overLimit(dashTryBuckets, clientIp(request), MAX_DASH_TRIES_PER_WINDOW)) {
      return json({ ok: false, code: "rate_limited", message: "Too many tries. Wait a few minutes and try again." }, 429);
    }
    const secret = typeof env.DASH_KEY === "string" ? env.DASH_KEY.trim() : "";
    if (secret) {
      return json(
        { ok: false, code: "secret_in_use", message: "This dashboard uses the DASH_KEY secret. Open it with that key." },
        409,
      );
    }
    let existing = null;
    try {
      existing = await env.FILES.get(DASH_KEY_FILE);
    } catch {
      existing = null;
    }
    if (existing) {
      return json(
        { ok: false, code: "already_setup", message: "This dashboard already has a password. Enter it to open it." },
        409,
      );
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, code: "bad_request", message: "Send JSON with a password." }, 400);
    }
    const password = typeof body?.password === "string" ? body.password : "";
    if (password.length < 8 || password.length > 200) {
      return json(
        { ok: false, code: "weak_password", message: "Use a password with at least 8 characters." },
        400,
      );
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iterations = 100000;
    const hash = await passwordHash(password, salt, iterations);
    const saltB64 = btoa(String.fromCharCode(...salt));
    try {
      await env.FILES.put(
        DASH_KEY_FILE,
        JSON.stringify({ salt: saltB64, hash, iterations, at: Date.now() }),
        { httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "no-store" } },
      );
    } catch {
      return json({ ok: false, code: "storage_error", message: "The password could not be saved. Try again." }, 500);
    }
    return json({ ok: true });
  }

  if (request.method !== "GET") {
    return json({ ok: false, code: "method_not_allowed", message: "Use GET." }, 405);
  }
  if (overLimit(dashBuckets, clientIp(request), MAX_DASH_CALLS_PER_WINDOW)) {
    return json({ ok: false, code: "rate_limited", message: "Too many dashboard requests. Wait a few minutes." }, 429);
  }
  if (overLimit(dashTryBuckets, clientIp(request), MAX_DASH_TRIES_PER_WINDOW)) {
    return json({ ok: false, code: "rate_limited", message: "Too many tries. Wait a few minutes and try again." }, 429);
  }
  const auth = await dashboardCheck(request, env);
  if (!auth.ok) {
    if (auth.code === "needs_setup") {
      return json(
        { ok: false, code: "needs_setup", message: "This dashboard has no password yet. Create one to start it." },
        409,
      );
    }
    return json({ ok: false, code: "bad_key", message: "That dashboard key is not correct." }, 401);
  }
  const data = await readDashboard(env);
  return json({ ok: true, mode: auth.mode, ...data });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/notes") {
      return handleNotes(request, env);
    }
    if (url.pathname === "/api/guides") {
      return handleGuides(request, env, null);
    }
    if (url.pathname === "/api/feedback") {
      return handleFeedback(request, env);
    }
    if (url.pathname === "/api/dash/setup") {
      return handleDashboard(request, env, "setup");
    }
    if (url.pathname === "/api/dash") {
      return handleDashboard(request, env, "read");
    }
    if (url.pathname.startsWith("/api/guides/")) {
      return handleGuides(request, env, url.pathname.slice("/api/guides/".length));
    }
    if (url.pathname.startsWith("/api/")) {
      return json({ ok: false, code: "not_found" }, 404);
    }
    return env.ASSETS.fetch(request);
  },
};
