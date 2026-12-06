import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadPieces } from '../lib/piece.ts';
import { CORE_BUDGET, measureCore } from '../lib/size.ts';

const { values } = parseArgs({
  options: { piece: { type: 'string', multiple: true }, write: { type: 'boolean' } },
});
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

let over = 0;
for (const piece of pieces) {
  const size = await measureCore(piece);
  const within = size.total <= CORE_BUDGET;
  if (!within) over++;
  console.log(
    `${piece.id}: ${size.total} bytes compressed (${size.js} JavaScript, ${size.css} CSS), ${within ? 'within' : 'over'} the ${CORE_BUDGET}-byte budget`,
  );
  if (values.write) {
    // Only coreBytes changes, so the rest of piece.json keeps its formatting.
    const file = path.join(piece.dir, 'piece.json');
    const text = readFileSync(file, 'utf8').replace(
      /("coreBytes":\s*)(null|\d+)/,
      `$1${size.total}`,
    );
    writeFileSync(file, text);
  }
}
if (over > 0) process.exit(1);
