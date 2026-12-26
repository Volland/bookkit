import { createHash } from 'node:crypto';
import { parse as parseYaml, parseDocument } from 'yaml';

export const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const FRONT = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/;
/** A typed edge line, with an optional list marker and minus sign. */
export const EDGE_LINE = /^\s*(?:[-*+]\s+)?-?([A-Za-z_][\w-]*)::(?:\s*\[\[([^\]]*)\]\]\s*(\{.*\})?)?\s*$/;

export interface Note {
  data: Record<string, unknown>;
  body: string;
  /** Lines the front matter takes, so body line numbers can be given for the file. */
  offset: number;
}

export function parseNote(text: string): Note {
  const m = FRONT.exec(text);
  if (!m) return { data: {}, body: text, offset: 0 };
  let data: unknown;
  try {
    data = parseYaml(m[1]!);
  } catch {
    data = {};
  }
  return {
    data: data && typeof data === 'object' ? (data as Record<string, unknown>) : {},
    body: text.slice(m[0].length),
    offset: m[0].split('\n').length - 1,
  };
}

export function noteTypes(data: Record<string, unknown>): string[] {
  const t = data.type;
  return Array.isArray(t) ? t.map(String) : typeof t === 'string' ? [t] : [];
}

/** Set front matter keys and keep everything else of the note as it was. `undefined` removes a key. */
export function setFront(text: string, values: Record<string, unknown>): string {
  const m = FRONT.exec(text);
  const doc = parseDocument(m ? m[1]! : '{}');
  if (!m) doc.contents = doc.createNode({}) as never;
  for (const [k, v] of Object.entries(values)) {
    if (v === undefined) doc.delete(k);
    else doc.set(k, v);
  }
  return `---\n${doc.toString().trimEnd()}\n---\n${m ? text.slice(m[0].length) : text}`;
}

export interface Line {
  text: string;
  /** True for fence lines and everything between them: never searched, never changed. */
  code: boolean;
  n: number;
}

export function lines(body: string, offset = 0): Line[] {
  let fence = '';
  return body.split(/\r?\n/).map((text, i) => {
    const m = FENCE.exec(text);
    let code = fence !== '';
    if (!fence && m) {
      fence = m[1]!;
      code = true;
    } else if (fence && m && m[1]![0] === fence[0] && m[1]!.length >= fence.length && text.trim() === m[1]) {
      fence = '';
    }
    return { text, code, n: i + 1 + offset };
  });
}

/** Apply `fn` to the parts of a prose line that are not inline code. */
export function outsideCode(text: string, fn: (s: string) => string): string {
  return text
    .split(/(`+[^`]*`+)/)
    .map((part, i) => (i % 2 ? part : fn(part)))
    .join('');
}

export const stripInlineCode = (text: string): string => text.replace(/(`+)[^`]*\1/g, ' ');

export function linkWords(target: string): string {
  const [ref, alias] = target.split('|');
  if (alias) return alias.trim();
  const [path, ...heading] = ref!.split('#');
  const name = path!.split('/').pop()!.trim();
  return name || heading.join(' ').replace(/^\^/, '').trim();
}

export interface Leftover {
  line: number;
  what: string;
}

export interface Clean {
  lines: Line[];
  /** Graph syntax that would still reach a reader; a build fails when this is not empty. */
  leftovers: Leftover[];
}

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

export const sha = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 20);

/**
 * The published text in a comparable form: white space in prose is one space, white space in
 * code is kept, because indentation has a meaning there.
 */
export function normalized(text: string): string {
  const out: string[] = [];
  let prose: string[] = [];
  const flush = () => {
    const joined = prose.join(' ').replace(/\s+/g, ' ').trim();
    if (joined) out.push(joined);
    prose = [];
  };
  for (const l of cleanChapter(text).lines) {
    if (l.code) {
      flush();
      out.push(l.text);
    } else if (!l.text.trim()) flush();
    else prose.push(l.text);
  }
  flush();
  return out.join('\n');
}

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

export interface Edge {
  name: string;
  target: string;
  props: Record<string, unknown>;
  line: number;
}

export function parseEdges(text: string): Edge[] {
  const note = parseNote(text);
  const out: Edge[] = [];
  for (const l of lines(note.body, note.offset)) {
    if (l.code) continue;
    const m = EDGE_LINE.exec(l.text);
    if (!m || m[2] === undefined) continue;
    let props: Record<string, unknown> = {};
    if (m[3]) {
      try {
        props = (parseYaml(m[3]) as Record<string, unknown>) ?? {};
      } catch {
        props = {};
      }
    }
    out.push({ name: m[1]!, target: m[2].split('|')[0]!.trim(), props, line: l.n });
  }
  return out;
}

export function edgeLine(name: string, target: string, props: Record<string, unknown> = {}): string {
  const entries = Object.entries(props)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? JSON.stringify(v.replace(/\s*\n\s*/g, ' ')) : JSON.stringify(v)}`);
  return `${name}:: [[${target}]]${entries.length ? ` {${entries.join(', ')}}` : ''}`;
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
