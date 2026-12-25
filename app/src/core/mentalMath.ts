import type { DrillSummary, MathDifficulty, MathMode, MathProblem, MathState, Rng } from './types';

export const MATH_DIFFICULTIES = [
  { id: 'easy', label: 'Warm-up', level: 1, description: 'One- and two-digit addition and subtraction, and multiplication up to 9 × 9.' },
  { id: 'standard', label: 'Standard', level: 2, description: 'Two-digit addition and subtraction, with multiplication as you progress.' },
  { id: 'hard', label: 'Sharp', level: 3, description: 'Larger sums and differences, harder multiplication, and exact division.' },
] as const satisfies readonly { id: MathDifficulty; label: string; level: number; description: string }[];

const DEFAULT_DURATION_SEC = 75;
const MAX_BUFFER_LENGTH = 4;
const defaultRng: Rng = () => Math.random();

function integerBetween(min: number, max: number, rng: Rng): number {
  return min + Math.floor(rng() * (max - min + 1));
}

type Operator = MathProblem['op'];
const ADDITION: readonly Operator[] = ['+'];
const ADD_SUBTRACT: readonly Operator[] = ['+', '-'];
const BASIC_OPERATORS: readonly Operator[] = ['+', '-', '×'];
const ALL_OPERATORS: readonly Operator[] = [...BASIC_OPERATORS, '÷'];

function operatorsFor(difficulty: MathDifficulty, level: number): readonly Operator[] {
  if (difficulty === 'hard') return ALL_OPERATORS;
  if (difficulty === 'easy' || level >= 2) return BASIC_OPERATORS;
  return level < 1 ? ADDITION : ADD_SUBTRACT;
}

export function generateMathProblem(
  id: number,
  progression: number,
  rng: Rng = defaultRng,
  difficulty: MathDifficulty = 'standard',
): MathProblem {
  const level = id === 0 ? 0 : Math.max(0, Math.min(4, Math.floor(progression)));
  const operators = operatorsFor(difficulty, level);
  const op = operators[integerBetween(0, operators.length - 1, rng)];

  let a: number;
  let b: number;
  let answer: number;
  switch (op) {
    case '+':
      if (difficulty === 'hard') {
        a = integerBetween(25, 299 + level * 175, rng);
        b = integerBetween(15, 199 + level * 125, rng);
      } else if (difficulty === 'easy') {
        a = integerBetween(2, 9 + level * 5, rng);
        b = integerBetween(1, 9 + level * 3, rng);
      } else {
        a = level === 0 ? integerBetween(2, 9, rng) : integerBetween(10, 19 + level * 15, rng);
        b = level === 0 ? integerBetween(1, 9, rng) : integerBetween(3, 9 + level * 11, rng);
      }
      answer = a + b;
      break;
    case '-':
      if (difficulty === 'hard') {
        a = integerBetween(45, 299 + level * 175, rng);
        b = integerBetween(15, Math.min(a - 1, 199 + level * 125), rng);
      } else if (difficulty === 'easy') {
        a = integerBetween(3, 9 + level * 5, rng);
        b = integerBetween(1, a - 1, rng);
      } else {
        a = integerBetween(14, 19 + level * 17, rng);
        b = integerBetween(4, Math.min(a - 1, 8 + level * 12), rng);
      }
      answer = a - b;
      break;
    case '×':
      if (difficulty === 'hard') {
        const teens = rng() < 0.5;
        a = teens ? integerBetween(11, 19, rng) : integerBetween(20, 39 + level * 15, rng);
        b = teens ? integerBetween(11, 19, rng) : integerBetween(4, 9, rng);
      } else if (difficulty === 'easy') {
        a = integerBetween(2, Math.min(9, 5 + level), rng);
        b = integerBetween(2, Math.min(9, 5 + level), rng);
      } else {
        a = integerBetween(2, 3 + level * 2, rng);
        b = integerBetween(2, 4 + level, rng);
      }
      answer = a * b;
      break;
    case '÷':
      b = integerBetween(3, 9 + level * 2, rng);
      answer = integerBetween(3, 19 + level * 5, rng);
      a = b * answer;
      break;
  }

  const carryOrBorrow = (op === '+' && a % 10 + b % 10 >= 10)
    || (op === '-' && a % 10 < b % 10);
  const offsets = carryOrBorrow ? [-10, 10] : op === '×' ? [-a, a, -b, b] : [-1, 1, -2, 2];
  const plausible = [...new Set(offsets.map((offset) => answer + offset))].filter((value) => value > 0);
  const first = plausible[integerBetween(0, plausible.length - 1, rng)];
  const close = [-2, -1, 1, 2].map((offset) => answer + offset).filter((value) => value > 0 && value !== first);
  const choices: MathProblem['choices'] = [answer, first, close[integerBetween(0, close.length - 1, rng)]];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = integerBetween(0, i, rng);
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }

  return {
    id,
    a,
    b,
    op,
    answer,
    display: `${a} ${op} ${b}`,
    choices,
    correctChoiceIndex: choices.indexOf(answer) as MathProblem['correctChoiceIndex'],
  };
}

export function createMathState(
  mode: MathMode = 'solve-reveal',
  durationSec = DEFAULT_DURATION_SEC,
  rng: Rng = defaultRng,
  difficulty: MathDifficulty = 'standard',
): MathState {
  const duration = Number.isFinite(durationSec) ? Math.max(0, durationSec) : DEFAULT_DURATION_SEC;
  return {
    mode,
    difficulty,
    durationSec: duration,
    elapsedMs: 0,
    running: duration > 0,
    finished: duration === 0,
    problem: generateMathProblem(0, 0, rng, difficulty),
    revealed: false,
    typedBuffer: '',
    streak: 0,
    bestStreak: 0,
    correctCount: 0,
    attemptCount: 0,
    velocityTarget: 0,
    lastCorrection: null,
  };
}

export function setMathDifficulty(state: MathState, difficulty: MathDifficulty, rng: Rng = defaultRng): MathState {
  if (state.finished || state.difficulty === difficulty) return state;
  return {
    ...state,
    difficulty,
    problem: generateMathProblem(state.problem.id, Math.floor(state.correctCount / 3), rng, difficulty),
    revealed: false,
    typedBuffer: '',
  };
}

export function switchMathMode(state: MathState, mode?: MathMode): MathState {
  const nextMode = mode ?? (state.mode === 'solve-reveal' ? 'exact' : 'solve-reveal');
  if (state.finished || state.mode === nextMode) return state;
  return { ...state, mode: nextMode, revealed: false, typedBuffer: '' };
}

export function revealMathChoices(state: MathState): MathState {
  if (!state.running || state.finished || state.mode !== 'solve-reveal' || state.revealed) return state;
  return { ...state, revealed: true };
}

function scoreAnswer(state: MathState, given: number, rng: Rng): MathState {
  const { problem } = state;
  const wasCorrect = given === problem.answer;
  const streak = wasCorrect ? state.streak + 1 : 0;
  const correctCount = state.correctCount + Number(wasCorrect);
  return {
    ...state,
    problem: generateMathProblem(problem.id + 1, Math.floor(correctCount / 3), rng, state.difficulty),
    revealed: false,
    typedBuffer: '',
    attemptCount: state.attemptCount + 1,
    correctCount,
    streak,
    bestStreak: Math.max(state.bestStreak, streak),
    velocityTarget: wasCorrect ? state.velocityTarget + (1 - state.velocityTarget) * 0.18 : state.velocityTarget / 2,
    lastCorrection: { display: problem.display, expected: problem.answer, given, wasCorrect },
  };
}

export function submitMathChoice(state: MathState, choiceIndex: number, rng: Rng = defaultRng): MathState {
  if (!state.running || state.finished || state.mode !== 'solve-reveal' || !state.revealed) return state;
  if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex >= state.problem.choices.length) return state;
  return scoreAnswer(state, state.problem.choices[choiceIndex], rng);
}

export function pushMathDigit(state: MathState, digit: string | number): MathState {
  if (!state.running || state.finished || state.mode !== 'exact' || state.typedBuffer.length >= MAX_BUFFER_LENGTH) return state;
  const text = String(digit);
  return /^[0-9]$/.test(text) ? { ...state, typedBuffer: state.typedBuffer + text } : state;
}

export function backspaceMathDigit(state: MathState): MathState {
  if (!state.running || state.finished || state.mode !== 'exact' || !state.typedBuffer) return state;
  return { ...state, typedBuffer: state.typedBuffer.slice(0, -1) };
}

export function clearMathBuffer(state: MathState): MathState {
  if (!state.running || state.finished || state.mode !== 'exact' || !state.typedBuffer) return state;
  return { ...state, typedBuffer: '' };
}

export function submitMathExact(state: MathState, rng: Rng = defaultRng): MathState {
  if (!state.running || state.finished || state.mode !== 'exact' || !state.typedBuffer) return state;
  return scoreAnswer(state, Number(state.typedBuffer), rng);
}

export function finishMath(state: MathState): MathState {
  return state.finished ? state : { ...state, running: false, finished: true };
}

export function tickMath(state: MathState, deltaMs: number): MathState {
  if (!state.running || state.finished || !Number.isFinite(deltaMs) || deltaMs <= 0) return state;
  const endMs = state.durationSec * 1_000;
  const elapsedMs = Math.min(endMs, state.elapsedMs + deltaMs);
  const next = { ...state, elapsedMs };
  return elapsedMs === endMs ? finishMath(next) : next;
}

export function summarizeMath(state: MathState, elapsedSec: number, earlyExit: boolean): DrillSummary {
  const { correctCount, attemptCount, bestStreak, difficulty } = state;
  const tier = MATH_DIFFICULTIES.find(({ id }) => id === difficulty) ?? MATH_DIFFICULTIES[1];
  const tierLabel = tier.id === 'standard' ? '' : ` · ${tier.label}`;
  return {
    drillId: 'mental-math',
    durationSec: Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : state.elapsedMs / 1_000,
    earlyExit,
    metricLabel: `${correctCount}/${attemptCount} correct · best streak ${bestStreak}${tierLabel}`,
    metrics: { solved: correctCount, accuracy: attemptCount ? correctCount / attemptCount : 0, bestStreak, difficultyLevel: tier.level },
  };
}
