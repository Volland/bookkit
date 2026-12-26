// The one place that knows Eddie Doc: it reads the marks of a PDF or Word file and puts answers on
// a PDF. It works on a copy of the sent text, never on the manuscript.
import { spawnSync } from 'node:child_process';
import { BookError, EXIT, type Io } from '../io.js';

export const EDDIE = 'eddie';
export const EDDIE_MINIMUM = '1.5.0';
const INSTALL = 'install it from https://github.com/Volland/eddie-doc';

export function requireEddie(io: Io): void {
  const version = io.programs.version(EDDIE);
  if (version === null) throw new BookError(`Eddie Doc reads marked files and \`${EDDIE}\` is not installed; ${INSTALL}. Nothing changed`, EXIT.failed);
  if (version !== 'unknown' && version.localeCompare(EDDIE_MINIMUM, undefined, { numeric: true }) < 0) {
    throw new BookError(`Eddie Doc ${version} is installed and ${EDDIE_MINIMUM} or newer is needed; ${INSTALL}. Nothing changed`, EXIT.failed);
  }
}

function run(io: Io, cwd: string, args: string[]): string {
  const ran = spawnSync(io.env.BOOKKIT_EDDIE || EDDIE, args, { cwd, env: io.env, encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 26 });
  if (ran.status !== 0) throw new BookError(`eddie ${args[0]} failed: ${(ran.stderr || String(ran.error ?? '')).trim().split('\n').slice(-3).join(' ')}`, EXIT.failed);
  return ran.stdout;
}

function json<T>(io: Io, cwd: string, args: string[]): T {
  const out = run(io, cwd, args);
  try {
    return JSON.parse(out) as T;
  } catch {
    throw new BookError(`eddie ${args[0]} did not return the JSON this version of the tool reads`, EXIT.failed);
  }
}

export interface Mark {
  id: string;
  number: number;
  /** comment, replace, insert, strikeout, highlight, ... */
  kind: string;
  /** open, review, unmatched or resolved. */
  bucket: string;
  score: number | null;
  comment: string;
  author: string;
  markedText: string;
  anchoredText: string;
  suggestedText?: string;
  beforeText?: string;
}

/** `source` is the text the file was made from, relative to `cwd`, as `file` is. */
export function readMarks(io: Io, cwd: string, source: string, file: string): Mark[] {
  run(io, cwd, ['open', source, file, '--no-anchor', '--root', '.', '--json']);
  const listed = json<{ items: Partial<Mark>[] }>(io, cwd, ['list', source, '--root', '.', '--json']).items;
  const extracted = new Map(json<Partial<Mark>[]>(io, cwd, ['extract', file, '--json']).map((m) => [m.id, m]));
  return listed.map((item, i) => {
    const more = extracted.get(item.id) ?? {};
    return {
      id: String(item.id),
      number: item.number ?? i + 1,
      kind: String(item.kind ?? 'comment'),
      bucket: String(item.bucket ?? 'open'),
      score: item.score ?? null,
      comment: String(item.comment ?? ''),
      author: String(item.author ?? ''),
      markedText: String(item.markedText ?? ''),
      anchoredText: String(item.anchoredText ?? ''),
      suggestedText: more.suggestedText,
      beforeText: more.beforeText,
    };
  });
}

/** A new PDF with the marks of the review and the given answers on it. */
export function answerPdf(io: Io, cwd: string, source: string, fresh: string, out: string, replies: { id: string; text: string }[], author: string): void {
  for (const r of replies) run(io, cwd, ['reply', source, r.id, r.text, '--author', author, '--root', '.']);
  run(io, cwd, ['stamp', fresh, source, '-o', out, '--root', '.']);
}
