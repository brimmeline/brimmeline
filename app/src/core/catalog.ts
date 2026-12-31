import type { DrillId, DrillMeta, RoutineDefinition, RoutineId, StateShifterDrillId } from './types';

/** Launcher order and number shortcuts, shared by the web and terminal apps. */
export const ACTIVE_DRILL_IDS: readonly StateShifterDrillId[] = [
  'velocity-rush', 'quick-connections', 'spatial-grid', 'ignition',
  'read-retell', 'babble-burst', 'impromptu-brief', 'running-count', 'reading',
];

/** Retired IDs stay here so older backups still have names and valid summaries. */
export const DRILLS: Record<DrillId, DrillMeta> = {
  reading: {
    id: 'reading',
    name: 'Nº 09: DICTION',
    shortDesc: 'Read a full article or passage aloud, following a moving highlight at any speed from 100 to 280 WPM.',
    targetDurationSec: 240,
    inputs: ['keyboard', 'touch', 'voice'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'mental-math': {
    id: 'mental-math',
    name: 'Mental math',
    shortDesc: 'Solve short calculations in your head, then choose or type the answer.',
    targetDurationSec: 75,
    inputs: ['keyboard', 'touch'],
    availableInM2a: false,
  },
  'cyclic-sighing': {
    id: 'cyclic-sighing',
    name: 'Cyclic sighing',
    shortDesc: 'Follow two short inhales with one long exhale.',
    targetDurationSec: 58,
    inputs: ['keyboard', 'touch'],
    availableInM2a: false,
  },
  typing: {
    id: 'typing',
    name: 'Typing sprint',
    shortDesc: 'Type a short passage with attention to accuracy and rhythm.',
    targetDurationSec: 60,
    inputs: ['keyboard'],
    availableInM2a: false,
  },
  stroop: {
    id: 'stroop',
    name: 'Stroop focus lock',
    shortDesc: 'Respond to the relevant cue while ignoring a competing signal.',
    targetDurationSec: 60,
    inputs: ['keyboard', 'touch'],
    availableInM2a: false,
  },
  'verbal-fluency': {
    id: 'verbal-fluency',
    name: 'Verbal fluency sprint',
    shortDesc: 'Type as many words in a category or starting with a letter as you can.',
    targetDurationSec: 60,
    inputs: ['keyboard', 'touch', 'voice'],
    availableInM2a: false,
  },
  'trail-making': {
    id: 'trail-making',
    name: 'Trail-making switch',
    shortDesc: 'Connect 1 → A → 2 → B in alternating order.',
    targetDurationSec: 45,
    inputs: ['keyboard', 'touch'],
    availableInM2a: false,
  },
  'n-back': {
    id: 'n-back',
    name: 'Visual 2-back',
    shortDesc: 'Spot when a cue matches the one shown two turns ago.',
    targetDurationSec: 60,
    inputs: ['keyboard', 'touch'],
    availableInM2a: false,
    set: 'classic',
  },
  'read-retell': {
    id: 'read-retell',
    name: 'Nº 05: SYNTHESIS',
    shortDesc: 'Read a short passage with a pacer, then summarize its main idea in one sentence (18 words max).',
    targetDurationSec: 120,
    inputs: ['keyboard', 'touch', 'voice'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'impromptu-brief': {
    id: 'impromptu-brief',
    name: 'Nº 07: RHETORIC',
    shortDesc: 'Read a short argument, answer the question in your head, and pick the best of five choices.',
    targetDurationSec: 110,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'velocity-rush': {
    id: 'velocity-rush',
    name: 'Nº 01: ARITHMETIC',
    shortDesc: 'Solve mental math for 90 seconds as difficulty climbs, then finish with one untimed problem.',
    targetDurationSec: 90,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'quick-connections': {
    id: 'quick-connections',
    name: 'Nº 02: ASSOCIATION',
    shortDesc: 'Find one word that goes before or after three clues (cottage / Swiss / cake → cheese).',
    targetDurationSec: 110,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'babble-burst': {
    id: 'babble-burst',
    name: 'Nº 06: FLUENCY',
    shortDesc: 'Three 30-second rounds: name things in a category, find unrelated words, then list ideas.',
    targetDurationSec: 90,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'spatial-grid': {
    id: 'spatial-grid',
    name: 'Nº 03: ROTATION',
    shortDesc: 'Remember a shape, rotate or flip the whole grid in your mind, and mark where it lands.',
    targetDurationSec: 90,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  ignition: {
    id: 'ignition',
    name: 'Nº 04: BREATH',
    shortDesc: 'Choose brisk or slow breathing. Follow the guide, then keep the same rhythm when it fades.',
    targetDurationSec: 80,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'running-count': {
    id: 'running-count',
    name: 'Nº 08: VIGILANCE',
    shortDesc: 'Keep a running total as symbols or cards flash by, and press Space the instant it hits the target.',
    targetDurationSec: 75,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
};

export function drillModalityLabel(id: DrillId): 'Silent' | 'Silent · type' | 'Silent · choose' | 'Type or speak' | 'Speaking' {
  switch (id) {
    case 'reading':
      return 'Speaking';
    case 'read-retell':
      return 'Type or speak';
    case 'typing':
    case 'verbal-fluency':
    case 'babble-burst':
    case 'quick-connections':
      return 'Silent · type';
    case 'impromptu-brief':
      return 'Silent · choose';
    default:
      return 'Silent';
  }
}

export function isDrillId(value: unknown): value is DrillId {
  return typeof value === 'string' && Object.hasOwn(DRILLS, value);
}

export function isActiveDrillId(value: unknown): value is StateShifterDrillId {
  return typeof value === 'string' && (ACTIVE_DRILL_IDS as readonly string[]).includes(value);
}

export function isDrillFree(drillId: DrillId): boolean {
  return drillId === 'read-retell' || drillId === 'babble-burst';
}

export function isRoutineFree(routineId: RoutineId): boolean {
  return ROUTINES.some(({ id, freeForever }) => id === routineId && freeForever);
}

export function isCustomDrillPlan(value: unknown): value is StateShifterDrillId[] {
  return Array.isArray(value) && value.length > 0 && Array.from(value).every(isActiveDrillId);
}

export const ROUTINES: RoutineDefinition[] = [
  {
    schemaVersion: 1,
    id: 'find-words',
    name: 'Rº 01: FIND MY WORDS',
    shortcutKey: '1',
    tagline: 'Get words moving.',
    whenToUse: 'When you are about to write or speak and words feel slow to show up.',
    estimatedMinutes: 4,
    freeForever: true,
    steps: ['read-retell', 'babble-burst'],
    plannedFutureSteps: [],
  },
  {
    schemaVersion: 1,
    id: 'wake-up',
    name: 'Rº 02: WAKE UP',
    shortcutKey: '2',
    tagline: 'Get up to speed.',
    whenToUse: 'For slow mornings when your head feels a step behind.',
    estimatedMinutes: 3,
    freeForever: false,
    steps: ['velocity-rush', 'quick-connections'],
    plannedFutureSteps: [],
  },
  {
    schemaVersion: 1,
    id: 'settle-down',
    name: 'Rº 03: SETTLE DOWN',
    shortcutKey: '3',
    tagline: 'Give one thing your attention.',
    whenToUse: 'When your attention is scattered or you keep bouncing between tabs.',
    estimatedMinutes: 4,
    freeForever: false,
    steps: ['spatial-grid', 'read-retell'],
    plannedFutureSteps: [],
  },
  {
    schemaVersion: 1,
    id: 'hold-thought',
    name: 'Rº 04: HOLD A THOUGHT',
    shortcutKey: '4',
    tagline: 'Keep the next step in view.',
    whenToUse: 'Before work where you need to juggle several details at once.',
    estimatedMinutes: 3,
    freeForever: false,
    steps: ['running-count', 'spatial-grid'],
    plannedFutureSteps: [],
  },
  {
    schemaVersion: 1,
    id: 'clear-the-fog',
    name: 'Rº 05: CLEAR THE FOG',
    shortcutKey: '5',
    tagline: 'Get moving and find your focus.',
    whenToUse: 'For a groggy morning or an afternoon slump.',
    estimatedMinutes: 4,
    freeForever: false,
    steps: ['ignition', 'babble-burst', 'spatial-grid'],
    plannedFutureSteps: [],
  },
  {
    schemaVersion: 1,
    id: 'before-a-call',
    name: 'Rº 06: BEFORE A CALL',
    shortcutKey: '6',
    tagline: 'Practice getting a point across.',
    whenToUse: 'Before a pitch, interview, or tough conversation.',
    estimatedMinutes: 5,
    freeForever: false,
    steps: ['read-retell', 'impromptu-brief'],
    plannedFutureSteps: [],
  },
];
