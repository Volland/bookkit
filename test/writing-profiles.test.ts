import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadProfile, mergeStyles, unintroducedIdeas, loadAudiences } from '../dist/profiles.js';
import { PKG_ROOT } from '../dist/io.js';
import { walk } from '../dist/project.js';
import { book, newBook, ok, sh } from './helpers.js';
import { main } from '../dist/cli.js';

const style = (em: number) => `---\nlimits:\n  em_dashes: ${em}\n---\n- A rule.\n`;

describe('style guides', () => {
  // @tg: verifies:: [[openspec:writing-profiles#Style guides#Later style wins]]
  it('lets a later style override a limit', async () => {
    const b = await newBook();
    b.write('styles/a.md', style(8));
    b.write('styles/b.md', style(4));
    expect(mergeStyles(b.dir, ['a', 'b']).limits.em_dashes!.value).toBe(4);
    expect(mergeStyles(b.dir, ['b', 'a']).limits.em_dashes!.value).toBe(8);
  });

  // @tg: verifies:: [[openspec:writing-profiles#Style guides#Unknown limit]]
  it('warns about a limit no check knows', async () => {
    const b = await newBook();
    b.write('styles/odd.md', '---\nlimits:\n  semicolon_love: 2\n---\n');
    b.set({ styles: ['odd'] });
    const r = await ok(b.run('check'));
    expect(r.out).toContain('style odd sets `semicolon_love`');
  });
});

describe('audiences', () => {
  // @tg: verifies:: [[openspec:writing-profiles#Audiences#No primary audience]]
  it('fails a book with only secondary audiences', async () => {
    const b = await newBook();
    b.write('audiences/newcomers.md', readFileSync(join(PKG_ROOT, 'audiences/newcomers.md'), 'utf8'));
    b.set({ audiences: ['newcomers'] });
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('exactly one primary audience and names 0');
    expect(r.out).toContain('set `priority: primary` in audiences/newcomers.md');
  });

  // @tg: verifies:: [[openspec:writing-profiles#Audiences]]
  it('makes the main reader the primary audience, whichever sample is chosen', async () => {
    const b = await newBook({ args: ['--audience', 'newcomers'] });
    expect(b.data('audiences/newcomers.md').priority).toBe('primary');
    await ok(b.run('check'));

    const c = await newBook();
    c.write('audiences/students.md', c.read('audiences/software-engineers.md').replace('priority: primary', 'priority: secondary'));
    c.set({ audiences: ['software-engineers', 'students'] });
    c.io.answers.push('3', 'newcomers', 'yes');
    const at = (await c.yes('setup')).out;
    expect(at).toContain('changed: audiences');
    expect(['newcomers', 'students'].map((a) => c.data(`audiences/${a}.md`).priority)).toEqual(['primary', 'secondary']);
    await ok(c.run('check'));
  });

  // @tg: verifies:: [[openspec:writing-profiles#Audiences#Known ideas]]
  it('asks no chapter to introduce an idea the reader knows', async () => {
    const b = await newBook();
    const chapters = ['relies_on:: [[Queue]]\nrelies_on:: [[Lease]]\n'];
    const audience = loadAudiences(b.dir, ['software-engineers']).audiences[0]!;
    expect(unintroducedIdeas(chapters, 0, { ...audience, knows: ['Queue'] })).toEqual(['Lease']);
  });
});

describe('author profile', () => {
  // @tg: verifies:: [[openspec:writing-profiles#Author profile#Shared profile]]
  it('is shared by books, so a change reaches both', async () => {
    const one = await newBook();
    expect(await main(['new', 'second', '--title', 'Second', '--profile', 'me', '--yes'], Object.assign(one.io, { cwd: join(one.dir, '..') }))).toBe(0);
    const two = book(join(one.dir, '..', 'second'), one.io);
    const file = loadProfile(one.io, 'me').file;
    writeFileSync(file, '---\nname: Test Author\n---\nA new bio.\n');
    for (const b of [one, two]) {
      const id = /^author: (.*)$/m.exec(b.read('book.config.yaml'))![1]!;
      expect(loadProfile(b.io, id).bio).toBe('A new bio.');
    }
  });

  it('names the folder searched for a missing profile', async () => {
    const b = await newBook();
    b.set({ author: 'nobody' });
    const r = await b.run('check');
    expect(r.out).toContain(join(b.io.env.BOOKKIT_CONFIG_DIR!, 'profiles'));
  });

  // @tg: verifies:: [[openspec:writing-profiles#Author profile#Clean package]]
  it('ships without the author name or email', () => {
    const list = JSON.parse(sh('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], PKG_ROOT)) as { files: { path: string }[] }[];
    const found = list[0]!.files
      .map((f) => f.path)
      .filter((p) => !/^(LICENSE|package\.json|README\.md)$/.test(p) && !/\.(tgz|ttf|otf)$/.test(p))
      .filter((p) => /pavlyshyn|Volodymyr/i.test(readFileSync(join(PKG_ROOT, p), 'utf8')));
    expect(found).toEqual([]);
  });
});

describe('book style', () => {
  // @tg: verifies:: [[openspec:writing-profiles#Show what applies#Origin of a limit]]
  it('shows each limit once with the style that set it', async () => {
    const b = await newBook();
    b.write('styles/b.md', style(2));
    b.set({ styles: ['technical', 'b'] });
    const r = await ok(b.run('style'));
    const rows = r.out.split('\n').filter((l) => l.startsWith('  em_dashes:'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('2  (b:');
  });
});

describe('shipped styles', () => {
  // The publisher files are private and stay outside the repository; point BOOKKIT_PUBLISHER_FILES at them.
  const publisher = process.env.BOOKKIT_PUBLISHER_FILES;
  const sentences = (text: string) => text.toLowerCase().split(/(?<=[.!?])\s+|\n+/).map((s) => s.replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()).filter((s) => s.split(' ').length > 5);

  // @tg: verifies:: [[openspec:writing-profiles#Own words only#No publisher text]]
  it.skipIf(!publisher || !existsSync(publisher))('share no sentence with the publisher files', () => {
    const theirs = new Set(walk(publisher!, '.').flatMap((f) => sentences(readFileSync(join(publisher!, f), 'utf8'))));
    const ours = ['styles', 'audiences'].flatMap((d) => walk(PKG_ROOT, d, '.md')).flatMap((f) => sentences(readFileSync(join(PKG_ROOT, f), 'utf8')));
    expect(ours.filter((s) => theirs.has(s))).toEqual([]);
  });
});
