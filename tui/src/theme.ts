import type { AppTheme } from './core.ts';

/** Truecolor palettes lifted from app/src/ui/styles/tokens.css (Forged-Steel room). */
export interface Palette {
  name: AppTheme;
  bg: number;
  surface: number;
  surface2: number;
  line: number;
  ink: number;
  body: number;
  muted: number;
  dim: number;
  accent: number;
  /** Text on an accent fill. */
  onAccent: number;
  sand: number;
  ok: number;
  danger: number;
  good: number;
  /** Chart colours for the paired dumbbell. */
  chartBefore: number;
  chartAfter: number;
  chartLink: number;
  /** Plate: two steel tones the brushed gradient blends between, the rim and the sand grains. */
  steelLo: number;
  steelHi: number;
  rim: number;
  grain: number;
  stroop: { crimson: number; cobalt: number; sage: number; amber: number };
  nbCell: number;
  nbLine: number;
  nbLit: number;
}

export const NIGHT: Palette = {
  name: 'dark',
  bg: 0x070605,
  surface: 0x100d0b,
  surface2: 0x181411,
  line: 0x2a241f,
  ink: 0xf5e9da,
  body: 0xbfae99,
  muted: 0x9c8b78,
  dim: 0x8f7f6e,
  accent: 0xffd6aa,
  onAccent: 0x14100c,
  sand: 0xf0d4b4,
  ok: 0xe8c28e,
  danger: 0xd47a63,
  good: 0x9fcf8f,
  chartBefore: 0xbfae99,
  chartAfter: 0xf0d4b4,
  chartLink: 0x6f6152,
  steelLo: 0x15120f,
  steelHi: 0x2a2520,
  rim: 0x8c7b69,
  grain: 0xe8ccab,
  stroop: { crimson: 0xf0605a, cobalt: 0x6e9cff, sage: 0x4fc386, amber: 0xf2b33d },
  nbCell: 0x100d0b,
  nbLine: 0x3a322b,
  nbLit: 0xf5e9da,
};

export const DAYLIGHT: Palette = {
  name: 'light',
  bg: 0xffffff,
  surface: 0xf5f4f1,
  surface2: 0xeceae5,
  line: 0xdcd8d2,
  ink: 0x141210,
  body: 0x47423c,
  muted: 0x6b645c,
  dim: 0x756d64,
  accent: 0x141210,
  onAccent: 0xffffff,
  sand: 0x2b2722,
  ok: 0x47423c,
  danger: 0xb5442c,
  good: 0x2f7a3d,
  chartBefore: 0x47423c,
  chartAfter: 0x141210,
  chartLink: 0xa59d94,
  steelLo: 0xd3cfc9,
  steelHi: 0xf1efeb,
  rim: 0x6b645c,
  grain: 0x2b2722,
  stroop: { crimson: 0xc0271e, cobalt: 0x1d4ed8, sage: 0x17703f, amber: 0x935c00 },
  nbCell: 0xf5f4f1,
  nbLine: 0xb9b3ab,
  nbLit: 0x141210,
};

export function paletteFor(theme: AppTheme): Palette {
  return theme === 'light' ? DAYLIGHT : NIGHT;
}

/** COLORFGBG ("15;0" = light text on dark) is the only portable hint a terminal gives. */
export function systemPrefersDark(env: Record<string, string | undefined> = process.env): boolean {
  const bg = env.COLORFGBG?.split(';').at(-1);
  if (bg === undefined || bg === '') return true;
  const n = Number(bg);
  return !(n === 7 || n === 15);
}
