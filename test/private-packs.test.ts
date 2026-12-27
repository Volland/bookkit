import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { main } from '../dist/cli.js';
import { PUBLISHERS } from '../dist/flows/index.js';
import { EXIT } from '../dist/io.js';
import { history } from '../dist/history.js';
import { INSTALLED } from '../dist/packs/registry.js';
import { agentBook } from './agent.js';
import { book, fakeIo, hashes, newBook, ok, profileDir, sh, temp, writeBody, type Fake } from './helpers.js';

const SECRET = 'Open every chapter with the acme lighthouse.';
const PUBLISHER = `types: [technical]
format: markua
outputs: [epub]
gates:
  complete: [final-files]
  published: [overrides, author-confirms]
reviews:
  development: {by: person, author_may: false}
corrections: [published]
overrides_before: published
workflows: {offered: [manual, assisted], default: manual}
`;

const FILES: Record<string, string> = {
  'pack.yaml': 'name: acme\nversion: "1.0.0"\ndescription: Rules of Acme\n',
  'prompts/development.md': `${SECRET}\n`,
  'styles/acme.md': '---\nlimits: {em_dashes: 2}\n---\nShort words.\n',
};
const WITH = { ...FILES, 'publisher.yaml': PUBLISHER };

function fill(dir: string, files: Record<string, string>): string {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}
const folder = (files: Record<string, string>): string => fill(temp(), files);
const next = (version: string): Record<string, string> => ({ 'pack.yaml': FILES['pack.yaml']!.replace('1.0.0', version) });

async function run(io: Fake, ...argv: string[]) {
  const from = io.lines.length;
  const code = await main(argv, io);
  return { code, out: io.lines.slice(from).join('\n') };
}

/** A config folder with the pack installed. */
async function withPack(files: Record<string, string>) {
  const source = folder(files);
  const config = profileDir();
  const io = fakeIo({ env: { BOOKKIT_CONFIG_DIR: config } });
  await ok(run(io, 'pack', 'add', source));
  return { source, config, io };
}

const git = (dir: string, ...args: string[]) => sh('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], dir);

afterEach(() => {
  // One command never leaves the packs of a computer to the next one.
  expect(INSTALLED.size).toBe(0);
  expect(Object.keys(PUBLISHERS)).not.toContain('acme');
});

describe('a pack', () => {
  // @tg: verifies:: [[openspec:private-packs#Pack is data#Misspelled setting]]
  it('is refused for a key the tool does not know', async () => {
    const io = fakeIo();
    const r = await run(io, 'pack', 'check', folder({ ...WITH, 'publisher.yaml': `${PUBLISHER}overides: x\n` }));
    expect(r.code).toBe(EXIT.problem);
    expect(r.out).toContain('unknown setting `overides`');
  });

  // @tg: verifies:: [[openspec:private-packs#Pack is data#Link to another file]]
  it('is refused with a symbolic link', async () => {
    const dir = folder(FILES);
    const other = join(temp(), 'secret.md');
    writeFileSync(other, 'private');
    symlinkSync(other, join(dir, 'prompts', 'copy.md'));
    const io = fakeIo();
    const r = await run(io, 'pack', 'add', dir);
    expect(r.code).toBe(EXIT.problem);
    expect(r.out).toContain('prompts/copy.md is not a plain file');
    expect((await run(io, 'pack', 'list')).out).toContain('no pack is installed');
  });

  it.each([
    ['a role nobody has', { 'prompts/poet.md': 'x' }, 'prompts/poet.md names no role'],
    ['a limit no check knows', { 'styles/acme.md': '---\nlimits: {dashes: 1}\n---\n' }, 'sets `dashes`'],
    ['a name with a path', { 'pack.yaml': 'name: ../up\nversion: "1.0.0"\n' }, '`name` must be'],
    ['a later tool', { 'pack.yaml': 'name: acme\nversion: "1.0.0"\ntool: "99.0.0"\n' }, 'needs version 99.0.0'],
    ['the name of a publisher of the tool', { 'pack.yaml': 'name: self\nversion: "1.0.0"\n', 'publisher.yaml': PUBLISHER }, 'the tool has a publisher `self`'],
  ])('is refused for %s', async (_what, files, message) => {
    const r = await run(fakeIo(), 'pack', 'check', folder({ ...FILES, ...files } as Record<string, string>));
    expect(r.code).toBe(EXIT.problem);
    expect(r.out).toContain(message);
  });
});

describe('installing', () => {
  // @tg: verifies:: [[openspec:private-packs#Install a pack#From a folder]]
  it('takes a folder, lists it and removes it', async () => {
    const source = folder({ ...FILES, 'notes.txt': 'not read' });
    const config = profileDir();
    const io = fakeIo({ env: { BOOKKIT_CONFIG_DIR: config } });
    await ok(run(io, 'pack', 'add', source));
    const list = (await ok(run(io, 'pack', 'list'))).out;
    expect(list).toContain('acme 1.0.0');
    expect(list).toContain(source);
    expect(readdirSync(join(config, 'packs', 'acme')).sort()).toEqual(['pack.yaml', 'prompts', 'source.json', 'styles']);
    expect((await run(io, 'pack', 'add', source)).out).toContain('installed already');
    await ok(run(io, 'pack', 'remove', 'acme'));
    expect(existsSync(join(config, 'packs', 'acme'))).toBe(false);
    expect(existsSync(join(source, 'pack.yaml'))).toBe(true);
  });

  // @tg: verifies:: [[openspec:private-packs#Install a pack#From a Git repository]]
  it('takes a Git repository and its later version', async () => {
    const repo = folder(FILES);
    git(repo, 'init', '-q');
    git(repo, 'add', '.');
    git(repo, 'commit', '-qm', 'one');
    const io = fakeIo();
    await ok(run(io, 'pack', 'add', `file://${repo}`));
    fill(repo, next('1.1.0'));
    git(repo, 'commit', '-qam', 'two');
    expect((await ok(run(io, 'pack', 'update', 'acme'))).out).toContain('1.0.0 -> 1.1.0');
    expect((await ok(run(io, 'pack', 'list'))).out).toContain('acme 1.1.0');
    expect((await ok(run(io, 'pack', 'update', 'acme'))).out).toContain('is current');
  });

  // @tg: verifies:: [[openspec:private-packs#Install a pack#Broken update]]
  it('keeps the installed version when the new one is broken', async () => {
    const { source, io, config } = await withPack(FILES);
    fill(source, { 'pack.yaml': 'name: acme\nversion: two\n' });
    expect((await run(io, 'pack', 'update', 'acme')).code).toBe(EXIT.problem);
    expect((await ok(run(io, 'pack', 'list'))).out).toContain('acme 1.0.0');
    rmSync(source, { recursive: true });
    expect((await run(io, 'pack', 'update', 'acme')).code).not.toBe(0);
    expect(readFileSync(join(config, 'packs', 'acme', 'prompts', 'development.md'), 'utf8')).toContain(SECRET);
  });

  // @tg: verifies:: [[openspec:private-packs#Install a pack#Token in the address]]
  it('refuses an address with a token and does not repeat it', async () => {
    const io = fakeIo();
    for (const address of ['https://ghp_abc123@example.com/a/b.git', 'https://me:ghp_abc123@example.com/a/b.git']) {
      const r = await run(io, 'pack', 'add', address);
      expect(r.code).not.toBe(0);
      expect(r.out).toContain('password or token');
      expect(r.out).not.toContain('ghp_abc123');
    }
    expect(Object.keys(hashes(io.env.BOOKKIT_CONFIG_DIR!))).toEqual(['profiles/me.md']);
  });

  it('refuses other addresses and a stage started by the tool', async () => {
    const io = fakeIo();
    expect((await run(io, 'pack', 'add', 'ext::sh -c true')).out).toContain('neither a folder nor a Git address');
    const stage = fakeIo({ env: { BOOK_STAGE: 'copy' } });
    expect((await run(stage, 'pack', 'add', folder(FILES))).code).toBe(EXIT.person);
  });
});

describe('the publisher of a pack', () => {
  // @tg: verifies:: [[openspec:private-packs#Publisher from a pack#New book]]
  it('gives a new book its stages, conditions and styles', async () => {
    const { config } = await withPack(WITH);
    const b = await newBook({ env: { BOOKKIT_CONFIG_DIR: config }, args: ['--publisher', 'acme'] });
    expect((await ok(b.run('check'))).out).not.toContain('pack-');
    expect(b.read('book.config.yaml')).toMatch(/styles:.*acme/);
    expect((await ok(b.run('prompt', 'development'))).out).toContain(SECRET);
    const closed = await b.yes('advance', '--book');
    expect(closed.code).not.toBe(0);
    expect(closed.out).toContain('complete');
  });

  // @tg: verifies:: [[openspec:private-packs#Publisher from a pack#Rule removed]]
  it('is refused when overrides are never confirmed', async () => {
    const r = await run(fakeIo(), 'pack', 'add', folder({ ...WITH, 'publisher.yaml': PUBLISHER.replace('[overrides, author-confirms]', '[author-confirms]') }));
    expect(r.code).toBe(EXIT.problem);
    expect(r.out).toContain('overrides');
  });

  // @tg: verifies:: [[openspec:private-packs#Publisher that waits for the tool#Format of a later version]]
  it('waits for a format the tool cannot read, while the rest works', async () => {
    const { config, io } = await withPack({ ...WITH, 'publisher.yaml': PUBLISHER.replace('markua', 'asciidoc') });
    expect((await ok(run(io, 'pack', 'list'))).out).toContain('format asciidoc');
    await expect(newBook({ env: { BOOKKIT_CONFIG_DIR: config }, args: ['--publisher', 'acme'] })).rejects.toThrow('waits for a version of the tool with format asciidoc');
    const b = await newBook({ env: { BOOKKIT_CONFIG_DIR: config } });
    await ok(b.run('pack', 'use', 'acme'));
    b.set({ styles: ['technical', 'acme'] });
    await ok(b.run('check'));
  });
});

describe('a book', () => {
  // @tg: verifies:: [[openspec:private-packs#Rules of a pack in a book#Self-published book with a pack]]
  it('uses a pack beside its own publisher, and drops it', async () => {
    const { config } = await withPack(FILES);
    fill(config, { 'prompts/self/development.md': 'Rule of the author.\n' });
    const b = await newBook({ env: { BOOKKIT_CONFIG_DIR: config } });
    expect((await ok(b.run('pack', 'use', 'acme'))).out).toContain('add `acme` to `styles`');
    const prompt = (await ok(b.run('prompt', 'development'))).out;
    expect(prompt).toContain('the pack acme: prompts/development.md');
    expect(prompt.indexOf(SECRET)).toBeLessThan(prompt.indexOf('Rule of the author.'));
    b.set({ styles: ['technical', 'acme'] });
    await ok(b.run('check'));
    expect((await b.run('pack', 'drop', 'acme')).out).toContain('take that out first');
    b.set({ styles: ['technical'] });
    await ok(b.run('pack', 'drop', 'acme'));
    expect((await ok(b.run('prompt', 'development'))).out).not.toContain(SECRET);
  });

  // @tg: verifies:: [[openspec:private-packs#Rules of a pack in a book#Pack not used]]
  it('is untouched by a pack it does not use', async () => {
    const config = profileDir();
    const b = await newBook({ env: { BOOKKIT_CONFIG_DIR: config } });
    await ok(b.run('sync'));
    const before = hashes(b.dir);
    await ok(b.run('pack', 'add', folder(WITH)));
    await ok(b.run('sync'));
    expect((await ok(b.run('prompt', 'development'))).out).not.toContain(SECRET);
    expect(hashes(b.dir)).toEqual(before);
  });

  // @tg: verifies:: [[openspec:private-packs#Pack missing on this computer#Other computer]]
  it('stops where the pack is not installed', async () => {
    const { config } = await withPack(WITH);
    const b = await agentBook({ env: { BOOKKIT_CONFIG_DIR: config } });
    writeBody(b, '01-introduction');
    await ok(b.run('pack', 'use', 'acme'));
    const there = book(b.dir, fakeIo({ env: { ...b.agent.env, BOOKKIT_CONFIG_DIR: profileDir() } }));
    const r = await there.run('check');
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('the pack `acme` is not on this computer');
    expect(r.out).toContain('book pack add');
    expect((await there.run('review', '01-introduction', '--as', 'development')).code).not.toBe(0);
    expect(b.agent.calls()).toEqual([]);
    await there.run('pack', 'drop', 'acme');
    await ok(there.run('check'));
  });

  it('reports only the missing publisher, not what follows from it', async () => {
    const { config } = await withPack(WITH);
    const b = await newBook({ env: { BOOKKIT_CONFIG_DIR: config }, args: ['--publisher', 'acme'] });
    const r = await book(b.dir, fakeIo()).run('check');
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('book pack add');
    expect(r.out).not.toContain('is not a main review');
  });

  // @tg: verifies:: [[openspec:private-packs#Pack text stays out of Git#New book in Git]]
  it('adds no text of the pack to Git', async () => {
    const { config, source } = await withPack(WITH);
    const b = await agentBook({ env: { BOOKKIT_CONFIG_DIR: config } });
    if (!b.has('.git')) git(b.dir, 'init', '-q');
    writeBody(b, '01-introduction');
    await ok(b.run('pack', 'use', 'acme'));
    await ok(b.run('review', '01-introduction', '--as', 'development'));
    expect(b.agent.calls().at(-1)!.prompt).toContain(SECRET);
    git(b.dir, 'add', '-A');
    const files = git(b.dir, 'ls-files').trim().split('\n').filter((f) => existsSync(join(b.dir, f)));
    expect(files).toContain('book.config.yaml');
    const text = files.map((f) => readFileSync(join(b.dir, f), 'latin1')).join('\n');
    expect(text).not.toContain('acme lighthouse');
    expect(text).not.toContain(source);
    expect((await ok(b.run('check'))).out).not.toMatch(/pack-(tracked|open)/);
  });

  // @tg: verifies:: [[openspec:private-packs#Pack text stays out of Git#File already tracked]]
  it('warns of a role file Git tracks already', async () => {
    const { config } = await withPack(FILES);
    const b = await agentBook({ env: { BOOKKIT_CONFIG_DIR: config } });
    if (!b.has('.git')) git(b.dir, 'init', '-q');
    git(b.dir, 'add', '-f', '.claude/agents');
    await ok(b.run('pack', 'use', 'acme'));
    const { out } = await b.run('check');
    expect(out).toContain('git rm -r --cached .claude/agents/');
    git(b.dir, 'rm', '-rq', '--cached', '-f', '.claude/agents');
    expect((await b.run('check')).out).not.toContain('pack-tracked');
  });

  // @tg: verifies:: [[openspec:private-packs#Version of a pack#Pack updated]]
  it('warns of another version until it is synced', async () => {
    const { config, source } = await withPack(FILES);
    const b = await newBook({ env: { BOOKKIT_CONFIG_DIR: config } });
    await ok(b.run('pack', 'use', 'acme'));
    expect((await b.run('check')).out).not.toContain('pack-changed');
    fill(source, { ...next('1.1.0'), 'prompts/development.md': 'Rule of the new version.\n' });
    await ok(b.run('pack', 'update', 'acme'));
    expect((await b.run('check')).out).toContain('is not the one this book recorded (1.0.0)');
    await ok(b.run('sync'));
    expect((await b.run('check')).out).not.toContain('pack-changed');
    expect(history(b.dir).filter((e) => e.action === 'pack').map((e) => e.version)).toEqual(['1.0.0', '1.1.0']);
  });
});
