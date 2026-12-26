import { describe, expect, it } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { main } from '../dist/cli.js';
import { parseConfig } from '../dist/config.js';
import { cypher } from '../dist/tg.js';
import { requireConfig } from '../dist/config.js';
import { chapter, fakeIo, hashes, newBook, ok, toStage, writeBody } from './helpers.js';

describe('book new', () => {
  // @tg: verifies:: [[openspec:book-project#New book from the template#Fresh book is valid]]
  it('creates a book without a terminal that passes its check', async () => {
    const io = fakeIo();
    expect(await main(['new', 'my-book', '--title', 'My Book', '--profile', 'me'], io)).toBe(0);
    io.cwd = join(io.cwd, 'my-book');
    expect(await main(['check'], io)).toBe(0);
    expect(requireConfig(io.cwd).title).toBe('My Book');
    expect(io.asked).toEqual([]);
  });

  // @tg: verifies:: [[openspec:book-project#New book from the template#Folder in use]]
  it('refuses a folder that holds files', async () => {
    const io = fakeIo();
    mkdirSync(join(io.cwd, 'used'));
    writeFileSync(join(io.cwd, 'used', 'keep.txt'), 'mine');
    const before = hashes(join(io.cwd, 'used'));
    expect(await main(['new', 'used', '--title', 'T', '--profile', 'me', '--yes'], io)).toBe(2);
    expect(io.lines.join('\n')).toContain(join(io.cwd, 'used'));
    expect(hashes(join(io.cwd, 'used'))).toEqual(before);
  });
});

describe('config', () => {
  // @tg: verifies:: [[openspec:book-project#Book config#Defaults]]
  it('fills in every default', () => {
    const { config, errors } = parseConfig('title: T\nauthor: me\n');
    expect(errors).toEqual([]);
    expect(config).toMatchObject({
      language: 'en', layout: { trim: '6x9in', interior: 'bw', paper: 'white' }, workflow: { name: 'manual' },
      shops: ['leanpub', 'kdp'], early_access: true, gates: { min_words: 1500, early_access_chapters: 3 },
    });
  });

  // @tg: verifies:: [[openspec:book-project#Config errors#Misspelled key]]
  it('names the line of a misspelled key and suggests the right one', async () => {
    const b = await newBook();
    b.write('book.config.yaml', `${b.read('book.config.yaml')}audiance: engineers\n`);
    const r = await b.run('check');
    expect(r.code).toBe(1);
    const line = b.read('book.config.yaml').split('\n').indexOf('audiance: engineers') + 1;
    expect(r.out).toContain(`book.config.yaml:${line}`);
    expect(r.out).toContain('did you mean `audiences`');
    expect((await b.run('build', 'print')).code).toBe(1);
  });

  it('reports a missing value and a value of the wrong kind', () => {
    const errors = parseConfig('author: me\nearly_access: maybe\nshops: kdp\nlayout:\n  interior: pink\n').errors.map((e) => e.message);
    expect(errors.join('\n')).toMatch(/title/);
    expect(errors.join('\n')).toMatch(/early_access. must be a boolean/);
    expect(errors.join('\n')).toMatch(/shops. must be a list/);
    expect(errors.join('\n')).toMatch(/cannot be .pink/);
  });

  // @tg: verifies:: [[openspec:book-project#Layout and publication data#Paper for the spine]]
  it('keeps the paper in one place that the build and the cover read', async () => {
    const b = await newBook();
    b.set({ 'layout.paper': 'cream' });
    expect(requireConfig(b.dir).layout.paper).toBe('cream');
    expect(b.read('book.config.yaml').match(/cream/g)).toHaveLength(1);
  });
});

describe('book add', () => {
  // @tg: verifies:: [[openspec:book-project#Add a chapter#Second chapter]]
  it('adds a chapter after the first one in idea', async () => {
    const b = await newBook();
    await ok(b.run('add', 'ch02', '--title', 'Second'));
    expect(b.read('manuscript/Book.txt')).toBe('01-introduction.md\nch02.md\n');
    expect(b.data(chapter('ch02')).stage).toBe('idea');
    expect(b.has('notes/outlines/ch02-outline.md')).toBe(true);
    expect((await b.run('check')).code).toBe(0);
  });

  it('puts a chapter after a named file and a part without a stage', async () => {
    const b = await newBook();
    await ok(b.run('add', 'ch02'));
    await ok(b.run('add', 'part-1', '--role', 'part', '--after', '01-introduction'));
    expect(b.read('manuscript/Book.txt')).toBe('01-introduction.md\npart-1.md\nch02.md\n');
    expect(b.data(chapter('part-1')).stage).toBeUndefined();
    expect((await b.run('check')).code).toBe(0);
  });

  // @tg: verifies:: [[openspec:book-project#Add a chapter#Written by hand]]
  it('registers a file written by hand without touching its text', async () => {
    const b = await newBook();
    b.write(chapter('hand'), '# Written by hand\n\nMy own words stay.\n');
    b.write('manuscript/Book.txt', '01-introduction.md\nhand.md\n');
    await ok(b.run('sync'));
    expect((await b.run('check')).out).toContain('book add hand');
    await ok(b.run('add', 'hand'));
    expect(b.read(chapter('hand')).endsWith('# Written by hand\n\nMy own words stay.\n')).toBe(true);
    expect(b.data(chapter('hand')).stage).toBe('idea');
    expect((await b.run('check')).code).toBe(0);
  });

  // @tg: verifies:: [[openspec:book-project#Add a chapter#Name in use]]
  it('refuses a chapter that has a history', async () => {
    const b = await newBook();
    const before = hashes(b.dir);
    const r = await b.run('add', '01-introduction');
    expect(r.code).toBe(1);
    expect(hashes(b.dir)).toEqual(before);
  });
});

const orders = (dir: string) =>
  Object.fromEntries(cypher(dir, 'MATCH (b:BookManuscript)-[i:includes]->(c) RETURN c.path AS p, i.order AS o').map((r) => [r.p, r.o]));

describe('reading order', () => {
  // @tg: verifies:: [[openspec:book-project#Reading order from Book.txt#Chapter moved]]
  it('writes the order of Book.txt into the graph', async () => {
    const b = await newBook();
    await ok(b.run('add', 'ch02'));
    expect(orders(b.dir)).toEqual({ 'manuscript/01-introduction.md': 1, 'manuscript/ch02.md': 2 });
    b.write('manuscript/Book.txt', 'ch02.md\n01-introduction.md\n');
    await ok(b.run('sync'));
    expect(orders(b.dir)).toEqual({ 'manuscript/01-introduction.md': 2, 'manuscript/ch02.md': 1 });
    expect((await b.run('sync')).out).toBe('already in sync');
  });

  // @tg: verifies:: [[openspec:book-project#Reading order from Book.txt#Order out of step]]
  it('fails the check until the order is synced', async () => {
    const b = await newBook();
    await ok(b.run('add', 'ch02'));
    b.write('manuscript/Book.txt', 'ch02.md\n01-introduction.md\n');
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('book sync');
  });
});

describe('book check', () => {
  // @tg: verifies:: [[openspec:book-project#Book check#Several problems]]
  it('reports every problem in one run', async () => {
    const b = await newBook();
    b.write('manuscript/Book.txt', '01-introduction.md\ngone.md\n');
    writeBody(b, '01-introduction', 'See [[No Such Note]] for more.');
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('gone.md');
    expect(r.out).toContain('No Such Note');
  });

  // @tg: verifies:: [[openspec:book-project#Book check#Machine output]]
  it('prints one JSON document', async () => {
    const b = await newBook();
    const r = await b.run('check', '--json');
    const doc = JSON.parse(r.out) as { findings: { level: string; code: string; file: string }[] };
    expect(doc.findings.length).toBeGreaterThan(0);
    expect(doc.findings[0]).toHaveProperty('file');
  });

  it('exits 2 outside a book', async () => {
    expect(await main(['check'], fakeIo())).toBe(2);
  });

  // @tg: verifies:: [[openspec:book-project#Book check#Check changes nothing]]
  it('changes no file, also with a changed final chapter and an outdated listing', async () => {
    const b = await newBook();
    b.write('code/q.py', 'print(1)\n');
    writeBody(b, '01-introduction', 'A listing follows here today.\n\n%% snippet: q.py\n```python\nprint(1)\n```');
    await ok(b.run('sync'));
    await toStage(b, '01-introduction', 'final');
    b.write('code/q.py', 'print(2)\n');
    b.write(chapter('01-introduction'), b.read(chapter('01-introduction')).replace('today', 'now'));
    const before = hashes(b.dir);
    const r = await b.run('check');
    expect(r.out).toContain('final-changed');
    expect(r.out).toContain('listing-stale');
    expect(hashes(b.dir)).toEqual(before);
  });
});

describe('book status', () => {
  // @tg: verifies:: [[openspec:book-project#Book status#Progress at a glance]]
  it('lists chapters in reading order with stage and words', async () => {
    const b = await newBook();
    for (const id of ['ch02', 'ch03']) await ok(b.run('add', id));
    await toStage(b, '01-introduction', 'final');
    await toStage(b, 'ch02', 'beta');
    await toStage(b, 'ch03', 'draft');
    const r = await ok(b.run('status'));
    const table = r.out.split('\n').slice(2, 6).map((l) => l.split(/\s+/).slice(0, 3));
    expect(table).toEqual([['file', 'stage', 'words'], ['01-introduction', 'final', '25'], ['ch02', 'beta', '25'], ['ch03', 'draft', '1']]);
  });

  // @tg: verifies:: [[openspec:book-project#Book status#Author query]]
  it('runs a query added to queries/', async () => {
    const b = await newBook();
    b.write('queries/titles.cypher', '// title: Chapter stages here\nMATCH (c:BookChapter) RETURN c.stage\n');
    const r = await ok(b.run('status'));
    expect(r.out).toContain('Chapter stages here:\n  idea');
  });
});

