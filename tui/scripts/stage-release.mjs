/** Make a local source candidate with no private web files, VCS history or build outputs. */
import { copyFileSync, mkdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cliSourceFiles } from './source-files.mjs';

if (process.argv.length !== 3) {
  console.error('Usage: node tui/scripts/stage-release.mjs NEW_DIRECTORY');
  process.exit(1);
}

const repo = realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
const dest = resolve(process.argv[2]);
const files = cliSourceFiles(repo);
mkdirSync(dest); // Refuse to overwrite or merge into an existing tree.
for (const file of files) {
  const output = join(dest, file);
  mkdirSync(dirname(output), { recursive: true });
  copyFileSync(join(repo, file), output);
}
console.log(`Staged ${files.length} source files in ${dest}. Not for publication before rights and license approval.`);
