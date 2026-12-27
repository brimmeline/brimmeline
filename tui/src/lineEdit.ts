import { isCtrl, isPrintable, type Key } from './input.ts';

export interface Line {
  chars: string[];
  cursor: number;
}

export function line(text = ''): Line {
  const chars = [...text];
  return { chars, cursor: chars.length };
}

/** Cursor offsets count code points, as does parseKeys. */
export function lineEdit(field: Line, k: Key, allow?: (next: string) => boolean): boolean {
  const { chars, cursor } = field;
  const word = (i: number) => /[\p{L}\p{N}_]/u.test(chars[i] ?? '');
  if (isCtrl(k, 'a') || k.name === 'home') field.cursor = 0;
  else if (isCtrl(k, 'e') || k.name === 'end') field.cursor = chars.length;
  else if (isCtrl(k, 'b') || k.name === 'left') field.cursor = Math.max(0, cursor - 1);
  else if (isCtrl(k, 'f') || k.name === 'right') field.cursor = Math.min(chars.length, cursor + 1);
  else if (isCtrl(k, 'u')) {
    chars.splice(0, cursor);
    field.cursor = 0;
  } else if (isCtrl(k, 'k')) chars.splice(cursor);
  else if (isCtrl(k, 'w')) {
    while (field.cursor && /\s/u.test(chars[field.cursor - 1])) field.cursor--;
    while (field.cursor && !/\s/u.test(chars[field.cursor - 1])) field.cursor--;
    chars.splice(field.cursor, cursor - field.cursor);
  } else if (k.alt && k.ch.toLowerCase() === 'b') {
    while (field.cursor && !word(field.cursor - 1)) field.cursor--;
    while (word(field.cursor - 1)) field.cursor--;
  } else if (k.alt && k.ch.toLowerCase() === 'f') {
    while (field.cursor < chars.length && !word(field.cursor)) field.cursor++;
    while (word(field.cursor)) field.cursor++;
  } else if (k.name === 'backspace') {
    if (cursor) chars.splice(--field.cursor, 1);
  } else if (k.name === 'delete') chars.splice(cursor, 1);
  else if (isPrintable(k) && !/\p{Cc}/u.test(k.ch)) {
    if (allow && !allow([...chars.slice(0, cursor), k.ch, ...chars.slice(cursor)].join(''))) return false;
    chars.splice(field.cursor++, 0, k.ch);
  } else return false;
  return true;
}
