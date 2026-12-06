import { type ChildProcess, spawn } from 'node:child_process';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createServer, type Plugin, type ViteDevServer } from 'vite';
import { generate } from '../harness/generate.ts';
import { loadPieces, ROOT } from '../lib/piece.ts';
import { serveHarnesses } from '../lib/serve.ts';

const PLAYGROUND_PORT = 5170;
const BUILT_PORT = 5180;

/** Dev server ports, the same as each harness app's own config. */
const DEV_PORTS = { react: 5171, vue: 5172, svelte: 5173, angular: 5174, vanilla: 5175 } as const;

const { values } = parseArgs({ options: { built: { type: 'boolean' } } });

function harnessUrls(built: boolean): Record<string, string> {
  if (built) {
    return Object.fromEntries(
      Object.keys(DEV_PORTS).map((name) => [
        name,
        `http://localhost:${BUILT_PORT}/${name}/index.html`,
      ]),
    );
  }
  return Object.fromEntries(
    Object.entries(DEV_PORTS).map(([name, port]) => [name, `http://localhost:${port}/`]),
  );
}

/** Serves the piece list and the harness addresses to the playground page. */
function piecesPlugin(built: boolean): Plugin {
  return {
    name: 'swatchbook-pieces',
    configureServer(server) {
      server.middlewares.use('/pieces.json', (_, response) => {
        try {
          const pieces = loadPieces().map(({ dir: _dir, files: _files, ...meta }) => meta);
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.end(JSON.stringify({ pieces, harness: harnessUrls(built) }));
        } catch (error) {
          response.statusCode = 500;
          response.end(JSON.stringify({ error: (error as Error).message }));
        }
      });
    },
  };
}

const servers: ViteDevServer[] = [];
const children: ChildProcess[] = [];
let closeBuilt: (() => void) | undefined;

async function start(): Promise<void> {
  const built = Boolean(values.built);
  generate();
  if (built) {
    const server = await serveHarnesses(BUILT_PORT);
    closeBuilt = () => server.close();
  } else {
    for (const name of ['react', 'vue', 'svelte', 'vanilla'] as const) {
      const root = path.join(ROOT, 'tools/harness', name);
      const server = await createServer({
        root,
        configFile: path.join(root, 'vite.config.ts'),
        logLevel: 'warn',
      });
      await server.listen();
      servers.push(server);
    }
    // Angular has its own dev server, which compiles templates the way a real Angular app does.
    const ng = spawn(path.join(ROOT, 'node_modules/.bin/ng'), ['serve', '--port', '5174'], {
      cwd: path.join(ROOT, 'tools/harness/angular'),
      stdio: ['ignore', 'inherit', 'inherit'],
      env: { ...process.env, NG_CLI_ANALYTICS: 'false' },
    });
    children.push(ng);
  }
  const playground = await createServer({
    root: path.join(ROOT, 'tools/playground'),
    configFile: false,
    logLevel: 'warn',
    server: { port: PLAYGROUND_PORT, strictPort: true },
    plugins: [piecesPlugin(built)],
  });
  await playground.listen();
  servers.push(playground);
  console.log(`Playground: http://localhost:${PLAYGROUND_PORT}/`);
  if (!built) console.log('The Angular frame is ready once ng serve reports that it is watching.');
}

async function stop(): Promise<void> {
  for (const child of children) child.kill();
  closeBuilt?.();
  await Promise.all(servers.map((server) => server.close()));
  process.exit(0);
}

process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());

try {
  await start();
} catch (error) {
  console.error((error as Error).message);
  await stop();
}
