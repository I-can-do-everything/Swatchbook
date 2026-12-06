import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from '../lib/piece.ts';
import { buildMaterials } from './build.ts';

const { values } = parseArgs({ options: { check: { type: 'boolean' } } });

try {
  const { changed, problems } = buildMaterials({ check: Boolean(values.check) });
  for (const problem of problems) console.error(problem);
  const names = changed.map((file) => path.relative(ROOT, file));
  if (values.check) {
    if (names.length) {
      console.error(`These files are out of date; run npm run materials:\n  ${names.join('\n  ')}`);
    } else {
      console.log('The material stylesheets and contrast figures are up to date.');
    }
    if (names.length || problems.length) process.exit(1);
  } else {
    console.log(names.length ? `Wrote:\n  ${names.join('\n  ')}` : 'Everything was up to date.');
    if (problems.length) process.exit(1);
  }
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
