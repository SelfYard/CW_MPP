FROM node:20-bookworm-slim AS build

WORKDIR /app
ENV NODE_ENV=development

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --no-audit --no-fund

COPY apps ./apps
RUN npm run build && npm prune --omit=dev

FROM node:20-bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        openssl ca-certificates \
        texlive-latex-base texlive-latex-recommended texlive-fonts-recommended texlive-latex-extra lmodern latexmk \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000
ENV PUBLIC_DIR=/app/public

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/web/dist ./public
COPY package.json ./

RUN mkdir -p /app/storage

EXPOSE 4000

CMD ["sh", "-c", "cd apps/api && npx prisma migrate deploy && node dist/seed.js && node dist/main.js"]
