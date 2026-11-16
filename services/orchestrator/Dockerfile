FROM node:22.14.0-bookworm-slim AS runtime
WORKDIR /app/services/orchestrator
COPY services/orchestrator/package.json ./package.json
RUN npm install --omit=dev && npm cache clean --force
COPY packages/contracts /app/packages/contracts
COPY services/orchestrator/src ./src
RUN mkdir -p /app/temporal-cache && chown -R node:node /app
USER node
ENV NODE_ENV=production
ENV ORCHESTRATOR_PORT=4100
EXPOSE 4100 4103
CMD ["npm","start"]
