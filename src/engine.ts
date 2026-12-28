// The layout of a published book stays fixed while the tool moves on.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { editConfig, requireConfig } from './config.js';
import { bookStages, flowOf } from './flows/index.js';
import { BookError, PACKAGE, PKG_ROOT, requireAuthor, type Io } from './io.js';
import { withLock } from './lock.js';
import { read, readIf, write } from './project.js';
import { record } from './history.js';
import { releases } from './releases.js';
import { build, buildRecords } from './build/index.js';
import { bookStage } from './check.js';
import { newQuestions } from './setup/wizard.js';
import { installStages } from './agents/runner.js';
import { syncSchema } from './agents/roles.js';
import { recordPacks } from './packs/book.js';

interface Package {
  devDependencies?: Record<string, string>;
  dependencies?: Record<string, string>;
}

export function pinnedVersion(root: string): string | null {
  const text = readIf(root, 'package.json');
  if (!text) return null;
  const pkg = JSON.parse(text) as Package;
  return pkg.devDependencies?.[PACKAGE] ?? pkg.dependencies?.[PACKAGE] ?? null;
}

/** Commands that write output or stages run only with the version the book pins. */
// @tg: implements:: [[openspec:engine-versioning#Pinned version]]
export function checkPinned(root: string, io: Io): void {
  const pinned = pinnedVersion(root);
  if (pinned && pinned !== io.version) {
    throw new BookError(
      `this book pins bookkit ${pinned} and ${io.version} is running; nothing was done.\n  run the pinned one: npx ${PACKAGE}@${pinned} <command> (or \`npm install\` in the book and \`npx book\`)\n  or move the book to ${io.version}: book upgrade`,
      1,
    );
  }
}

/** Page count of the print PDF in a copy of the book, built by this tool or the pinned one in node_modules. */
function pagesIn(root: string, io: Io, change: (copy: string) => void, cli?: string): number | null {
  const copy = mkdtempSync(join(tmpdir(), 'book-upgrade-'));
  try {
    cpSync(root, copy, { recursive: true, filter: (p) => !/^(node_modules|\.git|dist)(\/|$)/.test(relative(root, p)) });
    change(copy);
    if (!cli) return build(copy, io, ['print'])[0]?.pages ?? null;
    execFileSync(process.execPath, [cli, 'build', 'print'], { cwd: copy, env: io.env, stdio: 'ignore' });
    return (JSON.parse(read(copy, '.book/builds.json')) as { print?: { pages?: number } }).print?.pages ?? null;
  } catch (e) {
    if (cli) return null;
    throw e;
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

/** Roles, skills and schema files of the tool; what the author edited is kept and named. */
function updateFiles(root: string, io: Io): string[] {
  const stages = installStages(root, io);
  const schema = syncSchema(root);
  return [
    ...(stages.changed.length ? ['updated the agent and skill files in .claude/'] : []),
    ...stages.saved,
    ...(schema.changed.length ? [`updated ${schema.changed.join(', ')}`] : []),
    ...recordPacks(root, io),
    ...schema.kept.map((f) => `${f} was edited by hand and stays as it is; the tool has a newer one`),
  ];
}

// @tg: implements:: [[openspec:engine-versioning#Explicit upgrade]]
export async function upgrade(root: string, io: Io): Promise<string[]> {
  const config = requireConfig(root);
  const pinned = pinnedVersion(root) ?? io.version;
  const changes: { name: string; from: string; to: string }[] = [];
  if (pinned !== io.version) changes.push({ name: 'bookkit', from: pinned, to: io.version });
  for (const name of ['typst', 'pandoc'] as const) {
    const installed = io.programs.version(name);
    if (installed && config.versions[name] && installed !== config.versions[name]) changes.push({ name, from: config.versions[name], to: installed });
  }
  if (!changes.length) {
    const files = withLock(root, io, 'book upgrade', () => updateFiles(root, io));
    return files.length ? files : ['nothing to upgrade'];
  }
  for (const c of changes) io.out(`${c.name}: ${c.from} -> ${c.to}`);

  const oldCli = join(root, 'node_modules', PACKAGE, 'dist', 'cli.js');
  const before =
    (existsSync(oldCli) ? pagesIn(root, io, () => {}, resolve(oldCli)) : null) ??
    releases(root).filter((r) => r.pages).at(-1)?.pages ??
    buildRecords(root).print?.pages ??
    null;
  const versions: [string, unknown][] = changes.filter((c) => c.name !== 'bookkit').map((c) => [`versions.${c.name}`, c.to]);
  const after = pagesIn(root, io, (copy) => editConfig(copy, versions));
  io.out(before === null ? `pages: ${after} with the new versions; no earlier build to compare with` : `pages: ${before} before, ${after} after`);

  const published = bookStage(root) === bookStages(flowOf(config).publisher).at(-1) || releases(root).some((r) => r.shop === 'kdp');
  if (before !== null && before !== after) io.out(`the page count changes, so the spine width of the cover changes too`);
  await requireAuthor(io, 'Upgrade this book?', 'book upgrade');
  if (published) await requireAuthor(io, `The book is published and its cover depends on the page count (${before} -> ${after}). Upgrade anyway?`, 'book upgrade');

  const files = withLock(root, io, 'book upgrade', () => {
    if (versions.length) editConfig(root, versions);
    if (pinned !== io.version) {
      const pkg = JSON.parse(readIf(root, 'package.json') ?? '{}') as Package;
      if (pkg.dependencies?.[PACKAGE]) pkg.dependencies[PACKAGE] = io.version;
      else pkg.devDependencies = { ...pkg.devDependencies, [PACKAGE]: io.version };
      write(root, 'package.json', `${JSON.stringify(pkg, null, 2)}\n`);
    }
    const updated = updateFiles(root, io);
    record(root, io, { action: 'upgrade', target: 'book', changes });
    return updated;
  });
  const out = ['upgraded', ...files];
  if (existsSync(join(root, 'engine'))) out.push('the book is ejected: its layout did not change');
  const asked = newQuestions(requireConfig(root));
  if (asked.length) out.push(`new setup questions: ${asked.map((q) => q.text).join(', ')}. Their defaults apply until you run \`book setup --new\`.`);
  return out;
}

// @tg: implements:: [[openspec:engine-versioning#Eject]]
export function eject(root: string): string[] {
  const to = join(root, 'engine');
  if (existsSync(to)) throw new BookError('this book is already ejected', 1);
  cpSync(join(PKG_ROOT, 'typst'), to, { recursive: true });
  return [`copied the engine to engine/; the book is built with it from now on`, 'upgrades of the tool no longer change the layout of this book'];
}
