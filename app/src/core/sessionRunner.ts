import { DRILLS, isActiveDrillId, isCustomDrillPlan, ROUTINES } from './catalog';
import { matchesProbeInputMethod } from './probe';
import type {
  AppSurface, DrillId, DrillSummary, InputMethod, ProbeSummary, RoutineDefinition, RoutineId, RunPlan, SessionRecord, StateShifterDrillId,
} from './types';

export type Stage =
  | { kind: 'probe-before' }
  | { kind: 'drill'; drillId: StateShifterDrillId }
  | { kind: 'probe-after' }
  | { kind: 'finish' };

export interface Run {
  id: string;
  routineId: RoutineId | null;
  plannedDrills: StateShifterDrillId[];
  measure: boolean;
  stages: Stage[];
  index: number;
  startedAtIso: string;
  startedAtMs: number;
  readinessBefore: number | null;
  readinessAfter: number | null;
  probeBefore: ProbeSummary | null;
  probeAfter: ProbeSummary | null;
  drillSummaries: DrillSummary[];
  earlyExit: boolean;
}

export interface SessionRunnerDependencies {
  nowIso: () => string;
  nextId: () => string;
}

export function getRoutine(id: RoutineId): RoutineDefinition {
  return ROUTINES.find((routine) => routine.id === id) ?? ROUTINES[0];
}

export function buildStages(routine: RoutineDefinition, measure: boolean): Stage[] {
  return buildDrillStages(availableRoutineDrills(routine), measure);
}

function availableRoutineDrills(routine: RoutineDefinition): StateShifterDrillId[] {
  return routine.steps.filter(isActiveDrillId);
}

function buildDrillStages(plan: readonly StateShifterDrillId[], measure: boolean): Stage[] {
  const drills = plan.map((drillId): Stage => ({ kind: 'drill', drillId }));
  return measure
    ? [{ kind: 'probe-before' }, ...drills, { kind: 'probe-after' }, { kind: 'finish' }]
    : [...drills, { kind: 'finish' }];
}

export function describeRunPlan(routineId: RoutineId | null, drills: readonly DrillId[]): string {
  if (routineId !== null) return getRoutine(routineId).name;
  const names: string[] = [];
  for (let i = 0; i < drills.length;) {
    const id = drills[i];
    let end = i + 1;
    while (end < drills.length && drills[end] === id) end++;
    names.push(DRILLS[id].name + (end - i > 1 ? ` ×${end - i}` : ''));
    i = end;
  }
  return names.join(' -> ') || 'Custom sequence';
}

export function stageLabel(stage: Stage): string {
  switch (stage.kind) {
    case 'probe-before':
      return 'Before reaction time';
    case 'probe-after':
      return 'After reaction time';
    case 'finish':
      return 'Finish';
    case 'drill':
      return DRILLS[stage.drillId].name;
  }
}

function resolvePlan(plan: RunPlan) {
  let routineId: RoutineId | null = null;
  let plannedDrills: StateShifterDrillId[];
  if (typeof plan === 'string') {
    const routine = ROUTINES.find(({ id }) => id === plan);
    if (!routine) throw new TypeError('Unknown routine.');
    routineId = routine.id;
    plannedDrills = availableRoutineDrills(routine);
  } else {
    if (!isCustomDrillPlan(plan)) throw new TypeError('Choose a non-empty sequence of available exercises.');
    plannedDrills = [...plan];
  }
  return { routineId, plannedDrills };
}

export function appendPlanToRun(run: Run, plan: RunPlan): Run {
  const added = resolvePlan(plan);
  const attempted = run.plannedDrills.slice(0, run.drillSummaries.length);
  const plannedDrills = [...attempted, ...added.plannedDrills];
  return {
    ...run,
    routineId: null,
    plannedDrills,
    stages: buildDrillStages(plannedDrills, run.measure),
    index: attempted.length + (run.measure ? 1 : 0),
  };
}

export function tooShortForMeasure(run: Run): boolean {
  return run.drillSummaries.every(s => s.earlyExit)
    && run.drillSummaries.reduce((sum, s) => sum + s.durationSec, 0) < 15;
}

export function startAfterProbe(run: Run): Run {
  if (!run.measure || run.probeAfter !== null || currentStage(run).kind !== 'finish') return run;
  return { ...run, index: run.stages.length - 2 };
}

export function createRun(
  plan: RunPlan,
  measure: boolean,
  { nowIso, nextId }: SessionRunnerDependencies,
  readinessBefore: number | null = null,
): Run {
  const { routineId, plannedDrills } = resolvePlan(plan);
  const startedAtIso = nowIso();
  return {
    id: nextId(),
    routineId,
    plannedDrills,
    measure,
    stages: buildDrillStages(plannedDrills, measure),
    index: 0,
    startedAtIso,
    startedAtMs: Date.parse(startedAtIso),
    readinessBefore,
    readinessAfter: null,
    probeBefore: null,
    probeAfter: null,
    drillSummaries: [],
    earlyExit: false,
  };
}

export function currentStage(run: Run): Stage {
  return run.stages[run.index];
}

/** A null summary skips the check. A different input method leaves the after check open. */
export function completeProbe(run: Run, summary: ProbeSummary | null, readinessBefore = run.readinessBefore): Run {
  switch (currentStage(run).kind) {
    case 'probe-before':
      return { ...run, index: run.index + 1, probeBefore: summary, readinessBefore };
    case 'probe-after':
      if (summary && run.probeBefore && !matchesProbeInputMethod(run.probeBefore.inputMethod, summary.inputMethod)) return run;
      return { ...run, index: run.index + 1, probeAfter: summary };
    default:
      return run;
  }
}

export function completeDrill(run: Run, summary: DrillSummary): Run {
  const stage = currentStage(run);
  if (stage.kind !== 'drill' || stage.drillId !== summary.drillId) return run;
  return { ...run, earlyExit: run.earlyExit || summary.earlyExit, index: run.index + 1, drillSummaries: [...run.drillSummaries, summary] };
}

/** Save the current effort and skip any remaining drills. */
export function finishEarly(run: Run, summary: Omit<DrillSummary, 'earlyExit'>): Run {
  const next = completeDrill(run, { ...summary, earlyExit: true });
  if (next === run) return run;
  const index = next.stages.length - (next.measure ? 2 : 1);
  return { ...next, index, earlyExit: true };
}

export function toRecord(
  run: Run,
  readinessAfter: number | null,
  fallbackInput: InputMethod,
  { nowIso }: Pick<SessionRunnerDependencies, 'nowIso'>,
  surface?: AppSurface,
): SessionRecord {
  if (currentStage(run).kind !== 'finish') throw new Error('Complete the run before recording it.');
  return {
    schemaVersion: 2,
    id: run.id,
    startedAtIso: run.startedAtIso,
    completedAtIso: nowIso(),
    routineId: run.routineId,
    inputMethod: run.probeBefore?.inputMethod ?? run.probeAfter?.inputMethod ?? fallbackInput,
    ...(surface ? { surface } : {}),
    earlyExit: run.earlyExit,
    readinessBefore: run.readinessBefore,
    readinessAfter: readinessAfter ?? run.readinessAfter,
    probeBefore: run.probeBefore,
    probeAfter: run.probeAfter,
    drillSummaries: [...run.drillSummaries],
  };
}
