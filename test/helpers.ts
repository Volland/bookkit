import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, chmodSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { main } from '../dist/cli.js';
import { realPrograms, packageVersion, type Io } from '../dist/io.js';
import { editConfig } from '../dist/config.js';
import { setFront, parseNote } from '../dist/markdown.js';
import { wordCount } from '../dist/formats/markua.js';
import { walk } from '../dist/project.js';

export const temp = (): string => mkdtempSync(join(tmpdir(), 'bk-'));

export interface Fake extends Io {
  lines: string[];
  asked: string[];
  answers: string[];
}

export interface FakeOptions {
  interactive?: boolean;
  answers?: string[];
  env?: Record<string, string>;
  version?: string;
  /** Fake versions by program; null means not installed. Others are the real ones. */
  programs?: Record<string, string | null>;
  cwd?: string;
}

export function profileDir(name = 'Test Author'): string {
  const dir = temp();
  mkdirSync(join(dir, 'profiles'), { recursive: true });
  writeFileSync(join(dir, 'profiles', 'me.md'), `---\nname: ${name}\nlinks: []\n---\nWrites about testing.\n`);
  return dir;
}

const cache = new Map<string, string | null>();

export function fakeIo(o: FakeOptions = {}): Fake {
  const answers = [...(o.answers ?? [])];
  const io: Fake = {
    cwd: o.cwd ?? temp(),
    // No test talks to an Ollama that happens to run on the machine.
    env: { ...process.env, BOOKKIT_CONFIG_DIR: profileDir(), OLLAMA_HOST: '127.0.0.1:9', ...o.env },
    interactive: o.interactive ?? false,
    lines: [],
    asked: [],
    answers,
    out: (l) => void io.lines.push(l),
    async ask(q) {
      io.asked.push(q);
      const a = io.answers.shift();
      if (a !== undefined) return a;
      // Offered after every new book; no test starts an agent by accident.
      if (q.startsWith('Be interviewed')) return '';
      if (/\[y\/N\]/.test(q)) return 'y';
      throw new Error(`no answer for: ${q}`);
    },
    programs: {
      version(name) {
        if (o.programs && name in o.programs) return o.programs[name]!;
        if (name === 'epubcheck') return null;
        if (!cache.has(name)) cache.set(name, realPrograms.version(name));
        return cache.get(name)!;
      },
    },
    version: o.version ?? packageVersion(),
    now: () => new Date(),
  };
  return io;
}

export interface Run {
  code: number;
  out: string;
}

export interface Book {
  dir: string;
  io: Fake;
  run(...argv: string[]): Promise<Run>;
  /** Run as a person at a terminal who says yes. */
  yes(...argv: string[]): Promise<Run>;
  read(rel: string): string;
  write(rel: string, text: string): void;
  has(rel: string): boolean;
  set(values: Record<string, unknown>): void;
  data(rel: string): Record<string, unknown>;
}

export function book(dir: string, io: Fake): Book {
  const run = async (interactive: boolean, argv: string[]): Promise<Run> => {
    const from = io.lines.length;
    io.cwd = dir;
    const was = io.interactive;
    io.interactive = interactive || was;
    const code = await main(argv, io);
    io.interactive = was;
    return { code, out: io.lines.slice(from).join('\n') };
  };
  return {
    dir,
    io,
    run: (...argv) => run(false, argv),
    yes: (...argv) => run(true, argv),
    read: (rel) => readFileSync(join(dir, rel), 'utf8'),
    write(rel, text) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), text);
    },
    has: (rel) => existsSync(join(dir, rel)),
    set: (values) => void editConfig(dir, Object.entries(values)),
    data: (rel) => parseNote(readFileSync(join(dir, rel), 'utf8')).data,
  };
}

export async function newBook(o: FakeOptions & { args?: string[] } = {}): Promise<Book> {
  const io = fakeIo(o);
  const code = await main(['new', 'book', '--title', 'Test Book', '--profile', 'me', '--yes', ...(o.args ?? [])], io);
  if (code !== 0) throw new Error(io.lines.join('\n'));
  const b = book(join(io.cwd, 'book'), io);
  b.set({ 'gates.min_words': 5 });
  return b;
}

/** Every file of a book with a hash, to tell whether a command changed anything. */
export function hashes(dir: string): Record<string, string> {
  return Object.fromEntries(
    walk(dir, '.')
      .map((f) => f.replace(/^\.\//, ''))
      .filter((f) => !/^(\.git|\.tg\/cache|node_modules)\//.test(f))
      .map((f) => [f, createHash('sha1').update(readFileSync(join(dir, f))).digest('hex')]),
  );
}

export const BODY = 'A queue keeps work until a worker is ready to take it.\n\nThe worker takes one item and then asks for the next one.';

export const chapter = (id: string): string => `manuscript/${id}.md`;

export function writeBody(b: Book, id: string, body = BODY): void {
  const text = b.read(chapter(id));
  const heading = /^# .*$/m.exec(text)![0];
  b.write(chapter(id), `${text.slice(0, text.indexOf(heading))}${heading}\n\n${body}\n`);
}

export async function ok(run: Promise<Run>): Promise<Run> {
  const r = await run;
  if (r.code !== 0) throw new Error(`exit ${r.code}: ${r.out}`);
  return r;
}

/** Write a finished review by a person. */
export async function review(b: Book, id: string, role: string, by: string, findings: string[] = []): Promise<string> {
  const opened = await ok(b.run('review', id, '--as', role, '--by', by));
  const path = /opened (\S+)/.exec(opened.out)![1]!;
  if (findings.length) b.write(path, `${b.read(path).replace(/^%%.*\n/gm, '').trimEnd()}\n\n${findings.join('\n')}\n`);
  await ok(b.yes('review', path.replace(/^reviews\//, '').replace(/\.md$/, ''), '--finish'));
  return path;
}

export const finding = (id: string, props: string): string => `comments_on:: [[manuscript/${id}]] {${props}}`;

const ORDER = ['idea', 'outline', 'draft', 'alpha', 'beta', 'editorial', 'final'];

/** Take a chapter forward with everything each gate asks for. */
export async function toStage(b: Book, id: string, target: string): Promise<void> {
  const stage = () => String(b.data(chapter(id)).stage);
  const reached = () => ORDER.indexOf(stage()) >= ORDER.indexOf(target);
  if (reached()) return;
  if (stage() === 'idea') {
    b.write(chapter(id), setFront(b.read(chapter(id)), { promise: 'The reader can use a queue.' }));
    await ok(b.run('advance', id));
  }
  if (!reached() && stage() === 'outline') {
    await ok(b.yes('approve', id));
    await ok(b.run('advance', id));
  }
  if (!reached() && stage() === 'draft') {
    if (wordCount(b.read(chapter(id))) < 5) writeBody(b, id);
    await ok(b.run('advance', id));
  }
  if (!reached() && stage() === 'alpha') {
    await review(b, id, 'technical', 'Tess');
    await ok(b.run('advance', id));
  }
  if (!reached() && stage() === 'beta') {
    await review(b, id, 'beta', 'Bea');
    await ok(b.run('advance', id));
  }
  if (!reached() && stage() === 'editorial') {
    await review(b, id, 'editorial', 'Ed');
    await ok(b.yes('approve', id));
    await ok(b.run('advance', id));
  }
  if (!reached()) throw new Error(`${id} stopped in ${stage()}`);
}

export const sh = (cmd: string, args: string[], cwd?: string): string => execFileSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 26 });

export const epubText = (file: string): string => sh('unzip', ['-p', file, '*.xhtml', '*.opf']);
export const pdfText = (file: string): string => sh('pdftotext', ['-layout', file, '-']);

/** A folder on PATH holding a fake program. */
export function fakeProgram(name: string, script: string): string {
  const dir = temp();
  writeFileSync(join(dir, name), `#!/bin/sh\n${script}\n`);
  chmodSync(join(dir, name), 0o755);
  return dir;
}
