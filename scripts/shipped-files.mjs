// Record the fingerprints of every role, skill and schema file a release put into books, so an
// upgrade can tell an untouched file from one the author edited. Run it before each release; it
// only adds. Usage: npm run build && node scripts/shipped-files.mjs [tag...]
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sha } from '../dist/markdown.js';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'data', 'shipped-files.json');
const known = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 25 });
/** Where a file of the tool goes in a book. */
const inBook = (path) => (path.startsWith('template/') ? path.slice('template/'.length) : `.claude/${path}`);
const add = (path, text) => {
  const list = (known[inBook(path)] ??= []);
  if (!list.includes(sha(text))) list.push(sha(text));
};
const FOLDERS = ['agents', 'skills', 'template/Types'];
for (const tag of process.argv.slice(2)) for (const path of git('ls-tree', '-r', '--name-only', tag, '--', ...FOLDERS).split('\n').filter(Boolean)) add(path, git('show', `${tag}:${path}`));
// The role files of today are generated in a book and carry their own fingerprint.
for (const path of git('ls-files', '--cached', '--others', '--exclude-standard', '--', ...FOLDERS.slice(1)).split('\n').filter(Boolean)) add(path, readFileSync(join(root, path), 'utf8'));
writeFileSync(out, `${JSON.stringify(Object.fromEntries(Object.entries(known).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`);
console.log(`${Object.keys(known).length} files in data/shipped-files.json`);
