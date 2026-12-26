import { createInterface } from 'node:readline/promises';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const manifest = (): { name: string; version: string } => JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8')) as { name: string; version: string };

/** The npm name, under which a book pins the tool. */
export const PACKAGE = manifest().name;

export function packageVersion(): string {
  return manifest().version;
}

/** Exit codes: done, found a problem, could not run, waits for a person. */
export const EXIT = { ok: 0, problem: 1, failed: 2, person: 3 } as const;

export class BookError extends Error {
  constructor(message: string, readonly code: number = EXIT.failed) {
    super(message);
  }
}

export interface Programs {
  /** The version of an outside program, or null when it is not installed. */
  version(name: string): string | null;
}

export const realPrograms: Programs = {
  version(name) {
    try {
      const out = execFileSync(name, ['--version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      return /\d+(\.\d+)+/.exec(out)?.[0] ?? 'unknown';
    } catch {
      return null;
    }
  },
};

/** Everything a command needs from the outside world, so tests can replace it. */
export interface Io {
  cwd: string;
  env: NodeJS.ProcessEnv;
  interactive: boolean;
  out(line: string): void;
  ask(question: string): Promise<string>;
  programs: Programs;
  version: string;
  now(): Date;
}

export function realIo(): Io {
  return {
    cwd: process.cwd(),
    env: process.env,
    interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    out: (line) => console.log(line),
    async ask(question) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try {
        return (await rl.question(question)).trim();
      } finally {
        rl.close();
      }
    },
    programs: realPrograms,
    version: packageVersion(),
    now: () => new Date(),
  };
}

export const today = (io: Io): string => io.now().toISOString().slice(0, 10);

/**
 * The one guard for everything only the author may decide. It stops accidents and
 * well-behaved agents; it is not a security barrier against a program that imitates a person.
 */
// @tg: implements:: [[openspec:stage-gates#Author approval]]
export async function requireAuthor(io: Io, question: string, command: string): Promise<void> {
  if (io.env.BOOK_STAGE || !io.interactive) {
    const why = io.env.BOOK_STAGE ? 'a stage started by the tool cannot do this' : 'this needs a person at an interactive terminal';
    throw new BookError(`refused: ${why}. Run \`${command}\` yourself.`, EXIT.person);
  }
  const answer = (await io.ask(`${question} [y/N] `)).toLowerCase();
  if (answer !== 'y' && answer !== 'yes') throw new BookError('not confirmed; nothing changed', EXIT.problem);
}
