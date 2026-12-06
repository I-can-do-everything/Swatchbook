import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { loadPieces, ROOT } from '../lib/piece.ts';

/** The prerendered page each server-rendering app writes. */
const OUTPUTS: Record<string, string> = {
  'Next.js': 'tools/ssr/next/out/index.html',
  Nuxt: 'tools/ssr/nuxt/.output/public/index.html',
  SvelteKit: 'tools/ssr/sveltekit/build/index.html',
  Angular: 'tools/ssr/angular/dist/browser/index.html',
};

/**
 * Checks that each app rendered every piece on the server: the piece's root class has to be in
 * the HTML that left the server, before any browser code ran.
 */
const pieces = loadPieces();
const failures: string[] = [];
for (const [app, file] of Object.entries(OUTPUTS)) {
  const full = path.join(ROOT, file);
  if (!existsSync(full)) {
    failures.push(`${app}: ${file} was not built`);
    continue;
  }
  const html = readFileSync(full, 'utf8');
  if (pieces.length === 0 && !html.includes('No pieces yet.')) {
    failures.push(`${app}: the page did not render`);
  }
  const missing = pieces.filter((piece) => !html.includes(`sb-${piece.slug}`));
  for (const piece of missing) failures.push(`${app}: ${piece.id} is not in the server HTML`);
  console.log(`${app}: ${pieces.length - missing.length} of ${pieces.length} pieces rendered`);
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
