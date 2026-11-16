FROM node:22.15.0-bookworm-slim AS build
WORKDIR /app/services/sandbox
COPY services/sandbox/package.json ./
RUN npm install --ignore-scripts --no-audit --no-fund
COPY services/sandbox ./
COPY packages/contracts /app/packages/contracts
COPY infra/enclaves/src /app/infra/enclaves/src
RUN npm run build
FROM node:22.15.0-bookworm-slim
WORKDIR /app/services/sandbox
ENV NODE_ENV=production HOST=0.0.0.0 SANDBOX_PORT=4102
COPY --from=build --chown=node:node /app/services/sandbox/node_modules ./node_modules
COPY --from=build --chown=node:node /app/services/sandbox/dist ./dist
COPY --from=build --chown=node:node /app/services/sandbox/plugins ./dist/services/sandbox/plugins
COPY --from=build --chown=node:node /app/services/sandbox/package.json ./package.json
USER node
EXPOSE 4102
CMD ["node","dist/services/sandbox/src/server.js"]
