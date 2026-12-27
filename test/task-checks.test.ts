// Checks that the foundation tasks ask for beyond the spec scenarios.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { check } from '../dist/check.js';
import { parseConfig } from '../dist/config.js';
import { setFront } from '../dist/markdown.js';
import { QUESTIONS } from '../dist/setup/questions.js';
import { tgBin } from '../dist/tg.js';
import { chapter, finding, hashes, newBook, ok, review, toStage, writeBody, BODY, type Book } from './helpers.js';

const CH = '01-introduction';
const edit = (b: Book, rel: string, from: string, to: string) => b.write(rel, b.read(rel).replace(from, to));

describe('config errors', () => {
  it('reports broken YAML with its line', () => {
    const { errors } = parseConfig('title: T\nauthor: me\nshops: [leanpub\n');
    expect(errors[0]!.line).toBeGreaterThan(0);
  });
});

describe('one defect per code', () => {
  it('reports all of them and changes no file', async () => {
    const b = await newBook();
    for (const id of ['ch02', 'ch03', 'ch04']) await ok(b.run('add', id));
    await toStage(b, 'ch02', 'final');
    edit(b, chapter('ch02'), 'keeps work', 'holds work');
    b.write('code/q.py', 'print(1)\n');
    b.write('code/long.txt', 'x\n');
    writeBody(b, CH, `${BODY}\n\n%% snippet: q.py\n\`\`\`python\nold\n\`\`\`\n\n%% snippet: gone.py\n\n\`\`\`text\n${'x'.repeat(90)}\n\`\`\``);
    b.write('notes/listings/bad.md', '---\ntype: Listing\nsource: code/q.py\nrun: exit 1\n---\n# Bad\n');
    await b.run('check', '--code');
    b.write('notes/listings/new.md', '---\ntype: Listing\nsource: code/long.txt\nrun: "true"\n---\n# New\n');
    edit(b, chapter('ch03'), 'stage: idea', 'stage: beta');
    b.write(chapter('ch04'), b.read(chapter('ch04')).replace('type: BookChapter', 'type: Note'));
    b.write(chapter('loose'), '# Not listed\n');
    b.write('manuscript/hand.md', setFront('# By hand\n', { type: 'BookChapter', stage: 'idea' }));
    b.write('manuscript/Book.txt', `${b.read('manuscript/Book.txt')}ch02.md\ngone.md\nhand.md\n`);
    b.write('styles/own.md', '---\nlimits:\n  nonsense: 1\n---\n');
    b.set({ styles: ['technical', 'own'], audiences: ['software-engineers', 'nobody'], 'publication.isbn.print': '978-3-16-148410-1', shops: ['kdp'], 'workflow.reviews.beta': 'agent' });

    const before = hashes(b.dir);
    const codes = new Set(check(b.dir, b.io).map((f) => f.code));
    expect(hashes(b.dir)).toEqual(before);
    for (const code of [
      'booktxt-duplicate', 'booktxt-missing', 'unlisted', 'order', 'not-in-graph', 'listing', 'listing-stale', 'line-width', 'listing-failing',
      'listing-unchecked', 'unknown-limit', 'audience', 'sample-reader', 'early-access', 'isbn', 'workflow', 'no-history', 'stage-edited', 'final-changed', 'program',
    ]) expect([...codes]).toContain(code);
  });
});

describe('status', () => {
  it('looks like this for a new book', async () => {
    const b = await newBook();
    expect((await ok(b.run('status'))).out.replace(/\d{4}-\d\d-\d\d/g, '<date>')).toMatchSnapshot();
  });
});

describe('gate conditions, each failing', () => {
  const refused = async (b: Book, reason: RegExp) => {
    const r = await b.run('advance', CH);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(reason);
  };

  it('asks for a promise, an outline, its approval and the minimum words', async () => {
    const b = await newBook();
    await refused(b, /no promise/);
    b.write(chapter(CH), setFront(b.read(chapter(CH)), { promise: 'The reader can queue.' }));
    await ok(b.run('advance', CH));
    await refused(b, /outline is not approved/);
    await ok(b.yes('approve', CH));
    await ok(b.run('advance', CH));
    await refused(b, /at least 5 needed/);
  });

  it('keeps the gate closed for a deferred finding, which the ontology allows', async () => {
    const b = await newBook();
    await toStage(b, CH, 'beta');
    await review(b, CH, 'beta', 'Ann', [finding(CH, 'kind: wording, severity: major, status: deferred, note: "later"')]);
    await refused(b, /is deferred, not done/);
    expect(execFileSync(process.execPath, [tgBin(), 'ontology', 'check'], { cwd: b.dir, encoding: 'utf8' })).toContain('agree');
  });
});

describe('questions', () => {
  it('each has an option, a config path and a default, except title and profile', () => {
    for (const q of QUESTIONS) {
      expect(q.option, q.key).toBeTruthy();
      expect(q.path, q.key).toBeTruthy();
      if (!['title', 'profile'].includes(q.key)) expect(q.def, q.key).toBeTypeOf('function');
    }
  });

  it('reaches an existing book when a later version adds one, and its default changes nothing', async () => {
    const b = await newBook();
    QUESTIONS.push({ key: 'added', group: 'start', text: 'Added later', help: 'A test.', option: 'added', path: 'publication.series', kind: 'text', def: () => '', release: '99.0.0' });
    try {
      const before = hashes(b.dir);
      const check_ = (await b.run('check')).out;
      expect(hashes(b.dir)).toEqual(before);
      b.io.answers = ['A Series', 'yes'];
      b.io.asked.length = 0;
      await ok(b.yes('setup', '--new'));
      expect(b.io.asked[0]).toContain('Added later');
      expect(b.io.asked).toHaveLength(2);
      expect(b.read('book.config.yaml')).toContain('series: A Series');
      expect((await b.run('check')).out).toBe(check_);
    } finally {
      QUESTIONS.pop();
    }
  });
});

describe('a book for KDP only', () => {
  it('shows one shop, refuses Leanpub and asks for a wrap', async () => {
    const b = await newBook({ args: ['--shops', 'kdp', '--early-access', 'no'] });
    const status = (await ok(b.run('status'))).out;
    expect(status).toContain('kdp: not released');
    expect(status).not.toContain('leanpub');
    expect((await b.run('release', 'leanpub')).out).toContain('book setup');
    await toStage(b, CH, 'final');
    await ok(b.run('advance', '--book'));
    const r = await b.run('advance', '--book');
    expect(r.code).toBe(1);
    expect(r.out).toContain('layout.wrap');
  });
});
