import express from 'express';
import { loadRuntimeSecrets } from './server/runtimeSecrets';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApp } from './server/app';
import { openDatabase } from './server/db';
import { seedDemoData } from './server/seed';

if (fs.existsSync('.env')) process.loadEnvFile();
// Express hides error details from visitors only when NODE_ENV is 'production'.
if (process.argv.includes('--production')) process.env.NODE_ENV = 'production';

loadRuntimeSecrets();
if (process.env.PUBLIC_ORIGIN && new URL(process.env.PUBLIC_ORIGIN).protocol !== 'https:') {
  throw new Error('PUBLIC_ORIGIN must use HTTPS.');
}

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : 'localhost');

async function startServer() {
  const db = openDatabase();
  if (process.env.NODE_ENV !== 'production') seedDemoData(db);

  const app = createApp(db);
  app.locals.spaFrontend = true;
  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';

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
      app.use(
        express.static(distDir, {
          maxAge: '30d',
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('.html')) {
              res.setHeader('Cache-Control', 'no-cache');
            } else if (/\.(webp|png|jpg|jpeg|svg|ico|woff2?|css|js)$/i.test(filePath)) {
              res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
            }
          },
        })
      );
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`CipherSuite running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
