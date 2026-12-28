// `[@citekey]` resolved from the source notes, the same way for every format.
import { basename } from 'node:path';
import { lines, noteTypes, outsideCode, parseNote } from '../markdown.js';
import { read, walk } from '../project.js';

export interface Source {
  key: string;
  authors: string[];
  year: string;
  title: string;
  venue: string;
  publisher: string;
  url: string;
  doi: string;
}

const SOURCE_DIRS = ['resources', 'papers', 'notes', 'material'];
const CITATION = /\[@([^\]]+)\](?![([])/g;

/** Every note a citation can name. */
export const sourceNotes = (root: string): string[] =>
  SOURCE_DIRS.flatMap((dir) => walk(root, dir, '.md')).filter((file) => noteTypes(parseNote(read(root, file)).data).includes('Source'));

export function sources(root: string): Map<string, Source> {
  const out = new Map<string, Source>();
  for (const file of sourceNotes(root)) {
    const { data, body } = parseNote(read(root, file));
    const key = String(data.citekey ?? basename(file, '.md'));
    const s = (v: unknown) => (v === undefined || v === null ? '' : String(v));
    out.set(key, {
      key,
      authors: Array.isArray(data.authors) ? data.authors.map(String) : data.authors ? [String(data.authors)] : [],
      year: s(data.year),
      title: s(data.title) || /^#\s+(.*)$/m.exec(body)?.[1] || key,
      venue: s(data.venue),
      publisher: s(data.publisher),
      url: s(data.url),
      doi: s(data.doi),
    });
  }
  return out;
}

const surname = (name: string): string => (name.includes(',') ? name.split(',')[0]! : name.trim().split(/\s+/).pop()!);

export function shortCite(s: Source): string {
  const who = s.authors.length === 0 ? s.title : s.authors.length > 2 ? `${surname(s.authors[0]!)} et al.` : s.authors.map(surname).join(' and ');
  return s.year ? `${who} ${s.year}` : who;
}

export function entry(s: Source): string {
  const stop = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
  return [
    s.authors.length ? stop(s.authors.join(', ')) : '',
    s.year ? `${s.year}.` : '',
    stop(`*${s.title}*`),
    s.venue ? stop(s.venue) : '',
    s.publisher ? stop(s.publisher) : '',
    s.doi ? `<https://doi.org/${s.doi}>` : s.url ? `<${s.url}>` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export interface Cited {
  text: string;
  used: string[];
  missing: { key: string; line: number }[];
}

// @tg: implements:: [[openspec:book-build#Bibliography]]
export function cite(text: string, all: Map<string, Source>): Cited {
  const used: string[] = [];
  const missing: { key: string; line: number }[] = [];
  const rows = lines(text).map((l) => {
    if (l.code) return l.text;
    return outsideCode(l.text, (part) =>
      part.replace(CITATION, (whole, inner: string) => {
        const items = inner.split(/;\s*@/).map((item) => {
          const [key, ...rest] = item.split(',');
          return { key: key!.trim(), locator: rest.join(',').trim() };
        });
        const unknown = items.filter((i) => !all.has(i.key));
        if (unknown.length) {
          missing.push(...unknown.map((u) => ({ key: u.key, line: l.n })));
          return whole;
        }
        used.push(...items.map((i) => i.key));
        return `(${items.map((i) => shortCite(all.get(i.key)!) + (i.locator ? `, ${i.locator}` : '')).join('; ')})`;
      }),
    );
  });
  return { text: rows.join('\n'), used, missing };
}

/** The list of cited sources only, sorted the way a reader looks them up. */
export function bibliography(keys: string[], all: Map<string, Source>): string {
  return [...new Set(keys)]
    .map((k) => all.get(k)!)
    .sort((a, b) => shortCite(a).localeCompare(shortCite(b)))
    .map((s) => `- ${entry(s)}`)
    .join('\n');
}
