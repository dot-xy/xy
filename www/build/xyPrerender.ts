import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createServer, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function injectPrerenderedApp(html: string, title: string, appHtml: string): string {
  return html
    .replace(/<title>.*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace('<div id="app"></div>', `<div id="app">${appHtml}</div>`);
}

/**
 * Minimal Vite plugin for `.xy` routes:
 * - In `vite dev`, SSR-renders `<Workspace>` for any matching `.xy` route URL.
 * - In `vite build`, emits a static pre-rendered `index.html` per `.xy` route in `dist/`
 *   using the single built HTML shell (no temporary files written into `src/`).
 */
export function xyPrerender(projectRoot: string): Plugin {
  const srcDir = resolve(projectRoot, 'src');
  const distDir = resolve(projectRoot, 'dist');

  return {
    name: 'xy-prerender',

    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
          next();
          return;
        }

        const rawPath = req.url.split('?')[0];
        if (
          rawPath.startsWith('/@') ||
          rawPath.startsWith('/__') ||
          rawPath.startsWith('/node_modules/') ||
          (/\.[a-z0-9]+$/i.test(rawPath) && !rawPath.endsWith('.html'))
        ) {
          next();
          return;
        }

        try {
          const { INITIAL_FILES, normalizeRoute } = await server.ssrLoadModule('/vfs.ts');
          const match = INITIAL_FILES.find(
            (f: { route: string }) => f.route === normalizeRoute(rawPath),
          );
          if (!match) {
            next();
            return;
          }

          const { Workspace } = await server.ssrLoadModule('/components/Workspace.tsx');
          const { renderToString } = await server.ssrLoadModule('preact-render-to-string');
          const { h } = await server.ssrLoadModule('preact');

          const template = readFileSync(resolve(srcDir, 'index.html'), 'utf8');
          const transformed = await server.transformIndexHtml(req.url, template);
          const appHtml = renderToString(h(Workspace, { initialRoute: match.route }));
          const html = injectPrerenderedApp(transformed, `${match.path} — xy`, appHtml);

          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
        } catch (err) {
          server.ssrFixStacktrace(err as Error);
          next(err);
        }
      });
    },

    async closeBundle() {
      const builtShellPath = resolve(distDir, 'index.html');
      const shellHtml = readFileSync(builtShellPath, 'utf8');

      const ssr = await createServer({
        root: srcDir,
        configFile: false,
        plugins: [preact()],
        logLevel: 'error',
        server: { middlewareMode: true },
        appType: 'custom',
      });

      try {
        const { INITIAL_FILES } = await ssr.ssrLoadModule('/vfs.ts');
        const { Workspace } = await ssr.ssrLoadModule('/components/Workspace.tsx');
        const { renderToString } = await ssr.ssrLoadModule('preact-render-to-string');
        const { h } = await ssr.ssrLoadModule('preact');

        for (const file of INITIAL_FILES) {
          const appHtml = renderToString(h(Workspace, { initialRoute: file.route }));
          const pageHtml = injectPrerenderedApp(shellHtml, `${file.path} — xy`, appHtml);
          const relOut =
            file.route === '/' ? 'index.html' : `${file.route.replace(/^\/|\/$/g, '')}/index.html`;
          const outPath = resolve(distDir, relOut);
          mkdirSync(dirname(outPath), { recursive: true });
          writeFileSync(outPath, pageHtml, 'utf8');
        }
      } finally {
        await ssr.close();
      }
    },
  };
}
