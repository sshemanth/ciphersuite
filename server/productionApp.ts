import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { createApp } from './app';

// Dedicated production factory: no Vite, tsx, demo seeding or .env loading.
export function createProductionApp(db: DatabaseSync, distDirectory = path.resolve('dist')) {
  process.env.NODE_ENV = 'production';
  if (!fs.existsSync(path.join(distDirectory, 'index.html'))) throw new Error('Built frontend is missing');
  const app = createApp(db);
  app.use(express.static(distDirectory, {
    maxAge: '30d',
    setHeaders(res, filePath) {
      res.setHeader('Cache-Control', filePath.endsWith('.html') ? 'no-cache' : 'public, max-age=2592000, immutable');
    },
  }));
  app.get('*', (_req, res) => res.sendFile(path.join(distDirectory, 'index.html')));
  return app;
}
