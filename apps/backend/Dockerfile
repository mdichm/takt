# ============================================================================
# TAKT — Backend Dockerfile
# Fichier : apps/backend/Dockerfile
# Étape : G2 — Stratégie CI/CD
# ============================================================================

# Build stage
FROM node:24-slim AS builder

WORKDIR /app

# Install pnpm
RUN corepack enable && corepack prepare pnpm@9 --activate

# Le moteur Prisma `debian-openssl-3.0.x` est lie dynamiquement a `libssl.so.3`,
# absent de `node:24-slim`. On l'installe explicitement afin que le moteur
# embarque soit verifiable dans ce stage ET executable dans l'image finale.
RUN apt-get update && apt-get install -y --no-install-recommends libssl3 ca-certificates && \
    rm -rf /var/lib/apt/lists/*

# Copy package files and shared configuration
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc turbo.json tsconfig.base.json ./
COPY packages/contracts/package.json ./packages/contracts/
COPY packages/db/package.json ./packages/db/
COPY packages/solver-client/package.json ./packages/solver-client/
COPY packages/charge-engine/package.json ./packages/charge-engine/
COPY packages/conflict-engine/package.json ./packages/conflict-engine/
COPY apps/backend/package.json ./apps/backend/

# Install dependencies
# Le binaire `schema-engine` n'est pas distribue dans le paquet npm
# `@prisma/engines` : il est telecharge par le script `postinstall`, qui peut
# reutiliser un binaire compile pour une autre variante OpenSSL (cache pnpm).
# On impose donc la cible de l'image d'execution (Debian 12 / OpenSSL 3.0).
RUN PRISMA_CLI_BINARY_TARGETS=debian-openssl-3.0.x \
    pnpm install --frozen-lockfile --filter @takt/backend...

# Copy source code
COPY packages/contracts ./packages/contracts
COPY packages/contracts/tsconfig*.json ./packages/contracts/
COPY packages/db/prisma ./packages/db/prisma
COPY packages/db/src ./packages/db/src
COPY packages/db/prisma.config.ts ./packages/db/
COPY packages/db/tsconfig*.json ./packages/db/
COPY packages/solver-client ./packages/solver-client
COPY packages/solver-client/tsconfig*.json ./packages/solver-client/
COPY packages/charge-engine ./packages/charge-engine
COPY packages/charge-engine/tsconfig*.json ./packages/charge-engine/
COPY packages/conflict-engine ./packages/conflict-engine
COPY packages/conflict-engine/tsconfig*.json ./packages/conflict-engine/
COPY apps/backend/src ./apps/backend/src
COPY apps/backend/tsconfig*.json ./apps/backend/
COPY apps/backend/nest-cli.json ./apps/backend/

# Generate Prisma Client (the URL is only parsed by the Prisma 7 CLI)
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm --filter @takt/db db:generate

# Moteur Prisma hors-ligne (exigence Infra-demo §3) : la demonstration est
# isolee du reseau, `prisma migrate deploy` ne peut donc pas joindre
# `binaries.prisma.sh`. Le moteur est copie vers un emplacement stable et son
# execution est verifiee : le build echoue si le binaire est absent ou non
# executable.
RUN set -eu; \
    MOTEUR="$(find /app/node_modules/.pnpm -type f -name 'schema-engine-debian-openssl-3.0.x' | head -n 1)"; \
    if [ -z "$MOTEUR" ]; then \
        MOTEUR="$(find /app/node_modules/.pnpm -type f -name 'schema-engine-*' | sort | head -n 1)"; \
    fi; \
    if [ -z "$MOTEUR" ]; then \
        echo "Moteur Prisma schema-engine introuvable apres l'installation." >&2; \
        exit 1; \
    fi; \
    install -D -m 0755 "$MOTEUR" /opt/prisma/schema-engine; \
    /opt/prisma/schema-engine --version

# Build workspace dependencies and backend
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build \
    pnpm turbo run build --env-mode=loose --filter=@takt/backend...

# Production stage
FROM node:24-slim AS runner

WORKDIR /app/apps/backend

# Install dumb-init + Python 3 + pip pour le solveur CP-SAT (GG-10 : pas de DATABASE_URL, GG-16 : pas de pg)
# `libssl3` est requis par le moteur Prisma `debian-openssl-3.0.x` embarque.
RUN apt-get update && apt-get install -y --no-install-recommends dumb-init python3 python3-pip wget libssl3 ca-certificates && \
    rm -rf /var/lib/apt/lists/*

# Dependances Python du solveur CP-SAT (contrainte centralee dans solver/requirements.txt)
# ortools<9.15 pour disposer des wheels manylinux cp311 (Debian bookworm, node:24-slim) — PyPI ortools 9.14.6206
COPY solver/requirements.txt /tmp/requirements.txt
RUN pip3 install --no-cache-dir --break-system-packages -r /tmp/requirements.txt

# Create non-root user
RUN groupadd -g 1001 -r nodejs && \
    useradd -r -u 1001 -G nodejs nestjs

# Copy built application and workspace dependencies
COPY --from=builder --chown=nestjs:nodejs /app/package.json /app/package.json
COPY --from=builder --chown=nestjs:nodejs /app/pnpm-workspace.yaml /app/pnpm-workspace.yaml
COPY --from=builder --chown=nestjs:nodejs /app/apps/backend/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/apps/backend/package.json ./package.json
COPY --from=builder --chown=nestjs:nodejs /app/apps/backend/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/node_modules /app/node_modules
COPY --from=builder --chown=nestjs:nodejs /app/packages/db/dist /app/packages/db/dist
COPY --from=builder --chown=nestjs:nodejs /app/packages/db/node_modules /app/packages/db/node_modules
COPY --from=builder --chown=nestjs:nodejs /app/packages/db/package.json /app/packages/db/package.json
COPY --from=builder --chown=nestjs:nodejs /app/packages/db/prisma /app/packages/db/prisma
COPY --from=builder --chown=nestjs:nodejs /app/packages/db/prisma.config.ts /app/packages/db/prisma.config.ts

# Moteur Prisma embarque hors-ligne : le chemin est stable et la variable
# d'environnement est exportee pour que le CLI n'essaie jamais de telecharger
# `schema-engine` sur `binaries.prisma.sh` (reseau de demonstration isole).
COPY --from=builder --chown=nestjs:nodejs /opt/prisma/schema-engine /opt/prisma/schema-engine
COPY --from=builder --chown=nestjs:nodejs /app/packages/contracts/dist /app/packages/contracts/dist
COPY --from=builder --chown=nestjs:nodejs /app/packages/contracts/node_modules /app/packages/contracts/node_modules
COPY --from=builder --chown=nestjs:nodejs /app/packages/contracts/package.json /app/packages/contracts/package.json
COPY --from=builder --chown=nestjs:nodejs /app/packages/solver-client/dist /app/packages/solver-client/dist
COPY --from=builder --chown=nestjs:nodejs /app/packages/solver-client/node_modules /app/packages/solver-client/node_modules
COPY --from=builder --chown=nestjs:nodejs /app/packages/solver-client/package.json /app/packages/solver-client/package.json
COPY --from=builder --chown=nestjs:nodejs /app/packages/conflict-engine/dist /app/packages/conflict-engine/dist
COPY --from=builder --chown=nestjs:nodejs /app/packages/conflict-engine/node_modules /app/packages/conflict-engine/node_modules
COPY --from=builder --chown=nestjs:nodejs /app/packages/conflict-engine/package.json /app/packages/conflict-engine/package.json
COPY --from=builder --chown=nestjs:nodejs /app/packages/charge-engine/dist /app/packages/charge-engine/dist
COPY --from=builder --chown=nestjs:nodejs /app/packages/charge-engine/package.json /app/packages/charge-engine/package.json

# Code du solveur CP-SAT (exécuté dans le conteneur backend, sans DATABASE_URL — GG-10 / GG-16)
COPY --chown=nestjs:nodejs solver ./solver

USER nestjs

EXPOSE 3000

ENV NODE_ENV=production

# Moteur Prisma hors-ligne : reference explicite, aucune resolution de nom
# de binaire dependante de la detection OpenSSL a l'execution.
ENV PRISMA_SCHEMA_ENGINE_BINARY=/opt/prisma/schema-engine

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main.js"]