FROM node:22-bookworm-slim AS builder

WORKDIR /app

# Copy dependency specifications
COPY package*.json ./
RUN npm ci

# Copy project source and build frontend
COPY . .
RUN npm run build

# Runner stage
FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0

# Install production dependencies only
COPY package*.json ./
RUN npm ci --omit=dev

# Copy built frontend assets
COPY --from=builder /app/dist ./dist

# Copy application source code for server
COPY --from=builder /app/server ./server
COPY --from=builder /app/src ./src
COPY --from=builder /app/server.ts ./server.ts

# Ensure data directory exists
RUN mkdir -p /app/data && chown node:node /app/data

USER node

EXPOSE 3000

CMD ["npm", "start"]
