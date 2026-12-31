import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import './testHooks.ts';

const { parseArgs } = await import('./index.ts');
const { REX_LUA_MODULE, resolveExerciseArg, resolveRoutineArg } = await import('./rexIntegration.ts');

const repoTui = dirname(dirname(fileURLToPath(import.meta.url)));

describe('Rex integration and direct launch flags', () => {
  it('resolves routines by shortcut number or ID', () => {
    assert.equal(resolveRoutineArg('1'), 'find-words');
    assert.equal(resolveRoutineArg('wake-up'), 'wake-up');
    assert.equal(resolveRoutineArg('6'), 'before-a-call');
    assert.throws(() => resolveRoutineArg('unknown'), /Unknown routine/);
  });

  it('resolves exercises by number, monograph name, or core ID', () => {
    assert.equal(resolveExerciseArg('1'), 'velocity-rush');
    assert.equal(resolveExerciseArg('arithmetic'), 'velocity-rush');
    assert.equal(resolveExerciseArg('rotation'), 'spatial-grid');
    assert.equal(resolveExerciseArg('rhetoric'), 'impromptu-brief');
    assert.equal(resolveExerciseArg('9'), 'reading');
    assert.equal(resolveExerciseArg('diction'), 'reading');
    assert.throws(() => resolveExerciseArg('nope'), /Unknown exercise/);
  });

  it('parses direct launch, Rex init, and Kitty plate flags', () => {
    assert.equal(parseArgs(['--routine', 'wake-up']).routine, 'wake-up');
    assert.equal(parseArgs(['--exercise=rotation']).exercise, 'rotation');
    assert.equal(parseArgs(['--zen']).zen, true);
    assert.equal(parseArgs(['--rex-init']).rexInit, true);
    assert.equal(parseArgs(['--kitty-plate']).kittyPlate, true);
    assert.equal(parseArgs(['--no-kitty-plate']).kittyPlate, false);
  });

  it('keeps embedded REX_LUA_MODULE in sync with tui/rex/brimmeline.lua', () => {
    const file = readFileSync(join(repoTui, 'rex', 'brimmeline.lua'), 'utf8');
    assert.equal(REX_LUA_MODULE, file);
  });
});
