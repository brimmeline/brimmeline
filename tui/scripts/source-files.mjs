import { lstatSync, readdirSync, realpathSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const sharedSources = new Set([
  'app/src/core/analytics.ts',
  'app/src/core/articles.ts',
  'app/src/core/associatesBank.ts',
  'app/src/core/babbleBurst.ts',
  'app/src/core/catalog.ts',
  'app/src/core/chladniModes.ts',
  'app/src/core/divergence.ts',
  'app/src/core/drillRandom.ts',
  'app/src/core/ignition.ts',
  'app/src/core/impromptuBrief.ts',
  'app/src/core/isoDay.ts',
  'app/src/core/keybindings.ts',
  'app/src/core/longPassages.ts',
  'app/src/core/mentalMath.ts',
  'app/src/core/probe.ts',
  'app/src/core/quickConnections.ts',
  'app/src/core/readRetell.ts',
  'app/src/core/reading.ts',
  'app/src/core/rhetoricBank.ts',
  'app/src/core/runningCount.ts',
  'app/src/core/sessionRunner.ts',
  'app/src/core/spatialGrid.ts',
  'app/src/core/storage.ts',
  'app/src/core/types.ts',
  'app/src/core/velocityRush.ts',
]);

const sourceFiles = [
  '.gitignore',
  'tui/CONTENT_SOURCES.md',
  'tui/LICENSE',
  'tui/READING_CREDITS.md',
  'tui/README.md',
  'tui/rex/brimmeline.lua',
  'tui/data/glove-dat.bin',
  'tui/package.json',
  'tui/package-lock.json',
  'tui/tsconfig.json',
  'tui/scripts/build.mjs',
  'tui/scripts/source-files.mjs',
  'tui/scripts/stage-release.mjs',
];

export function isCliModule(path, root) {
  const id = relative(root, path).split(sep).join('/');
  return id === 'tui/package.json' || sharedSources.has(id)
    || (id.startsWith('tui/src/') && id.endsWith('.ts'));
}

function* terminalSources(root, dir = 'tui/src') {
  for (const item of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = `${dir}/${item.name}`;
    if (item.isDirectory()) yield* terminalSources(root, path);
    else if (item.name.endsWith('.ts')) yield path;
  }
}

export function cliSourceFiles(root) {
  const files = [...sourceFiles, ...sharedSources, ...terminalSources(root)].sort();
  for (const file of files) {
    const path = join(root, file);
    if (!lstatSync(path).isFile() || realpathSync(path) !== path) {
      throw new Error(`Expected a regular CLI release file: ${file}`);
    }
  }
  return files;
}
