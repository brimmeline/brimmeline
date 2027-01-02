import { randomUUID } from 'node:crypto';
import { KeyboardSettings } from './keyboard.ts';
import { BOLD, Canvas, textWidth, truncate, wrap } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import {
  ACTIVE_DRILL_IDS, activeSavedSequences, DRILLS, isActiveDrillId, markSequenceDeleted, MAX_SAVED_SEQUENCES,
  MAX_SEQUENCE_NAME_LEN, resolveKeybindings, ROUTINES, type DrillId, type SavedSequence, type StateShifterDrillId,
} from '../core.ts';
import { isPrintable, navigationKey, type Key } from '../input.ts';
import { line, lineEdit, type Line } from '../lineEdit.ts';
import { DRILL_SEAL_MODES, PLATE_STYLE_LABELS, PLATE_STYLES } from '../plateGlyphs.ts';
import { booktabsMidrule, clock, exerciseSequence, folioBounds, folioFooter, type Hint, phiOffset } from '../ui.ts';
import { shellHeader } from './history.ts';

type Tab = 'exercises' | 'routines';

/** Rest this long on an exercise before the plate retunes to its mode. */
const RETUNE_REST_MS = 120;

export class LauncherScreen implements Screen {
  private readonly app: App;
  private tab: Tab = 'exercises';
  private exerciseIndex: number;
  private routineIndex: number;
  private readonly sequence: StateShifterDrillId[];
  private settings?: KeyboardSettings;
  private naming: Line | null = null;
  get textInput(): boolean { return !!this.settings?.editing || this.naming !== null; }
  private showKeys = false;
  private showPlate = false;
  private notice: { text: string; until: number } | null = null;
  /** When the plate retunes to the selected exercise; null while the plate belongs to the user. */
  private retuneAt: number | null = null;

  constructor(app: App) {
    this.app = app;
    this.sequence = (app.prefs.lastCustomDrills ?? []).filter(isActiveDrillId);
    const lastExercise = app.prefs.lastExerciseId;
    this.exerciseIndex = ACTIVE_DRILL_IDS.indexOf(isActiveDrillId(lastExercise) ? lastExercise : 'babble-burst');
    this.routineIndex = Math.max(0, ROUTINES.findIndex(({ id }) => id === app.prefs.lastRoutineId));
  }

  private get savedSequences(): readonly SavedSequence[] {
    return activeSavedSequences(this.app.prefs.savedSequences);
  }

  nextFrame(now: number): number | null {
    // render() settles anything already due, so only future deadlines may arm a timer.
    const due = [this.notice?.until, this.retuneAt].filter((at): at is number => at != null && at > now);
    return due.length ? Math.min(...due) - now : null;
  }

  /** A deliberate list move: retune once the selection rests. */
  private moveTo(index: number, now: number): void {
    const before = this.selected;
    this.selected = index;
    if (this.tab === 'exercises' && this.selected !== before) this.retuneAt = now + RETUNE_REST_MS;
  }

  /** Glide the live grains to the selected exercise's mode, never scattering them. */
  private retunePlate(): void {
    this.retuneAt = null;
    const { plate } = this.app;
    const [n, m] = DRILL_SEAL_MODES[ACTIVE_DRILL_IDS[this.exerciseIndex]];
    if (plate.mode.kind === 'mode' && plate.mode.n === n && plate.mode.m === m) return;
    plate.setPair(n, m);
  }

  private flash(text: string, now: number): void {
    this.notice = { text, until: now + 2_400 };
  }

  private get selected(): number {
    return this.tab === 'routines' ? this.routineIndex : this.exerciseIndex;
  }

  private set selected(index: number) {
    const size = this.tab === 'routines' ? ROUTINES.length + this.savedSequences.length : ACTIVE_DRILL_IDS.length;
    const next = Math.max(0, Math.min(size - 1, index));
    if (this.tab === 'routines') this.routineIndex = next;
    else this.exerciseIndex = next;
  }

  private saveCurrentSequence(name: string, now: number): void {
    const trimmed = name.trim().replace(/\s+/g, ' ').slice(0, MAX_SEQUENCE_NAME_LEN);
    if (!trimmed || this.sequence.length === 0) return;
    const allStored = this.app.prefs.savedSequences ?? [];
    const existing = activeSavedSequences(allStored);
    const match = existing.find((s) => s.name.toLowerCase() === trimmed.toLowerCase());
    if (!match && existing.length >= MAX_SAVED_SEQUENCES) {
      this.flash(`Up to ${MAX_SAVED_SEQUENCES} saved sequences`, now);
      return;
    }
    const entry: SavedSequence = {
      id: match?.id ?? `seq-${randomUUID().slice(0, 8)}`,
      name: trimmed,
      drills: [...this.sequence],
      updatedAtIso: new Date().toISOString(),
    };
    const next = [entry, ...allStored.filter((s) => s.id !== entry.id)];
    this.app.savePrefs({ savedSequences: next });
    this.app.syncIfEnabled();
    this.flash(this.app.prefs.syncEnabled
      ? `Saved "${trimmed}" · in Routines tab (→) · sync on`
      : `Saved "${trimmed}" · in Routines tab (→)`, now);
  }

  key(k: Key, now: number): void {
    if (this.settings) {
      if (!this.settings.editing && k.name === 'escape') this.settings = undefined;
      else this.settings.key(this.app, k);
      return;
    }
    if (this.naming) {
      if (k.name === 'escape') {
        this.naming = null;
        return;
      }
      if (k.name === 'enter') {
        const text = this.naming.chars.join('').trim();
        this.naming = null;
        if (text) this.saveCurrentSequence(text, now);
        return;
      }
      if (isPrintable(k) && this.naming.chars.length >= MAX_SEQUENCE_NAME_LEN) return;
      lineEdit(this.naming, k);
      return;
    }
    k = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav);
    const app = this.app;
    const ch = k.name === 'char' && !k.ctrl && !k.alt ? k.ch.toLowerCase() : '';
    if (ch === '?') {
      this.showPlate = false;
      this.showKeys = !this.showKeys;
      return;
    }
    if (this.showKeys) {
      if (ch === 'c') this.settings = new KeyboardSettings();
      else if (ch === 'p') app.toggleReceiptOnQuit();
      else if (k.name === 'escape') this.showKeys = false;
      return;
    }
    if (this.showPlate) {
      this.retuneAt = null;
      if (k.name === 'escape' || ch === 'p') {
        this.showPlate = false;
        return;
      }
      if (k.name === 'left') { app.plate.stepN(-1); return; }
      if (k.name === 'right') { app.plate.stepN(1); return; }
      if (k.name === 'up') { app.plate.stepM(1); return; }
      if (k.name === 'down') { app.plate.stepM(-1); return; }
      if (k.name === 'home') { app.plate.setPreset(0); return; }
      if (k.name === 'end') { app.plate.setPreset(4); return; }
      if (k.name === 'enter' || ch === ' ' || ch === 'k') { app.plate.kick(); return; }
      if (/^[0-4]$/u.test(ch)) { app.plate.setPreset(Number(ch)); return; }
      switch (ch) {
        case 'g': app.cyclePlateStyle(); return;
        case '[': app.plate.cycle(-1); return;
        case ']': app.plate.cycle(1); return;
        case 'x': case 's': app.plate.scatter(); return;
        case 'z': this.showPlate = false; app.openZen(); return;
        default: return;
      }
    }
    // Plate keys take ownership of the plate until the next deliberate list move.
    if (ch && 'k[]xzpg'.includes(ch)) this.retuneAt = null;
    if (k.name === 'left' || k.name === 'right') {
      this.tab = this.tab === 'exercises' ? 'routines' : 'exercises';
      this.retuneAt = null;
    } else if (k.name === 'up' || k.name === 'backtab') this.moveTo(this.selected - 1, now);
    else if (k.name === 'down' || k.name === 'tab') this.moveTo(this.selected + 1, now);
    else if (k.name === 'home') this.moveTo(0, now);
    else if (k.name === 'end') this.moveTo(Infinity, now);
    else if (k.name === 'enter' || ch === ' ') this.startSelection();
    else if (k.name === 'backspace' || k.name === 'delete') {
      if (this.tab === 'routines' && this.routineIndex >= ROUTINES.length) {
        const target = this.savedSequences[this.routineIndex - ROUTINES.length];
        if (target) {
          const next = markSequenceDeleted(app.prefs.savedSequences, target.id);
          app.savePrefs({ savedSequences: next });
          app.syncIfEnabled();
          const activeCount = activeSavedSequences(next).length;
          this.selected = Math.min(this.routineIndex, ROUTINES.length + activeCount - 1);
          this.flash(`Removed saved sequence "${target.name}"`, now);
        }
        return;
      }
      const removed = this.sequence.pop();
      if (removed) {
        app.savePrefs({ lastCustomDrills: [...this.sequence] });
        this.flash(`Removed ${DRILLS[removed].name}`, now);
      }
    } else if (k.name === 'escape' || ch === 'q') app.quit();
    else if (/^[1-9]$/u.test(ch)) {
      const index = Number(ch) - 1;
      if (this.tab === 'routines' && index >= ROUTINES.length) return;
      this.selected = index;
      this.startSelection();
    } else switch (ch) {
      case 'k': app.plate.kick(); break;
      case 'a': case '+': case '=': {
        if (this.tab === 'routines') {
          this.tab = 'exercises';
          break;
        }
        if (this.sequence.length >= 12) {
          this.flash('Sequences hold up to 12 exercises', now);
          break;
        }
        const id = ACTIVE_DRILL_IDS[this.exerciseIndex];
        this.sequence.push(id);
        app.savePrefs({ lastCustomDrills: [...this.sequence] });
        this.flash(`Added ${DRILLS[id].name}`, now);
        break;
      }
      case 's':
        if (this.sequence.length > 0) this.naming = line();
        else this.flash('Add exercises with A before saving a sequence', now);
        break;
      case 'r':
        this.retuneAt = null;
        if (this.sequence.length) app.startRun([...this.sequence]);
        break;
      case 'b':
        app.savePrefs({ measureBeforeAfter: !app.prefs.measureBeforeAfter });
        this.flash(app.prefs.measureBeforeAfter ? 'Before/after reaction time on' : 'Before/after reaction time off', now);
        break;
      case 'p':
        this.showPlate = true;
        break;
      case 'u': app.openSync(); break;
      case 'y': app.openHistory(); break;
      case 'z': app.openZen(); break;
      case 'g': app.cyclePlateStyle(); this.flash(`Shader · ${PLATE_STYLE_LABELS[app.plateStyle]}`, now); break;
      case '[': app.plate.cycle(-1); break;
      case ']': app.plate.cycle(1); break;
      case 'x': app.plate.scatter(); break;
      default:
    }
  }

  private startSelection(): void {
    this.retuneAt = null;
    if (this.tab === 'routines') {
      if (this.routineIndex < ROUTINES.length) {
        this.app.startRun(ROUTINES[this.routineIndex].id);
      } else {
        const saved = this.savedSequences[this.routineIndex - ROUTINES.length];
        if (saved) this.app.startRun([...saved.drills]);
      }
    } else {
      this.app.startRun([ACTIVE_DRILL_IDS[this.exerciseIndex]]);
    }
  }

  /** Quiet typographic footer. Returns the blank breathing row above it. */
  private renderFooter(c: Canvas, x: number, w: number): number {
    const p = this.app.palette;
    if (this.showKeys) {
      const receipt = this.app.tuiPrefs.receiptOnQuit ? 'on' : 'off';
      return folioFooter(c, p, x, w, [
        ['C', 'Customize keys'], ['P', `Receipt (${receipt})`], ['? / Esc', 'close'],
      ]);
    }
    if (this.showPlate) {
      return folioFooter(c, p, x, w, w >= 72
        ? [['G', 'shader'], ['0–4', 'presets'], ['←→', 'n'], ['↑↓', 'm'], ['K', 'kick'], ['X', 'scatter'], ['Z', 'full screen'], ['Esc', 'back']]
        : [['G', 'shader'], ['0–4', 'preset'], ['Z', 'full screen'], ['Esc', 'back']]);
    }
    if (this.naming) return folioFooter(c, p, x, w, [['Enter', 'save sequence'], ['Esc', 'cancel']]);
    return folioFooter(c, p, x, w, w >= 84
      ? [
          ['↵', 'start'], ['←→', 'tabs'], ['A', 'queue'], ['B', 'reaction'], ['Y', 'history'],
          ['P', 'plate'], ['U', 'sync'], ['?', 'keys'],
        ]
      : [['↵', 'start'], ['←→', 'tabs'], ['B', 'rt'], ['Y', 'history'], ['P', 'plate'], ['?', 'keys']]);
  }

  /** Keyboard settings keep their own layout, one row lower, beneath the running header. */
  private renderSettings(c: Canvas, settings: KeyboardSettings): void {
    const p = this.app.palette;
    const body = new Canvas(c.width, c.height - 1, p.bg, p.ink);
    const { x, w } = folioBounds(c.width);
    settings.render(this.app, body, x);
    const at = c.width * (1 + phiOffset(c.height, 20));
    for (let i = 0; at + i < c.chars.length; i++) {
      c.chars[at + i] = body.chars[i];
      c.fg[at + i] = body.fg[i];
      c.bg[at + i] = body.bg[i];
      c.attr[at + i] = body.attr[i];
    }
    shellHeader(c, p, x, w, this.app.version, 'Keyboard');
  }

  /** Render one clean Swiss `booktabs` key group: uppercase label, ─ midrule, aligned key/desc rows. */
  private drawKeyGroup(
    c: Canvas, x: number, y: number, w: number, title: string, rows: readonly Hint[], keyW: number,
  ): number {
    const p = this.app.palette;
    c.text(x, y, title, { fg: p.dim, attr: BOLD });
    booktabsMidrule(c, x, y + 1, w, p);
    let cy = y + 2;
    for (const [key, label] of rows) {
      c.text(x, cy, key, { fg: p.ink, attr: BOLD });
      c.text(x + keyW, cy, truncate(label, Math.max(4, w - keyW)), { fg: p.body });
      cy++;
    }
    return cy;
  }

  private renderKeyGuide(c: Canvas): void {
    const p = this.app.palette;
    const { x, w } = folioBounds(c.width);
    const { vimNav } = resolveKeybindings(this.app.prefs);
    shellHeader(c, p, x, w, this.app.version, 'Keys');
    const bottom = this.renderFooter(c, x, w);
    const kick = vimNav ? '⇧K' : 'K';

    const practice: Hint[] = [
      ['1–9', 'start exercise'],
      ['1–6', 'start routine'],
      ['Enter / Space', 'start selected'],
      ['A', 'add to sequence'],
      ['R', 'run sequence'],
      ['S', 'save sequence'],
      ['⌫', 'remove last / saved'],
    ];
    const views: Hint[] = [
      ['B', 'reaction time'],
      ['Y', 'history'],
      ['U', 'sync & license'],
      ['T', 'Night / Daylight'],
      ['C', 'keyboard settings'],
      ['Q / Esc', 'quit'],
    ];
    const plate: Hint[] = [
      ['P', 'plate controls menu'],
      ['G', 'cycle shader'],
      ['[  ]', 'cycle mode'],
      [kick, 'kick sand'],
      ['X', 'scatter sand'],
      ['Z', 'plate only'],
    ];
    const readline: Hint[] = [
      ['Ctrl+A / E', 'line start / end'],
      ['Ctrl+B / F', 'back / forward'],
      ['Alt+B / F', 'word back / fwd'],
      ['Ctrl+U / K', 'erase left / right'],
      ['Ctrl+W', 'erase word'],
    ];

    const compact = w < 68 || bottom - 3 < 19;
    const gap = compact ? 2 : 4;
    const colW = Math.floor((w - gap) / 2);
    const rightX = x + colW + gap;
    const keyW = compact ? 11 : 15;
    const nav = vimNav ? '←→/↑↓ · h/j/k/l' : '←→/↑↓';

    if (compact) {
      // Tight 60×20 fit: compact 2-column booktabs layout with zero clipping.
      const top = 3;
      c.text(x, top, 'LAUNCHER KEYS', { fg: p.dim, attr: BOLD });
      c.text(x, top + 1, truncate(`Navigate  ${nav} · Ctrl+P/N/B/F/A/E`, w), { fg: p.body });
      const row1Y = top + 3;
      const pCompact: Hint[] = [
        ['1–9 / 1–6', 'start item'],
        ['Enter/Spc', 'start'],
        ['A / R / S', 'queue/run/save'],
        ['⌫ / Q', 'remove / quit'],
      ];
      const vCompact: Hint[] = [
        ['Y', 'history'],
        ['U', 'sync & license'],
        ['B / T', 'rt / theme'],
        ['P / Z', 'plate / full'],
      ];
      const after1 = Math.max(
        this.drawKeyGroup(c, x, row1Y, colW, 'PRACTICE', pCompact, keyW),
        this.drawKeyGroup(c, rightX, row1Y, w - colW - gap, 'VIEWS', vCompact, keyW),
      );
      const row2Y = after1 + 1;
      if (row2Y + 4 <= bottom) {
        const plCompact: Hint[] = [
          ['G / [ ]', 'shader / mode'],
          [kick, 'kick · X scatter'],
        ];
        const rlCompact: Hint[] = [
          ['Ctrl+A/E', 'ends · B/F char'],
          ['Alt+B/F', 'word · ^U/K/W'],
        ];
        this.drawKeyGroup(c, x, row2Y, colW, 'PLATE', plCompact, keyW);
        this.drawKeyGroup(c, rightX, row2Y, w - colW - gap, 'READLINE', rlCompact, keyW);
      }
      return;
    }

    const blockH = 2 + 1 + (2 + practice.length) + 1 + (2 + plate.length);
    const top = 3 + phiOffset(bottom - 3, blockH);
    c.text(x, top, 'LAUNCHER KEYS', { fg: p.dim, attr: BOLD });
    c.text(x, top + 1, `Navigate  ${nav} · Ctrl+P/N/B/F/A/E`, { fg: p.body });

    const row1Y = top + 3;
    const after1 = Math.max(
      this.drawKeyGroup(c, x, row1Y, colW, 'PRACTICE & SEQUENCES', practice, keyW),
      this.drawKeyGroup(c, rightX, row1Y, w - colW - gap, 'VIEWS & APP', views, keyW),
    );
    const row2Y = after1 + 1;
    this.drawKeyGroup(c, x, row2Y, colW, 'CHLADNI PLATE', plate, keyW);
    this.drawKeyGroup(c, rightX, row2Y, w - colW - gap, 'READLINE TEXT EDITING', readline, keyW);
  }

  private renderPlateMenu(c: Canvas): void {
    const app = this.app;
    const p = app.palette;
    const { vimNav } = resolveKeybindings(app.prefs);
    const wide = c.width >= 92 && c.height >= 24;
    const strip = !wide && c.height >= 23;
    const { x, w } = folioBounds(c.width, wide ? 104 : 84);
    const panelX = wide ? x + Math.floor(w * 0.54) : x;
    const panelW = x + w - panelX;

    shellHeader(c, p, x, w, app.version,
      `Plate controls · ${app.plate.describeCompact()} · ${PLATE_STYLE_LABELS[app.plateStyle]}`);
    const bottom = this.renderFooter(c, x, w);

    const styles = app.supportsRetinaPlate ? PLATE_STYLES : PLATE_STYLES.filter((s) => s !== 'pixel');
    const controls: Hint[] = [
      ['G', 'cycle shader (saved)'],
      ['0–4', 'presets (2,1) → (8,3)'],
      ['[  ]', 'cycle presets'],
      ['← →', 'diameters n (1–8)'],
      ['↑ ↓', 'rings m (1–5)'],
      [vimNav ? '⇧K / Space' : 'K / Space', 'kick sand'],
      ['X', 'scatter sand'],
      ['Z', 'full-screen plate'],
      ['T', 'Night / Daylight'],
    ];

    const panelH = (strip ? 4 : 0) + (2 + styles.length) + 2 + (2 + 1 + controls.length);
    let y = 3 + phiOffset(bottom - 3, panelH);

    if (wide) {
      const plateW = panelX - x - 4;
      const room = bottom - 3;
      const plateH = Math.min(room, Math.max(12, Math.floor(plateW * 0.5)));
      app.drawPlate(c, x, 3 + phiOffset(room, plateH), plateW, plateH);
    } else if (strip) {
      app.drawPlateStrip(c, x, y, w, 3);
      y += 4;
    }

    // Shader selector block
    c.text(panelX, y, 'SHADER', { fg: p.dim, attr: BOLD });
    const status = app.plate.settled ? 'settled' : 'settling';
    c.text(panelX + panelW - textWidth(status), y, status, { fg: p.dim });
    booktabsMidrule(c, panelX, y + 1, panelW, p);
    y += 2;
    for (const style of styles) {
      if (y >= bottom - 3) break;
      const active = app.plateStyle === style;
      if (active) c.set(panelX, y, '▌', { fg: p.accent, attr: BOLD });
      c.text(panelX + 2, y, PLATE_STYLE_LABELS[style], { fg: active ? p.ink : p.body, attr: active ? BOLD : 0 });
      if (active) c.text(panelX + panelW - 6, y, 'active', { fg: p.accent });
      y++;
    }
    y += 1;

    // Mode & Controls block
    if (y + 3 < bottom) {
      c.text(panelX, y, 'MODE & CONTROLS', { fg: p.dim, attr: BOLD });
      booktabsMidrule(c, panelX, y + 1, panelW, p);
      y += 2;
      c.text(panelX, y, truncate(app.plate.describe(), panelW), { fg: p.accent, attr: BOLD });
      y += 1;
      const keyW = panelW < 42 ? 10 : 13;
      for (const [key, label] of controls) {
        if (y >= bottom) break;
        c.text(panelX, y, key, { fg: p.ink, attr: BOLD });
        c.text(panelX + keyW, y, truncate(label, Math.max(4, panelW - keyW)), { fg: p.body });
        y++;
      }
    }
  }

  private describeSelection(): string {
    if (this.tab === 'exercises') return DRILLS[ACTIVE_DRILL_IDS[this.exerciseIndex]].shortDesc;
    if (this.routineIndex < ROUTINES.length) {
      const routine = ROUTINES[this.routineIndex];
      return `${routine.tagline} ${routine.whenToUse}`;
    }
    const saved = this.savedSequences[this.routineIndex - ROUTINES.length];
    return saved ? `Saved sequence (${this.app.prefs.syncEnabled ? 'synced' : 'local'}) · Enter to run · ⌫ to remove` : '';
  }

  render(c: Canvas, now: number): void {
    if (this.notice && now >= this.notice.until) this.notice = null;
    if (this.retuneAt !== null && now >= this.retuneAt) this.retunePlate();
    if (this.settings) return this.renderSettings(c, this.settings);
    if (this.showKeys) return this.renderKeyGuide(c);
    if (this.showPlate) return this.renderPlateMenu(c);

    const app = this.app;
    const p = app.palette;
    const wide = c.width >= 92 && c.height >= 24;
    const strip = !wide && c.height >= 23;
    const { x, w } = folioBounds(c.width, wide ? 104 : 84);
    const listX = wide ? x + Math.floor(w * 0.54) : x;
    const listW = x + w - listX;

    const plateMeta = `${app.plate.describeCompact()} · ${PLATE_STYLE_LABELS[app.plateStyle]}`;
    shellHeader(c, p, x, w, app.version,
      wide ? `${plateMeta}  ${app.plate.settled ? '●' : '◌'}` : strip ? `${plateMeta} · Z plate` : '');
    const bottom = this.renderFooter(c, x, w);

    const exActive = this.tab === 'exercises';
    const saved = this.savedSequences;
    const size = exActive ? ACTIVE_DRILL_IDS.length : ROUTINES.length + saved.length;
    // The longer tab sets the block height, so switching tabs never moves the page.
    const longest = Math.max(ACTIVE_DRILL_IDS.length, ROUTINES.length + saved.length);
    const lead = wide ? 3 : 2;
    let tabY = 3 + phiOffset(bottom - 3, (strip ? 4 : 0) + lead + longest + 6);
    if (wide) {
      // Unboxed live plate on the left page of the spread, centred against the list.
      const plateW = listX - x - 4;
      const room = bottom - 3;
      const plateH = Math.min(room, Math.max(12, Math.floor(plateW * 0.5)));
      app.drawPlate(c, x, 3 + phiOffset(room, plateH), plateW, plateH);
    } else if (strip) {
      // Live magnified nodal crossing on standard 80×24 terminals.
      app.drawPlateStrip(c, x, tabY, w, 3);
      tabY += 4;
    }

    c.text(listX, tabY, 'Exercises', { fg: exActive ? p.ink : p.muted, attr: exActive ? BOLD : 0 });
    c.text(listX + 12, tabY, 'Routines', { fg: !exActive ? p.ink : p.muted, attr: !exActive ? BOLD : 0 });
    c.hline(exActive ? listX : listX + 12, tabY + 1, exActive ? 9 : 8, { fg: p.accent }, '━');
    const measure = app.prefs.measureBeforeAfter;
    const measureLabel = measure ? 'Reaction time: on' : 'Reaction time: off';
    c.text(listX + listW - textWidth(measureLabel), tabY, measureLabel, { fg: measure ? p.accent : p.dim });

    let y = tabY + lead;
    // Keep one blank row and two description/sequence rows below the list.
    const visible = Math.max(1, Math.min(size, bottom - y - 3));
    const offset = Math.max(0, Math.min(this.selected - visible + 1, size - visible));
    for (let i = offset; i < offset + visible; i++) {
      const selected = this.selected === i;
      if (exActive) {
        const id = ACTIVE_DRILL_IDS[i];
        const queued = this.sequence.filter((step) => step === id).length;
        this.row(c, listX, y++, listW, selected, String(i + 1).padStart(2, '0'), DRILLS[id].name,
          queued ? `×${queued}` : '', clock(DRILLS[id].targetDurationSec * 1000));
      } else if (i < ROUTINES.length) {
        const r = ROUTINES[i];
        this.row(c, listX, y++, listW, selected, r.shortcutKey.padStart(2, '0'), r.name, r.steps, `~${r.estimatedMinutes}m`);
      } else {
        const seq = saved[i - ROUTINES.length];
        const totalMin = Math.max(1, Math.round(seq.drills.reduce((sum, id) => sum + DRILLS[id].targetDurationSec, 0) / 60));
        this.row(c, listX, y++, listW, selected, ' ★', seq.name, seq.drills, `~${totalMin}m`);
      }
    }
    y++;

    // Left-spine description, then any sequence status. The status wins when both cannot fit.
    const status = this.notice?.text ?? (this.sequence.length
      ? `R run · S save · ${exerciseSequence(this.sequence, Math.max(8, listW - 17))}` : '');
    const statusLines = this.naming ? [''] : status ? wrap(status, listW).slice(0, 2) : [];
    const quote = wrap(this.describeSelection(), listW - 2);
    const quoteRoom = bottom - y - (statusLines.length ? statusLines.length + 1 : 0);
    if (!statusLines.length || quote.length <= quoteRoom) {
      const shown = quote.slice(0, Math.max(0, quoteRoom));
      if (shown.length && shown.length < quote.length) {
        shown[shown.length - 1] = truncate(`${shown[shown.length - 1]} ${quote[shown.length]}`, listW - 2);
      }
      for (const text of shown) {
        c.set(listX, y, '┃', { fg: p.chartLink });
        c.text(listX + 2, y++, text, { fg: p.muted });
      }
      y++;
    }
    if (this.naming) {
      const prompt = 'Save sequence as: ';
      const { chars, cursor } = this.naming;
      const fieldW = listW - prompt.length;
      const start = Math.max(0, cursor - fieldW + 1);
      c.text(listX, y, prompt, { fg: p.accent, attr: BOLD });
      c.text(listX + prompt.length, y, chars.slice(start).join(''), { fg: p.ink }, fieldW);
      c.set(listX + prompt.length + cursor - start, y, chars[cursor] ?? ' ', { bg: p.accent, fg: p.onAccent });
    } else {
      for (const text of statusLines) if (y < bottom) c.text(listX, y++, text, { fg: p.accent });
    }
  }

  /** One borderless list row; the accent spine and weight alone mark the selection. */
  private row(
    c: Canvas, x: number, y: number, w: number, selected: boolean,
    num: string, name: string, detail: string | readonly DrillId[], right: string,
  ): void {
    const p = this.app.palette;
    const weight = selected ? BOLD : 0;
    if (selected) c.set(x, y, '▌', { fg: p.accent, attr: BOLD });
    const rightX = x + w - textWidth(right);
    const prefix = name.match(/^(?:Nº|Rº) \d+:\s*/u)?.[0];
    let nameEnd: number;
    if (prefix) {
      const rest = name.slice(prefix.length);
      const px = c.text(x + 2, y, prefix, { fg: selected ? p.accent : p.dim, attr: weight });
      nameEnd = c.text(px, y, truncate(rest, Math.max(4, rightX - px - 2)), { fg: selected ? p.ink : p.body, attr: weight });
    } else {
      c.text(x + 2, y, num, { fg: selected ? p.accent : p.dim, attr: weight });
      nameEnd = c.text(x + 6, y, truncate(name, Math.max(4, rightX - x - 7)), { fg: selected ? p.ink : p.body, attr: weight });
    }
    const detailX = Math.max(x + 25, nameEnd + 2);
    const room = rightX - detailX - 2;
    const text = typeof detail === 'string' ? detail : exerciseSequence(detail, Math.max(0, room));
    // A sequence that cannot fit whole is left out rather than clipped.
    if (text && textWidth(text) <= room) c.text(detailX, y, text, { fg: p.dim });
    c.text(rightX, y, right, { fg: selected ? p.accent : p.muted });
  }
}
