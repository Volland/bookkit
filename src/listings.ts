// Code printed in the book comes from real files in code/ and is known to run.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, extname, join, resolve, sep } from 'node:path';
import { FENCE, lines, noteTypes, parseEdges, parseNote, sha } from './markdown.js';
import { put, read, readIf, walk, write, type BookFile } from './project.js';
import { today, type Io } from './io.js';

const DIRECTIVE = /^%% snippet: (?<path>[^#\s]+)(?:#(?<anchor>[\w.-]+))?\s*$/;
const MARK = /^\s*(?:--|%|#|\/\/|;)\s*(?:ANCHOR(_END)?:|#?(end)?region\b)\s*([\w.-]+)?\s*$/;
const LANGS: Record<string, string> = {
  '.py': 'python', '.ts': 'typescript', '.js': 'javascript', '.rs': 'rust', '.go': 'go', '.sh': 'bash',
  '.json': 'json', '.yaml': 'yaml', '.yml': 'yaml', '.toml': 'toml', '.sql': 'sql', '.cypher': 'cypher',
  '.elpi': 'elpi', '.lean': 'lean', '.java': 'java', '.c': 'c', '.cpp': 'cpp', '.rb': 'ruby', '.out': 'text',
};
const CODE_COLUMNS: Record<string, number> = { '6x9in': 64, '7x10in': 76, '7.5x9.25in': 80, '8.5x11in': 92, '5x8in': 52, '5.5x8.5in': 58 };
const EMOJI = /([↔✝])(?!︎)/g;

export const codeColumns = (trim: string, override = 0): number => override || CODE_COLUMNS[trim] || 64;

export class ListingError extends Error {}

/** A whole file, or one marked region of it with its common indentation removed. */
// @tg: implements:: [[openspec:code-listings#Listings from real files]]
export function readSnippet(root: string, path: string, anchor?: string): string {
  const base = resolve(root, 'code');
  const file = resolve(base, path);
  if (!file.startsWith(base + sep)) throw new ListingError(`code/${path} leaves the code folder`);
  if (!existsSync(file)) throw new ListingError(`code/${path} does not exist`);
  const source = readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inside = !anchor;
  let found = !anchor;
  for (const line of source) {
    const m = MARK.exec(line);
    if (m) {
      if (anchor && m[3] === anchor) {
        inside = !(m[1] || m[2]);
        found = true;
      }
      continue;
    }
    if (inside) out.push(line);
  }
  if (!found) throw new ListingError(`region '${anchor}' not found in code/${path}`);
  if (anchor) {
    const indent = Math.min(...out.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length), Infinity);
    if (Number.isFinite(indent)) for (let i = 0; i < out.length; i++) out[i] = out[i]!.slice(indent);
  }
  return out.join('\n').replace(/^\n+|\n+$/g, '').replace(EMOJI, '$1︎');
}

/** Break program output wider than the page at a space; engine messages cannot be shortened at the source. */
export function wrapOutput(body: string, columns: number): string {
  const out: string[] = [];
  for (let line of body.split('\n')) {
    while (line.length > columns) {
      const start = line.length - line.trimStart().length + 1;
      const cut = line.lastIndexOf(' ', columns);
      if (cut < start) break;
      out.push(line.slice(0, cut));
      line = `  ${line.slice(cut + 1)}`;
    }
    out.push(line);
  }
  return out.join('\n');
}

export interface Listed {
  path: string;
  anchor?: string;
  /** Line of the directive in the chapter. */
  line: number;
  printed: string | null;
  expected: string;
  lang: string;
  error?: string;
}

interface Rendered {
  text: string;
  listings: Listed[];
}

/** The chapter with every snippet directive followed by the current code. */
export function renderSnippets(root: string, text: string, columns: number): Rendered {
  const all = text.split('\n');
  const inCode = lines(text).map((l) => l.code);
  const out: string[] = [];
  const listings: Listed[] = [];
  for (let i = 0; i < all.length; ) {
    const m = inCode[i] ? null : DIRECTIVE.exec(all[i]!);
    out.push(all[i]!);
    i++;
    if (!m) continue;
    const { path, anchor } = m.groups as { path: string; anchor?: string };
    let old: string | null = null;
    let end = i;
    const open = i < all.length ? FENCE.exec(all[i]!) : null;
    if (open) {
      let j = i + 1;
      while (j < all.length && all[j]!.trimEnd() !== open[1]) j++;
      old = all.slice(i + 1, j).join('\n');
      end = j + 1;
    }
    const lang = path.endsWith('.repl.out') ? 'text' : (LANGS[extname(path)] ?? 'text');
    try {
      let body = readSnippet(root, path, anchor);
      if (path.endsWith('.out')) body = wrapOutput(body, columns);
      listings.push({ path, anchor, line: i, printed: old, expected: body, lang });
      const fence = body.includes('```') ? '````' : '```';
      out.push(`${fence}${lang}`, body, fence);
    } catch (e) {
      if (!(e instanceof ListingError)) throw e;
      listings.push({ path, anchor, line: i, printed: old, expected: '', lang, error: e.message });
      out.push(...all.slice(i, end));
    }
    i = end;
  }
  return { text: out.join('\n'), listings };
}

export interface WideLine {
  line: number;
  width: number;
}

/** Code lines in a chapter wider than the printed page. */
// @tg: implements:: [[openspec:code-listings#Listings fit the page]]
export function wideLines(text: string, columns: number): WideLine[] {
  return lines(text)
    .filter((l) => l.code && !FENCE.test(l.text))
    .map((l) => ({ line: l.n, width: [...l.text.replace(/︎/g, '')].length }))
    .filter((l) => l.width > columns);
}

export interface ListingNote {
  id: string;
  file: string;
  source: string;
  region?: string;
  run: string;
  expected?: string;
}

export function listingNotes(root: string): ListingNote[] {
  return walk(root, 'notes', '.md').flatMap((file) => {
    const data = parseNote(read(root, file)).data;
    if (!noteTypes(data).includes('Listing') || !data.run) return [];
    const source = String(data.source ?? '').replace(/^code\//, '');
    return [{
      id: file.replace(/\.md$/, ''),
      file,
      source,
      region: data.region ? String(data.region) : undefined,
      run: String(data.run),
      expected: data.expected ? String(data.expected) : undefined,
    }];
  });
}

export interface RunResult {
  status: 'passing' | 'failing';
  date: string;
  fingerprint: string;
  detail?: string;
}

const RESULTS = '.book/listings.json';

export const listingResults = (root: string): Record<string, RunResult> =>
  JSON.parse(readIf(root, RESULTS) ?? '{}') as Record<string, RunResult>;

function codeFingerprint(root: string, l: ListingNote): string {
  const code = readIf(root, `code/${l.source}`) ?? '';
  const expected = l.expected ? (readIf(root, l.expected) ?? '') : '';
  return sha(`${l.run}\0${code}\0${expected}`);
}

/** 'unchecked' also when the code changed after the recorded run. */
export function listingState(root: string, l: ListingNote): 'passing' | 'failing' | 'unchecked' {
  const r = listingResults(root)[l.id];
  return r && r.fingerprint === codeFingerprint(root, l) ? r.status : 'unchecked';
}

/** Run every listing's command from the book folder and record the result. Only `book check --code` calls this. */
// @tg: implements:: [[openspec:code-listings#Listings are run]]
export function runListings(root: string, io: Io): Record<string, RunResult> {
  const results = listingResults(root);
  for (const l of listingNotes(root)) {
    const r = spawnSync(l.run, { cwd: root, shell: true, encoding: 'utf8', timeout: 300_000, env: { ...io.env, BOOK_STAGE: '1' } });
    let detail = r.status === 0 ? undefined : (r.stderr || r.stdout || String(r.error ?? '')).trim().split('\n').slice(-3).join('\n');
    if (r.status === 0 && l.expected) {
      const want = readIf(root, l.expected);
      if (want === null) detail = `expected output ${l.expected} does not exist`;
      else if (want.trimEnd() !== r.stdout.trimEnd()) detail = `output differs from ${l.expected}`;
    }
    results[l.id] = {
      status: r.status === 0 && !detail ? 'passing' : 'failing',
      date: today(io),
      fingerprint: codeFingerprint(root, l),
      ...(detail ? { detail } : {}),
    };
  }
  write(root, RESULTS, `${JSON.stringify(results, null, 2)}\n`);
  return results;
}

/** Refresh the printed code of every chapter. */
export function syncListings(root: string, files: BookFile[], columns: number): string[] {
  return files.filter((f) => f.exists && put(root, f.path, renderSnippets(root, f.text, columns).text)).map((f) => f.path);
}

/** The listing notes whose code a chapter prints. */
export function listingsOf(root: string, f: BookFile): ListingNote[] {
  const printed = renderSnippets(root, f.text, 64).listings.map((l) => l.path);
  const linked = (path: string) => parseEdges(read(root, path)).some((e) => e.name === 'appears_in' && basename(e.target, '.md') === f.id);
  return listingNotes(root).filter((n) => printed.includes(n.source) || linked(n.file));
}

export const hasCode = (root: string): boolean => existsSync(join(root, 'code'));
