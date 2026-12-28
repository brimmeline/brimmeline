#!/usr/bin/env node
import { chmodSync, copyFileSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { isCliModule } from './source-files.mjs';

const repo = realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
const root = join(repo, 'tui');
const outFile = join(root, 'dist', 'brimmeline.mjs');
const banner = '#!/usr/bin/env node';
const nodeBuiltin = (id) => id.startsWith('node:') && isBuiltin(id);
const started = performance.now();

const bundle = await rolldown({
  input: join(root, 'src', 'index.ts'),
  platform: 'node',
  external: nodeBuiltin,
  tsconfig: join(root, 'tsconfig.json'),
  logLevel: 'warn',
});
try {
  const { output } = await bundle.generate({ format: 'esm', banner, codeSplitting: false });
  const [entry] = output;
  if (output.length !== 1 || entry.type !== 'chunk' || !entry.isEntry || !entry.code.startsWith(banner)) {
    throw new Error('Expected a single executable ESM bundle.');
  }
  const rejected = entry.moduleIds.filter((path) => !isCliModule(path, repo));
  const external = [...entry.imports, ...entry.dynamicImports].filter((id) => !nodeBuiltin(id));
  if (rejected.length || external.length) {
    throw new Error(`CLI bundle crossed its source boundary: ${[...rejected, ...external].join(', ')}`);
  }
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, entry.code);
  chmodSync(outFile, 0o755);
  copyFileSync(join(root, 'data', 'glove-dat.bin'), join(root, 'dist', 'glove-dat.bin'));
  const kb = (Buffer.byteLength(entry.code) / 1024).toFixed(1);
  console.log(`✓ ${relative(process.cwd(), outFile) || outFile} · ${kb} KiB · ${entry.moduleIds.length} modules · ${Math.round(performance.now() - started)} ms`);
} finally {
  await bundle.close();
}
