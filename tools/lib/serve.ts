import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import path from 'node:path';
import { ROOT } from './piece.ts';

/** Where each built harness app lives. Angular puts its browser build one folder down. */
export const HARNESS_DIST: Record<string, string> = {
  react: 'tools/harness/react/dist',
  vue: 'tools/harness/vue/dist',
  svelte: 'tools/harness/svelte/dist',
  angular: 'tools/harness/angular/dist/browser',
  vanilla: 'tools/harness/vanilla/dist',
};

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Serves the built harness apps at /react/, /vue/, /svelte/, /angular/ and /vanilla/, and
 * `extra` folders at their own prefixes. Only files inside those folders can be read.
 */
export function serveHarnesses(port: number, extra: Record<string, string> = {}): Promise<Server> {
  const mounts = Object.entries({ ...HARNESS_DIST, ...extra }).map(([prefix, dir]) => ({
    prefix: `/${prefix}/`,
    dir: path.resolve(ROOT, dir),
  }));
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const mount = mounts.find((candidate) => url.pathname.startsWith(candidate.prefix));
    if (!mount) {
      response.writeHead(404).end('Not found');
      return;
    }
    const relative = decodeURIComponent(url.pathname.slice(mount.prefix.length)) || 'index.html';
    const file = path.resolve(mount.dir, relative);
    if (
      !file.startsWith(mount.dir + path.sep) ||
      !existsSync(file) ||
      statSync(file).isDirectory()
    ) {
      response.writeHead(404).end('Not found');
      return;
    }
    response.writeHead(200, {
      'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    createReadStream(file).pipe(response);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 4600);
  await serveHarnesses(port);
  console.log(`Serving the built harness apps at http://127.0.0.1:${port}/<framework>/`);
}
