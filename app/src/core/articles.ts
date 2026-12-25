import type { ParsedPaste, PastedSection, ReadingArticle } from './types';

const SEPARATOR = /^(?:-{3,}|={3,}|\*{3,}|_{3,})$/;
const EMAIL_HEADER = /^(?:from|to|sent|date|subject|reply-to):/i;
const IMAGE_CREDIT = /^(?:(?:photo|image)(?: credit)?:|\[image:|(?:credit:\s*)?getty images(?:\s*[/|:–—-]|[.!]?$)|[^!?]{1,60}\s*[/|]\s*getty images[.!]?$)/i;
const COPYRIGHT = /^(?:©|\(c\)|copyright\s+(?:©\s*)?)\s*(?:19|20)\d{2}\b/i;
const CHROME_LABEL = /^(?:view (?:in (?:your )?browser|online)|read online|unsubscribe(?: from (?:this (?:email|newsletter|list)|our (?:emails|newsletter)))?|manage (?:your )?preferences|update your preferences|forward to a friend|subscribe now|sign up(?: for (?:our|this|the) newsletter)?|follow us on(?: [\w /,&]+)?|share this(?: (?:article|email|newsletter|story))?|privacy policy|terms of service|all rights reserved)$/i;

const MARKDOWN_LINK = /\[([^\]\n]+)\]\(\s*<?(?:https?:\/\/|mailto:)(?:[^\s<>()]|\([^\s<>()]*\))+>?\s*\)/gi;
const BARE_URL = /\b(?:https?:\/\/|mailto:)[^\s<>"“”]+/gi;
const BOILERPLATE_LABEL = /^(?:(?:sponsored(?: content| post| message)?|advertisements?|partner content|jobs(?: board| listings| (?:and|&) events)?|(?:upcoming )?events(?: calendar)?|classifieds)(?=[.!]?$|\s*[:|–—-])|(?:sponsored (?:by|content from)|in partnership with|presented by|partner content from)\b)/i;
const SENTENCE_END = /[.!?…]["'”’)\]]*$/u;
const SOFT_HEADING_END = /[.,;!…]["'”’)\]]*$/u;
const STARTS_WITH_CAPITAL = /^["“‘'(\[]?[\p{Lu}\p{N}]/u;
const NUMBERED_ITEM = /^(?:([0-9]+)[.)]|\(([0-9]+)\))\s+(.+)$/u;
const BULLETED_ITEM = /^[-*•◦▪]\s+(.+)$/u;

function formatListItem(line: string): string | undefined {
  const numbered = line.match(NUMBERED_ITEM);
  if (numbered) return `${numbered[1] ?? numbered[2]}. ${numbered[3]}`;
  const bulleted = line.match(BULLETED_ITEM);
  return bulleted ? `• ${bulleted[1]}` : undefined;
}

function countWords(text: string): number {
  return (text.match(/\S+/g) ?? []).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

function isChrome(line: string): boolean {
  const labels = line.split(/[|•·]+/)
    .map((label) => label.trim().replace(/^[[(]+|[\]).!:–—-]+$/g, '').trim())
    .filter(Boolean);
  return labels.length > 0 && labels.every((label) => CHROME_LABEL.test(label));
}

function stripLinks(line: string): { text: string; linkOnly: boolean } {
  // Replace Markdown destinations first so inline link labels remain readable.
  const withLabels = line.replace(MARKDOWN_LINK, '$1');
  const withoutLinks = line.replace(MARKDOWN_LINK, '').replace(BARE_URL, '');
  const hasMarkdownLink = withLabels !== line;
  // Brackets, list markers and punctuation can surround a line containing only links.
  const linkOnly = withoutLinks !== line && !/[\p{L}\p{N}]/u.test(withoutLinks);
  if (linkOnly) return { text: '', linkOnly };

  const withoutUrls = withLabels.replace(BARE_URL, (url: string) => {
    // Keep sentence punctuation and closing brackets belonging to the surrounding prose.
    const tail = url.match(/[.,!?;:'’)\]}]+$/u)?.[0] ?? '';
    const path = url.slice(0, url.length - tail.length);
    return tail.replace(/\)+|\]+|\}+/g, (closings) => {
      const closing = closings[0];
      const opening = closing === ')' ? '(' : (closing === ']' ? '[' : '{');
      // A URL can itself have a balanced pair of brackets.
      const urlBrackets = path.split(opening).length - path.split(closing).length;
      return closings.slice(Math.max(0, urlBrackets));
    });
  });
  if (!hasMarkdownLink && withoutUrls === line) return { text: line, linkOnly };

  return {
    text: withoutUrls
      .replace(/\(\s*\)|\[\s*\]|<\s*>/g, '')
      .replace(/\s+([,.;:!?)\]])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim(),
    linkOnly,
  };
}

function cleanPasteLines(rawText: string): { lines: string[]; removedLinesCount: number } {
  const lines: string[] = [];
  let removedLinesCount = 0;
  for (const rawLine of rawText.split(/\r\n?|\n/)) {
    const line = rawLine.trim().replace(/\s+/g, ' ');
    // Keep a paragraph boundary where a newsletter used a divider.
    if (SEPARATOR.test(line)) {
      removedLinesCount += 1;
      lines.push('');
      continue;
    }
    if (EMAIL_HEADER.test(line) || IMAGE_CREDIT.test(line) || COPYRIGHT.test(line)) {
      removedLinesCount += 1;
      continue;
    }

    const { text, linkOnly } = stripLinks(line);
    if (linkOnly || isChrome(text)) {
      removedLinesCount += 1;
      continue;
    }
    lines.push(text);
  }

  return { lines, removedLinesCount };
}

function explicitHeading(line: string): string | undefined {
  const markdown = line.match(/^#{1,6}\s+(.+?)(?:\s+#+)?$/);
  if (markdown) return markdown[1];

  const numbered = line.match(NUMBERED_ITEM);
  if (numbered) {
    const heading = numbered[3];
    return heading.length <= 90 && !SENTENCE_END.test(heading) ? heading : undefined;
  }

  if (line.length > 90 || SENTENCE_END.test(line) || !/\p{Lu}/u.test(line)) return undefined;
  const words = countWords(line);
  if (line === line.toUpperCase() && words >= 2 && words <= 10) return line;
  return undefined;
}

function sectionHeading(lines: readonly string[], index: number): string | undefined {
  const line = lines[index];
  const previous = lines[index - 1];
  let bodyIndex = index + 1;
  while (lines[bodyIndex] === '') bodyIndex += 1;
  const body = lines[bodyIndex];
  if (!body) return undefined;

  if (BULLETED_ITEM.test(line)) return undefined;
  const explicit = explicitHeading(line);
  if (NUMBERED_ITEM.test(line)) {
    let previousIndex = index - 1;
    while (lines[previousIndex] === '') previousIndex -= 1;
    if (NUMBERED_ITEM.test(lines[previousIndex] ?? '') || BULLETED_ITEM.test(previous ?? '')
        || formatListItem(body) || explicitHeading(body)) return undefined;
    return explicit;
  }

  if (explicit) return explicit;
  if (line.length > 90 || SOFT_HEADING_END.test(line) || !STARTS_WITH_CAPITAL.test(line)
      || (previous && (!SENTENCE_END.test(previous) || formatListItem(previous)))
      || formatListItem(body) || explicitHeading(body)) return undefined;

  // Lowercase continuations and a title candidate ending mid-phrase are common in email wraps.
  if (!STARTS_WITH_CAPITAL.test(body)
      || (bodyIndex === index + 1 && /\b(?:a|an|and|as|at|for|in|of|or|the|to|with)$/i.test(line))) {
    return undefined;
  }

  return countWords(body) >= 5 || SENTENCE_END.test(body) ? line : undefined;
}

export function parsePastedNewsletter(rawText: string): ParsedPaste {
  const { lines, removedLinesCount } = cleanPasteLines(rawText);
  const sections: PastedSection[] = [];
  let title: string | undefined;
  let paragraphs: string[] = [];
  let paragraphLines: string[] = [];

  function finishParagraph() {
    if (paragraphLines.length === 0) return;
    paragraphs.push(paragraphLines.join(' '));
    paragraphLines = [];
  }

  function finishSection() {
    finishParagraph();
    if (paragraphs.length === 0) return;
    sections.push({
      id: 'section-' + (sections.length + 1),
      title: title ?? 'Pasted passage',
      paragraphs,
      wordCount: paragraphs.reduce((total, paragraph) => total + countWords(paragraph), 0),
      likelyBoilerplate: BOILERPLATE_LABEL.test(title ?? '') || BOILERPLATE_LABEL.test(paragraphs[0]),
    });
    paragraphs = [];
  }

  lines.forEach((line, index) => {
    if (!line) {
      finishParagraph();
      return;
    }

    const heading = sectionHeading(lines, index);
    // Consecutive explicit headings may include a newsletter masthead above the first story.
    if (heading && (!title || paragraphs.length > 0 || paragraphLines.length > 0 || explicitHeading(line))) {
      finishSection();
      title = heading;
      return;
    }

    const listItem = formatListItem(line);
    if (listItem) {
      finishParagraph();
      paragraphs.push(listItem);
      return;
    }
    paragraphLines.push(line);
  });
  finishSection();

  return {
    sections,
    removedLinesCount,
    totalWords: sections.reduce((total, section) => total + section.wordCount, 0),
  };
}

export function buildArticleFromSections(
  sections: readonly PastedSection[],
  selectedIds?: readonly string[],
): ReadingArticle | null {
  const ids = selectedIds && new Set(selectedIds);
  const selected = sections.filter((section) => (!ids || ids.has(section.id))
    && section.paragraphs.some((paragraph) => paragraph.trim()));
  if (selected.length === 0) return null;

  return {
    id: 'custom',
    title: selected.length === 1 ? selected[0].title : 'Pasted newsletter',
    subtitle: selected.length === 1 ? 'Your pasted passage' : selected.length + ' sections',
    paragraphs: selected.flatMap((section) => selected.length === 1 || section.title === 'Pasted passage'
      ? section.paragraphs
      : [section.title, ...section.paragraphs]),
  };
}

function normalizeParagraphs(text: string): string[] {
  const paragraphs: string[] = [];
  const prose: string[] = [];
  for (const rawLine of text.split(/\r\n?|\n/)) {
    const line = rawLine.trim().replace(/\s+/g, ' ');
    const listItem = formatListItem(line);
    if (line && !listItem) {
      prose.push(line);
      continue;
    }
    if (prose.length > 0) paragraphs.push(prose.splice(0).join(' '));
    if (listItem) paragraphs.push(listItem);
  }
  if (prose.length > 0) paragraphs.push(prose.join(' '));
  return paragraphs;
}

export function createCustomArticle(rawText: string): ReadingArticle | null {
  const paragraphs = normalizeParagraphs(rawText);
  if (paragraphs.length === 0) return null;

  const { lines, removedLinesCount } = cleanPasteLines(rawText);
  // A single short passage can intentionally contain a label, divider or URL.
  const hasBlankLineBetweenText = /\n[^\S\n]*\n/u.test(rawText.replace(/\r\n?/g, '\n').trim());
  const cleaned = removedLinesCount >= 2 || (removedLinesCount === 1 && hasBlankLineBetweenText)
    ? normalizeParagraphs(lines.join('\n'))
    : [];

  return {
    id: 'custom',
    title: 'Custom article',
    subtitle: 'Your pasted passage',
    paragraphs: cleaned.length > 0 ? cleaned : paragraphs,
  };
}

export interface ExtractedHtmlText {
  plainText: string;
  formattedText: string;
}

const HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&', apos: "'", quot: '"', lt: '<', gt: '>', nbsp: ' ', ensp: ' ', emsp: ' ',
  ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  bull: '•', copy: '©', reg: '®', trade: '™', euro: '€', pound: '£',
};

function decodeHtmlText(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z][\da-z]+);/gi, (entity, name: string) => {
    if (!name.startsWith('#')) return Object.hasOwn(HTML_ENTITIES, name) ? HTML_ENTITIES[name] : entity;
    const hex = name[1].toLowerCase() === 'x';
    const value = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
    return value > 0 && value <= 0x10ffff && (value < 0xd800 || value > 0xdfff)
      ? String.fromCodePoint(value)
      : '�';
  });
}

const HTML_TOKEN = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<\/?[a-z](?:[^"'<>]|"[^"]*"|'[^']*')*>|[^<]+|</gi;
const HTML_BLOCK = /^(?:address|article|aside|br|div|figcaption|figure|footer|header|hr|main|nav|p|pre|section|t[drh])$/;
const HTML_HIDDEN = /^(?:script|style|template|noscript|iframe|textarea|title|head)$/;

/** Extract text and a Markdown-style representation using strings only. */
export function extractPlainAndFormattedFromHtml(html: string): ExtractedHtmlText {
  const plain: string[] = [];
  const formatted: string[] = [];
  const runs: { text: string; marker: string }[] = [];
  const lists: { tag: string; next: number }[] = [];
  const hidden: string[] = [];
  let bold = 0;
  let italic = 0;
  let quotes = 0;
  let heading = '';
  let listPrefix = '';

  function flush() {
    const raw = runs.map(({ text }) => text).join('').replace(/\s+/g, ' ').trim();
    const rich = runs.splice(0).map(({ text, marker }) => {
      if (!marker || !text.trim()) return text;
      return text.replace(/^(\s*)([\s\S]*?)(\s*)$/, `$1${marker}$2${marker}$3`);
    }).join('').replace(/\s+/g, ' ').trim();
    if (!raw) return;
    plain.push(listPrefix + raw);
    formatted.push((quotes > 0 ? '> ' : '') + heading + listPrefix + rich);
    listPrefix = '';
  }

  for (const [token] of html.matchAll(HTML_TOKEN)) {
    if (token.startsWith('<!')) continue;
    const tag = token.match(/^<(\/?)([\w:-]+)(?=[\s/>])/);
    if (!tag) {
      if (hidden.length > 0) continue;
      const text = decodeHtmlText(token).replace(/\s+/g, ' ');
      const marker = (bold > 0 ? '**' : '') + (italic > 0 ? '*' : '');
      const last = runs.at(-1);
      if (last?.marker === marker) last.text += text;
      else runs.push({ text, marker });
      continue;
    }

    const closing = tag[1] === '/';
    const name = tag[2].toLowerCase();
    const hiddenTag = hidden.at(-1);
    if (hiddenTag) {
      if (closing && name === hiddenTag) hidden.pop();
      else if (!closing && !/^(?:script|style|textarea|title|iframe)$/.test(hiddenTag) && HTML_HIDDEN.test(name)) hidden.push(name);
      continue;
    }
    if (HTML_HIDDEN.test(name)) {
      if (!closing) hidden.push(name);
      continue;
    }

    const direction = closing ? -1 : 1;
    if (name === 'strong' || name === 'b') bold = Math.max(0, bold + direction);
    if (name === 'em' || name === 'i') italic = Math.max(0, italic + direction);
    if (name === 'blockquote') {
      flush();
      quotes = Math.max(0, quotes + direction);
    }
    if (/^h[1-6]$/.test(name)) {
      flush();
      heading = closing ? '' : '#'.repeat(Number(name[1])) + ' ';
    }
    if (name === 'ol' || name === 'ul') {
      flush();
      if (closing) lists.pop();
      else lists.push({ tag: name, next: 1 });
    }
    if (name === 'li') {
      flush();
      const list = lists.at(-1);
      listPrefix = closing ? '' : list?.tag === 'ol' ? `${list.next++}. ` : '• ';
    }
    if (HTML_BLOCK.test(name)) flush();
  }
  flush();
  return { plainText: plain.join('\n\n'), formattedText: formatted.join('\n\n') };
}
