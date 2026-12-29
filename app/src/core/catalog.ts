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
    name: 'No. 09: Diction',
    shortDesc: 'Read full articles, newsletters, or long passages aloud with a single-word pacer, adjustable WPM, and your Reading queue.',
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
    name: 'No. 05: Synthesis',
    shortDesc: 'Read a passage aloud with a pacer, retell it from four keywords, then add two sentences of your own.',
    targetDurationSec: 150,
    inputs: ['keyboard', 'touch', 'voice'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'impromptu-brief': {
    id: 'impromptu-brief',
    name: 'No. 07: Rhetoric',
    shortDesc: 'Make a short case along four beats, then adjust on the fly when an objection shows up.',
    targetDurationSec: 120,
    inputs: ['keyboard', 'touch', 'voice'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'velocity-rush': {
    id: 'velocity-rush',
    name: 'No. 01: Arithmetic',
    shortDesc: 'Mental math that starts easy, speeds up as you settle in, and ends on one untimed check.',
    targetDurationSec: 90,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'quick-connections': {
    id: 'quick-connections',
    name: 'No. 02: Association',
    shortDesc: 'Find the word connecting two clues (piano / lock → key), finishing with two without choices.',
    targetDurationSec: 110,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'babble-burst': {
    id: 'babble-burst',
    name: 'No. 06: Fluency',
    shortDesc: 'Type whatever comes to mind across three 30-second rounds.',
    targetDurationSec: 90,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'spatial-grid': {
    id: 'spatial-grid',
    name: 'No. 03: Orientation',
    shortDesc: 'Remember which squares lit up, then replay growing paths on a 3 × 3 grid.',
    targetDurationSec: 90,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  ignition: {
    id: 'ignition',
    name: 'No. 04: Breath',
    shortDesc: 'Two short sets of brisk nasal inhales and three firm palm presses.',
    targetDurationSec: 80,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
  'running-count': {
    id: 'running-count',
    name: 'No. 08: Vigilance',
    shortDesc: 'Keep a running total as symbols flash by. Higher levels add a second count.',
    targetDurationSec: 75,
    inputs: ['keyboard', 'touch'],
    availableInM2a: true,
    set: 'state-shifter',
  },
};

export function drillModalityLabel(id: DrillId): 'Silent' | 'Silent · type' | 'Silent · choose' | 'Speaking' {
  switch (id) {
    case 'reading':
    case 'read-retell':
    case 'impromptu-brief':
      return 'Speaking';
    case 'typing':
    case 'verbal-fluency':
    case 'babble-burst':
      return 'Silent · type';
    case 'quick-connections':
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
    name: 'Find my words',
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
    name: 'Wake up',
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
    name: 'Settle down',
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
    name: 'Hold a thought',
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
    name: 'Clear the fog',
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
    name: 'Before a call',
    shortcutKey: '6',
    tagline: 'Practice getting a point across.',
    whenToUse: 'Before a pitch, interview, or tough conversation.',
    estimatedMinutes: 5,
    freeForever: false,
    steps: ['read-retell', 'impromptu-brief'],
    plannedFutureSteps: [],
  },
];
