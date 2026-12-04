# ══════════════════════════════════════════════════════════════
# Dockerfile — TanteHedon Command Center (Next.js)
# Multi-stage build: image akhir cuma berisi yang perlu untuk jalan,
# tidak menyeret source code/devDependencies yang tidak perlu.
# ══════════════════════════════════════════════════════════════

# ── STAGE 1: Install dependencies ──
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

# ── STAGE 2: Build aplikasi ──
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Perlu semua dependency (termasuk dev) untuk proses build
RUN npm install
# NEXT_PUBLIC_* di-INLINE webpack saat build (bukan dibaca runtime) —
# domain instance harus masuk di sini, kalau tidak canonical/OG ter-bake
# ke fallback lib/siteBaseUrl.js (tradingcenter.site).
ARG NEXT_PUBLIC_BASE_URL
ENV NEXT_PUBLIC_BASE_URL=$NEXT_PUBLIC_BASE_URL
RUN npm run build

# ── STAGE 3: Image produksi — RINGAN, cuma file yang perlu ──
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# FIX (17 Jul 2026, atas permintaan Boss -- audit snapshot harian):
# image node:20-alpine TIDAK punya data timezone bawaan, jadi walau
# ENV TZ=Asia/Singapore sudah diset, Node.js diam-diam tetap pakai UTC.
# Ini yang bikin snapshot harian (jadwal jam 23:55) menunggu waktu yang
# SALAH (23:55 UTC = 07:55 pagi Singapura, bukan tengah malam).
RUN apk add --no-cache tzdata
ENV TZ=Asia/Singapore

# Jalankan sebagai user NON-ROOT — hardening keamanan container
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Next.js "standalone" output — cuma copy file yang benar-benar perlu
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/instrumentation.js ./instrumentation.js
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# FIX SES (4 Des 2026): nodemailer di-import dinamis, tidak ikut file-tracing standalone.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/nodemailer ./node_modules/nodemailer

# Folder untuk backup state (accountStore.js nulis ke sini) — pastikan
# writable oleh user nextjs
RUN mkdir -p /app/data && chown nextjs:nodejs /app/data

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
