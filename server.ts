import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApp } from './server/app';
import { openDatabase } from './server/db';
import { seedDemoData } from './server/seed';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || 'localhost';

async function startServer() {
  const db = openDatabase();
  seedDemoData(db);

  const app = createApp(db);
  const httpServer = http.createServer(app);
  const isProd =
    process.env.NODE_ENV === 'production' || process.argv.includes('--production');

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`BizSuite running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
