import { randomUUID } from 'node:crypto';
import { KeyboardSettings } from './keyboard.ts';
import { BOLD, type Canvas, textWidth, truncate, wrap } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import {
  ACTIVE_DRILL_IDS, activeSavedSequences, DRILLS, isActiveDrillId, markSequenceDeleted, MAX_SAVED_SEQUENCES,
  MAX_SEQUENCE_NAME_LEN, resolveKeybindings, ROUTINES, type SavedSequence, type StateShifterDrillId,
} from '../core.ts';
import { isPrintable, navigationKey, type Key } from '../input.ts';
import { line, lineEdit, type LineState } from '../lineEdit.ts';
import { clock, exerciseSequence, type Hint, hints, keycap, section, wordmark } from '../ui.ts';

type Tab = 'exercises' | 'routines';
const plateKeys = (vim: boolean): Hint[] => [[vim ? '⇧K' : 'K', 'kick'], ['[ ]', 'mode'], ['X', 'scatter'], ['Z', 'plate only']];
const KEYS = (plate: Hint[]): Hint[] => [
  ['1-9', 'exercise'], ['1–6', 'routine tab'], ['Enter / Space', 'start selection'],
  ['A', 'add to sequence'], ['S', 'save sequence'], ['⌫', 'remove last / saved'], ['R', 'run sequence'],
  ['B', 'before/after reaction time'], ['Y', 'history'], ['U', 'sync & license'], ...plate, ['T', 'theme'], ['Q / Esc', 'quit'],
];

export class LauncherScreen implements Screen {
  private readonly app: App;
  private tab: Tab = 'exercises';
  private exerciseIndex: number;
  private routineIndex: number;
  private readonly sequence: StateShifterDrillId[];
  private settings?: KeyboardSettings;
  private naming: LineState | null = null;
  get textInput(): boolean { return !!this.settings?.editing || this.naming !== null; }
  private showKeys = false;
  private notice: { text: string; until: number } | null = null;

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
    return this.notice ? Math.max(0, this.notice.until - now) : null;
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
      case 'x': app.plate.scatter(); break;
      default:
    }
  }

  private startSelection(): void {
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

  private renderFooter(c: Canvas): void {
    const p = this.app.palette;
    const y = c.height - 1;
    const x = 2;
    const w = c.width - 4;
    c.hline(x, y - 1, w, { fg: p.line });
    if (this.showKeys) {
      c.text(x, y, truncate('C  Customize keys    ? / Esc to close', w), { fg: p.muted });
      return;
    }
    if (this.naming) {
      c.text(x, y, truncate('Enter save sequence  ·  Esc cancel', w), { fg: p.muted });
      return;
    }
    const items: Hint[] = c.width >= 96
      ? [
          [this.tab === 'exercises' ? '1–9' : '1–6', 'start'],
          ['↑↓', 'select'],
          ['←→', 'tabs'],
          ['A', 'queue'],
          ['B', 'reaction'],
          ['Y', 'history'],
          ['U', 'sync'],
          ['?', 'keys'],
        ]
      : [
          [this.tab === 'exercises' ? '1-9' : '1-6', 'start'],
          ['←→', 'tabs'],
          ['B', 'rt'],
          ['Y', 'history'],
          ['?', 'keys'],
        ];
    hints(c, { x, y, w, h: 1 }, items, p);
  }

  render(c: Canvas, now: number): void {
    if (this.settings) return this.settings.render(this.app, c);
    const app = this.app;
    const p = app.palette;
    if (this.notice && now >= this.notice.until) this.notice = null;

    const { vimNav } = resolveKeybindings(app.prefs);
    const plate = plateKeys(vimNav);
    const wide = c.width >= 100 && c.height >= 24;
    const leftW = wide ? Math.min(58, Math.floor(c.width * 0.48)) : c.width - 4;
    const x = 2;
    const contentBottom = c.height - 2;

    // Calm top header: wordmark, version, web link, tagline. No scattered buttons.
    wordmark(c, x, 1, p);
    c.text(x + 21, 1, truncate(`v${app.version} · brimmeline.com`, Math.max(0, leftW - 21)), { fg: p.dim });
    c.text(x, 2, truncate('A short warm-up for words, numbers and attention.', leftW), { fg: p.muted });

    if (this.showKeys) {
      section(c, x, 4, leftW, 'Launcher keys', p);
      const nav = vimNav ? '←→/↑↓ · h/j/k/l' : '←→/↑↓';
      c.text(x, 5, `Navigate  ${nav} · Ctrl+P/N/B/F/A/E`, { fg: p.body });
      const used = hints(c, { x, y: 7, w: leftW, h: Math.max(4, contentBottom - 11) }, KEYS(plate), p);
      if (8 + used < contentBottom - 2) {
        section(c, x, 8 + used, leftW, 'Readline text editing', p);
        c.text(x, 9 + used, 'Ctrl+A/E ends · Ctrl+B/F char', { fg: p.body });
        c.text(x, 10 + used, 'Alt+B/F word · Ctrl+U/K/W erase', { fg: p.body });
      }
    } else {
      // Single clean tab strip with quiet reaction-time status on the right.
      keycap(c, x, 4, 'Exercises', p, this.tab === 'exercises');
      keycap(c, x + 13, 4, 'Routines', p, this.tab === 'routines');
      const measure = app.prefs.measureBeforeAfter;
      const measureLabel = measure ? 'Reaction time: on' : 'Reaction time: off';
      c.text(x + leftW - textWidth(measureLabel), 4, measureLabel, { fg: measure ? p.accent : p.muted });

      let y = c.height <= 22 ? 5 : 6;
      const saved = this.savedSequences;
      const size = this.tab === 'routines' ? ROUTINES.length + saved.length : ACTIVE_DRILL_IDS.length;
      const reserveBottom = c.height >= 24 ? 6 : 3;
      const visible = Math.max(1, Math.min(size, contentBottom - y - reserveBottom));
      const offset = Math.max(0, Math.min(this.selected - visible + 1, size - visible));
      const label = this.tab === 'routines'
        ? (saved.length ? `Routines · ${ROUTINES.length} presets · ${saved.length} saved` : `Routines · ${ROUTINES.length}`)
        : `Exercises · ${ACTIVE_DRILL_IDS.length}`;
      section(c, x, y++, leftW, visible === size ? label : `${this.tab === 'routines' ? 'Routines' : 'Exercises'} · ${offset + 1}–${offset + visible} of ${size}`, p);

      for (let i = offset; i < offset + visible; i++) {
        if (this.tab === 'routines') {
          if (i < ROUTINES.length) {
            const r = ROUTINES[i];
            const duration = `~${r.estimatedMinutes}m`;
            this.row(c, x, y++, leftW, this.selected === i, r.shortcutKey, r.name, exerciseSequence(r.steps, leftW - 30 - textWidth(duration)), duration);
          } else {
            const seq = saved[i - ROUTINES.length];
            const totalMin = Math.max(1, Math.round(seq.drills.reduce((sum, id) => sum + DRILLS[id].targetDurationSec, 0) / 60));
            const duration = `~${totalMin}m`;
            this.row(c, x, y++, leftW, this.selected === i, '★', seq.name, exerciseSequence(seq.drills, leftW - 30 - textWidth(duration)), duration);
          }
        } else {
          const id = ACTIVE_DRILL_IDS[i];
          const inSequence = this.sequence.filter((step) => step === id).length;
          this.row(c, x, y++, leftW, this.selected === i, String(i + 1), DRILLS[id].name, inSequence ? `×${inSequence}` : '', clock(DRILLS[id].targetDurationSec * 1000));
        }
      }

      // Selected item description immediately below the table (when room permits).
      if (y + 2 < contentBottom) {
        y++;
        let description = '';
        if (this.tab === 'routines') {
          if (this.routineIndex < ROUTINES.length) {
            const routine = ROUTINES[this.routineIndex];
            description = `${routine.tagline} ${routine.whenToUse}`;
          } else {
            const seq = saved[this.routineIndex - ROUTINES.length];
            if (seq) {
              description = `Saved sequence (${app.prefs.syncEnabled ? 'preserved & synced' : 'preserved locally'}) · Enter to run · ⌫ to remove`;
            }
          }
        } else {
          description = DRILLS[ACTIVE_DRILL_IDS[this.exerciseIndex]].shortDesc;
        }
        const descLines = wrap(description, leftW - 2);
        const maxDescLines = Math.max(0, Math.min(2, contentBottom - y - 3));
        for (const rowText of descLines.slice(0, maxDescLines)) {
          c.text(x + 2, y++, rowText, { fg: p.muted });
        }
      }

      // Sequence section neatly anchored below.
      if (y + 2 <= contentBottom) {
        if (y + 3 <= contentBottom) y++;
        section(c, x, y++, leftW, this.sequence.length ? `Sequence · ${this.sequence.length}` : 'Sequence', p);
        if (this.naming) {
          const prompt = 'Save as: ';
          const text = this.naming.chars.join('');
          c.text(x + 2, y, prompt, { fg: p.accent, attr: BOLD });
          c.text(x + 2 + prompt.length, y, truncate(text, leftW - 4 - prompt.length), { fg: p.ink });
          const curX = x + 2 + prompt.length + Math.min(this.naming.cursor, leftW - 5 - prompt.length);
          c.set(curX, y, this.naming.chars[this.naming.cursor] ?? ' ', { bg: p.accent, fg: p.onAccent });
        } else {
          const savedNote = saved.length > 0 ? ` · ${saved.length} saved in Routines` : '';
          const sequenceText = this.sequence.length
            ? `R run · S save · ${exerciseSequence(this.sequence, Math.max(8, leftW - 20))}`
            : `A add exercises · R run · S save${savedNote}`;
          c.text(x + 2, y, truncate(this.notice?.text ?? sequenceText, leftW - 2), { fg: this.notice ? p.accent : p.muted });
        }
      }
    }

    // Serene right-hand Chladni plate: only quiet mathematical mode readout, zero key clutter.
    if (wide) {
      const px = x + leftW + 4;
      const pw = c.width - px - 2;
      const label = app.plate.describe();
      const status = app.plate.settled ? '● settled' : '◌ settling';
      const plateHeader = `${truncate(label, pw - textWidth(status) - 3)}   ${status}`;
      c.text(px + Math.max(0, pw - textWidth(plateHeader)), 1, plateHeader, { fg: p.muted });
      app.drawPlate(c, px, 3, pw, contentBottom - 4);
    }

    this.renderFooter(c);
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
