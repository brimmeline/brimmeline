/**
 * Dialled — Shared UI-Agnostic Core Types
 *
 * Strictly zero React/DOM imports. Designed so the exact same engines run in:
 * 1) Browser React PWA (Milestone 2a/2b)
 * 2) Deterministic Vitest headless replay tests
 * 3) Future v2/v3 TUI companion (@opentui/react or Vercel tui)
 */

export type Clock = () => number; // monotonic ms
export type Rng = () => number; // uniform [0, 1)

export type InputCapability = 'keyboard' | 'touch' | 'voice';
export type InputMethod = 'keyboard' | 'touch';
export type AppSurface = 'desktop' | 'mobile' | 'tui';

export type ClassicDrillId =
  | 'mental-math'
  | 'cyclic-sighing'
  | 'typing'
  | 'stroop'
  | 'verbal-fluency'
  | 'trail-making'
  | 'n-back';

export type StateShifterDrillId =
  | 'read-retell'
  | 'impromptu-brief'
  | 'velocity-rush'
  | 'quick-connections'
  | 'babble-burst'
  | 'spatial-grid'
  | 'ignition'
  | 'running-count'
  | 'reading';

export type DrillId = ClassicDrillId | StateShifterDrillId;

export type RoutineId =
  | 'find-words'
  | 'wake-up'
  | 'settle-down'
  | 'hold-thought'
  | 'clear-the-fog'
  | 'before-a-call';

export type RunPlan = RoutineId | readonly DrillId[];

export interface DrillMeta {
  id: DrillId;
  name: string;
  shortDesc: string;
  targetDurationSec: number;
  inputs: InputCapability[];
  availableInM2a: boolean;
  set?: 'classic' | 'state-shifter';
}

export interface RoutineDefinition {
  schemaVersion?: 1;
  id: RoutineId;
  name: string;
  shortcutKey: '1' | '2' | '3' | '4' | '5' | '6';
  tagline: string;
  whenToUse: string;
  estimatedMinutes: number;
  freeForever: boolean;
  steps: DrillId[];
  plannedFutureSteps?: DrillId[];
}

/* ==================== 2-CHOICE REACTION PROBE ==================== */

export type ProbeSide = 'left' | 'right'; // F = left, J = right

export interface ProbeTrialSpec {
  index: number;
  isPractice: boolean;
  side: ProbeSide;
  symbol: 'L' | 'R';
  delayMs: number;
}

export interface ProbeTrialResult {
  index: number;
  isPractice: boolean;
  side: ProbeSide;
  responseSide: ProbeSide | null;
  rtMs: number | null;
  status: 'correct' | 'wrong' | 'too-early' | 'timeout' | 'interrupted';
}

export interface ProbeSummary {
  inputMethod: InputMethod;
  totalScored: number;
  validCorrect: number;
  accuracy: number; // 0..1 over non-interrupted scored trials
  medianMs: number | null;
  iqrMs: number | null;
  insufficient: boolean; // true if validCorrect < 4
}

/* ==================== SINGLE-WORD READING PACER ==================== */

export interface ReadingWordToken {
  index: number;
  paragraphIndex: number;
  sentenceIndex: number;
  text: string;
  weight: number; // relative duration weight (length + punctuation)
  italic?: boolean;
  bold?: boolean;
  quote?: boolean;
  heading?: boolean;
}

export interface ReadingArticle {
  id: string;
  title: string;
  subtitle: string;
  paragraphs: string[];
}

export interface PastedSection {
  id: string;
  title: string;
  paragraphs: string[];
  wordCount: number;
  likelyBoilerplate: boolean;
}

export interface ParsedPaste {
  sections: PastedSection[];
  removedLinesCount: number;
  totalWords: number;
}

export interface ReadingState {
  articleId: string;
  title: string;
  tokens: ReadingWordToken[];
  currentIndex: number;
  wpm: number; // 100..280
  autoRamp: boolean;
  playing: boolean;
  wordsReadCount: number;
  /** Words spoken since enabling auto-ramp or since the last pace increase. */
  wordsSinceRamp?: number;
  finished: boolean;
}

/* ==================== MENTAL MATH ENGINE ==================== */

export type MathMode = 'solve-reveal' | 'exact';
export type MathDifficulty = 'easy' | 'standard' | 'hard';

export interface MathProblem {
  id: number;
  a: number;
  b: number;
  op: '+' | '-' | '×' | '÷';
  answer: number;
  display: string; // e.g. "17 + 26"
  choices: [number, number, number]; // J, K, L shuffled plausible answers
  correctChoiceIndex: 0 | 1 | 2;
}

export interface MathCorrection {
  display: string;
  expected: number;
  given: number | null;
  wasCorrect: boolean;
}

export interface MathState {
  mode: MathMode;
  difficulty: MathDifficulty;
  durationSec: number;
  elapsedMs: number;
  running: boolean;
  finished: boolean;
  problem: MathProblem;
  revealed: boolean; // used in solve-reveal mode (Space flips to true)
  typedBuffer: string; // used in exact mode
  streak: number;
  bestStreak: number;
  correctCount: number;
  attemptCount: number;
  /** Target slide-rule glide velocity (0..1) driven smoothly by streak */
  velocityTarget: number;
  lastCorrection: MathCorrection | null;
}

/* ==================== VERBAL FLUENCY SPRINT ==================== */

export type VerbalFluencyMode = 'aloud' | 'type';

export type VerbalFluencyPrompt = Readonly<{ id: string; label: string } & (
  | { kind: 'phonemic'; letter: string }
  | { kind: 'semantic' }
)>;

export interface VerbalFluencySubmission {
  word: string;
  atMs: number;
  duplicate: boolean;
  invalidLetter: boolean;
}

export interface VerbalFluencyState {
  promptIndex: number;
  prompt: VerbalFluencyPrompt;
  mode: VerbalFluencyMode;
  durationSec: number;
  startedAtMs: number | null;
  elapsedMs: number;
  remainingMs: number;
  finished: boolean;
  count: number;
  wordTimestampsMs: readonly number[];
  wordsPerMin: number;
  msSinceLastWord: number | null;
  submissions: readonly VerbalFluencySubmission[];
  duplicates: number;
  invalidLetter: number;
}

export type VerbalFluencyMetrics = {
  count: number;
  wordsPerMin: number;
  duplicates: number;
  invalidLetter: number;
};

/* ==================== TYPING SPRINT ==================== */

export interface TypingCharacter {
  char: string;
  correct: boolean;
  /** Streak and word status after this character, used to restore state on Backspace. */
  wordStreak: number;
  cleanWord: boolean;
}

export interface TypingState {
  passageIndex: number;
  passage: string;
  /** One entry per typed position in the current passage. Its length is the cursor index. */
  characters: readonly TypingCharacter[];
  durationSec: number;
  startedAtMs: number | null;
  elapsedMs: number;
  finished: boolean;
  correctChars: number;
  /** Scored positions across passages, excluding characters removed with Backspace. */
  totalTyped: number;
  wordStreak: number;
  /** Streak carried forward from the previous passage. */
  initialWordStreak: number;
}

export type TypingStats = {
  wpm: number;
  rawWpm: number;
  accuracy: number; // 0..1
  correctChars: number;
  totalTyped: number;
  errors: number;
  wordStreak: number;
  remainingMs: number;
};

/* ==================== CYCLIC SIGHING ENGINE ==================== */

export type BreathPhase = 'inhale-1' | 'inhale-2' | 'exhale' | 'rest';

export type CyclicSighStage = BreathPhase | 'hold';

export interface CyclicSighState {
  targetCycles: number;
  completedCycles: number;
  running: boolean;
  finished: boolean;
  /** The presentation phase groups the apex hold with the top-off inhale. */
  phase: BreathPhase;
  stage: CyclicSighStage;
  phaseLabel: string;
  /** 0..1 progress within current phase */
  phaseProgress: number;
  /** 0..1 lung expansion level for visual drafting indicator */
  expansion: number;
  elapsedMs: number;
}

/* ==================== SESSION RUNNER & PERSISTENCE ==================== */

export type SessionStage =
  | 'entry'
  | 'probe-before'
  | 'drill'
  | 'probe-after'
  | 'finish';

export interface DrillSummary {
  drillId: DrillId;
  /** Optional canonical difficulty or format tier (e.g. '3x3', '4x4', '5x5', 'brisk', 'fold'). */
  tier?: string;
  durationSec: number; // elapsed time, including pauses
  earlyExit: boolean;
  metricLabel: string;
  metrics?: Record<string, number>;
}

export interface VerbalFluencySummary extends DrillSummary {
  drillId: 'verbal-fluency';
  mode: VerbalFluencyMode;
  promptId: string;
  promptLabel: string;
  metrics: VerbalFluencyMetrics;
}

export interface TypingSummary extends DrillSummary {
  drillId: 'typing';
  metrics: TypingStats;
}

export interface SessionRecord {
  schemaVersion: 2;
  id: string;
  startedAtIso: string;
  completedAtIso: string;
  /** Optional modification timestamp set when readiness or post-save fields are edited. */
  updatedAtIso?: string;
  routineId: RoutineId | null;
  inputMethod: InputMethod;
  /** Where this session ran ('desktop' | 'mobile' | 'tui'). Optional for legacy v2 records. */
  surface?: AppSurface;
  earlyExit: boolean;
  readinessBefore: number | null; // 1..5
  readinessAfter: number | null; // 1..5
  probeBefore: ProbeSummary | null;
  probeAfter: ProbeSummary | null;
  drillSummaries: DrillSummary[];
}

export interface LicenseState {
  unlocked: boolean;
  keyMask: string | null;
  activationId: string | null;
  activatedAtIso: string | null;
  /** The full key, kept only so “Deactivate” can release this browser’s Polar activation slot. */
  key?: string | null;
}

export type AppTheme = 'dark' | 'light';
export type ThemePreference = 'system' | AppTheme;

export interface KeybindingPreferences {
  /** 9 single-character keys for Spatial grid cells (row-major: top-left to bottom-right). */
  spatialGrid: readonly [string, string, string, string, string, string, string, string, string];
  /** 2 single-character keys for Left / Right (reaction-time test and Arithmetic Estimate). */
  leftRight: readonly [string, string];
  /** 4 single-character keys for choice selection (first 3 for 3-choice drills, all 4 for Running count). */
  choices: readonly [string, string, string, string];
  /** Opt-in Vim navigation (h/j/k/l) in menus, drawers, history, and Spatial grid. */
  vimNav: boolean;
}

export interface SavedSequence {
  id: string;
  name: string;
  drills: StateShifterDrillId[];
  updatedAtIso: string;
  /** Optional tombstone timestamp so deletions propagate across synced devices. */
  deletedAtIso?: string;
}

export interface UserPreferences {
  schemaVersion: 1;
  theme: ThemePreference;
  defaultWpm: number;
  autoRamp: boolean;
  mathMode: MathMode;
  mathDifficulty: MathDifficulty;
  /** Arithmetic ramp: think then reveal the choices, or type the answer directly. */
  velocityInputMode?: 'reveal' | 'direct';
  measureBeforeAfter: boolean;
  soundEnabled: boolean;
  syncEnabled?: boolean;
  telemetryEnabled: boolean;
  telemetryFirstDay?: string | null;
  lastRoutineId: RoutineId | null;
  lastExerciseId?: DrillId | null;
  lastCustomDrills?: DrillId[];
  /** Named custom sequences preserved locally and synced when Sync is enabled. */
  savedSequences?: SavedSequence[];
  ritualDismissed?: boolean;
  customArticleText: string | null;
  /** The pasted article’s own title (a story headline or “Pasted newsletter”), when it has one. */
  customArticleTitle?: string | null;
  /** Optional custom keyboard layout and Vim navigation settings, shared across web and CLI. */
  keybindings?: KeybindingPreferences;
}

export interface DumbbellPoint {
  id: string;
  dateLabel: string;
  routineId: RoutineId | null;
  beforeMs: number;
  afterMs: number;
  beforeAccuracy: number;
  afterAccuracy: number;
  deltaMs: number; // negative = faster after warm-up
  isSample: boolean;
}

export interface RoutineEffectivenessStat {
  routineId: RoutineId;
  totalCompleted: number;
  sharperCount: number;
  measuredCount: number;
  medianDeltaMs: number | null;
}
