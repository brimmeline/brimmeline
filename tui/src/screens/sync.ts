import { BOLD, type Canvas, truncate, wrap } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import { loadLicense } from '../core.ts';
import { isChar, type Key } from '../input.ts';
import { line, lineEdit } from '../lineEdit.ts';
import { canSyncLicense, maskedKey, sessionCount } from '../sync.ts';
import { section } from '../ui.ts';

export class SyncScreen implements Screen {
  private readonly app: App;
  private field = line();
  private confirming = false;

  constructor(app: App) {
    this.app = app;
  }

  get textInput(): boolean { return !canSyncLicense(loadLicense(this.app.storage)); }
  nextFrame(): null { return null; }

  key(k: Key): void {
    const app = this.app;
    if (k.name === 'escape') return app.openLauncher();
    if (app.syncBusy) return;
    if (this.textInput) {
      if (k.name === 'enter') {
        void app.runSync('activate', this.field.chars.join(''));
        this.field = line();
      } else lineEdit(this.field, k, text => text.length <= 128);
      return;
    }
    const confirmed = this.confirming;
    this.confirming = false;
    if (isChar(k, 'd')) {
      if (confirmed) void app.runSync('deactivate');
      else this.confirming = true;
    } else if (isChar(k, 's')) void app.runSync('sync');
    else if (isChar(k, 'o', ' ')) app.savePrefs({ syncEnabled: !app.prefs.syncEnabled });
  }

  render(c: Canvas): void {
    const app = this.app;
    const p = app.palette;
    const x = Math.max(2, Math.floor((c.width - 56) / 2));
    const license = loadLicense(app.storage);
    section(c, x, 1, 56, 'Sync & license', p);
    c.text(x, 3, sessionCount(app.sessions().length, true), { fg: p.muted });
    if (canSyncLicense(license)) {
      c.text(x, 5, 'Polar license  ' + truncate(maskedKey(license), 40), { fg: p.ink, attr: BOLD });
      c.text(x, 6, 'Auto-sync      ' + (app.prefs.syncEnabled ? 'On' : 'Off'), { fg: p.accent });
      c.text(x, 8, 'S          Sync now', { fg: p.body });
      c.text(x, 9, 'O / Space  Toggle auto-sync on launch and save', { fg: p.body });
      c.text(x, 10, 'D          Deactivate and release this device slot', { fg: p.body });
    } else {
      c.text(x, 5, 'Sync is optional. Brimmeline is offline by default.', { fg: p.ink });
      c.text(x, 6, 'Activation enables auto-sync and merges your sessions', { fg: p.body });
      c.text(x, 7, 'with other devices using the same Polar license.', { fg: p.body });
      c.text(x, 9, 'Type or paste your Polar license key', { fg: p.muted });
      const { chars, cursor } = this.field;
      const start = Math.max(0, cursor - 54);
      c.text(x, 10, '•'.repeat(Math.min(55, chars.length - start)), { fg: p.ink });
      if (!app.syncBusy) c.set(x + cursor - start, 10, chars[cursor] ? '•' : ' ', { bg: p.accent, fg: p.onAccent });
      c.text(x, 12, 'Enter  Activate & sync', { fg: p.body });
    }
    const status = this.confirming ? 'Press D again to deactivate and release this slot.' : app.syncStatus;
    wrap(status, 56).slice(0, 3).forEach((row, i) => c.text(x, 14 + i, row, { fg: p.accent }));
    c.text(x, 18, 'Esc  Back', { fg: p.muted });
  }
}
