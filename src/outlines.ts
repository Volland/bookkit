// The outline of a chapter as a list of sections, whether an agent or the author wrote it.
import { EDGE_LINE, lines, parseNote } from './markdown.js';

const body = (text: string) => lines(parseNote(text).body).filter((l) => l.code || (!/^#\s/.test(l.text) && !EDGE_LINE.test(l.text)));

/** Whether anything is written below the title and the links. */
export const hasOutline = (text: string): boolean => body(text).some((l) => /[\p{L}\p{N}]/u.test(l.text));

export const sameHeading = (a: string, b: string): boolean => plainHeading(a) === plainHeading(b);
const plainHeading = (s: string): string => s.replace(/\s*\{[^}]*\}\s*$/, '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** The headings of an outline; in a plain list, its first-level items. */
export function outlineSections(text: string): string[] {
  const rows = body(text).filter((l) => !l.code);
  const headings = rows.flatMap((l) => /^##\s+(.*?)\s*$/.exec(l.text)?.[1] ?? []).filter((h) => !sameHeading(h, 'Links'));
  if (headings.length) return headings;
  return rows.flatMap((l) => /^[-*+]\s+(\S.*?)\s*$/.exec(l.text)?.[1] ?? /^\d+[.)]\s+(\S.*?)\s*$/.exec(l.text)?.[1] ?? []);
}

export interface Section {
  heading: string;
  /** Character positions: the heading line, the text below it and its end. */
  start: number;
  body: number;
  end: number;
}

/** The second-level sections of a text, by position, so one can change and the rest stays. */
export function sectionsOf(text: string): Section[] {
  const note = parseNote(text);
  const out: Section[] = [];
  let at = text.length - note.body.length;
  for (const l of lines(note.body)) {
    // The rows were split at \n with an optional \r before it.
    const end = text.indexOf('\n', at) < 0 ? text.length : text.indexOf('\n', at) + 1;
    const h = l.code ? null : /^(#{1,2})\s+(.*?)\s*$/.exec(l.text);
    if (h) {
      if (out.length && out.at(-1)!.end < 0) out.at(-1)!.end = at;
      if (h[1] === '##') out.push({ heading: h[2]!, start: at, body: end, end: -1 });
    }
    at = end;
  }
  if (out.length && out.at(-1)!.end < 0) out.at(-1)!.end = text.length;
  return out;
}

/** Text an agent wrote for inside a section: no heading of the section or above its level. */
export function nested(text: string, heading?: string): string {
  const rows = lines(text.trim()).map((l) => (l.code ? l.text : l.text.replace(/^#{1,2}(?=\s)/, '###')));
  if (heading && sameHeading(rows[0]!.replace(/^#+\s+/, ''), heading) && /^#/.test(rows[0]!)) rows.shift();
  return rows.join('\n').trim();
}
