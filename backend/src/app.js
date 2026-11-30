import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { env, ROOT_DIR } from './config/env.js';
import { DEFAULT_SHOP_ID } from './db/seedData.js';
import { createApiRouter } from './routes/api.js';

export function createApp({ db, shopId = DEFAULT_SHOP_ID } = {}) {
  const app = express();

  app.use(
    cors((req, callback) => {
      const origin = req.header('Origin');
      const host = req.header('Host');
      const isSameOrigin = Boolean(
        origin &&
          host &&
          (origin === `https://${host}` || origin === `http://${host}`)
      );
      const isAllowed =
        !origin ||
        isSameOrigin ||
        env.corsOrigins.includes(origin) ||
        /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin);
      callback(null, { origin: isAllowed });
    })
  );
  app.use(express.json({ limit: '16mb' }));

  app.use('/api', createApiRouter(db, shopId));

  // Serve built frontend bundle if present (single-command production mode)
  const distDir = path.join(ROOT_DIR, 'frontend', 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    const message = err?.message || 'Unexpected server error.';
    const status = /not found/i.test(message)
      ? 404
      : /required|invalid|cannot|must be|already exists|insufficient|exceed|duplicate/i.test(message)
      ? 400
      : 500;
    res.status(status).json({ error: message });
  });

  return app;
}
