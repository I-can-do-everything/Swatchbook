import path from 'node:path';

// The pieces live outside this app, so the repository root is the project root for bundling.
const root = path.resolve(import.meta.dirname, '../../..');

/** @type {import('next').NextConfig} */
export default {
  output: 'export',
  turbopack: { root },
  outputFileTracingRoot: root,
};
