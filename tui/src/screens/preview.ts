/**
 * Interactive Side-by-Side Live Preview Studio (`brimmeline --preview`).
 *
 * Lets you audition all three open taste calls — plus the four glyph shaders
 * and both Breath pacer designs — live in your terminal with real PlateSim
 * physics, synchronized animation, and instant Night/Daylight switching.
 */
import { CHLADNI_MODES } from '../../../app/src/core/chladniModes.ts';
import { BOLD, type Canvas, DIM, textWidth, truncate, wrap } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import { PlateSim } from '../braillePlate.ts';
import { ACTIVE_DRILL_IDS, DRILLS } from '../core.ts';
import { isChar, navigationKey, type Key } from '../input.ts';
import {
  type BreathVisualState,
  buildCompactReceiptLines,
  drawBreathBanks,
  drawDotMatrixText,
  drawPlateCrop,
  drawStyledPlate,
  drawUpgradedDumbbell,
  LADDER_ROMAN,
  ladderPresetForCount,
  PLATE_STYLE_LABELS,
  PLATE_STYLES,
  sealForDrill,
  seedForSequence,
} from '../plateGlyphs.ts';
import { clock, footer, type Hint, keycap, secondsLabel } from '../ui.ts';

const TABS = [
  '1 Launcher',
  '2 Receipt',
  '3 Finish',
  '4 Shaders',
  '5 Breath',
] as const;

const SAMPLE_RESULTS = [
  { id: 'velocity-rush' as const, label: '01  Arithmetic', metric: '32 solved · 94%' },
  { id: 'quick-connections' as const, label: '02  Association', metric: '17 links · 4 streak' },
  { id: 'spatial-grid' as const, label: '03  Rotation', metric: '9/10 clean · 4×4' },
  { id: 'ignition' as const, label: '04  Breath', metric: 'Settle · complete' },
  { id: 'babble-burst' as const, label: '06  Fluency', metric: '41 words · 82 div' },
] as const;

const SAMPLE_DUMBBELL = [
  { label: 'Mon 28', beforeMs: 328, afterMs: 301 },
  { label: 'Tue 29', beforeMs: 313, afterMs: 313 },
  { label: 'Today', beforeMs: 312, afterMs: 291 },
] as const;

const BREATH_MODES = ['settle', 'energize', 'press'] as const;

export class PreviewScreen implements Screen {
  private readonly app: App;
  private tab = 0;
  private selectedExercise = 1; // Association
  private compactVariant: 0 | 1 | 2 = 0; // Narrow-pane fallback toggle
  private wordmarkCase: 'caps' | 'lower' = 'caps';
  private includeMetrics = false;
  private completedCount = 3;
  private routineKind: 'energizing' | 'calming' = 'energizing';
  private breathModeIdx = 0;
  private breathCarry = false;
  private shaderGridMode = false;
  private shaderHideChrome = false;
  private readonly startedAt = performance.now();
  private lastPlateClock: number | null = null;

  // Dedicated sims so each preview tab settles accurately and independently.
  private readonly cropSim = new PlateSim({ seed: 0x5eed });
  private readonly finishLadderSim = new PlateSim({ seed: 0x1a2b });
  private readonly finishRuleSim = new PlateSim({ seed: 0x1a2b });
  private readonly quadSim = new PlateSim({ seed: 0x4242, count: 6_000 });

  constructor(app: App) {
    this.app = app;
    this.cropSim.setPreset(0); // Locked to (2,1) crossing
    this.quadSim.setPreset(2); // (4,2) shows off full-screen curves & crossings vividly
    this.syncFinishSims();
  }

  private syncFinishSims(): void {
    const drills = SAMPLE_RESULTS.slice(0, this.completedCount).map((r) => r.id);
    const seed = seedForSequence(drills);
    const ladderPreset = ladderPresetForCount(this.completedCount);
    this.finishLadderSim.mode = { kind: 'scatter' };
    if (ladderPreset !== null) this.finishLadderSim.setPreset(ladderPreset);
    else this.finishLadderSim.scatter();
    // Nudge seed determinism visually via kick when switching rungs
    void seed;

    const rulePreset = this.routineKind === 'energizing' ? 4 : 2; // (8,3) vs (4,2)
    this.finishRuleSim.setPreset(rulePreset);
  }

  private activeSims(): PlateSim[] {
    if (this.tab === 0) return [this.cropSim];
    if (this.tab === 2) return [this.finishLadderSim, this.finishRuleSim];
    if (this.tab === 3) return [this.quadSim];
    return [];
  }

  nextFrame(): number | null {
    if (this.tab === 4) return 16; // 60 fps anti-aliased Breath sand banks
    const busy = this.activeSims().some((s) => !s.settled);
    return busy ? 16 : null; // 60 fps smooth text-shader settling
  }

  key(k: Key): void {
    const nav = navigationKey(k, true);
    if (k.name === 'escape' || isChar(k, 'q')) {
      this.app.quit();
      return;
    }
    if (isChar(k, '1', '2', '3', '4', '5')) {
      this.tab = Number(k.ch) - 1;
      return;
    }
    if (nav.name === 'left' || k.name === 'backtab') {
      this.tab = (this.tab + TABS.length - 1) % TABS.length;
      return;
    }
    if (nav.name === 'right' || k.name === 'tab') {
      this.tab = (this.tab + 1) % TABS.length;
      return;
    }
    if (isChar(k, 'g')) {
      this.app.cyclePlateStyle();
      return;
    }
    if (isChar(k, 'w')) {
      this.wordmarkCase = this.wordmarkCase === 'caps' ? 'lower' : 'caps';
      return;
    }
    if (isChar(k, 'k')) {
      for (const s of this.activeSims()) s.kick();
      return;
    }

    // Tab-specific controls
    if (this.tab === 0) {
      if (nav.name === 'up') this.selectedExercise = (this.selectedExercise + ACTIVE_DRILL_IDS.length - 1) % ACTIVE_DRILL_IDS.length;
      else if (nav.name === 'down') this.selectedExercise = (this.selectedExercise + 1) % ACTIVE_DRILL_IDS.length;
      else if (isChar(k, ' ')) this.compactVariant = ((this.compactVariant + 1) % 3) as 0 | 1 | 2;
      return;
    }
    if (this.tab === 1) {
      if (isChar(k, 'm')) this.includeMetrics = !this.includeMetrics;
      else if (isChar(k, 'p')) {
        const lines = buildCompactReceiptLines({
          completedAtLabel: '31 Dec, 09:04',
          drillIds: ['velocity-rush', 'spatial-grid', 'babble-burst'],
          totalSec: 270,
          beforeMs: 312,
          afterMs: 291,
          readinessBefore: 3,
          readinessAfter: 4,
          includeMetrics: this.includeMetrics,
          wordmarkCase: this.wordmarkCase,
        });
        this.app.setExitPrint('\n' + lines.join('\n') + '\n\n');
        this.app.quit();
      }
      return;
    }
    if (this.tab === 2) {
      if (nav.name === 'up' || isChar(k, '+', '=')) {
        this.completedCount = Math.min(5, this.completedCount + 1);
        this.syncFinishSims();
      } else if (nav.name === 'down' || isChar(k, '-', '_')) {
        this.completedCount = Math.max(1, this.completedCount - 1);
        this.syncFinishSims();
      } else if (isChar(k, 'r')) {
        this.routineKind = this.routineKind === 'energizing' ? 'calming' : 'energizing';
        this.syncFinishSims();
      }
      return;
    }
    if (this.tab === 3) {
      if (isChar(k, ' ')) this.app.cyclePlateStyle();
      else if (isChar(k, 'v')) {
        this.shaderGridMode = !this.shaderGridMode;
        if (this.shaderGridMode) this.shaderHideChrome = false;
      } else if (isChar(k, 'h')) {
        this.shaderHideChrome = !this.shaderHideChrome;
        if (this.shaderHideChrome) this.shaderGridMode = false;
      } else if (isChar(k, '[')) this.quadSim.cycle(-1);
      else if (isChar(k, ']')) this.quadSim.cycle(1);
      else if (isChar(k, 'x')) this.quadSim.scatter();
      return;
    }
    if (this.tab === 4) {
      if (isChar(k, 'c')) this.breathCarry = !this.breathCarry;
      else if (isChar(k, ' ')) this.breathModeIdx = (this.breathModeIdx + 1) % BREATH_MODES.length;
    }
  }

  private advanceSims(now: number): void {
    const sims = this.activeSims();
    const dt = this.lastPlateClock === null ? 0 : now - this.lastPlateClock;
    const anyMoving = sims.some((s) => !s.settled);
    if (anyMoving) {
      for (const s of sims) {
        if (!s.settled) s.advance(dt);
      }
      this.lastPlateClock = now;
    } else {
      this.lastPlateClock = null;
    }
  }

  private brandText(): string {
    return this.wordmarkCase === 'lower' ? 'brimmeline' : 'BRIMMELINE';
  }

  render(c: Canvas, now: number): void {
    this.advanceSims(now);
    const p = this.app.palette;

    // Pure edge-to-edge full-screen shader mode when chrome is hidden on Tab 4.
    if (this.tab === 3 && this.shaderHideChrome) {
      drawStyledPlate(c, this.quadSim, 0, 0, c.width, c.height, p, this.app.plateStyle);
      return;
    }

    // Header: Preview Studio title + live global settings
    c.text(2, 0, 'BRIMMELINE PREVIEW STUDIO', { fg: p.accent, attr: BOLD });
    const statusRight = `${PLATE_STYLE_LABELS[this.app.plateStyle]}  ·  ${this.wordmarkCase === 'caps' ? 'CAPS' : 'lower'}  ·  ${p.name === 'dark' ? 'Night' : 'Daylight'}`;
    c.text(Math.max(30, c.width - 2 - textWidth(statusRight)), 0, statusRight, { fg: p.muted });

    // Tab bar on row 1
    let tx = 2;
    TABS.forEach((label, i) => {
      const active = i === this.tab;
      const pill = ` ${label} `;
      if (tx + textWidth(pill) < c.width - 2) {
        c.text(tx, 1, pill, active ? { fg: p.onAccent, bg: p.accent, attr: BOLD } : { fg: p.muted, bg: p.surface });
        tx += textWidth(pill) + 1;
      }
    });
    c.hline(0, 2, c.width, { fg: p.line });

    const tabHints: Hint[] = this.tab === 0
      ? [['1-5 / ←→', 'tabs'], ['↑↓', 'select'], ...(c.width < 124 ? [['Space', 'flip A/B/C'] as Hint] : []), ['W', 'wordmark'], ['G', 'glyphs'], ['K', 'kick'], ['T', 'theme'], ['Q', 'quit']]
      : this.tab === 1
        ? [['1-5 / ←→', 'tabs'], ['M', this.includeMetrics ? 'hide metrics' : 'show metrics'], ['W', 'wordmark'], ['G', 'glyphs'], ['P', 'test Print & Quit'], ['T', 'theme'], ['Q', 'quit']]
        : this.tab === 2
          ? [['1-5 / ←→', 'tabs'], ['↑↓ / +-', `completed (${this.completedCount})`], ['R', `routine: ${this.routineKind}`], ['W', 'wordmark'], ['G', 'glyphs'], ['K', 'kick'], ['T', 'theme'], ['Q', 'quit']]
          : this.tab === 3
            ? [['1-5 / ←→', 'tabs'], ['Space / G', `shader: ${PLATE_STYLE_LABELS[this.app.plateStyle]}`], ['[ ]', 'mode'], ['K', 'kick'], ['V', this.shaderGridMode ? 'full screen' : '2×2 grid'], ['H', 'hide chrome'], ['T', 'theme'], ['Q', 'quit']]
            : [['1-5 / ←→', 'tabs'], ['Space', `mode: ${BREATH_MODES[this.breathModeIdx]}`], ['C', this.breathCarry ? 'carry: ON (silent)' : 'carry: off'], ['T', 'theme'], ['Q', 'quit']];

    const bodyBottom = footer(c, p, tabHints);
    const bodyTop = 3;
    const bodyH = Math.max(8, bodyBottom - bodyTop);

    switch (this.tab) {
      case 0: this.renderLauncherCompare(c, bodyTop, bodyH); break;
      case 1: this.renderReceiptCompare(c, bodyTop, bodyH); break;
      case 2: this.renderFinishCompare(c, bodyTop, bodyH); break;
      case 3: this.renderQuadShaders(c, bodyTop, bodyH); break;
      case 4: this.renderBreathAndCharts(c, bodyTop, bodyH, now); break;
    }
  }

  /* ---------------------- Tab 1: 80x24 Launcher -------------------------- */

  private renderLauncherCompare(c: Canvas, top: number, h: number): void {
    const p = this.app.palette;
    const sideBySide = c.width >= 124;

    if (sideBySide) {
      const gap = 3;
      const paneW = Math.min(80, Math.floor((c.width - 4 - gap) / 2));
      const paneH = Math.min(24, h - 2);
      const startX = Math.max(2, Math.floor((c.width - (paneW * 2 + gap)) / 2));
      const startY = top + 1;

      c.text(startX, top, 'OPTION A · Claude: 8×4 Exercise Seals (changes on ↑↓)', { fg: p.accent, attr: BOLD });
      this.drawLauncherSealsFrame(c, startX, startY, paneW, paneH);

      const rx = startX + paneW + gap;
      c.text(rx, top, 'OPTION B · Astra: Magnified (2,1) Live Crossing Crop (K kicks)', { fg: p.accent, attr: BOLD });
      this.drawLauncherCropFrame(c, rx, startY, paneW, paneH);

      if (startY + paneH + 1 < top + h) {
        c.center(0, c.width, startY + paneH + 1, 'Option C (Hybrid): Magnified (2,1) crop on Launcher + 8×4 seals on Finish, History & Receipt  ·  Press W to toggle wordmark', { fg: p.muted });
      }
      return;
    }

    const paneW = Math.min(80, c.width - 4);
    const paneH = Math.min(24, h - 2);
    const startX = Math.max(2, Math.floor((c.width - paneW) / 2));
    const labels = [
      'OPTION A · Claude: 8×4 Exercise Seals (Space flips A/B/C · widen ≥124 cols for side-by-side)',
      'OPTION B · Astra: Magnified (2,1) Crossing Crop (Space flips A/B/C · K kicks)',
      'OPTION C · Hybrid: Crop on Launcher + Seals on Finish/Receipt (Space flips A/B/C)',
    ];
    c.text(startX, top, truncate(labels[this.compactVariant], paneW), { fg: p.accent, attr: BOLD });
    if (this.compactVariant === 0) this.drawLauncherSealsFrame(c, startX, top + 1, paneW, paneH);
    else this.drawLauncherCropFrame(c, startX, top + 1, paneW, paneH, this.compactVariant === 2);
  }

  private drawLauncherSealsFrame(c: Canvas, x: number, y: number, w: number, h: number): void {
    const p = this.app.palette;
    c.fill(x, y, w, h, ' ', { bg: p.surface });
    c.box(x, y, w, h, { fg: p.line, bg: p.surface });

    const ix = x + 2;
    const iw = w - 4;
    c.text(ix, y + 1, this.brandText(), { fg: p.accent, bg: p.surface, attr: BOLD });
    const rt = 'reaction time off';
    c.text(ix + iw - textWidth(rt), y + 1, rt, { fg: p.dim, bg: p.surface });

    // Tabs: weight + short underline instead of competing boxes
    c.text(ix, y + 2, 'Exercises', { fg: p.ink, bg: p.surface, attr: BOLD });
    c.text(ix + 12, y + 2, 'Routines', { fg: p.muted, bg: p.surface });
    c.hline(ix, y + 3, 9, { fg: p.accent, bg: p.surface }, '━');

    // Left list (single numbered catalog, no double numbering)
    const listW = Math.min(28, Math.floor(iw * 0.48));
    const maxRows = Math.min(ACTIVE_DRILL_IDS.length, h - 6);
    for (let i = 0; i < maxRows; i++) {
      const id = ACTIVE_DRILL_IDS[i];
      const ry = y + 4 + i;
      const sel = i === this.selectedExercise;
      const name = DRILLS[id].name.replace(/^Nº \d+:\s*/u, '');
      const cleanName = name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
      const dur = clock(DRILLS[id].targetDurationSec * 1000);
      if (sel) c.fill(ix, ry, listW, 1, ' ', { bg: p.surface2 });
      c.text(ix, ry, sel ? '▌' : ' ', { fg: p.accent, bg: sel ? p.surface2 : p.surface, attr: BOLD });
      c.text(ix + 2, ry, String(i + 1), { fg: sel ? p.accent : p.dim, bg: sel ? p.surface2 : p.surface, attr: sel ? BOLD : 0 });
      c.text(ix + 5, ry, truncate(cleanName, listW - 11), { fg: sel ? p.ink : p.body, bg: sel ? p.surface2 : p.surface, attr: sel ? BOLD : 0 });
      c.text(ix + listW - textWidth(dur), ry, dur, { fg: p.muted, bg: sel ? p.surface2 : p.surface });
    }

    // Right column: cached 8×4 Chladni seal + monograph label + description
    const rx = ix + listW + 3;
    const rw = ix + iw - rx;
    if (rw >= 18) {
      const selId = ACTIVE_DRILL_IDS[this.selectedExercise];
      const seal = sealForDrill(selId, 8, 4);
      const sy = y + 4;
      for (let r = 0; r < seal.length; r++) {
        c.text(rx, sy + r, seal[r], { fg: p.grain, bg: p.surface });
      }
      const numLabel = `Nº ${String(this.selectedExercise + 1).padStart(2, '0')}`;
      const monoName = DRILLS[selId].name.replace(/^Nº \d+:\s*/u, '');
      if (rx + 10 < ix + iw) {
        c.text(rx + 11, sy + 1, numLabel, { fg: p.dim, bg: p.surface });
        c.text(rx + 11, sy + 2, truncate(monoName, rw - 11), { fg: p.ink, bg: p.surface, attr: BOLD });
      }
      const desc = wrap(DRILLS[selId].shortDesc, rw);
      desc.slice(0, 3).forEach((line, idx) => {
        if (sy + 5 + idx < y + h - 2) c.text(rx, sy + 5 + idx, line, { fg: p.muted, bg: p.surface });
      });
    }

    // Minimal footer inside card (one filled primary keycap only)
    const fy = y + h - 2;
    const end = keycap(c, ix, fy, '↵ Start', p, true);
    c.text(end + 2, fy, '→ routines   ? keys', { fg: p.muted, bg: p.surface });
  }

  private drawLauncherCropFrame(c: Canvas, x: number, y: number, w: number, h: number, hybridNote = false): void {
    const p = this.app.palette;
    c.fill(x, y, w, h, ' ', { bg: p.bg });
    c.box(x, y, w, h, { fg: p.line, bg: p.bg });

    const ix = x + 2;
    const iw = w - 4;
    c.text(ix, y + 1, this.brandText(), { fg: p.accent, bg: p.bg, attr: BOLD });
    const rightTag = `(2,1)   Z plate`;
    c.text(ix + iw - textWidth(rightTag), y + 1, rightTag, { fg: p.dim, bg: p.bg });

    // 3-row live magnified crossing crop of the real (2,1) PlateSim
    drawPlateCrop(c, this.cropSim, ix, y + 2, iw, 3, p, this.app.plateStyle);

    // Tabs
    c.text(ix, y + 6, 'Exercises', { fg: p.ink, bg: p.bg, attr: BOLD });
    c.text(ix + 12, y + 6, 'Routines', { fg: p.muted, bg: p.bg });
    const rt = 'B  check off';
    c.text(ix + iw - textWidth(rt), y + 6, rt, { fg: p.dim, bg: p.bg });

    const maxRows = Math.min(ACTIVE_DRILL_IDS.length, h - 11);
    for (let i = 0; i < maxRows; i++) {
      const id = ACTIVE_DRILL_IDS[i];
      const ry = y + 8 + i;
      const sel = i === this.selectedExercise;
      const name = DRILLS[id].name.replace(/^Nº \d+:\s*/u, '');
      const cleanName = name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
      const dur = clock(DRILLS[id].targetDurationSec * 1000);
      if (sel) c.fill(ix, ry, iw, 1, ' ', { bg: p.surface2 });
      c.text(ix, ry, sel ? '›' : ' ', { fg: p.accent, bg: sel ? p.surface2 : p.bg, attr: BOLD });
      c.text(ix + 2, ry, String(i + 1).padStart(2, '0'), { fg: sel ? p.accent : p.dim, bg: sel ? p.surface2 : p.bg });
      c.text(ix + 6, ry, truncate(cleanName, iw - 14), { fg: sel ? p.ink : p.body, bg: sel ? p.surface2 : p.bg, attr: sel ? BOLD : 0 });
      c.text(ix + iw - textWidth(dur), ry, dur, { fg: p.muted, bg: sel ? p.surface2 : p.bg });
    }

    const descY = y + h - 4;
    if (descY > y + 8 + maxRows - 1) {
      const selId = ACTIVE_DRILL_IDS[this.selectedExercise];
      const desc = hybridNote
        ? `${DRILLS[selId].shortDesc} (8×4 seals appear on Finish & Receipt)`
        : DRILLS[selId].shortDesc;
      c.text(ix, descY, truncate(desc, iw), { fg: p.muted, bg: p.bg });
    }

    const fy = y + h - 2;
    const end = keycap(c, ix, fy, 'Enter', p, true);
    c.text(end + 1, fy, 'start   A queue   Y history   ? keys', { fg: p.muted, bg: p.bg });
  }

  /* ---------------------- Tab 2: Scrollback Receipt ---------------------- */

  private renderReceiptCompare(c: Canvas, top: number, h: number): void {
    const p = this.app.palette;
    const sideBySide = c.width >= 104;
    const colW = sideBySide ? Math.floor((c.width - 7) / 2) : c.width - 4;
    const lx = 2;
    const rx = lx + colW + 3;

    // Left: Auto-on-quit compact receipt in terminal scrollback
    c.text(lx, top, 'OPTION A · Auto-on-quit Scrollback Stamp (with off switch)', { fg: p.accent, attr: BOLD });
    c.box(lx, top + 1, colW, Math.min(18, h - 2), { fg: p.line });
    c.text(lx + 2, top + 3, '~/work/project $ brimmeline', { fg: p.muted });

    const receiptLines = buildCompactReceiptLines({
      completedAtLabel: '31 Dec, 09:04',
      drillIds: ['velocity-rush', 'spatial-grid', 'babble-burst'],
      totalSec: 270,
      beforeMs: 312,
      afterMs: 291,
      readinessBefore: 3,
      readinessAfter: 4,
      includeMetrics: this.includeMetrics,
      wordmarkCase: this.wordmarkCase,
    });
    receiptLines.forEach((line, idx) => {
      const y = top + 5 + idx;
      // Highlight seal vs text cleanly
      const sealPart = line.slice(0, 12);
      const textPart = line.slice(12);
      c.text(lx + 2, y, sealPart, { fg: p.grain });
      c.text(lx + 14, y, truncate(textPart, colW - 16), { fg: idx === 0 ? p.ink : idx === 3 ? p.accent : p.muted, attr: idx === 0 ? BOLD : 0 });
    });
    c.text(lx + 2, top + 10, '~/work/project $ █', { fg: p.muted });

    const noteA = this.includeMetrics
      ? 'Metrics ON (M toggles): includes reaction delta + readiness.'
      : 'Privacy-clean default (M toggles): no scores/ratings in scrollback.';
    wrap(noteA, colW - 4).forEach((line, idx) => {
      c.text(lx + 2, top + 12 + idx, line, { fg: p.body });
    });
    c.text(lx + 2, top + 15, 'Press P right now to test printing this stamp on exit.', { fg: p.accent });

    // Right: Explicit "Print & quit" + `brimmeline --last`
    if (sideBySide) {
      c.text(rx, top, 'OPTION B · Explicit [P] Print & Quit + `brimmeline --last`', { fg: p.accent, attr: BOLD });
      c.box(rx, top + 1, colW, Math.min(h - 2, 22), { fg: p.line });
      c.text(rx + 2, top + 2, 'Finish footer stays screen-share clean on ordinary Q:', { fg: p.muted });
      let kx = keycap(c, rx + 2, top + 3, 'Enter', p, true);
      kx = c.text(kx + 1, top + 3, 'launcher   ', { fg: p.muted });
      kx = keycap(c, kx, top + 3, 'P', p, false);
      kx = c.text(kx + 1, top + 3, 'print & quit   ', { fg: p.muted });
      kx = keycap(c, kx, top + 3, 'Q', p, false);
      c.text(kx + 1, top + 3, 'quiet quit', { fg: p.muted });

      c.hline(rx + 2, top + 5, colW - 4, { fg: p.line });
      c.text(rx + 2, top + 6, `$ brimmeline --last --style ${this.app.plateStyle}`, { fg: p.dim });

      // Mini preview of the large keepsake print
      const plateH = Math.min(11, Math.max(6, h - 13));
      const plateW = Math.min(colW - 6, 36);
      const px = rx + Math.floor((colW - plateW) / 2);
      const miniSim = new PlateSim({ seed: seedForSequence(['velocity-rush', 'spatial-grid', 'babble-burst']) });
      miniSim.setPreset(2);
      miniSim.settleNow();
      c.center(rx, colW, top + 7, this.brandText(), { fg: p.accent, attr: BOLD });
      drawStyledPlate(c, miniSim, px, top + 8, plateW, plateH, p, this.app.plateStyle);
      const capY = top + 8 + plateH;
      if (capY + 1 < top + Math.min(h - 2, 22)) {
        c.center(rx, colW, capY, '31 DEC 2026 · PLATE III (4,2) · 3 EXERCISES', { fg: p.muted });
      }
    }
  }

  /* ---------------------- Tab 3: Finish & Wordmark ----------------------- */

  private renderFinishCompare(c: Canvas, top: number, h: number): void {
    const p = this.app.palette;
    const sideBySide = c.width >= 112;
    const colW = sideBySide ? Math.floor((c.width - 7) / 2) : c.width - 4;
    const lx = 2;
    const rx = lx + colW + 3;
    const boxH = Math.min(22, h - 1);

    const ladderPreset = ladderPresetForCount(this.completedCount) ?? 0;
    const [ln, lm] = CHLADNI_MODES[ladderPreset];
    const [rn, rm] = CHLADNI_MODES[this.routineKind === 'energizing' ? 4 : 2];

    // Left: 5-Rung Completion Ladder
    c.text(lx, top, truncate(`OPTION A · Completion Ladder (${this.completedCount} done → Plate ${LADDER_ROMAN[ladderPreset]} (${ln},${lm}))`, colW), { fg: p.accent, attr: BOLD });
    c.text(lx, top + 1, truncate('Scales complexity with exercises completed: 1→(2,1) · 3→(4,2) · 5→(8,3)', colW), { fg: p.dim });
    this.drawFinishMock(c, lx, top + 2, colW, Math.max(12, boxH - 1), this.finishLadderSim, `Plate ${LADDER_ROMAN[ladderPreset]} (${ln},${lm})`);

    // Right: Routine-type rule (DESIGN.md)
    if (sideBySide) {
      c.text(rx, top, truncate(`OPTION B · Routine-Type Rule (${this.routineKind} → always (${rn},${rm}))`, colW), { fg: p.accent, attr: BOLD });
      c.text(rx, top + 1, truncate('Ignores count: energizing routines always end (8,3), calming always (4,2)', colW), { fg: p.dim });
      this.drawFinishMock(c, rx, top + 2, colW, Math.max(12, boxH - 1), this.finishRuleSim, `${this.routineKind} · (${rn},${rm})`);
    }
  }

  private drawFinishMock(c: Canvas, x: number, y: number, w: number, h: number, sim: PlateSim, caption: string): void {
    const p = this.app.palette;
    c.box(x, y, w, h, { fg: p.line });
    c.text(x + 2, y + 1, this.brandText(), { fg: p.accent, attr: BOLD });
    const planLabel = `${this.routineKind === 'energizing' ? 'Wake-up' : 'Settle down'} / ${this.completedCount} completed`;
    c.text(x + w - 2 - textWidth(planLabel), y + 1, planLabel, { fg: p.muted });

    const plateW = Math.max(20, Math.floor((w - 6) * 0.48));
    const plateH = Math.max(8, Math.min(13, h - 7));
    drawStyledPlate(c, sim, x + 2, y + 3, plateW, plateH, p, this.app.plateStyle);
    c.center(x + 2, plateW, y + 3 + plateH, caption, { fg: p.dim });

    // Right side of finish card: clean typographic headline + aligned result rows
    const rx = x + plateW + 4;
    const rw = x + w - 2 - rx;
    if (rw >= 18) {
      c.text(rx, y + 3, '291 ms', { fg: p.ink, attr: BOLD });
      c.text(rx + 8, y + 3, '−21 ms faster', { fg: p.good, attr: BOLD });

      let ry = y + 5;
      for (const item of SAMPLE_RESULTS.slice(0, this.completedCount)) {
        if (ry + 1 >= y + h - 3) break;
        c.text(rx, ry, truncate(item.label, rw), { fg: p.ink, attr: BOLD });
        c.text(rx + 4, ry + 1, truncate(item.metric, rw - 4), { fg: p.muted });
        ry += 2;
      }
    }

    // Bottom readiness prompt
    const fy = y + h - 2;
    c.text(x + 2, fy, 'How ready now?', { fg: p.body });
    const end = keycap(c, x + 18, fy, '1–5', p, true);
    c.text(end + 1, fy, 'rate & save   Enter save', { fg: p.muted });
  }

  /* ---------------------- Tab 4: Full-Screen / 2x2 Shaders --------------- */

  private renderQuadShaders(c: Canvas, top: number, h: number): void {
    const p = this.app.palette;
    const modeLabel = this.quadSim.describe();

    if (!this.shaderGridMode) {
      // Full-screen single shader view so glyphs have maximum resolution.
      const style = this.app.plateStyle;
      let sx = 2;
      for (const st of PLATE_STYLES) {
        const active = st === style;
        const tag = ` ${PLATE_STYLE_LABELS[st]} `;
        if (sx + textWidth(tag) < c.width - 20) {
          c.text(sx, top, tag, active ? { fg: p.onAccent, bg: p.accent, attr: BOLD } : { fg: p.muted, bg: p.surface });
          sx += textWidth(tag) + 1;
        }
      }
      c.text(Math.max(sx + 1, c.width - 2 - textWidth(modeLabel)), top, modeLabel, { fg: p.dim });
      // Font dot-size ruler so you can inspect how your terminal renders intermediate circle glyphs
      const ruler = 'Font dot ruler:  .  ·  ∙  ∘  ◦  •  ⦁  ⊙  ○  ◉  ●   |   ⠄  ⠒  ⠖  ⠶  ⠿  ⣿';
      c.text(2, top + 1, truncate(ruler, c.width - 4), { fg: p.muted });
      drawStyledPlate(c, this.quadSim, 2, top + 2, c.width - 4, Math.max(6, h - 2), p, style);
      return;
    }

    const colW = Math.floor((c.width - 6) / 2);
    const rowH = Math.floor((h - 1) / 2);
    const compactLabel = this.quadSim.describeCompact();

    PLATE_STYLES.forEach((style, idx) => {
      const gx = 2 + (idx % 2) * (colW + 2);
      const gy = top + Math.floor(idx / 2) * (rowH + 1);
      const active = style === this.app.plateStyle;
      c.box(gx, gy, colW, rowH, { fg: active ? p.accent : p.line });
      const title = ` ${PLATE_STYLE_LABELS[style]} ${active ? '· active ' : ''}`;
      c.text(gx + 2, gy, title, { fg: active ? p.accent : p.ink, attr: BOLD });
      c.text(gx + colW - 2 - textWidth(compactLabel), gy, compactLabel, { fg: p.dim });
      drawStyledPlate(c, this.quadSim, gx + 2, gy + 1, colW - 4, Math.max(4, rowH - 2), p, style);
    });
  }

  /* ---------------------- Tab 5: Breath & Charts ------------------------- */

  private renderBreathAndCharts(c: Canvas, top: number, h: number, now: number): void {
    const p = this.app.palette;
    const elapsedSec = (now - this.startedAt) / 1000;
    const mode = BREATH_MODES[this.breathModeIdx];

    // Smooth looping breath cycle so both pacers stay in lockstep
    let bState: BreathVisualState;
    let cue = '';
    if (mode === 'settle') {
      const t = elapsedSec % 9.0;
      if (t < 2.6) {
        bState = { level: (t / 2.6) * 0.78, stage: 'inhale', guided: !this.breathCarry };
        cue = 'Inhale smoothly through nose';
      } else if (t < 3.6) {
        bState = { level: 0.78 + ((t - 2.6) / 1.0) * 0.22, stage: 'inhale-2', guided: !this.breathCarry };
        cue = 'One more small sniff at the top';
      } else if (t < 8.2) {
        bState = { level: Math.max(0, 1 - (t - 3.6) / 4.6), stage: 'release', guided: !this.breathCarry };
        cue = 'Long, quiet exhale';
      } else {
        bState = { level: 0, stage: 'rest', guided: !this.breathCarry };
        cue = 'Natural pause';
      }
    } else if (mode === 'energize') {
      const t = elapsedSec % 2.2;
      if (t < 0.9) {
        bState = { level: t / 0.9, stage: 'inhale', guided: !this.breathCarry };
        cue = 'Brisk nasal inhale';
      } else {
        bState = { level: Math.max(0, 1 - (t - 0.9) / 1.3), stage: 'release', guided: !this.breathCarry };
        cue = 'Let it out gently';
      }
    } else {
      const t = elapsedSec % 5.0;
      if (t < 3.5) {
        bState = { level: Math.min(1, t / 1.2), stage: 'squeeze', guided: !this.breathCarry };
        cue = 'Press palms together · keep breathing';
      } else {
        bState = { level: Math.max(0, 1 - (t - 3.5) / 1.5), stage: 'let-go', guided: !this.breathCarry };
        cue = 'Release hands';
      }
    }
    if (this.breathCarry) cue = 'Keep the rhythm (guide faded — total silence)';

    // Full-width 60 FPS sub-cell anti-aliased Mirrored Sand Banks hero
    const breathH = Math.min(8, Math.max(6, Math.floor(h * 0.32)));
    c.box(2, top, c.width - 4, breathH, { fg: p.line });
    c.text(4, top, ' 60 FPS MIRRORED SAND BANKS (.·• sub-cell gliding, no giant jump) ', { fg: p.accent, attr: BOLD });
    c.center(3, c.width - 6, top + 2, cue, { fg: p.ink, attr: BOLD });
    drawBreathBanks(c, Math.floor(c.width / 2), top + Math.floor(breathH / 2) + 1, bState, p, Math.min(64, c.width - 10));

    // Bottom section: Square-Grid Dot-Matrix Numerals (full corners, 1:1 pitch) + Connected Braille + Plain
    const lowerY = top + breathH + 1;
    const lowerH = top + h - lowerY;
    if (lowerH >= 7) {
      const colW = Math.floor((c.width - 8) / 3);
      if (c.width >= 96 && lowerH >= 13) {
        c.text(2, lowerY, 'A · 1:1 SQUARE ● MATRIX (with · grid)', { fg: p.accent, attr: BOLD });
        const endA = drawDotMatrixText(c, 2, lowerY + 1, '291', p, 'matrix', p.ink);
        c.text(2 + endA + 2, lowerY + 5, 'ms', { fg: p.muted });

        const x2 = 2 + colW + 2;
        c.text(x2, lowerY, 'B · 1:1 SQUARE ● CLEAN (full corners)', { fg: p.accent, attr: BOLD });
        const endB = drawDotMatrixText(c, x2, lowerY + 1, '291', p, 'clean', p.grain);
        c.text(x2 + endB + 2, lowerY + 5, 'ms', { fg: p.muted });

        const x3 = x2 + colW + 2;
        c.text(x3, lowerY, 'C · CONNECTED BRAILLE / PLAIN', { fg: p.accent, attr: BOLD });
        const endC = drawDotMatrixText(c, x3, lowerY + 1, '291', p, 'braille', p.ink);
        c.text(x3 + endC + 2, lowerY + 3, 'ms', { fg: p.muted });
        c.text(x3, lowerY + 5, 'or plain bold:  291 ms  −21 ms', { fg: p.body, attr: BOLD });

        drawUpgradedDumbbell(c, { x: 2, y: lowerY + 7, w: Math.min(72, c.width - 4), h: lowerH - 7 }, SAMPLE_DUMBBELL, p);
      } else {
        c.text(2, lowerY, 'A · 1:1 SQUARE ● MATRIX', { fg: p.accent, attr: BOLD });
        drawDotMatrixText(c, 2, lowerY + 1, '291', p, 'matrix', p.ink);
        const x2 = Math.min(28, Math.floor(c.width / 2));
        c.text(x2, lowerY, 'B · BRAILLE / PLAIN', { fg: p.accent, attr: BOLD });
        drawDotMatrixText(c, x2, lowerY + 1, '291', p, 'braille', p.ink);
        c.text(x2, lowerY + 5, '291 ms  −21 ms', { fg: p.ink, attr: BOLD });
      }
    }
  }
}
