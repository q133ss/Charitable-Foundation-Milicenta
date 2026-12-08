FROM node:26.14.0-alpine AS base
WORKDIR /app

FROM base AS dependencies
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

FROM dependencies AS build
COPY nest-cli.json tsconfig*.json ./
COPY src ./src
RUN npm run build

FROM base AS migrate
COPY --from=dependencies /app/package.json /app/prisma.config.ts ./
COPY --from=dependencies /app/prisma ./prisma
COPY --from=dependencies /app/node_modules ./node_modules
USER node
CMD ["./node_modules/.bin/prisma", "migrate", "deploy"]

FROM dependencies AS production-deps
RUN npm prune --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3917
CMD ["node", "dist/main.js"]
