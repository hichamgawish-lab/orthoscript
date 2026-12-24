# OrthoScript

AI-assisted orthopedic research and manuscript workstation. Next.js front end with a Python statistical engine.

GitHub stores the code only. To use the app, it must be started on a computer or on a server. Pick one of the options below.

## Option 1: Open in the browser with GitHub Codespaces (no card)

Codespaces gives you a free virtual computer in the browser. Each personal GitHub account gets a monthly free amount of hours.

1. Open https://github.com/hichamgawish-lab/orthoscript
2. Click the green **Code** button, open the **Codespaces** tab, and click **Create codespace on main**.
3. Wait for the editor and terminal to open.
4. Paste these lines in the terminal:

   ```bash
   npm ci
   python3 -m venv .venv
   .venv/bin/pip install -r python/requirements.txt
   npm run dev
   ```

5. When the app says it is ready, open the **Ports** tab. Click the link for port **3001** (or the "Open in Browser" icon next to it).

Notes:
- The demo project is already in the repo and loads on first start.
- Saved projects and uploads are lost when the codespace stops. Use Option 2 or 3 for real work.

## Option 2: Deploy on Render (public link that stays online)

This gives a link you can open on any device. It needs a payment card on the Render account, because the app keeps its data on a disk.

1. Open https://dashboard.render.com/billing and add a card.
2. Open https://dashboard.render.com/blueprints, click **New Blueprint Instance**, and choose the repo `hichamgawish-lab/orthoscript`.
3. Render reads `render.yaml` and creates the web service and the disk.
4. When the deploy finishes, open the service URL (`https://orthoscript.onrender.com`).

See `DEPLOY.md` for other hosts (Railway, Fly.io).

## Option 3: Run on your own computer with Docker

```bash
git clone https://github.com/hichamgawish-lab/orthoscript.git
cd orthoscript
docker compose up --build
```

Then open http://localhost:3001.

## Option 4: Run on your own computer without Docker

Needs Node.js 20 or newer and Python 3.10 or newer.

```bash
git clone https://github.com/hichamgawish-lab/orthoscript.git
cd orthoscript
npm ci
python3 -m venv .venv
.venv/bin/pip install -r python/requirements.txt
npm run build
npm run start
```

Then open http://localhost:3001.

## For AI drafting (optional)

Set `AI_API_KEY` (and optionally `AI_BASE_URL`, `AI_MODEL`) or `ARK_API_KEY` in the environment. The app works without it; AI drafting stays off.
