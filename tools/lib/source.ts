/** Import specifiers in a TypeScript, Vue or Svelte source file. */
export function importSpecifiers(source: string): string[] {
  const specifiers = new Set<string>();
  const patterns = [
    /\bimport\s+(?:type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bexport\s+(?:type\s+)?(?:\*|\{[^}]*\})\s+from\s+['"]([^'"]+)['"]/g,
    /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) if (match[1]) specifiers.add(match[1]);
  }
  return [...specifiers];
}

/** Value imports only: `import type` lines and type-only specifiers are left out. */
export function valueImports(source: string): string[] {
  const withoutTypes = source.replace(/\bimport\s+type\s+[^;]+;/g, '');
  return importSpecifiers(withoutTypes);
}

/** The stylesheet an Angular component or Vue single-file component points at. */
export function styleReferences(source: string): string[] {
  const references: string[] = [];
  for (const match of source.matchAll(/styleUrls?\s*:\s*\[?\s*['"]([^'"]+)['"]/g)) {
    if (match[1]) references.push(match[1]);
  }
  for (const match of source.matchAll(/<style[^>]*\bsrc=["']([^"']+)["']/g)) {
    if (match[1]) references.push(match[1]);
  }
  return references;
}
