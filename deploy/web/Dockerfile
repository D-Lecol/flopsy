# Le jeu Flopsy (fichiers statiques construits par Vite), servi par Caddy, qui envoie le reste à l'API.
# Construire depuis la racine du dépôt :  docker build -f deploy/web/Dockerfile -t flopsy-web .

# 1. Construire le jeu (interface/public/pack.json est suivi par Git : pas de téléchargement ici).
FROM oven/bun:1-alpine AS construction
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY tsconfig.json ./
COPY src ./src
COPY interface ./interface
# Le commit affiché dans le jeu (le dossier .git n'est pas copié dans l'image) : passé par le CI.
ARG FLOPSY_COMMIT=local
ENV FLOPSY_COMMIT=$FLOPSY_COMMIT
RUN bunx vite build interface

# 2. Le servir. Caddy écoute en HTTP sur le port 80 : le HTTPS est fait par le proxy du serveur, devant.
FROM caddy:2-alpine
COPY deploy/web/Caddyfile /etc/caddy/Caddyfile
COPY --from=construction /app/dist/jeu /srv
