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

export interface Image {
  alt: string;
  ref: string;
}

/** The images of a text. A caption may hold brackets; an example in code is no image. */
export function images(text: string): Image[] {
  const all = lines(text);
  const whole = all.map((l) => l.text).join('\n');
  // Blanked at the same length, so that a caption is taken from the text as it is written.
  const prose = all.map((l) => (l.code ? ' '.repeat(l.text.length) : l.text.replace(/`+[^`]*`+/g, (c) => ' '.repeat(c.length)))).join('\n');
  return [...prose.matchAll(/!\[((?:[^\][]|\[[^\]]*\])*)\]\(\s*([^)\s]+)/g)].map((m) => ({ alt: whole.slice(m.index + 2, m.index + 2 + m[1]!.length).trim(), ref: m[2]! }));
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

export const sha = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 20);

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

/** The file names a note links to, in typed edges and in sentences. */
export const linkedNames = (text: string): Set<string> =>
  new Set(lines(parseNote(text).body).flatMap((l) => (l.code ? [] : [...stripInlineCode(l.text).matchAll(/\[\[([^\]|#]+)/g)].map((m) => m[1]!.trim().replace(/^.*\//, '').replace(/\.md$/, '')))));

export function edgeLine(name: string, target: string, props: Record<string, unknown> = {}): string {
  const entries = Object.entries(props)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? JSON.stringify(v.replace(/\s*\n\s*/g, ' ')) : JSON.stringify(v)}`);
  return `${name}:: [[${target}]]${entries.length ? ` {${entries.join(', ')}}` : ''}`;
}
