// Build a copy of the reference book with its own scripts and with this tool, and compare.
// The book is private: its path comes from BOOKKIT_REFERENCE and no text of it enters this repository.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// @tg: implements:: [[openspec:book-build#Same result as the reference book]]
const COMMIT = 'a048ec7';
const reference = process.env.BOOKKIT_REFERENCE;
if (!reference) {
  console.error('set BOOKKIT_REFERENCE to the folder of the reference book');
  process.exit(2);
}
// What describes the book (title, notes, headings, labels) is part of it, so it is read from a private file.
const aboutFile = process.env.BOOKKIT_REFERENCE_CONFIG ?? join(homedir(), '.config', 'bookkit', 'reference-book.json');
if (!existsSync(aboutFile)) {
  console.error(`${aboutFile} is missing: JSON with author, backmatterFrom and config (the book.config.yaml of the reference book)`);
  process.exit(2);
}
const about = JSON.parse(readFileSync(aboutFile, 'utf8'));
const tool = resolve(import.meta.dirname, '..');
const work = mkdtempSync(join(tmpdir(), 'bookkit-compare-'));
const sh = (cmd, args, cwd, env = {}) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 27, env: { ...process.env, ...env } });
const git = (...args) => sh('git', ['-C', reference, ...args], work);
const state = () => git('rev-parse', 'HEAD') + git('status', '--porcelain');

const before = state();
const copy = join(work, 'book');
mkdirSync(copy);
execFileSync('sh', ['-c', `git -C "$1" archive ${COMMIT} | tar -x -C "$2"`, 'sh', reference, copy]);

const kdp = () => join(copy, 'dist', readdirSync(join(copy, 'dist')).find((f) => f.endsWith('-kdp.pdf')));
sh('python3', ['-I', 'scripts/book.py', 'diagrams'], copy);
sh('python3', ['-I', 'scripts/book.py', 'print'], copy);
const theirs = kdp();
const original = join(work, 'original.pdf');
cpSync(theirs, original);
rmSync(join(copy, 'dist'), { recursive: true, force: true });

// The same book, described for the tool. No text of the manuscript changes.
for (const kind of ['print', 'screen']) {
  const from = join(copy, 'build', 'diagrams', kind);
  if (existsSync(from)) cpSync(from, join(copy, 'figures', 'out', kind), { recursive: true });
}
const bookTxt = readFileSync(join(copy, 'manuscript', 'Book.txt'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const rows = ['frontmatter:'];
for (const name of bookTxt) {
  const file = join(copy, 'manuscript', name);
  // The listed code lives in its own repository. Without the directives both builds print the
  // fences the manuscript already holds; a directive line is never printed.
  let text = readFileSync(file, 'utf8');
  text = text.replace(/^%% snippet: .*\n/gm, '');
  writeFileSync(file, text);
  if (/^# Part [IVX]+\b/m.test(text)) {
    if (!rows.includes('mainmatter:')) rows.push('mainmatter:');
    writeFileSync(file, `---\ntype: Part\n---\n${text}`);
  }
  if (name === about.backmatterFrom) rows.push('backmatter:');
  rows.push(name);
}
writeFileSync(join(copy, 'manuscript', 'Book.txt'), `${rows.join('\n')}\n`);
cpSync(join(copy, 'typst', 'syntaxes'), join(copy, 'syntaxes'), { recursive: true });
writeFileSync(join(copy, 'book.config.yaml'), about.config);
const config = join(work, 'config');
mkdirSync(join(config, 'profiles'), { recursive: true });
writeFileSync(join(config, 'profiles', 'reference.md'), `---\nname: ${about.author}\n---\n`);

try {
  console.log(sh('node', [join(tool, 'dist', 'cli.js'), 'build', 'print'], copy, { BOOKKIT_CONFIG_DIR: config }));
} catch (e) {
  console.error(e.stdout || e.message);
  console.error(`work folder kept: ${work}`);
  process.exit(1);
}
const ours = kdp();

const info = (pdf) => {
  const out = sh('pdfinfo', [pdf], work);
  return { pages: Number(/Pages:\s+(\d+)/.exec(out)[1]), size: /Page size:\s+([\d.]+ x [\d.]+)/.exec(out)[1] };
};
const text = (pdf) => sh('pdftotext', ['-layout', pdf, '-'], work).split('\f');
const a = info(original);
const b = info(ours);
console.log(`original: ${a.pages} pages of ${a.size} points`);
console.log(`tool:     ${b.pages} pages of ${b.size} points`);
const [x, y] = [text(original), text(ours)];
const differing = [];
for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) differing.push(i + 1);
console.log(`pages with different text: ${differing.length ? differing.join(', ') : 'none'}`);
for (const page of differing.slice(0, Number(process.env.SHOW ?? 3))) {
  writeFileSync(join(work, 'a.txt'), x[page - 1] ?? '');
  writeFileSync(join(work, 'b.txt'), y[page - 1] ?? '');
  try {
    sh('diff', ['a.txt', 'b.txt'], work);
  } catch (e) {
    console.log(`--- page ${page}\n${e.stdout}`);
  }
}
console.log(`original book unchanged: ${state() === before}`);
if (process.env.KEEP) console.log(`work folder: ${work}`);
else rmSync(work, { recursive: true, force: true });
