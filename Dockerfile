# Escape Console — CTF misc challenge (server-authoritative terminal game).
# No EXPOSE on purpose: GZ::CTF maps the internal port (5000) to a random host
# port. Flag comes from GZCTF_FLAG at runtime, with a baked static fallback in
# server.js so the image is self-sufficient if the platform doesn't inject it.
FROM node:22-slim

WORKDIR /app

# Install prod deps only (express, cors, dotenv) against the lockfile.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# App source (client is a dumb terminal; all secrets/logic are server-side).
COPY server.js ./
COPY public/ ./public/

# Drop privileges — the node base ships an unprivileged `node` user.
USER node

CMD ["node", "server.js"]
