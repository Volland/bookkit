import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { BookError } from './io.js';
import { noteTypes, parseNote, wordCount } from './markdown.js';

export const BOOK_NOTE = 'manuscript/book.md';
export const BOOK_TXT = 'manuscript/Book.txt';

export function findRoot(from: string): string {
  let dir = resolve(from);
  for (;;) {
    if (existsSync(join(dir, BOOK_TXT))) return dir;
    const up = dirname(dir);
    if (up === dir) throw new BookError(`not inside a book (no ${BOOK_TXT} in ${resolve(from)} or above)`);
    dir = up;
  }
}

export const read = (root: string, rel: string): string => readFileSync(join(root, rel), 'utf8');
export const readIf = (root: string, rel: string): string | null => (existsSync(join(root, rel)) ? read(root, rel) : null);

export function write(root: string, rel: string, text: string | Buffer): void {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
}

/** Write only when the content differs; returns true when it did. */
export function put(root: string, rel: string, text: string): boolean {
  if (readIf(root, rel) === text) return false;
  write(root, rel, text);
  return true;
}

export function walk(root: string, dir: string, ext = ''): string[] {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs)
    .sort()
    .flatMap((f) => {
      const p = join(abs, f);
      const rel = relative(root, p).split(sep).join('/');
      return statSync(p).isDirectory() ? walk(root, rel, ext) : f.endsWith(ext) ? [rel] : [];
    });
}

export type Matter = 'front' | 'main' | 'back';
export interface Entry {
  /** The name as written in Book.txt. */
  name: string;
  matter: Matter;
}

const MARKER = /^\{?(frontmatter|mainmatter|backmatter):?\}?$/i;

export function parseBookTxt(text: string): Entry[] {
  let matter: Matter = 'main';
  const out: Entry[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = MARKER.exec(line);
    if (m) matter = m[1]!.toLowerCase().replace('matter', '') as Matter;
    else out.push({ name: line, matter });
  }
  return out;
}

export const bookEntries = (root: string): Entry[] => parseBookTxt(read(root, BOOK_TXT));

export const STAGED_ROLES = ['chapter', 'introduction'];
export const MATTER_ROLES = [
  'dedication', 'foreword', 'preface', 'acknowledgments', 'introduction', 'chapter',
  'afterword', 'appendix', 'glossary', 'bibliography', 'index', 'colophon', 'part',
];

export interface BookFile {
  /** Path from the book root, `manuscript/ch01.md`. */
  path: string;
  /** Short name used on the command line, `ch01`. */
  id: string;
  matter: Matter;
  exists: boolean;
  types: string[];
  data: Record<string, unknown>;
  role: string;
  stage: string;
  title: string;
  text: string;
}

export const isPart = (f: BookFile): boolean => f.role === 'part';

export function bookFile(root: string, name: string, matter: Matter): BookFile {
  const path = `manuscript/${name}`;
  const text = readIf(root, path);
  const note = parseNote(text ?? '');
  const types = noteTypes(note.data);
  const role = types.some((t) => t === 'Part' || t === 'BookPart') ? 'part' : String(note.data.role ?? 'chapter');
  const heading = /^#\s+(.*?)\s*(\{.*\})?\s*$/m.exec(note.body)?.[1];
  const id = name.replace(/\.[^.]+$/, '');
  return {
    path,
    id,
    matter,
    exists: text !== null,
    types,
    data: note.data,
    role,
    stage: role === 'part' ? '' : String(note.data.stage ?? ''),
    title: heading ?? id,
    text: text ?? '',
  };
}

/** The files of the book in reading order. */
export const bookFiles = (root: string): BookFile[] => bookEntries(root).map((e) => bookFile(root, e.name, e.matter));

/** A listed file by its id (`ch01`), its name (`ch01.md`) or its path. */
export function requireFile(root: string, ref: string): BookFile {
  const want = ref.replace(/^manuscript\//, '').replace(/\.md$/, '');
  const found = bookFiles(root).find((f) => f.id === want);
  if (!found?.exists) throw new BookError(`no file \`${ref}\` in ${BOOK_TXT}`);
  return found;
}

export const words = (f: BookFile): number => wordCount(f.text);
