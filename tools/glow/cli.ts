import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { loadPieces, ROOT } from '../lib/piece.ts';
import { falloff, HALO_DISTANCES } from './falloff.ts';

// A report for a person to read beside the screenshots. It never fails, because the same figures
// can mean a halo or a lit surface that a line sits on, and only the picture tells them apart.
const wanted = process.argv.slice(2);
const pieces = loadPieces().filter(
  (piece) => wanted.length === 0 || wanted.includes(piece.id) || wanted.includes(piece.slug),
);
if (pieces.length === 0) {
  console.log(
    wanted.length ? `No piece matches ${wanted.join(', ')}.` : 'There are no pieces yet.',
  );
  process.exit(0);
}

const percent = (value: number) => `${Math.round(value * 100)}%`;
const rows: string[][] = [
  [
    'Screenshot',
    'Ground L*',
    'Peak L*',
    'Clipped',
    ...HALO_DISTANCES.map((d) => `Left at ${d} px`),
  ],
];
for (const piece of pieces) {
  for (const theme of ['light', 'dark']) {
    const file = path.join(piece.dir, `screenshot-${theme}.webp`);
    const name = path.relative(ROOT, file);
    if (!existsSync(file)) {
      rows.push([name, 'no screenshot; run npm run screenshots']);
      continue;
    }
    const { data, info } = await sharp(file)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const result = falloff({ data, width: info.width, height: info.height, channels: 3 });
    const halo = HALO_DISTANCES.map((d) => {
      const value = result.halo?.[d];
      return value === undefined ? '-' : percent(value);
    });
    rows.push([
      name,
      result.groundL.toFixed(0),
      result.peakL.toFixed(0),
      percent(result.clippedShare),
      ...halo,
    ]);
  }
}

const widths = rows[0]?.map((_, column) =>
  Math.max(...rows.map((row) => (row[column] ?? '').length)),
);
for (const row of rows) {
  console.log(
    row
      .map((cell, column) => cell.padEnd(widths?.[column] ?? 0))
      .join('  ')
      .trimEnd(),
  );
}
console.log(
  '\n"Left at" is the share of the step from the ground up to the brightest lines and spots that is still there at that distance from them. Light that lands on a surface falls to a few percent within 4 px; a glow keeps a wide share out to 8 and 16 px. A share that stays flat is a lit surface under the line, not a halo. "Clipped" is the share of pixels with a channel at 250 or more. See docs/materials.md, "Light lands; it does not glow".',
);
