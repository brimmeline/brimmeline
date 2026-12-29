import { BOLD, type Canvas, textWidth } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  applyKeyLayoutPreset, DEFAULT_KEYBINDINGS, detectKeyLayoutPreset, formatSpatialGridHint,
  KEY_LAYOUT_PRESETS, parseKeyGroup, resolveKeybindings,
} from '../core.ts';
import { isChar, type Key } from '../input.ts';
import { line, lineEdit } from '../lineEdit.ts';

const groups = [
  ['g', 'No. 03: Orientation', 'spatialGrid'],
  ['l', 'Left / Right', 'leftRight'],
  ['c', 'Choices', 'choices'],
] as const;

export class KeyboardSettings {
  private group: typeof groups[number] | undefined;
  private field = line();
  private invalid = false;

  get editing(): boolean { return !!this.group; }

  key(app: App, k: Key): void {
    const kb = resolveKeybindings(app.prefs);
    if (this.group) {
      const name = this.group[2];
      if (k.name === 'escape') this.group = undefined;
      else if (k.name === 'enter') {
        const keys = parseKeyGroup(this.field.chars.join(''), kb[name].length);
        if (!keys) {
          this.invalid = true;
          return;
        }
        app.savePrefs({ keybindings: { ...kb, [name]: keys } });
        this.group = undefined;
      } else if (lineEdit(this.field, k, next => textWidth(next) <= 40)) this.invalid = false;
      return;
    }
    const preset = KEY_LAYOUT_PRESETS.find((_, i) => isChar(k, String(i + 1)));
    if (preset) app.savePrefs({ keybindings: applyKeyLayoutPreset(preset.id, kb.vimNav) });
    else if (isChar(k, 'v')) app.savePrefs({ keybindings: { ...kb, vimNav: !kb.vimNav } });
    else if (isChar(k, 'r')) app.savePrefs({ keybindings: DEFAULT_KEYBINDINGS });
    else {
      this.group = groups.find(([key]) => isChar(k, key));
      this.field = line();
      this.invalid = false;
    }
  }

  render(app: App, c: Canvas): void {
    const p = app.palette;
    const kb = resolveKeybindings(app.prefs);
    const active = detectKeyLayoutPreset(kb);
    const x = Math.max(2, Math.floor((c.width - 56) / 2));
    c.text(x, 1, 'Keyboard settings', { fg: p.ink, attr: BOLD });
    c.text(x, 3, 'Layout', { fg: p.muted });
    KEY_LAYOUT_PRESETS.forEach(({ id, label }, i) => {
      c.text(x + (i % 2) * 24, 4 + Math.floor(i / 2), `${i + 1}  ${label}${active === id ? '  ✓' : ''}`,
        { fg: active === id ? p.accent : p.body });
    });
    c.text(x, 7, `V  Vim navigation (h/j/k/l)    ${kb.vimNav ? 'On' : 'Off'}`, { fg: p.ink });
    c.text(x, 8, 'In Vim mode use Shift+K to kick (Shift+H hides Zen keys).', { fg: p.muted });
    groups.forEach(([key, label, name], i) => {
      c.text(x, 10 + i, key.toUpperCase() + '  ' + label, { fg: p.body });
      c.text(x + 25, 10 + i, name === 'spatialGrid' ? formatSpatialGridHint(kb[name]) : kb[name].join('  '), { fg: p.accent });
    });
    c.text(x, 16, 'Readline ^A/E ends ^B/F char Alt+B/F word ^U/K/W erase', { fg: p.body });
    if (!this.group) {
      c.text(x, 14, 'G / L / C  Edit a group     R  Reset to defaults', { fg: p.body });
      c.text(x, 17, 'Changes save immediately  ·  Esc  Back', { fg: p.muted });
      return;
    }
    const [, label, name] = this.group;
    const { chars, cursor } = this.field;
    c.text(x, 14, `${label} · Enter ${kb[name].length} unique keys in order`, { fg: this.invalid ? p.danger : p.body });
    c.text(x, 15, chars.join(''), { fg: p.ink });
    c.set(x + textWidth(chars.slice(0, cursor).join('')), 15, chars[cursor] ?? ' ', { bg: p.accent, fg: p.onAccent });
    c.text(x, 17, this.invalid ? 'Invalid keys · Check length and duplicates' : 'Enter  Save  ·  Esc  Cancel',
      { fg: this.invalid ? p.danger : p.muted });
  }
}
