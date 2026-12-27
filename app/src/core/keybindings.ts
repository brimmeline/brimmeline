import type { KeybindingPreferences, UserPreferences } from './types';

export type KeyLayoutPresetId = 'qwerty' | 'colemak' | 'dvorak' | 'numpad';

export interface KeyLayoutPreset {
  id: KeyLayoutPresetId;
  label: string;
  spatialGrid: readonly [string, string, string, string, string, string, string, string, string];
  leftRight: readonly [string, string];
  choices: readonly [string, string, string, string];
}

export const KEY_LAYOUT_PRESETS: readonly KeyLayoutPreset[] = [
  {
    id: 'qwerty',
    label: 'QWERTY',
    spatialGrid: ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'],
    leftRight: ['F', 'J'],
    choices: ['J', 'K', 'L', ';'],
  },
  {
    id: 'colemak',
    label: 'Colemak',
    spatialGrid: ['Q', 'W', 'F', 'A', 'R', 'S', 'Z', 'X', 'C'],
    leftRight: ['T', 'N'],
    choices: ['N', 'E', 'I', 'O'],
  },
  {
    id: 'dvorak',
    label: 'Dvorak',
    spatialGrid: ["'", ',', '.', 'A', 'O', 'E', ';', 'Q', 'J'],
    leftRight: ['U', 'H'],
    choices: ['H', 'T', 'N', 'S'],
  },
  {
    id: 'numpad',
    label: 'Numpad grid',
    spatialGrid: ['7', '8', '9', '4', '5', '6', '1', '2', '3'],
    leftRight: ['F', 'J'],
    choices: ['J', 'K', 'L', ';'],
  },
];

/** Physical KeyboardEvent.code positions matching the default 3×3 QWERTY left block on web. */
export const SPATIAL_PHYSICAL_CODES = [
  'KeyQ', 'KeyW', 'KeyE',
  'KeyA', 'KeyS', 'KeyD',
  'KeyZ', 'KeyX', 'KeyC',
] as const;

export const DEFAULT_KEYBINDINGS: Readonly<KeybindingPreferences> = {
  spatialGrid: KEY_LAYOUT_PRESETS[0].spatialGrid,
  leftRight: KEY_LAYOUT_PRESETS[0].leftRight,
  choices: KEY_LAYOUT_PRESETS[0].choices,
  vimNav: true,
};

function normalizeSingleKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const chars = [...trimmed];
  if (chars.length !== 1) return null;
  const ch = chars[0];
  if (/\s/u.test(ch) || ch.charCodeAt(0) < 0x21 || ch.charCodeAt(0) === 0x7f) return null;
  return ch.length === 1 ? ch.toUpperCase() : ch;
}

/**
 * Parse a key group from either an array of single-character strings or a string (spaces/commas
 * between tokens allowed, or packed characters like "QWFARSZXC"). Returns null if length doesn't
 * match or any key duplicates another in the group.
 */
export function parseKeyGroup(input: unknown, expectedLength: number): string[] | null {
  let rawItems: unknown[];
  if (Array.isArray(input)) {
    rawItems = input;
  } else if (typeof input === 'string') {
    const compact = input.replace(/\s+/gu, '');
    rawItems = [...compact];
  } else {
    return null;
  }
  if (rawItems.length !== expectedLength) return null;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of rawItems) {
    const k = normalizeSingleKey(item);
    if (!k) return null;
    const lower = k.toLowerCase();
    if (seen.has(lower)) return null;
    seen.add(lower);
    out.push(k);
  }
  return out;
}

export function normalizeKeybindings(value: unknown): KeybindingPreferences {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { ...DEFAULT_KEYBINDINGS };
  }
  const rec = value as Record<string, unknown>;
  const spatial = parseKeyGroup(rec.spatialGrid, 9);
  const leftRight = parseKeyGroup(rec.leftRight, 2);
  const choices = parseKeyGroup(rec.choices, 4);
  return {
    spatialGrid: (spatial ?? DEFAULT_KEYBINDINGS.spatialGrid) as KeybindingPreferences['spatialGrid'],
    leftRight: (leftRight ?? DEFAULT_KEYBINDINGS.leftRight) as KeybindingPreferences['leftRight'],
    choices: (choices ?? DEFAULT_KEYBINDINGS.choices) as KeybindingPreferences['choices'],
    vimNav: typeof rec.vimNav === 'boolean' ? rec.vimNav : DEFAULT_KEYBINDINGS.vimNav,
  };
}

export function resolveKeybindings(prefs?: Pick<UserPreferences, 'keybindings'> | null): KeybindingPreferences {
  return prefs?.keybindings ? normalizeKeybindings(prefs.keybindings) : { ...DEFAULT_KEYBINDINGS };
}

function sameKeys(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((k, i) => k.toLowerCase() === b[i].toLowerCase());
}

export function isDefaultSpatialGrid(spatialGrid: readonly string[]): boolean {
  return sameKeys(spatialGrid, DEFAULT_KEYBINDINGS.spatialGrid);
}

export function isDefaultKeybindings(kb: KeybindingPreferences): boolean {
  return kb.vimNav === DEFAULT_KEYBINDINGS.vimNav
    && sameKeys(kb.spatialGrid, DEFAULT_KEYBINDINGS.spatialGrid)
    && sameKeys(kb.leftRight, DEFAULT_KEYBINDINGS.leftRight)
    && sameKeys(kb.choices, DEFAULT_KEYBINDINGS.choices);
}

export function detectKeyLayoutPreset(kb: KeybindingPreferences): KeyLayoutPresetId | 'custom' {
  for (const preset of KEY_LAYOUT_PRESETS) {
    if (
      sameKeys(kb.spatialGrid, preset.spatialGrid)
      && sameKeys(kb.leftRight, preset.leftRight)
      && sameKeys(kb.choices, preset.choices)
    ) {
      return preset.id;
    }
  }
  return 'custom';
}

export function applyKeyLayoutPreset(id: KeyLayoutPresetId, vimNav: boolean): KeybindingPreferences {
  const preset = KEY_LAYOUT_PRESETS.find((p) => p.id === id) ?? KEY_LAYOUT_PRESETS[0];
  return {
    spatialGrid: [...preset.spatialGrid] as unknown as KeybindingPreferences['spatialGrid'],
    leftRight: [...preset.leftRight] as unknown as KeybindingPreferences['leftRight'],
    choices: [...preset.choices] as unknown as KeybindingPreferences['choices'],
    vimNav,
  };
}

export function formatSpatialGridHint(spatialGrid: readonly string[]): string {
  return `${spatialGrid.slice(0, 3).join('')}/${spatialGrid.slice(3, 6).join('')}/${spatialGrid.slice(6, 9).join('')}`;
}
