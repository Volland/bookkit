// Files of a book that hold text of its packs, and how they stay out of its Git repository.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { packsIn } from './registry.js';

/** Role files hold the instructions, run records the whole prompt, and an edited role file is saved with both. */
export const PRIVATE = ['.claude/agents/', 'prompts/edited/', '.book/runs/'];

function git(root: string, ...args: string[]): string | null {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\n$/, '');
  } catch {
    return null;
  }
}

/** Those Git would still add. */
const open = (root: string): string[] => PRIVATE.filter((p) => git(root, 'check-ignore', '-q', '--no-index', `${p}x`) === null);

/** Add the files to the exclude file of the repository, which is never shared. Says whether it changed. */
// @tg: implements:: [[openspec:private-packs#Pack text stays out of Git]]
export function keepPrivate(root: string): boolean {
  if (!packsIn(root).length) return false;
  const path = git(root, 'rev-parse', '--git-path', 'info/exclude');
  const prefix = git(root, 'rev-parse', '--show-prefix');
  if (path === null || prefix === null) return false;
  const missing = open(root);
  if (!missing.length) return false;
  const file = resolve(root, path);
  const now = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const lines = missing.map((p) => `/${prefix.replace(/[\\*?[\]]/g, '\\$&')}${p}`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${now}${now && !now.endsWith('\n') ? '\n' : ''}# BookKit: text of private packs\n${lines.join('\n')}\n`);
  return true;
}

export function privateWarnings(root: string): { code: string; file: string; message: string }[] {
  if (!packsIn(root).length || git(root, 'rev-parse', '--git-dir') === null) return [];
  return PRIVATE.flatMap((p) => {
    if (git(root, 'ls-files', '--', p)) return [{ code: 'pack-tracked', file: p, message: `Git tracks files that hold text of a private pack; stop it with \`git rm -r --cached ${p}\`. Earlier commits keep them` }];
    return open(root).includes(p) ? [{ code: 'pack-open', file: p, message: 'holds text of a private pack and Git would add it; run `book sync`' }] : [];
  });
}
