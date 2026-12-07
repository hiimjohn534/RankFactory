FROM node:22-bookworm-slim AS app
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 ASTRO_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@12.5.1
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build \
    && mkdir -p /app/data && chown -R node:node /app
ENV NODE_ENV=production AUTH_MODE=supabase RANKFACTORY_DATA=/app/data PORT=3000
USER node
VOLUME ["/app/data"]
EXPOSE 3000
CMD ["node", "--import", "tsx", "scripts/start.ts"]
