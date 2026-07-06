# ISAG::CTF / GZ::CTF challenge image — escape_console
# NOTE: no EXPOSE — the platform forbids it. Set the port (5000) in the
# GZ challenge "Service Port" field instead. Flag arrives at runtime via the
# GZCTF_FLAG env var (server.js reads process.env.GZCTF_FLAG).
FROM node:20-alpine

WORKDIR /app

# install prod deps only (needs package.json + package-lock.json)
COPY package*.json ./
RUN npm ci --omit=dev

# app source (design.md deliberately excluded — it holds the solution)
COPY server.js ./
COPY public ./public

CMD ["node", "server.js"]
