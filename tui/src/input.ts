/** Raw-mode stdin byte stream → key events (with bracketed paste & focus events). */

export interface Key {
  /** 'char' for printable text, 'paste' for bracketed paste, 'focus'/'blur' for terminal focus. */
  name:
    | 'char' | 'enter' | 'tab' | 'backtab' | 'backspace' | 'delete' | 'escape'
    | 'up' | 'down' | 'left' | 'right' | 'home' | 'end' | 'pageup' | 'pagedown'
    | 'paste' | 'focus' | 'blur' | 'unknown';
  /** The printable character for 'char', pasted string for 'paste', or letter for ctrl combos. */
  ch: string;
  ctrl: boolean;
  alt: boolean;
}

const key = (name: Key['name'], ch = '', ctrl = false, alt = false): Key => ({ name, ch, ctrl, alt });

const CSI_FINAL: Record<string, Key['name']> = {
  A: 'up', B: 'down', C: 'right', D: 'left', H: 'home', F: 'end', Z: 'backtab',
  I: 'focus', O: 'blur',
};
const CSI_TILDE: Record<string, Key['name']> = {
  '1': 'home', '3': 'delete', '4': 'end', '5': 'pageup', '6': 'pagedown', '7': 'home', '8': 'end',
};

const PASTE_START = '\x1b[200~';
const PASTE_END = '\x1b[201~';

export function parseKeys(data: string): Key[] {
  const keys: Key[] = [];
  // Handle bracketed paste envelopes cleanly before character parsing so pasted
  // text never executes arbitrary shortcuts on non-text screens.
  let pos = 0;
  while (pos < data.length) {
    const startIdx = data.indexOf(PASTE_START, pos);
    if (startIdx === -1) {
      parseChunk(data.slice(pos), keys);
      break;
    }
    if (startIdx > pos) parseChunk(data.slice(pos, startIdx), keys);
    const bodyStart = startIdx + PASTE_START.length;
    const endIdx = data.indexOf(PASTE_END, bodyStart);
    if (endIdx === -1) {
      keys.push(key('paste', data.slice(bodyStart)));
      break;
    }
    keys.push(key('paste', data.slice(bodyStart, endIdx)));
    pos = endIdx + PASTE_END.length;
  }
  return keys;
}

function parseChunk(chunk: string, keys: Key[]): void {
  const chars = [...chunk];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (c === '\x1b') {
      const next = chars[i + 1];
      if (next === undefined) {
        keys.push(key('escape'));
        continue;
      }
      if (next === '[' || next === 'O') {
        let j = i + 2;
        let params = '';
        while (j < chars.length && !/[@-~]/u.test(chars[j])) params += chars[j++];
        const final = chars[j] ?? '';
        i = j;
        const ctrl = /;5$/u.test(params);
        if (final === '~') keys.push(key(CSI_TILDE[params.split(';')[0]] ?? 'unknown', '', ctrl));
        else keys.push(key(CSI_FINAL[final] ?? 'unknown', '', ctrl));
        continue;
      }
      if (next === '\x1b') {
        keys.push(key('escape'));
        continue;
      }
      i++;
      keys.push(key(next === '\x7f' ? 'backspace' : 'char', next, false, true));
      continue;
    }
    if (c === '\r' || c === '\n') keys.push(key('enter'));
    else if (c === '\t') keys.push(key('tab'));
    else if (c === '\x7f' || c === '\b') keys.push(key('backspace'));
    else if (c === '\x00') keys.push(key('char', ' ', true));
    else if (c < ' ') keys.push(key('char', String.fromCharCode(c.charCodeAt(0) + 96), true));
    else keys.push(key('char', c));
  }
}

export const isChar = (k: Key, ...chars: string[]): boolean =>
  k.name === 'char' && !k.ctrl && !k.alt && chars.includes(k.ch.toLowerCase());

export const isCtrl = (k: Key, letter: string): boolean => k.name === 'char' && k.ctrl && k.ch === letter;

export const isPrintable = (k: Key): boolean => k.name === 'char' && !k.ctrl && !k.alt;

const readline: Record<string, Key['name']> = {
  p: 'up', n: 'down', b: 'left', f: 'right', a: 'home', e: 'end',
};
const vim: Record<string, Key['name']> = { h: 'left', j: 'down', k: 'up', l: 'right' };

export function navigationKey(k: Key, vimNav: boolean, drill = false): Key {
  if (k.name !== 'char' || k.alt || (drill && isCtrl(k, 'f'))) return k;
  const name = k.ctrl ? readline[k.ch] : vimNav ? vim[k.ch] : undefined;
  return name ? key(name) : k;
}

export function bindingIndex(k: Key, keys: readonly string[]): number {
  return isPrintable(k) ? keys.indexOf(k.ch.toUpperCase()) : -1;
}
