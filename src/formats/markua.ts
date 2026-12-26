// Markua chapters, the format of Leanpub, written in Markdown with typed edges. Notes are read by
// ../markdown.ts; only chapters go through a format.
import { EDGE_LINE, lines, linkWords, outsideCode, parseNote, stripInlineCode, type Line } from '../markdown.js';
import type { Block, Clean, Format, Leftover, Passage, RunningLine } from './format.js';

/**
 * The chapter as readers see it: no front matter, typed edges, link sections or notes to the
 * author, and wiki links turned into words. Code is left exactly as written.
 */
// @tg: implements:: [[openspec:book-graph#Graph lines never reach readers]]
export function cleanChapter(text: string): Clean {
  const note = parseNote(text);
  const out: Line[] = [];
  const leftovers: Leftover[] = [];
  let skipLevel = 0;
  let comment = '';
  for (const line of lines(note.body, note.offset)) {
    if (line.code) {
      if (!skipLevel && !comment) out.push(line);
      continue;
    }
    let s = line.text;
    if (comment) {
      const end = s.indexOf(comment);
      if (end < 0) continue;
      s = s.slice(end + comment.length);
      comment = '';
      if (!s.trim()) continue;
    }
    const heading = /^(#{1,6})\s+(.*?)\s*(\{.*\})?\s*$/.exec(s);
    if (heading) {
      const level = heading[1]!.length;
      if (skipLevel && level <= skipLevel) skipLevel = 0;
      if (!skipLevel && heading[2]!.toLowerCase() === 'links') skipLevel = level;
    }
    if (skipLevel) continue;
    if (/^\s*%%/.test(s)) {
      // `%% note` is one line; a lone `%%` opens a block that the next `%%` closes.
      if (s.trim() === '%%') comment = '%%';
      continue;
    }
    if (EDGE_LINE.test(s)) continue;
    const before = s;
    s = outsideCode(s, (p) => p.replace(/<!--.*?-->/g, ''));
    const open = stripInlineCode(s).indexOf('<!--');
    if (open >= 0) {
      comment = '-->';
      s = s.slice(0, s.indexOf('<!--'));
    }
    if (s !== before && !s.trim()) continue;
    if (/(^|\s)-?[A-Za-z_][\w-]*::\s*\[\[/.test(stripInlineCode(s))) leftovers.push({ line: line.n, what: 'a typed edge inside a sentence' });
    s = outsideCode(s, (p) => p.replace(/(!?)\[\[([^\]]+)\]\]/g, (all, bang: string, target: string) => (bang ? all : linkWords(target))));
    const rest = stripInlineCode(s);
    if (rest.includes('![[')) leftovers.push({ line: line.n, what: 'an embedded note or file (`![[...]]`)' });
    else if (rest.includes('[[')) leftovers.push({ line: line.n, what: 'an unreadable wiki link' });
    out.push({ ...line, text: s });
  }
  // Removed lines leave runs of blank lines; one is enough outside code.
  const kept = out.filter((l, i) => l.code || l.text.trim() !== '' || (i > 0 && (out[i - 1]!.code || out[i - 1]!.text.trim() !== '')));
  while (kept.length && !kept[kept.length - 1]!.code && !kept[kept.length - 1]!.text.trim()) kept.pop();
  return { lines: kept, leftovers };
}

export const joinLines = (ls: Line[]): string => ls.map((l) => l.text).join('\n');

export const cleanText = (text: string): string => joinLines(cleanChapter(text).lines);

/** Runs of prose lines and of code lines, without the blank lines between them. */
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  let apart = true;
  for (const l of cleanChapter(text).lines) {
    const kind = l.code ? 'code' : 'prose';
    const last = out.at(-1);
    if (!l.code && !l.text.trim()) apart = true;
    else if (!apart && last?.kind === kind) last.lines.push(l);
    else {
      out.push({ kind, lines: [l] });
      apart = false;
    }
  }
  return out;
}

/**
 * The published text in a comparable form: white space in prose is one space, white space in
 * code is kept, because indentation has a meaning there.
 */
export const normalized = (text: string): string =>
  blocks(text)
    .map((b) => (b.kind === 'code' ? joinLines(b.lines) : b.lines.map((l) => l.text).join(' ').replace(/\s+/g, ' ').trim()))
    .join('\n');

/** Prose only: no code, no markup lines, no graph lines. */
export function proseText(text: string): string {
  return cleanChapter(text)
    .lines.filter((l) => !l.code)
    .map((l) => stripInlineCode(l.text).replace(/^\{.*\}\s*$/, ''))
    .join('\n');
}

export function wordCount(text: string): number {
  return proseText(text).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
}

/** The lines a reader reads as running text: no code, markup, tables, headings or graph lines. */
export function runningLines(chapter: string): RunningLine[] {
  const out: RunningLine[] = [];
  for (const line of cleanChapter(chapter).lines) {
    if (line.code) continue;
    let s = line.text;
    if (/^\s*(#{1,6}\s|\||\{[^}]*\}\s*$|\*\s?\*\s?\*\s*$|---+\s*$|\[\^[^\]]+\]:|!\[|:::)/.test(s)) continue;
    s = stripInlineCode(s)
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[\^[^\]]+\]|\[@[^\]]*\]/g, '')
      .replace(/^\s*(?:[ABDEITWXQ]>|>)\s?/, '')
      .replace(/\*\*|__|(?<![\w*])\*(?=\S)|(?<=\S)\*(?![\w*])/g, '');
    out.push({ n: line.n, text: s });
  }
  return out;
}

/** The text as readers see it, without the block attributes of Markua. */
export function readerText(text: string): string {
  return `${cleanText(text)
    .split('\n')
    .filter((l) => !/^\{[^}]*\}\s*$/.test(l))
    .map((l) => l.replace(/^([ABDEITWXQ])> ?/, '> '))
    .join('\n')
    .trim()}\n`;
}

/** The text with front matter, graph lines and notes to the author blanked, at the same length. */
export function searchable(text: string): string {
  const note = parseNote(text);
  const head = text.slice(0, text.length - note.body.length).replace(/[^\n]/g, ' ');
  let comment = false;
  const body = lines(note.body)
    .map((l) => {
      const toggle = !l.code && l.text.trim() === '%%';
      const hide = comment || toggle || (!l.code && (EDGE_LINE.test(l.text) || /^\s*%%/.test(l.text)));
      if (toggle) comment = !comment;
      return hide ? ' '.repeat(l.text.length) : l.text;
    })
    .join('\n');
  return head + body;
}

export const markua: Format = {
  name: 'markua',
  blocks,
  clean: cleanChapter,
  text: cleanText,
  reader: readerText,
  covered: normalized,
  running: runningLines,
  words: wordCount,
  searchable,
  replace: (text: string, at: Passage): string => text.slice(0, at.start) + at.text + text.slice(at.end),
};
