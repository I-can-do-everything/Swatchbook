import path from 'node:path';
import { importSpecifiers, styleReferences } from '../lib/source.ts';

/**
 * Where a file lands once installed, relative to the install folder (`src/swatchbook` by
 * default). The layout is flat so imports stay short: the shared code in `runtime/` and `gl/`,
 * each piece's core in `core/`, and the framework files at the top, where every name already
 * carries the piece's slug.
 */
export function installPath(repoPath: string): string {
  const parts = repoPath.split('/');
  if (parts[0] === 'shared') return parts.slice(1).join('/');
  if (parts[0] === 'pieces' && parts.length >= 5) {
    const [, , , folder, ...rest] = parts;
    return folder === 'core' ? ['core', ...rest].join('/') : rest.join('/');
  }
  throw new Error(`${repoPath} is not a piece or shared file`);
}

/** Relative module specifiers in a file, including stylesheet and HTML references. */
export function relativeReferences(source: string): string[] {
  const html = [...source.matchAll(/\b(?:href|src)="(\.\.?\/[^"]+)"/g)].map((match) => match[1]);
  return [...importSpecifiers(source), ...styleReferences(source), ...html].filter(
    (specifier): specifier is string => specifier?.startsWith('.') ?? false,
  );
}

/** The repository path a relative specifier points at. */
export function resolveReference(fromRepoPath: string, specifier: string): string {
  return path.posix.join(path.posix.dirname(fromRepoPath), specifier);
}

/**
 * Rewrites relative imports in `source` from the repository layout to the installed one. With
 * `only`, rewrites just those specifiers.
 */
export function rewriteForInstall(repoPath: string, source: string, only?: string[]): string {
  const fromDir = path.posix.dirname(installPath(repoPath));
  let result = source;
  for (const specifier of new Set(only ?? relativeReferences(source))) {
    const target = installPath(resolveReference(repoPath, specifier));
    let next = path.posix.relative(fromDir, target);
    if (!next.startsWith('.')) next = `./${next}`;
    if (next === specifier) continue;
    for (const quote of ["'", '"', '`']) {
      result = result.replaceAll(`${quote}${specifier}${quote}`, `${quote}${next}${quote}`);
    }
  }
  return result;
}
