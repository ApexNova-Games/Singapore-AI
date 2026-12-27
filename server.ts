import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createApiRouter } from './server/routes.js';
import { attachLiveBridge } from './server/liveBridge.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist', 'index.html'));

async function start() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(self), microphone=(self)');
    next();
  });

  app.use(express.json({ limit: '25mb' }));

  // Standalone publicly accessible legal & AdSense verification files
  const privacyPath = path.join(__dirname, 'public', 'privacy.html');
  const termsPath = path.join(__dirname, 'public', 'terms.html');
  const adsTxtPath = path.join(__dirname, 'public', 'ads.txt');
  app.get('/privacy', (_req, res) => {
    if (fs.existsSync(privacyPath)) res.sendFile(privacyPath);
    else res.status(404).send('Privacy Policy not found.');
  });
  app.get('/terms', (_req, res) => {
    if (fs.existsSync(termsPath)) res.sendFile(termsPath);
    else res.status(404).send('Terms not found.');
  });
  app.get('/ads.txt', (_req, res) => {
    if (fs.existsSync(adsTxtPath)) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.sendFile(adsTxtPath);
    } else {
      res.status(404).send('ads.txt not found.');
    }
  });

  // API routes
  app.use('/api', createApiRouter());

  // Serve Vite in dev or built dist/ in production
  const server = http.createServer(app);
  attachLiveBridge(server);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[Singapore AI by ApexNova Games] Server running on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
