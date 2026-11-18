# L'API Flopsy (Bun + Fastify). Aussi utilisée pour remplir la base : `bun src/scripts/pipeline.ts`.
# Lancer la base seule :           docker compose up -d db
# Lancer la base et l'API :        docker compose up -d
# Remplir la base depuis Docker :  docker compose run --rm api bun src/scripts/pipeline.ts
FROM oven/bun:1-alpine
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY tsconfig.json ./
COPY src ./src
# Les données (sources brutes, données propres, hypothèses) : le pipeline écrit dedans, d'où le propriétaire « bun ».
COPY --chown=bun:bun data ./data
EXPOSE 3000
# Pas de root dans le conteneur : l'image oven/bun fournit l'utilisateur « bun ».
USER bun
# Bun exécute le TypeScript directement (pas besoin de tsx ni de Node dans l'image).
CMD ["bun", "src/api/serveur.ts"]
