import type { MainThreadRecord } from '../lib/piece-types.ts';

/** Finds the end of the JSON object that starts at `open`, which must be a `{`. */
function objectEnd(text: string, open: number): number {
  let depth = 0;
  let inString = false;
  for (let index = open; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (char === '\\') index++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) return index;
  }
  throw new Error('piece.json ends inside an object.');
}

/**
 * Returns piece.json's text with `performance.mainThread` set to `record`, and the old bare
 * `frameMs` removed. Only the performance object is rewritten, so the rest of the file keeps its
 * formatting; the caller formats the result.
 */
export function withMainThread(text: string, record: MainThreadRecord): string {
  const key = text.indexOf('"performance"');
  if (key === -1) throw new Error('piece.json has no performance object.');
  const open = text.indexOf('{', key);
  const close = objectEnd(text, open);
  const performance = JSON.parse(text.slice(open, close + 1)) as Record<string, unknown>;
  delete performance.frameMs;
  performance.mainThread = record;
  const indented = JSON.stringify(performance, null, 2).replaceAll('\n', '\n  ');
  return `${text.slice(0, open)}${indented}${text.slice(close + 1)}`;
}
