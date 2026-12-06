import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from '../lib/piece.ts';
import { buildRegistry } from './build.ts';

const { values } = parseArgs({ options: { 'skip-jsrepo': { type: 'boolean' } } });

try {
  const result = buildRegistry({ jsrepo: !values['skip-jsrepo'] });
  console.log(
    `Wrote ${result.files.length} files for ${result.pieces} pieces to ${path.relative(ROOT, result.out)}/:`,
  );
  for (const file of result.files) console.log(`  ${file}`);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
