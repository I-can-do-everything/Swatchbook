import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from '../lib/piece.ts';
import { buildRegistry, checkRegistry } from './build.ts';

const { values } = parseArgs({
  options: { 'skip-jsrepo': { type: 'boolean' }, check: { type: 'boolean' } },
});

try {
  if (values.check) {
    // registry/ is committed, so installers can read it from the repository; this fails when
    // a change to a piece or to shared code did not rebuild it.
    const problems = checkRegistry({ jsrepo: !values['skip-jsrepo'] });
    if (problems.length > 0) {
      console.error('registry/ is not current. Run npm run registry and commit the result.');
      for (const problem of problems) console.error(`  ${problem}`);
      process.exit(1);
    }
    console.log('registry/ is current.');
  } else {
    const result = buildRegistry({ jsrepo: !values['skip-jsrepo'] });
    console.log(
      `Wrote ${result.files.length} files for ${result.pieces} pieces to ${path.relative(ROOT, result.out)}/:`,
    );
    for (const file of result.files) console.log(`  ${file}`);
  }
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
