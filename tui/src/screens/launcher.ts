import { KeyboardSettings } from './keyboard.ts';
import { BOLD, type Canvas, textWidth, truncate, wrap } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import { resolveKeybindings, ACTIVE_DRILL_IDS, DRILLS, isActiveDrillId, ROUTINES, type StateShifterDrillId } from '../core.ts';
import { navigationKey, type Key } from '../input.ts';
import { clock, exerciseSequence, type Hint, hintRows, hints, keycap, section, wordmark } from '../ui.ts';

type Tab = 'exercises' | 'routines';
const navigation = (tab: Tab): Hint[] => [['←→', 'tabs'], ['↑↓', 'select'], [tab === 'exercises' ? '1-9' : '1-6', 'start'], ['?', 'keys']];
const plateKeys = (vim: boolean): Hint[] => [[vim ? '⇧K' : 'K', 'kick'], ['[ ]', 'mode'], ['S', 'scatter'], ['Z', 'plate only']];
const KEYS = (plate: Hint[]): Hint[] => [
  ['1-9', 'exercise'], ['1–6', 'routine tab'], ['Enter / Space', 'start selection'],
  ['A', 'add to sequence'], ['⌫', 'remove last'], ['R', 'run sequence'],
  ['B', 'before/after reaction time'], ['Y', 'history'], ['U', 'sync & license'], ...plate, ['T', 'theme'], ['Q / Esc', 'quit'],
];

export class LauncherScreen implements Screen {
  private readonly app: App;
  private tab: Tab = 'exercises';
  private exerciseIndex: number;
  private routineIndex: number;
  private readonly sequence: StateShifterDrillId[];
  private settings?: KeyboardSettings;
  get textInput(): boolean { return !!this.settings?.editing; }
  private showKeys = false;
  private notice: { text: string; until: number } | null = null;

  constructor(app: App) {
    this.app = app;
    this.sequence = (app.prefs.lastCustomDrills ?? []).filter(isActiveDrillId);
    const lastExercise = app.prefs.lastExerciseId;
    this.exerciseIndex = ACTIVE_DRILL_IDS.indexOf(isActiveDrillId(lastExercise) ? lastExercise : 'babble-burst');
    this.routineIndex = Math.max(0, ROUTINES.findIndex(({ id }) => id === app.prefs.lastRoutineId));
  }

  nextFrame(now: number): number | null {
    return this.notice ? Math.max(0, this.notice.until - now) : null;
  }

  private flash(text: string, now: number): void {
    this.notice = { text, until: now + 2_200 };
  }

  private get selected(): number {
    return this.tab === 'routines' ? this.routineIndex : this.exerciseIndex;
  }

  private set selected(index: number) {
    const size = this.tab === 'routines' ? ROUTINES.length : ACTIVE_DRILL_IDS.length;
    const next = Math.max(0, Math.min(size - 1, index));
    if (this.tab === 'routines') this.routineIndex = next;
    else this.exerciseIndex = next;
  }

  key(k: Key, now: number): void {
    if (this.settings) {
      if (!this.settings.editing && k.name === 'escape') this.settings = undefined;
      else this.settings.key(this.app, k);
      return;
    }
    k = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav);
    const app = this.app;
    const ch = k.name === 'char' && !k.ctrl && !k.alt ? k.ch.toLowerCase() : '';
    if (ch === '?') {
      this.showKeys = !this.showKeys;
      return;
    }
    if (this.showKeys) {
      if (ch === 'c') this.settings = new KeyboardSettings();
      if (k.name === 'escape') this.showKeys = false;
      return;
    }
    if (k.name === 'left' || k.name === 'right') this.tab = this.tab === 'exercises' ? 'routines' : 'exercises';
    else if (k.name === 'up' || k.name === 'backtab') this.selected--;
    else if (k.name === 'down' || k.name === 'tab') this.selected++;
    else if (k.name === 'home') this.selected = 0;
    else if (k.name === 'end') this.selected = Infinity;
    else if (k.name === 'enter' || ch === ' ') this.startSelection();
    else if (k.name === 'backspace' || k.name === 'delete') {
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
      case 'r':
        if (this.sequence.length) app.startRun([...this.sequence]);
        break;
      case 'b':
        app.savePrefs({ measureBeforeAfter: !app.prefs.measureBeforeAfter });
        this.flash(app.prefs.measureBeforeAfter ? 'Before/after reaction time on' : 'Before/after reaction time off', now);
        break;
      case 'u': app.openSync(); break;
      case 'y': app.openHistory(); break;
      case 'z': app.openZen(); break;
      case '[': app.plate.cycle(-1); break;
      case ']': app.plate.cycle(1); break;
      case 's': app.plate.scatter(); break;
      default:
    }
  }

  private startSelection(): void {
    if (this.tab === 'routines') this.app.startRun(ROUTINES[this.routineIndex].id);
    else this.app.startRun([ACTIVE_DRILL_IDS[this.exerciseIndex]]);
  }

  render(c: Canvas, now: number): void {
    if (this.settings) return this.settings.render(this.app, c);
    const app = this.app;
    const p = app.palette;
    if (this.notice && now >= this.notice.until) this.notice = null;

    const { vimNav } = resolveKeybindings(app.prefs);
    const plate = plateKeys(vimNav);
    const wide = c.width >= 100 && c.height >= 24;
    const leftW = wide ? Math.min(56, Math.floor(c.width * 0.48)) : c.width - 4;
    const x = 2;
    wordmark(c, x, 1, p);
    c.text(x + 21, 1, `v${app.version}`, { fg: p.dim });
    c.text(x, 2, truncate('A short warm-up for words, numbers and attention.', leftW), { fg: p.muted });
    if (!wide && !this.showKeys) hints(c, { x: x + leftW - 11, y: 1, w: 11, h: 1 }, [['Z', 'plate']], p);

    if (this.showKeys) {
      section(c, x, 4, leftW, 'Launcher keys', p);
      const nav = vimNav ? '←→/↑↓ · h/j/k/l' : '←→/↑↓';
      c.text(x, 5, `Navigate  ${nav} · Ctrl+P/N/B/F/A/E`, { fg: p.body });
      const used = hints(c, { x, y: 7, w: leftW, h: c.height - 13 }, KEYS(plate), p);
      section(c, x, 8 + used, leftW, 'Readline text editing', p);
      c.text(x, 9 + used, 'Ctrl+A/E ends · Ctrl+B/F char', { fg: p.body });
      c.text(x, 10 + used, 'Alt+B/F word · Ctrl+U/K/W erase', { fg: p.body });
      c.text(x, 12 + used, 'C  Customize keys    ? / Esc to close', { fg: p.muted });
    } else {
      const historyX = x + leftW - textWidth(' Y  History') - (wide ? 0 : 13);
      c.text(keycap(c, historyX, 1, 'Y', p) + 1, 1, 'History', { fg: p.body });
      keycap(c, x, 4, 'Exercises', p, this.tab === 'exercises');
      keycap(c, x + 13, 4, 'Routines', p, this.tab === 'routines');
      const measure = app.prefs.measureBeforeAfter;
      const measureLabel = measure ? 'Reaction time on' : 'Reaction time off';
      const measureX = x + leftW - 4 - textWidth(measureLabel);
      c.text(keycap(c, measureX, 4, 'B', p, measure) + 1, 4, measureLabel, { fg: measure ? p.accent : p.muted });
      const NAV = navigation(this.tab);
      const used = hints(c, { x, y: 5, w: leftW, h: hintRows(leftW, NAV) }, NAV, p);
      let y = 6 + used;
      const size = this.tab === 'routines' ? ROUTINES.length : ACTIVE_DRILL_IDS.length;
      const visible = Math.min(size, c.height - y - 3);
      const offset = Math.max(0, Math.min(this.selected - visible + 1, size - visible));
      const label = this.tab === 'routines' ? 'Routines' : 'Exercises';
      section(c, x, y++, leftW, visible === size ? `${label} · ${size}` : `${label} · ${offset + 1}–${offset + visible} of ${size}`, p);
      for (let i = offset; i < offset + visible; i++) {
        if (this.tab === 'routines') {
          const r = ROUTINES[i];
          const duration = `~${r.estimatedMinutes}m`;
          this.row(c, x, y++, leftW, this.selected === i, r.shortcutKey, r.name, exerciseSequence(r.steps, leftW - 30 - textWidth(duration)), duration);
        } else {
          const id = ACTIVE_DRILL_IDS[i];
          const inSequence = this.sequence.filter((step) => step === id).length;
          this.row(c, x, y++, leftW, this.selected === i, String(i + 1), DRILLS[id].name, inSequence ? `In sequence ×${inSequence}` : '', clock(DRILLS[id].targetDurationSec * 1000));
        }
      }

      if (y + 2 < c.height) y++;
      section(c, x, y++, leftW, this.sequence.length ? `Sequence · ${this.sequence.length}` : 'Sequence', p);
      const sequenceText = this.sequence.length
        ? `R run · ${exerciseSequence(this.sequence, leftW - 10)}`
        : 'A add · ⌫ remove · R run';
      c.text(x + 2, y++, truncate(this.notice?.text ?? sequenceText, leftW - 2), { fg: this.notice ? p.accent : p.muted });
      if (y + 1 < c.height) {
        const routine = ROUTINES[this.routineIndex];
        const description = this.tab === 'routines'
          ? `${routine.tagline} ${routine.whenToUse}` : DRILLS[ACTIVE_DRILL_IDS[this.exerciseIndex]].shortDesc;
        for (const line of wrap(description, leftW - 2)) {
          if (++y >= c.height - 1) break;
          c.text(x + 2, y, line, { fg: p.body });
        }
      }
    }

    if (wide) {
      const px = x + leftW + 4;
      const pw = c.width - px - 2;
      const keyRows = hintRows(pw, plate);
      hints(c, { x: px, y: 1, w: pw, h: keyRows }, plate, p);
      const label = app.plate.describe();
      const status = app.plate.settled ? '● settled' : '◌ settling';
      c.text(px, keyRows + 1, `${truncate(label, pw - textWidth(status) - 3)}   ${status}`, { fg: p.muted });
      const plateY = keyRows + 3;
      app.drawPlate(c, px, plateY, pw, c.height - plateY - 1);
    }
  }

  private row(c: Canvas, x: number, y: number, w: number, selected: boolean, key: string, name: string, detail: string, right: string): void {
    const p = this.app.palette;
    if (selected) c.fill(x, y, w, 1, ' ', { bg: p.surface2 });
    if (selected) c.text(x, y, '▸', { fg: p.accent, attr: BOLD });
    keycap(c, x + 2, y, key, p, selected);
    const rightX = x + w - textWidth(right);
    c.text(x + 6, y, truncate(name, rightX - x - 8), { fg: selected ? p.ink : p.body, attr: selected ? BOLD : 0 });
    if (detail) c.text(x + 29, y, truncate(detail, Math.max(0, rightX - x - 30)), { fg: p.dim });
    c.text(rightX, y, right, { fg: p.muted });
  }
}
