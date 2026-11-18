# Build tooling is isolated from the production image.
FROM node:22-trixie-slim AS builder
WORKDIR /app
COPY package*.json ./
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
ENV PUPPETEER_SKIP_DOWNLOAD=1
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm run build:runtime && mkdir -p /app/runtime-data

# Open-source minimal glibc/Node runtime; mirror into any OCI registry if desired.
# Scan/promote its resolved digest. No npm, Yarn, tsx, Vite or Linux administration tools.
FROM gcr.io/distroless/nodejs22-debian13:nonroot AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV CSP_STRICT=1
ENV PATH=/nodejs/bin
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/build/runtime/server.cjs ./server.cjs
COPY --from=builder /app/build/runtime/server.cjs.LEGAL.txt* ./
# Retain actual bundled dependency inventory and licenses so scans do not hide packages.
COPY --from=builder /app/build/runtime/package-lock.json ./runtime/package-lock.json
COPY --from=builder /app/build/runtime/components.json ./runtime/components.json
COPY --from=builder /app/build/runtime/THIRD_PARTY_LICENSES.txt ./runtime/THIRD_PARTY_LICENSES.txt
COPY --from=builder --chown=1000:1000 /app/runtime-data ./data
USER 1000:1000
EXPOSE 3000
ENTRYPOINT ["/nodejs/bin/node"]
CMD ["/app/server.cjs"]
