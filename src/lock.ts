// One writer at a time: a file in .book/ that says who is writing and since when.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { BookError, EXIT, type Io } from './io.js';

const held = new Map<string, number>();

interface Holder {
  pid: number;
  host: string;
  command: string;
  since: string;
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

const sleep = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function read(file: string): Holder | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Holder;
  } catch {
    return null;
  }
}

// @tg: implements:: [[openspec:unattended-work#One writer at a time]]
export function withLock<T>(root: string, io: Io, command: string, fn: () => T): T {
  const depth = held.get(root) ?? 0;
  const file = join(root, '.book', 'lock');
  if (!depth) {
    mkdirSync(join(root, '.book'), { recursive: true });
    const until = Date.now() + Number(io.env.BOOKKIT_LOCK_WAIT_MS ?? 10_000);
    for (;;) {
      try {
        writeFileSync(file, JSON.stringify({ pid: process.pid, host: hostname(), command, since: new Date().toISOString() } satisfies Holder), { flag: 'wx' });
        break;
      } catch {
        const other = read(file);
        if (other && other.host === hostname() && !alive(other.pid)) {
          rmSync(file, { force: true });
          io.out(`removed the lock left by \`${other.command}\` (stopped, started ${other.since})`);
          continue;
        }
        if (Date.now() > until) {
          throw new BookError(`another command is writing: \`${other?.command ?? 'unknown'}\`, started ${other?.since ?? 'at an unknown time'}. If it is gone, delete .book/lock`, EXIT.failed);
        }
        sleep(50);
      }
    }
  }
  held.set(root, depth + 1);
  const release = () => {
    held.set(root, (held.get(root) ?? 1) - 1);
    if (!held.get(root)) rmSync(file, { force: true });
  };
  let result: T;
  try {
    result = fn();
  } catch (e) {
    release();
    throw e;
  }
  if (result instanceof Promise) return result.finally(release) as T;
  release();
  return result;
}
