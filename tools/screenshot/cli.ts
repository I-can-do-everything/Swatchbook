import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadPieces, ROOT } from '../lib/piece.ts';
import { capture } from './capture.ts';

const { values } = parseArgs({ options: { piece: { type: 'string', multiple: true } } });
const wanted = values.piece ?? [];
const pieces = loadPieces().filter(
  (piece) => wanted.length === 0 || wanted.includes(piece.id) || wanted.includes(piece.slug),
);

if (pieces.length === 0) {
  console.log(
    wanted.length ? `No piece matches ${wanted.join(', ')}.` : 'There are no pieces yet.',
  );
  process.exit(wanted.length ? 1 : 0);
}

try {
  for (const shot of await capture(pieces)) {
    const kb = (shot.bytes / 1024).toFixed(1);
    console.log(`${path.relative(ROOT, shot.file)}  ${kb} kB`);
  }
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
