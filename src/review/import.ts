// Comments of people, from a Markdown or CSV file, as one finished review.
import { snapshot } from '../history.js';
import { BookError, today, type Io } from '../io.js';
import { requireFile } from '../project.js';
import { reviewerNote, writeReview, type Finding } from '../reviews.js';
import { identity, KINDS, SEVERITIES } from './findings.js';

export interface Comment {
  quote: string;
  note: string;
  kind: string;
  severity: Finding['severity'];
}

/** Rows of a CSV file with quoted fields, a doubled quote standing for one. */
export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const clean = (c: Partial<Comment> & { note: string }): Comment => ({
  quote: c.quote?.trim() ?? '',
  note: c.note.trim(),
  kind: (KINDS as readonly string[]).includes(c.kind ?? '') ? c.kind! : 'query',
  severity: (SEVERITIES as readonly string[]).includes(c.severity ?? '') ? c.severity! : 'major',
});

export function parseComments(name: string, text: string): Comment[] {
  if (name.endsWith('.csv')) {
    const [head, ...rows] = csvRows(text);
    const columns = (head ?? []).map((h) => h.trim().toLowerCase());
    const note = columns.findIndex((c) => c === 'note' || c === 'comment');
    if (note < 0) throw new BookError('the CSV file needs a column `comment` or `note`, and may have `quote`, `kind` and `severity`');
    const cell = (r: string[], n: string) => r[columns.indexOf(n)] ?? '';
    return rows.filter((r) => (r[note] ?? '').trim()).map((r) => clean({ note: r[note]!, quote: cell(r, 'quote'), kind: cell(r, 'kind').trim(), severity: cell(r, 'severity').trim() as Finding['severity'] }));
  }
  // Markdown: one comment per list item or paragraph; lines starting with `>` are the quote.
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n|\n(?=\s*(?:[-*]|\d+\.)\s)/);
  const out: Comment[] = [];
  let quote = '';
  for (const block of blocks) {
    const rows = block.split('\n').map((l) => l.replace(/^\s*(?:[-*]|\d+\.)\s+/, '')).filter((l) => !/^\s*#/.test(l));
    const quoted = rows.filter((l) => l.startsWith('>')).map((l) => l.replace(/^>\s?/, ''));
    const note = rows.filter((l) => !l.startsWith('>')).join(' ').trim();
    if (quoted.length) quote = quoted.join(' ');
    if (note) {
      out.push(clean({ note, quote }));
      quote = '';
    }
  }
  return out;
}

// @tg: implements:: [[openspec:editorial-review#Human reviews]]
export function importComments(root: string, io: Io, ref: string, name: string, text: string, o: { by: string; role: string }): { path: string; findings: number } {
  const file = requireFile(root, ref);
  const comments = parseComments(name.toLowerCase(), text);
  if (!comments.length) throw new BookError(`no comment found in ${name}`, 1);
  const findings = comments.map((c, i) => ({ target: file.path, ...c, status: 'open' as const, finding: identity(o.role, c.kind, c.quote || `${c.note} ${i}`) }));
  const path = writeReview(root, { role: o.role, by: reviewerNote(root, o.by), status: 'open', chapters: [{ path: file.path, fingerprint: snapshot(root, file.text) }], findings }, today(io));
  return { path, findings: findings.length };
}
