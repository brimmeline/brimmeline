import { matchesProbeInputMethod, percentile } from './probe';
import { describeRunPlan } from './sessionRunner';
import type {
  AppSurface, DrillId, DrillSummary, DumbbellPoint, InputMethod, RoutineEffectivenessStat, RoutineId, SessionRecord,
} from './types';

const SURFACE_ORDER: readonly AppSurface[] = ['desktop', 'mobile', 'tui'];

const TIER_LABELS: Record<string, string> = {
  '3x3': '3×3',
  '4x4': '4×4',
  '5x5': '5×5',
  steady: 'Steady',
  brisk: 'Brisk',
  fast: 'Fast',
  'steady-cards': 'Steady · Cards',
  'brisk-cards': 'Brisk · Cards',
  'fast-cards': 'Fast · Cards',
  energize: 'Energize',
  settle: 'Settle',
};

const TIER_RANK: Record<string, number> = {
  '3x3': 1, '4x4': 2, '5x5': 3,
  steady: 10, brisk: 11, fast: 12,
  'steady-cards': 20, 'brisk-cards': 21, 'fast-cards': 22,
  energize: 40, settle: 41,
};

/** Resolve where a session ran. Legacy v2 records without `surface` infer mobile from touch, desktop from keyboard. */
export function resolveSessionSurface(session: Pick<SessionRecord, 'surface' | 'inputMethod'>): AppSurface {
  if (session.surface) return session.surface;
  return session.inputMethod === 'touch' ? 'mobile' : 'desktop';
}

/** Resolve canonical difficulty/format tier for a drill summary, including legacy metric fallbacks. */
export function resolveDrillTier(summary: Pick<DrillSummary, 'drillId' | 'tier' | 'metrics'>): string | null {
  if (summary.tier) return summary.tier;
  const { drillId, metrics } = summary;
  if (drillId === 'spatial-grid' && metrics?.gridSize && [3, 4, 5].includes(metrics.gridSize)) {
    return `${metrics.gridSize}x${metrics.gridSize}`;
  }
  if (drillId === 'running-count' && (metrics?.paceRank || metrics?.skinCards)) {
    const pace = metrics.paceRank === 3 ? 'fast' : metrics.paceRank === 2 ? 'brisk' : 'steady';
    return metrics.skinCards ? `${pace}-cards` : pace;
  }
  return null;
}

export function formatTierLabel(tier: string): string {
  return TIER_LABELS[tier] ?? tier;
}

export function formatSurfaceLabel(surface: AppSurface): string {
  return surface === 'tui' ? 'TUI' : surface === 'mobile' ? 'Mobile' : 'Desktop';
}

export function formatSurfaceShort(surface: AppSurface): string {
  return surface === 'tui' ? 'tui' : surface === 'mobile' ? 'mob' : 'web';
}

export function availableSurfaces(sessions: readonly SessionRecord[]): AppSurface[] {
  const seen = new Set(sessions.map(resolveSessionSurface));
  return SURFACE_ORDER.filter((s) => seen.has(s));
}

export function filterSessionsBySurface(sessions: readonly SessionRecord[], surface: AppSurface | 'all'): SessionRecord[] {
  if (surface === 'all') return [...sessions];
  return sessions.filter((session) => resolveSessionSurface(session) === surface);
}

export function roundedDeltaMs(beforeMs: number, afterMs: number): number {
  return Math.round(afterMs) - Math.round(beforeMs);
}

const sampleSessions: [string, number, number, number, number][] = [
  ['24 Nov', 468, 441, 11 / 12, 1],
  ['26 Nov', 455, 455, 11 / 12, 11 / 12],
  ['28 Nov', 446, 429, 11 / 12, 1],
  ['01 Dec', 431, 447, 1, 11 / 12],
  ['03 Dec', 437, 418, 11 / 12, 1],
];

export const SAMPLE_DUMBBELL_POINTS: DumbbellPoint[] = sampleSessions.map(
  ([dateLabel, beforeMs, afterMs, beforeAccuracy, afterAccuracy], index) => ({
    id: `sample-${index + 1}`,
    dateLabel,
    routineId: 'find-words',
    beforeMs,
    afterMs,
    beforeAccuracy,
    afterAccuracy,
    deltaMs: roundedDeltaMs(beforeMs, afterMs),
    isSample: true,
  }),
);

const dateLabel = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });

export type MeasuredPair = Pick<SessionRecord, 'probeBefore' | 'probeAfter'> & Partial<Pick<SessionRecord, 'inputMethod'>>;

type MeasuredValues = Pick<DumbbellPoint, 'beforeMs' | 'afterMs' | 'beforeAccuracy' | 'afterAccuracy' | 'deltaMs'>;

export type MeasuredPairResult =
  | ({ eligible: true } & MeasuredValues)
  | {
    eligible: false;
    reason: 'missing' | 'insufficient' | 'input-method-mismatch';
    beforeMs: number | null;
    afterMs: number | null;
    beforeAccuracy: number | null;
    afterAccuracy: number | null;
    deltaMs: null;
  };

export function evaluateMeasuredPair({ probeBefore: before, probeAfter: after, inputMethod }: MeasuredPair): MeasuredPairResult {
  const beforeMs = before?.medianMs ?? null;
  const afterMs = after?.medianMs ?? null;
  const unavailable = {
    eligible: false as const,
    beforeMs,
    afterMs,
    beforeAccuracy: before?.accuracy ?? null,
    afterAccuracy: after?.accuracy ?? null,
    deltaMs: null,
  };
  if (!before || !after) return { ...unavailable, reason: 'missing' };
  const expectedMethod = inputMethod ?? before.inputMethod;
  if (!matchesProbeInputMethod(expectedMethod, before.inputMethod) || !matchesProbeInputMethod(expectedMethod, after.inputMethod)) {
    return { ...unavailable, reason: 'input-method-mismatch' };
  }
  if (before.insufficient || after.insufficient || !(before.validCorrect >= 4 && after.validCorrect >= 4)
    || beforeMs === null || afterMs === null
    || !Number.isFinite(beforeMs) || !Number.isFinite(afterMs)) {
    return { ...unavailable, reason: 'insufficient' };
  }
  return {
    eligible: true,
    beforeMs,
    afterMs,
    beforeAccuracy: before.accuracy,
    afterAccuracy: after.accuracy,
    deltaMs: roundedDeltaMs(beforeMs, afterMs),
  };
}

function measuredPoint(session: SessionRecord): DumbbellPoint | null {
  const result = evaluateMeasuredPair(session);
  if (!result.eligible) return null;
  const { beforeMs, afterMs, beforeAccuracy, afterAccuracy, deltaMs } = result;

  return {
    id: session.id,
    dateLabel: Number.isFinite(Date.parse(session.completedAtIso))
      ? dateLabel.format(new Date(session.completedAtIso))
      : session.completedAtIso,
    routineId: session.routineId,
    beforeMs,
    afterMs,
    beforeAccuracy,
    afterAccuracy,
    deltaMs,
    isSample: false,
  };
}

export function buildDumbbellSeries(sessions: SessionRecord[]): DumbbellPoint[] {
  const ordered = [...sessions].sort((a, b) => Date.parse(a.completedAtIso) - Date.parse(b.completedAtIso));
  const points = ordered.map(measuredPoint).filter((point) => point !== null);
  return points.length > 0 ? points : SAMPLE_DUMBBELL_POINTS.map((point) => ({ ...point }));
}

export function computeRoutineStats(sessions: SessionRecord[], routineId: RoutineId): RoutineEffectivenessStat {
  const completed = sessions.filter((session) => session.routineId === routineId);
  const sharperCount = completed.filter(({ readinessBefore, readinessAfter }) => (
    readinessBefore !== null && readinessAfter !== null && readinessAfter > readinessBefore
  )).length;
  const deltas = completed.map(evaluateMeasuredPair).flatMap((pair) => pair.eligible ? [pair.deltaMs] : [])
    .sort((first, second) => first - second);
  const middle = Math.floor(deltas.length / 2);
  const medianDeltaMs = deltas.length
    ? (deltas[Math.floor((deltas.length - 1) / 2)] + deltas[middle]) / 2
    : null;

  return { routineId, totalCompleted: completed.length, sharperCount, measuredCount: deltas.length, medianDeltaMs };
}

export const exerciseScores = {
  'mental-math': { metric: 'solved', label: 'Problems solved', unit: 'problems' },
  typing: { metric: 'wpm', label: 'Typing speed', unit: 'WPM' },
  'verbal-fluency': { metric: 'count', label: 'Words produced', unit: 'words' },
  'n-back': { metric: 'accuracy', label: 'Match accuracy', unit: '%' },
  stroop: { metric: 'solved', label: 'Correct responses', unit: 'trials' },
  'trail-making': { metric: 'elapsedSec', label: 'Completion time', unit: 's' },
  'velocity-rush': { metric: 'solved', label: 'Solved', unit: 'items' },
  'quick-connections': { metric: 'solved', label: 'Links solved', unit: 'links' },
  'babble-burst': { metric: 'uniqueCount', label: 'Unique entries', unit: 'entries' },
  'running-count': { metric: 'probesCorrect', label: 'Exact stops', unit: 'stops' },
  'spatial-grid': { metric: 'cellsCleared', label: 'Squares placed', unit: 'squares' },
  'impromptu-brief': { metric: 'beatsHit', label: 'Correct answers', unit: 'correct' },
} as const;

export type ScorableDrillId = keyof typeof exerciseScores;

export interface ExercisePerformance {
  drillId: ScorableDrillId;
  tier?: string | null;
  surface?: AppSurface | 'all';
  label: string;
  unit: (typeof exerciseScores)[ScorableDrillId]['unit'] | 'ms' | 'levels';
  higherIsBetter: boolean;
  runs: number;
  latestValue: number | null;
  trailingMedian: number | null;
  bestValue: number | null;
  /** Best score before the latest scored occurrence. */
  priorBestValue: number | null;
  /** Oldest to newest, like the drill occurrences within each session. */
  recentValues: number[];
}

function primaryScore(summary: DrillSummary, drillId: ScorableDrillId): number | null {
  if (summary.drillId !== drillId || summary.earlyExit) return null;
  const { metric, unit } = exerciseScores[drillId];
  const { metrics } = summary;
  const fallback = drillId === 'spatial-grid' ? metrics?.peakSpan
    : drillId === 'running-count' ? metrics?.peakLevel ?? metrics?.peakRung : undefined;
  const score = metrics?.[metric] ?? fallback;
  if (score === undefined || !Number.isFinite(score) || score < 0 || (unit === '%' && score > 1)) return null;
  return unit === '%' ? score * 100 : score;
}

export function usualScoreForDrill(
  sessions: readonly SessionRecord[],
  drillId: DrillId,
  options?: { tier?: string | null; surface?: AppSurface | 'all' },
): number | null {
  if (!Object.hasOwn(exerciseScores, drillId)) return null;
  const tier = options?.tier ?? null;
  const surface = options?.surface ?? 'all';
  const values: number[] = [];
  const unique = new Map(sessions.map((session) => [session.id, session]));
  for (const session of unique.values()) {
    if (surface !== 'all' && session.surface !== surface) continue;
    // A session contributes its latest scored occurrence of the drill (matching tier when specified).
    for (let i = session.drillSummaries.length - 1; i >= 0; i--) {
      const summary = session.drillSummaries[i];
      if (tier && summary.tier !== tier) continue;
      const value = primaryScore(summary, drillId as ScorableDrillId);
      if (value === null) continue;
      values.push(value);
      break;
    }
  }
  return values.length >= 3 ? percentile(values.sort((a, b) => a - b), 0.5) : null;
}

export function comparisonTag(value: number, bestValue: number | null, higherIsBetter: boolean): 'Personal best' | 'Matched best' | null {
  if (bestValue === null) return null;
  if (value === bestValue) return 'Matched best';
  const improved = higherIsBetter ? value > bestValue : value < bestValue;
  return improved ? 'Personal best' : null;
}

export function computeExercisePerformance(
  sessions: readonly SessionRecord[],
  drillId: DrillId,
  options?: { tier?: string | null; surface?: AppSurface | 'all' },
): ExercisePerformance | null {
  if (!Object.hasOwn(exerciseScores, drillId)) return null;
  const scorableId = drillId as ScorableDrillId;
  const { label, unit } = exerciseScores[scorableId];
  const higherIsBetter = scorableId !== 'trail-making';
  const surfaceFilter = options?.surface ?? 'all';
  const tierFilter = options?.tier;
  const unique = new Map(sessions.map((session) => [session.id, session]));
  const ordered = [...unique.values()]
    .filter((session) => surfaceFilter === 'all' || resolveSessionSurface(session) === surfaceFilter)
    .sort((a, b) => Date.parse(a.completedAtIso) - Date.parse(b.completedAtIso));
  const values: number[] = [];
  let bestValue: number | null = null;
  let priorBestValue: number | null = null;
  for (const { drillSummaries } of ordered) {
    for (const summary of drillSummaries) {
      if (tierFilter !== undefined && resolveDrillTier(summary) !== tierFilter) continue;
      const value = primaryScore(summary, scorableId);
      if (value === null) continue;
      values.push(value);
      priorBestValue = bestValue;
      const chooseBest = higherIsBetter ? Math.max : Math.min;
      bestValue = bestValue === null ? value : chooseBest(bestValue, value);
    }
  }

  // Compare against prior runs once they can supply a baseline of their own.
  const baseline = values.slice(0, values.length > 3 ? -1 : values.length).sort((a, b) => a - b);
  return {
    drillId: scorableId,
    ...(tierFilter !== undefined ? { tier: tierFilter } : {}),
    ...(options?.surface !== undefined ? { surface: surfaceFilter } : {}),
    label,
    unit,
    higherIsBetter,
    runs: values.length,
    latestValue: values.at(-1) ?? null,
    trailingMedian: baseline.length >= 3 ? percentile(baseline, 0.5) : null,
    bestValue,
    priorBestValue,
    recentValues: values.slice(-10),
  };
}

/** Played tier series for one drill (within a surface scope), ordered naturally and never pooling difficulties. */
export function computeExerciseTierPerformances(
  sessions: readonly SessionRecord[],
  drillId: DrillId,
  surface: AppSurface | 'all' = 'all',
): ExercisePerformance[] {
  if (!Object.hasOwn(exerciseScores, drillId)) return [];
  const scorableId = drillId as ScorableDrillId;
  const scoped = filterSessionsBySurface(sessions, surface);
  const tiers = new Set<string | null>();
  for (const session of scoped) {
    for (const summary of session.drillSummaries) {
      if (primaryScore(summary, scorableId) === null) continue;
      tiers.add(resolveDrillTier(summary));
    }
  }
  const sorted = [...tiers].sort((a, b) => {
    if (a === null) return 1;
    if (b === null) return -1;
    const ra = TIER_RANK[a] ?? 99;
    const rb = TIER_RANK[b] ?? 99;
    return ra !== rb ? ra - rb : a.localeCompare(b);
  });
  return sorted
    .map((tier) => computeExercisePerformance(scoped, drillId, { tier, surface }))
    .filter((perf): perf is ExercisePerformance => perf !== null && perf.runs > 0);
}

export interface DrillEffort {
  drillId: DrillId;
  count: number;
  elapsedSec: number;
}

/** Summarize attempted occurrences in first-occurrence order, including partial drills in history. */
export function summarizeDrillEffort(summaries: readonly DrillSummary[]): DrillEffort[] {
  const byDrill = new Map<DrillId, DrillEffort>();
  for (const { drillId, durationSec } of summaries) {
    const effort = byDrill.get(drillId) ?? { drillId, count: 0, elapsedSec: 0 };
    effort.count++;
    effort.elapsedSec += durationSec;
    byDrill.set(drillId, effort);
  }
  return [...byDrill.values()];
}

export interface DrillStats {
  /** A single DrillId or an ordered sequence of DrillIds joined with `>`. */
  key: string;
  drillIds: DrillId[];
  label: string;
  inputMethod: InputMethod;
  stage: 'collecting' | 'early' | 'ready';
  n: number;
  medianDeltaMs: number | null;
  q25DeltaMs: number | null;
  q75DeltaMs: number | null;
  medianBeforeAccuracy: number | null;
  medianAfterAccuracy: number | null;
  accuracyDropped: boolean;
  /** Actual occurrences and elapsed time across the n eligible sessions. */
  drillEffort: DrillEffort[];
  totalElapsedSec: number;
}

export interface DrillComparison {
  inputMethod: InputMethod;
  groups: DrillStats[];
  summary: string;
}

interface DrillGroup {
  key: string;
  drillIds: DrillId[];
  inputMethod: InputMethod;
  pairs: MeasuredValues[];
  summaries: DrillSummary[];
}

const FIRST_SUMMARY_N = 3;
const COMPARISON_N = 5;

function pairValues(pairs: readonly MeasuredValues[], field: keyof MeasuredValues): number[] {
  return pairs.map((pair) => pair[field]).sort((first, second) => first - second);
}

export function computeDrillStats(sessions: readonly SessionRecord[]): DrillStats[] {
  const groups = new Map<string, DrillGroup>();
  // Match storage's upsert behavior: the last record for each ID wins.
  const unique = new Map(sessions.map((session) => [session.id, session]));
  for (const session of unique.values()) {
    const { drillSummaries, inputMethod } = session;
    if (session.earlyExit || drillSummaries.length === 0 || drillSummaries.some((step) => step.earlyExit)) continue;

    const drillIds = drillSummaries.map(({ drillId }) => drillId);
    const key = drillIds.join('>');
    const groupKey = `${inputMethod}:${key}`;
    const group = groups.get(groupKey) ?? { key, drillIds, inputMethod, pairs: [], summaries: [] };
    groups.set(groupKey, group);

    const pair = evaluateMeasuredPair(session);
    if (pair.eligible) {
      group.pairs.push(pair);
      for (const summary of drillSummaries) group.summaries.push(summary);
    }
  }

  return [...groups.values()].map(({ key, drillIds, inputMethod, pairs, summaries }) => {
    const n = pairs.length;
    const stage = n >= COMPARISON_N ? 'ready' : n >= FIRST_SUMMARY_N ? 'early' : 'collecting';
    const deltas = pairValues(pairs, 'deltaMs');
    const medianBeforeAccuracy = n ? percentile(pairValues(pairs, 'beforeAccuracy'), 0.5) : null;
    const medianAfterAccuracy = n ? percentile(pairValues(pairs, 'afterAccuracy'), 0.5) : null;
    const drillEffort = summarizeDrillEffort(summaries);
    return {
      key,
      drillIds,
      label: describeRunPlan(null, drillIds),
      inputMethod,
      n,
      stage,
      medianDeltaMs: n ? percentile(deltas, 0.5) : null,
      q25DeltaMs: n ? percentile(deltas, 0.25) : null,
      q75DeltaMs: n ? percentile(deltas, 0.75) : null,
      medianBeforeAccuracy,
      medianAfterAccuracy,
      accuracyDropped: medianBeforeAccuracy !== null && medianAfterAccuracy !== null
        && medianAfterAccuracy < medianBeforeAccuracy,
      drillEffort,
      totalElapsedSec: drillEffort.reduce((sum, effort) => sum + effort.elapsedSec, 0),
    };
  });
}

export function computeDrillInsights(sessions: readonly SessionRecord[]): {
  stats: DrillStats[];
  comparisons: DrillComparison[];
} {
  const stats = computeDrillStats(sessions);
  const comparisons: DrillComparison[] = [];
  const methods: InputMethod[] = ['keyboard', 'touch'];
  for (const inputMethod of methods) {
    const groups = stats.filter((group) => group.inputMethod === inputMethod && group.stage === 'ready');
    if (groups.length < 2) continue;
    const lowerAccuracy = groups.filter((group) => group.accuracyDropped).map((group) => group.label);
    const accuracyNote = lowerAccuracy.length
      ? ` Median accuracy in the after reaction-time test was lower for ${lowerAccuracy.join(', ')}.`
      : '';
    comparisons.push({
      inputMethod,
      groups,
      summary: 'These are emerging patterns in your before-and-after reaction time. A negative change means faster responses. '
        + 'Practice, elapsed duration and your choice of exercise can all affect the results.' + accuracyNote,
    });
  }
  return { stats, comparisons };
}
