// Builds the stand-in backend (docs/functional/shared/stand-in-backend.md) into dist/stand-in, outside
// the folders electron-builder packages:
// - server.js: the real backend, with `electron` and `electron-store` swapped for small versions.
// - browser.js: the real preload.ts, with `electron` swapped for one that calls the server.
import esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const electronDir = path.resolve(here, '..');
const outdir = path.resolve(electronDir, '../dist/stand-in');
const shared = path.resolve(electronDir, '../shared');

/** @type {esbuild.BuildOptions} */
const common = { bundle: true, sourcemap: true, sourcesContent: false, logLevel: 'warning' };

// The root's better-sqlite3 is built for Electron; the one in electron/ is for Node, as in the tests.
const nodeSqlite = {
  name: 'node-sqlite',
  setup(build) {
    const file = path.join(electronDir, 'node_modules/better-sqlite3').replaceAll('\\', '/');
    build.onResolve({ filter: /^better-sqlite3$/ }, () => ({ path: file, external: true }));
  },
};

await Promise.all([
  esbuild.build({
    ...common,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    entryPoints: [path.join(here, 'server.ts')],
    outfile: path.join(outdir, 'server.js'),
    plugins: [nodeSqlite],
    alias: {
      '@shared': shared,
      electron: path.join(here, 'electron-server.ts'),
      'electron-store': path.join(here, 'electron-store.ts'),
    },
  }),
  esbuild.build({
    ...common,
    platform: 'browser',
    format: 'iife',
    entryPoints: [path.join(electronDir, 'preload.ts')],
    outfile: path.join(outdir, 'browser.js'),
    alias: { '@shared': shared, electron: path.join(here, 'electron-browser.ts') },
    // electron-log's preload asks; true makes it expose its bridge through contextBridge.
    define: { 'process.contextIsolated': 'true' },
  }),
]);
