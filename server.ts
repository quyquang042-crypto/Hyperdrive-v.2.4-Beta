import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachMultiplayerHub } from './multiplayerHub.ts';

function resolveServerPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }

  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;

  // Never collide with the container Nginx reverse proxy port (e.g. PORT=NGINX_PORT=8080 in dev).
  if (Number.isInteger(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  return defaultAppPort;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const server = http.createServer(app);
  const hub = attachMultiplayerHub(app, server);

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const distDir = path.join(__dirname, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const hasDistBuild = fs.existsSync(distIndexPath);
  const isExplicitDev =
    process.env.NODE_ENV === 'development' ||
    process.env.npm_lifecycle_event === 'dev';
  // Note: AI Studio dev containers set K_SERVICE (ais-dev-*), so never infer production from K_SERVICE alone.
  const isProd = !isExplicitDev && hasDistBuild;

  if (!isProd) {
    // Prepare Vite asynchronously so port 3000 opens immediately for health probes.
    let viteMiddlewares: express.RequestHandler | null = null;
    const viteReady = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            hmr: false,
            ws: false,
            watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
          },
          appType: 'spa',
        }),
      )
      .then((vite) => {
        viteMiddlewares = vite.middlewares as unknown as express.RequestHandler;
        return vite;
      });

    viteReady.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
    });

    app.use((req, res, next) => {
      if (viteMiddlewares) {
        return viteMiddlewares(req, res, next);
      }
      viteReady
        .then((vite) => {
          (vite.middlewares as unknown as express.RequestHandler)(req, res, next);
        })
        .catch(next);
    });
  } else {
    app.use(express.static(distDir, { maxAge: '1h' }));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(distIndexPath)) {
        res.status(503).type('text/plain').send('Application build is not ready.');
        return;
      }
      res.sendFile(distIndexPath);
    });
  }

  server.on('upgrade', (req, socket) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath === '/ws') {
      return;
    }
    socket.destroy();
  });

  const PORT = resolveServerPort();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`HYPERDRIVE server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    hub.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2500).unref();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

void startServer();
