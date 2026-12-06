import path from 'node:path';
import { parseArgs } from 'node:util';
import type { Category, Material } from '../lib/piece.ts';
import { ROOT } from '../lib/piece.ts';
import { generatePiece, type Template } from './generate.ts';

const usage = `Usage: npm run new -- --name "Paper sea" --category backgrounds --material paper
  [--template effect|shader|three|scroll|component] [--description "One sentence."]`;

const { values } = parseArgs({
  options: {
    name: { type: 'string' },
    category: { type: 'string' },
    material: { type: 'string' },
    template: { type: 'string' },
    description: { type: 'string' },
    help: { type: 'boolean' },
  },
});

if (values.help || !values.name || !values.category || !values.material) {
  console.log(usage);
  process.exit(values.help ? 0 : 1);
}

try {
  const files = generatePiece({
    name: values.name,
    category: values.category as Category,
    material: values.material as Material,
    ...(values.template ? { template: values.template as Template } : {}),
    ...(values.description ? { description: values.description } : {}),
  });
  console.log(`Created ${files.length} files:`);
  for (const file of files) console.log(`  ${path.relative(ROOT, file)}`);
  if (!values.description) {
    console.log(
      '\npiece.json has a placeholder description, which the contract tests reject. Replace it with one plain sentence.',
    );
  }
  console.log('\nNext: npm run harness:build, then npm run playground to see it.');
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
