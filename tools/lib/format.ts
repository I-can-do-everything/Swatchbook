import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ROOT } from './piece.ts';

/**
 * Formats files with the repository's Biome settings, so generated code looks the same as code
 * written by hand and passes the lint step without changes.
 */
export function formatFiles(paths: readonly string[]): void {
  if (paths.length === 0) return;
  const biome = path.join(ROOT, 'node_modules/.bin/biome');
  execFileSync(
    biome,
    ['check', '--write', `--config-path=${ROOT}`, '--vcs-use-ignore-file=false', ...paths],
    { cwd: ROOT, stdio: 'pipe' },
  );
}

/** Formats text as Biome would format it at `filePath`, without touching the disk. */
export function formatText(filePath: string, content: string): string {
  const biome = path.join(ROOT, 'node_modules/.bin/biome');
  return execFileSync(
    biome,
    [
      'format',
      `--config-path=${ROOT}`,
      '--vcs-use-ignore-file=false',
      `--stdin-file-path=${filePath}`,
    ],
    { cwd: ROOT, input: content, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
  );
}
