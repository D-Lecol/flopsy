FROM oven/bun:1-alpine
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY tsconfig.json ./
COPY src ./src
EXPOSE 3000
# Pas de root dans le conteneur : l'image oven/bun fournit l'utilisateur « bun ».
USER bun
# Bun exécute le TypeScript directement (pas besoin de tsx ni de Node dans l'image).
CMD ["bun", "src/api/serveur.ts"]
