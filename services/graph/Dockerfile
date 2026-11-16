FROM node:22.14.0-bookworm-slim
WORKDIR /app
COPY services/graph/package.json ./package.json
RUN npm install --omit=dev --ignore-scripts && npm cache clean --force
COPY packages/contracts/src ./packages/contracts/src
COPY services/graph ./services/graph
USER node
ENV GRAPH_PORT=4101
EXPOSE 4101
CMD ["./node_modules/.bin/tsx", "services/graph/src/main.ts"]
