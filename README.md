# Noter

Noter turns a screen recording into a step-by-step guide. It saves each
screen change as a step, draws a teal circle around the change, and writes
short titles and notes with AI. You can edit the guide, blur private parts,
then share it with a link or download it as an HTML file.

The app is free and needs no account. Guides you make are saved in your
browser. Shared guides are saved on the server.

## How it is built

- `src/` — the web app (React + Vite, TypeScript).
- `worker/index.js` — the API: AI notes, shared guides, feedback, dashboard.
- `server.mjs` — a Node server for Railway. It serves `dist/` and sends
  `/api/*` to the same handler in `worker/index.js`.
- `deploy.json` — deployment manifest for Freebuff Sites (Cloudflare Worker).

## Run it on your computer

```bash
npm install
npm run dev       # http://localhost:3000
npm run build     # builds dist/
npm start         # serves dist/ and /api on port 3000 (Node server)
```

## Run it on Railway

1. Make a Railway project from this repo. Railway reads `railway.json`.
2. Add a volume and mount it at `/data`. Shared guides, feedback and the
   dashboard password are saved there. Without a volume, they are lost on
   each deploy.
3. Add the variables you need in Railway → Variables:
   - `OPENROUTER_API_KEY` — writes the AI notes (needs a model that can see
     pictures). `OPENAI_API_KEY`, `GEMINI_API_KEY` or `GROQ_API_KEY` also work.
   - `DASH_KEY` — optional. The secret key for `/dash`. If it is not set, the
     first visit to `/dash` asks you to make a password.
   - `DATA_DIR` — optional. Folder for data. Default is `/data` when it exists,
     else `./data`.
   - `PORT` — Railway sets this for you.
4. Deploy. Noter opens on the Railway domain.

## Run it on Freebuff Sites

Deploy with `deploy.json`. The Worker uses R2 storage (`env.FILES`) and
serves the built files in `dist/`. Set `OPENROUTER_API_KEY` (or another AI key)
in Sites → Secrets. `DASH_KEY` is optional.

## Secrets

Never put key values in the code or in git. Set them in Railway → Variables
or in Sites → Secrets. Needed by name only: `OPENROUTER_API_KEY`,
`OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `DASH_KEY`.
