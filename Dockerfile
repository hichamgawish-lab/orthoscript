# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim

# System deps: Python 3, pip, venv, and build tools for some wheels.
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip python3-venv ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Node dependencies first for layer caching.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Create the Python virtual environment and install analysis deps.
COPY python/requirements.txt ./python/requirements.txt
RUN python3 -m venv /app/.venv \
  && /app/.venv/bin/pip install --no-cache-dir --upgrade pip \
  && /app/.venv/bin/pip install --no-cache-dir -r /app/python/requirements.txt

# Copy the rest of the application.
COPY . .

# Bake the seed data so a fresh volume can be populated on first run.
RUN mkdir -p /app/seed-data && cp -a /app/data/. /app/seed-data/

# Build the Next.js app.
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# Runtime configuration.
ENV NODE_ENV=production
ENV PORT=3001
ENV PYTHON_BIN=/app/.venv/bin/python
ENV MPLBACKEND=Agg
EXPOSE 3001

# Persistent data volume. Mount a volume here for durability.
VOLUME ["/app/data"]

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["sh", "-c", "exec npx next start -p ${PORT}"]
