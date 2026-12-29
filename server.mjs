/**
 * Node server for Railway (and any host that runs Node).
 * It serves the built app in dist/ and sends /api/* to the same handler the
 * Cloudflare Worker uses. Shared guides, feedback and the dashboard password
 * live in a folder on disk: DATA_DIR, or /data when a Railway volume is there.
 */
import { createServer } from "node:http";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import worker from "./worker/index.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, "dist");
const DATA = path.resolve(process.env.DATA_DIR || (existsSync("/data") ? "/data" : path.join(ROOT, "data")));
const PORT = Number(process.env.PORT) || 3000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

/** Turn a storage key into a path inside DATA. Nothing can escape DATA. */
function filePath(key) {
  const clean = String(key || "")
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/");
  if (!clean) return null;
  const full = path.resolve(DATA, clean);
  if (full !== DATA && !full.startsWith(DATA + path.sep)) return null;
  return full;
}

/** Small stand-in for the R2 bucket the Worker uses (env.FILES). */
const FILES = {
  async get(key) {
    const file = filePath(key);
    if (!file) return null;
    try {
      const text = await readFile(file, "utf8");
      return { text: async () => text };
    } catch {
      return null;
    }
  },
  async head(key) {
    const file = filePath(key);
    if (!file) return null;
    try {
      const info = await stat(file);
      return info.isFile() ? { key, size: info.size } : null;
    } catch {
      return null;
    }
  },
  async put(key, body) {
    const file = filePath(key);
    if (!file) throw new Error("bad key");
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, typeof body === "string" ? body : Buffer.from(body));
  },
  async list({ prefix = "", limit = 1000, cursor } = {}) {
    const keys = [];
    async function walk(dir, base) {
      let entries;
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const rel = base ? `${base}/${entry.name}` : entry.name;
        if (entry.isDirectory()) await walk(path.join(dir, entry.name), rel);
        else if (rel.startsWith(prefix)) keys.push(rel);
      }
    }
    await walk(DATA, "");
    keys.sort();
    const start = cursor ? Number(cursor) || 0 : 0;
    const page = keys.slice(start, start + limit);
    const next = start + limit;
    return { objects: page.map((key) => ({ key })), truncated: next < keys.length, cursor: next < keys.length ? String(next) : undefined };
  },
};

const env = {
  FILES,
  // Static files are served below, not by env.ASSETS.
  ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
  ...process.env,
};

const NO_CACHE = { "cache-control": "no-store" };
const IMMUTABLE = { "cache-control": "public, max-age=31536000, immutable" };

async function serveStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
    res.end("Method not allowed");
    return;
  }
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    rel = "/";
  }
  let file = path.resolve(DIST, "." + (rel === "/" ? "/index.html" : rel));
  if (file !== DIST && !file.startsWith(DIST + path.sep)) {
    res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }
  let info = null;
  try {
    info = await stat(file);
  } catch {
    info = null;
  }
  if (!info || !info.isFile()) {
    // A route like /guides or /dash: let the app handle it.
    if (path.extname(rel)) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    file = path.join(DIST, "index.html");
    try {
      info = await stat(file);
    } catch {
      res.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
      res.end("The app is not built yet. Run npm run build.");
      return;
    }
  }
  const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
  const headers = {
    "content-type": type,
    "content-length": info.size,
    ...(rel.startsWith("/assets/") ? IMMUTABLE : NO_CACHE),
  };
  res.writeHead(200, headers);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(await readFile(file));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

const server = createServer(async (req, res) => {
  try {
    const host = req.headers.host || `localhost:${PORT}`;
    // Railway and other proxies end HTTPS and send the request over HTTP.
    // Keep the public scheme so same-origin checks compare the real origin.
    const protoHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
    const proto = protoHeader === "https" || protoHeader === "http" ? protoHeader : "http";
    const url = new URL(req.url || "/", `${proto}://${host}`);
    if (!url.pathname.startsWith("/api/")) {
      await serveStatic(req, res, url.pathname);
      return;
    }
    const hasBody = req.method !== "GET" && req.method !== "HEAD";
    const request = new Request(url, {
      method: req.method,
      headers: req.headers,
      body: hasBody ? await readBody(req) : undefined,
    });
    const response = await worker.fetch(request, env);
    const headers = {};
    response.headers.forEach((value, key) => {
      headers[key] = value;
    });
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) {
    console.error("Server error", err);
    if (!res.headersSent) {
      res.writeHead(500, { "content-type": "application/json; charset=utf-8", ...NO_CACHE });
      res.end(JSON.stringify({ ok: false, code: "server_error", message: "Something went wrong." }));
    } else {
      res.end();
    }
  }
});

await mkdir(DATA, { recursive: true });
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Noter is running on port ${PORT}. Data folder: ${DATA}`);
});
