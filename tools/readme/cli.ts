import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from '../lib/piece.ts';
import { buildReadmes } from './build.ts';

const { values } = parseArgs({ options: { check: { type: 'boolean' } } });

try {
  const { changed } = buildReadmes({ check: Boolean(values.check) });
  const names = changed.map((file) => path.relative(ROOT, file));
  if (values.check) {
    if (names.length) {
      console.error(`These READMEs are out of date; run npm run readme:\n  ${names.join('\n  ')}`);
      process.exit(1);
    }
    console.log('Every README is up to date.');
  } else {
    console.log(
      names.length ? `Wrote:\n  ${names.join('\n  ')}` : 'Every README was already up to date.',
    );
  }
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
