# Deploy OrthoScript (durable link)

This app needs **Node.js + Python + a writable filesystem**. Do not deploy it to Cloudflare Workers or Vercel serverless: the statistical engine runs Python as a child process and writes files under `data/`.

## Option A: Render (recommended, simplest)

1. Push this repository to GitHub.
2. In Render, create a **Web Service** from the repo. Render detects the `Dockerfile` automatically.
3. Set the environment variable `PORT` to `3001` (or leave default; the container listens on `PORT`).
4. Add a **Disk** mounted at `/app/data` (size 1 GB is enough for the demo).
5. Deploy. First boot seeds the demo project into the disk.
6. Your public URL is `https://<service-name>.onrender.com`.

## Option B: Railway

1. Create a new project from the GitHub repo.
2. Railway builds the `Dockerfile`.
3. Add a **Volume** mounted at `/app/data`.
4. Set `PORT=3001`.
5. Deploy and open the generated public domain.

## Option C: Fly.io

```bash
fly launch --dockerfile Dockerfile --name orthoscript --region iad
fly volumes create orthoscript_data --region iad --size 1
# add to fly.toml: [[mounts]] source="orthoscript_data" destination="/app/data"
fly deploy
```

## Local test before deploying

```bash
docker compose up --build
# open http://localhost:3001
```

## Notes

- The `data/` volume holds `db.json`, uploaded datasets, and generated figures. Back it up.
- The Python virtual environment is baked into the image at `/app/.venv`; `PYTHON_BIN` points to it.
- `NEXT_TELEMETRY_DISABLED=1` is set in the build.
- For AI drafting, set `AI_API_KEY` (and optionally `AI_BASE_URL`, `AI_MODEL`) or `ARK_API_KEY` in the host's environment/secrets.
- The container runs as root by default; for stricter setups, create a non-root user and chown `/app/data`.
