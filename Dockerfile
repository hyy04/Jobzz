# ==============================================================================
# Stage 1: Builder — Cài đặt toàn bộ dependencies, sinh Prisma Client & build TS
# ==============================================================================
FROM node:20-slim AS builder

WORKDIR /app

# Cài đặt OpenSSL & chứng chỉ CA tương thích Prisma Query Engine và HTTPS fetch
RUN apt-get update -y \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY prisma ./prisma/

# npm ci tự chạy postinstall (prisma generate)
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src/

RUN npm run build

# ==============================================================================
# Stage 2: Runtime — Image sản xuất nhẹ, không có devDependencies, chạy non-root
# ==============================================================================
FROM node:20-slim AS runtime

WORKDIR /app

RUN apt-get update -y \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

COPY package.json package-lock.json ./
COPY prisma ./prisma/

# Bỏ qua postinstall vì prisma CLI là devDependency; sao chép Prisma Client đã sinh từ builder
RUN npm ci --omit=dev --ignore-scripts

COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=builder /app/dist ./dist
COPY public ./public

# Chuẩn bị thư mục uploads dự phòng (khi self-host volume cục bộ) và gán quyền user node
RUN mkdir -p /app/public/uploads/proofs \
    && chown -R node:node /app

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/src/server.js"]
