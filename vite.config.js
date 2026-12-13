import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const SAFE_HANDLER_NAME = /^[a-zA-Z0-9_-]+$/;

function apiDevMiddleware() {
  return {
    name: 'briefready-api-dev-middleware',
    configureServer(server) {
      const shellHasApiKey = Boolean(process.env.LLM_API_KEY);
      const shellHasModel = Boolean(process.env.LLM_MODEL);
      const shellHasFallback = Boolean(process.env.LLM_FALLBACK_MODEL);

      const syncServerEnv = () => {
        const env = loadEnv(server.config.mode, process.cwd(), '');
        if (!shellHasApiKey && env.LLM_API_KEY !== undefined) {
          process.env.LLM_API_KEY = env.LLM_API_KEY;
        }
        if (!shellHasModel && env.LLM_MODEL !== undefined) {
          process.env.LLM_MODEL = env.LLM_MODEL;
        }
        if (!shellHasFallback && env.LLM_FALLBACK_MODEL !== undefined) {
          process.env.LLM_FALLBACK_MODEL = env.LLM_FALLBACK_MODEL;
        }
      };

      syncServerEnv();

      server.middlewares.use('/api', async (req, res) => {
        syncServerEnv();

        const routeName = (req.url || '')
          .split('?')[0]
          .replace(/^\/+|\/+$/g, '');

        if (!SAFE_HANDLER_NAME.test(routeName)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'API route not found.' }));
          return;
        }

        const handlerFile = path.resolve(process.cwd(), 'api', `${routeName}.js`);
        if (!fs.existsSync(handlerFile)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'API route not found.' }));
          return;
        }

        const vercelRes = {
          setHeader(name, value) {
            res.setHeader(name, value);
          },
          status(code) {
            res.statusCode = code;
            return vercelRes;
          },
          json(payload) {
            if (!res.headersSent) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
            }
            res.end(JSON.stringify(payload));
            return vercelRes;
          },
          send(body) {
            if (typeof body === 'object' && body !== null && !Buffer.isBuffer(body)) {
              return vercelRes.json(body);
            }
            res.end(body ?? '');
            return vercelRes;
          },
        };

        try {
          const mod = await server.ssrLoadModule(`/api/${routeName}.js`);
          if (typeof mod.default !== 'function') {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Invalid API handler export.' }));
            return;
          }
          await mod.default(req, vercelRes);
        } catch {
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(
              JSON.stringify({
                error: 'Unexpected dev server error while handling API request.',
              })
            );
          }
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), apiDevMiddleware()],
});
